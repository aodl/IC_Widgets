use std::{
    cell::RefCell,
    collections::{BTreeMap, BTreeSet},
};

use candid::{Principal, encode_one};
use nexus_domain::{Hash, sha256};
use nexus_ic_sources::{
    projection::{DECODER_REVISION, DecodedRecord, Details, RecordKey, decode_record},
    registry::{
        ChunkRequest, ValueContent, decode_value_for_name, head, value_request_for_name,
        verify_chunk,
    },
};
use nexus_review_engine::{
    Proposal, Record, RecordStamp, RegistryBaseline, RegistryKey, ReviewError, candidate_nodes,
    listed_subnets, preview_subnets,
};

use super::{
    CandidateAssignment, LiveError, LiveReceipt, NODE_LIMIT, Request, bounded_reason, source_error,
};
use crate::review_records;

pub(super) async fn observed_head(
    request: &mut Request,
    source: Principal,
) -> Result<u64, LiveError> {
    let reply = request
        .one(source, "get_latest_version", "Registry head".into(), vec![])
        .await?;
    let bytes = reply
        .body
        .map_err(|reason| source_error(reply.id, reason))?;
    let version = head(&bytes).map_err(|err| source_error(reply.id, err))?;
    if version == 0 {
        return Err(source_error(reply.id, "invalid Registry head"));
    }
    Ok(version)
}

pub(super) async fn pinned_head(
    request: &mut Request,
    source: Principal,
) -> Result<u64, LiveError> {
    let version = observed_head(request, source).await?;
    #[cfg(feature = "prepared-results")]
    let version = if let Some(pin) = request.prepared_pin {
        if version < pin {
            return Err(source_error(
                request.receipts.last().expect("Registry head receipt").id,
                "The Registry head is below the retained evidence pin",
            ));
        }
        pin
    } else {
        version
    };
    request.version = Some(version);
    Ok(version)
}

pub(super) async fn resolve(
    request: &mut Request,
    source: Principal,
    proposals: &[Proposal],
) -> Result<(RegistryBaseline, Vec<(Principal, CandidateAssignment)>), LiveError> {
    let version = pinned_head(request, source).await?;
    let mut resolver = Resolver {
        request,
        source,
        version,
        chunks: BTreeMap::new(),
        pinned: true,
    };
    let roster = resolver
        .read(vec![RecordKey::SubnetList], review_records::roster)
        .await?
        .pop()
        .expect("one roster");
    let listed = listed_subnets(&roster).map_err(LiveError::InvalidEvidence)?;
    let actions: Vec<_> = proposals.iter().map(|row| &row.action).collect();
    let subnets = preview_subnets(&listed, &actions);
    let subnet_rows = resolver
        .read(
            subnets.iter().copied().map(RecordKey::Subnet).collect(),
            review_records::subnet,
        )
        .await?;
    let mut baseline = RegistryBaseline {
        version,
        complete: false,
        roster,
        subnets: subnets.into_iter().zip(subnet_rows).collect(),
        nodes: BTreeMap::new(),
        boundaries: BTreeMap::new(),
        operators: BTreeMap::new(),
        data_centers: BTreeMap::new(),
    };
    let nodes = candidate_nodes(&actions);
    if nodes.len() > NODE_LIMIT {
        return Err(LiveError::CallLimit);
    }
    let node_rows = resolver
        .read(
            nodes.iter().copied().map(RecordKey::Node).collect(),
            review_records::node,
        )
        .await?;
    let boundary_rows = resolver
        .read(
            nodes.iter().copied().map(RecordKey::ApiBoundary).collect(),
            review_records::boundary,
        )
        .await?;
    baseline.nodes = nodes.iter().copied().zip(node_rows).collect();
    baseline.boundaries = nodes.into_iter().zip(boundary_rows).collect();
    let assignments = assignments(&baseline, &listed)?;
    Ok((baseline, assignments))
}

fn assignments(
    baseline: &RegistryBaseline,
    listed: &BTreeSet<Principal>,
) -> Result<Vec<(Principal, CandidateAssignment)>, LiveError> {
    let mut known = BTreeMap::new();
    for (&id, record) in &baseline.subnets {
        if !listed.contains(&id) {
            continue;
        }
        let subnet = record
            .value()
            .ok_or_else(|| unavailable(RegistryKey::Subnet(id)))?;
        for node in &subnet.members {
            if baseline.nodes.contains_key(node) && known.insert(*node, id).is_some() {
                return Err(LiveError::InvalidEvidence(ReviewError::InvalidTopology));
            }
        }
    }
    let mut assignments = vec![];
    for (&node, record) in &baseline.nodes {
        let boundary = &baseline.boundaries[&node];
        if matches!(record, Record::Unavailable { .. }) {
            return Err(unavailable(RegistryKey::Node(node)));
        }
        if matches!(boundary, Record::Unavailable { .. }) {
            return Err(unavailable(RegistryKey::ApiBoundary(node)));
        }
        let assignment = match (record.value(), known.get(&node), boundary.value()) {
            (None, None, None) => CandidateAssignment::NodeAbsent,
            (Some(_), Some(subnet), None) => CandidateAssignment::ListedSubnet(*subnet),
            (Some(_), None, Some(())) => CandidateAssignment::ApiBoundary,
            (Some(_), None, None) => CandidateAssignment::UnknownOutsideListedSubnets,
            _ => return Err(LiveError::InvalidEvidence(ReviewError::InvalidTopology)),
        };
        assignments.push((node, assignment));
    }
    Ok(assignments)
}

fn unavailable(key: RegistryKey) -> LiveError {
    LiveError::InvalidEvidence(ReviewError::UnavailableRecord(key))
}

// The cache belongs to the current Wasm and is discarded on upgrade. Store only
// successfully decoded values or canonical KeyNotPresent replies at an admitted pin.
const RECORDS: usize = 2_048;
const BYTES: usize = 4 * 1024 * 1024;
const ENTRY_BYTES: usize = 64 * 1024;

type CacheKey = (Principal, &'static str, &'static str, u64, RecordKey);
#[derive(Clone)]
struct CachedValue {
    value: Option<(Vec<u8>, RecordStamp)>,
    receipts: Vec<LiveReceipt>,
    #[cfg(feature = "prepared-results")]
    wire: Option<Vec<super::PreparedSourceReply>>,
}

impl CachedValue {
    fn has_wire(&self) -> bool {
        #[cfg(feature = "prepared-results")]
        if self.wire.is_some() {
            return true;
        }
        false
    }

    fn weight(&self) -> usize {
        #[cfg(feature = "prepared-results")]
        let wire_bytes = self.wire.as_ref().map_or(0, |replies| {
            replies
                .iter()
                .map(|row| {
                    std::mem::size_of_val(row)
                        + row.argument.len()
                        + row.reply.as_ref().map_or(0, Vec::len)
                })
                .sum()
        });
        #[cfg(not(feature = "prepared-results"))]
        let wire_bytes = 0;
        // Charge receipt allocation and index/key overhead as well as value bytes.
        384 + wire_bytes
            + self.value.as_ref().map_or(0, |(bytes, stamp)| {
                bytes.len() + 8 * stamp.chunk_observations.len()
            })
            + self
                .receipts
                .iter()
                .map(|r| 256 + r.item.len() + r.method.len())
                .sum::<usize>()
    }

    fn materialize(
        &self,
        request: &mut Request,
    ) -> Result<Option<(Vec<u8>, RecordStamp)>, LiveError> {
        let ids = request.reuse_receipts(&self.receipts)?;
        #[cfg(feature = "prepared-results")]
        if let Some(archive) = &mut request.prepared_sources {
            let replies = self
                .wire
                .as_ref()
                .expect("prepared cache lookup requires wire evidence");
            for (id, reply) in ids.iter().zip(replies) {
                archive.record(super::PreparedSourceReply {
                    observation: *id,
                    ..reply.clone()
                });
            }
        }
        Ok(self.value.as_ref().map(|(bytes, stamp)| {
            (
                bytes.clone(),
                RecordStamp {
                    page_observation: ids[0],
                    chunk_observations: ids[1..].to_vec(),
                    ..stamp.clone()
                },
            )
        }))
    }
}

#[derive(Default)]
struct RecordCache {
    rows: BTreeMap<CacheKey, (u64, CachedValue)>,
    order: BTreeSet<(u64, CacheKey)>,
    clock: u64,
    bytes: usize,
}

impl RecordCache {
    fn get(&mut self, key: &CacheKey, needs_wire: bool) -> Option<CachedValue> {
        let (age, value) = self.rows.get_mut(key)?;
        if needs_wire && !value.has_wire() {
            return None;
        }
        self.order.remove(&(*age, key.clone()));
        self.clock += 1;
        *age = self.clock;
        self.order.insert((*age, key.clone()));
        Some(value.clone())
    }

    fn insert(&mut self, key: CacheKey, value: CachedValue) -> u32 {
        let weight = value.weight();
        if weight > ENTRY_BYTES {
            return 0;
        }
        if let Some((age, previous)) = self.rows.get(&key) {
            if previous.has_wire() || !value.has_wire() {
                return 0;
            }
            let age = *age;
            self.bytes -= previous.weight();
            self.order.remove(&(age, key.clone()));
            self.rows.remove(&key);
        }
        let mut evictions = 0;
        while self.rows.len() >= RECORDS || self.bytes + weight > BYTES {
            let (_, oldest) = self.order.pop_first().expect("nonempty cache");
            self.bytes -= self
                .rows
                .remove(&oldest)
                .expect("indexed record")
                .1
                .weight();
            evictions += 1;
        }
        self.clock += 1;
        self.order.insert((self.clock, key.clone()));
        self.rows.insert(key, (self.clock, value));
        self.bytes += weight;
        evictions
    }
}

thread_local! {
    static RECORD_CACHE: RefCell<RecordCache> = RefCell::new(RecordCache::default());
}

#[cfg(feature = "local-fixtures")]
pub(super) fn reset_fixture_cache() {
    RECORD_CACHE.set(RecordCache::default());
}

pub(super) struct Resolver<'a> {
    pub(super) request: &'a mut Request,
    pub(super) source: Principal,
    pub(super) version: u64,
    pub(super) pinned: bool,
    pub(super) chunks: BTreeMap<Hash, (u64, Result<Vec<u8>, String>)>,
}

impl Resolver<'_> {
    pub(super) fn is_cached(&self, key: &RecordKey) -> bool {
        self.pinned
            && RECORD_CACHE.with_borrow(|cache| {
                cache
                    .rows
                    .get(&(
                        self.source,
                        "get_value",
                        DECODER_REVISION,
                        self.version,
                        key.clone(),
                    ))
                    .is_some_and(|(_, value)| {
                        !self.request.needs_wire_replies() || value.has_wire()
                    })
            })
    }

    pub(super) fn cached_subnets(&self) -> BTreeSet<Principal> {
        if !self.pinned {
            return BTreeSet::new();
        }
        RECORD_CACHE.with_borrow(|cache| {
            cache
                .rows
                .iter()
                .filter_map(|(key, (_, value))| match key {
                    (source, "get_value", DECODER_REVISION, version, RecordKey::Subnet(subnet))
                        if *source == self.source
                            && *version == self.version
                            && (!self.request.needs_wire_replies() || value.has_wire()) =>
                    {
                        Some(*subnet)
                    }
                    _ => None,
                })
                .collect()
        })
    }

    pub(super) async fn read<T>(
        &mut self,
        keys: Vec<RecordKey>,
        project: fn(Details) -> Option<T>,
    ) -> Result<Vec<Record<T>>, LiveError> {
        let mut records: Vec<Option<Record<T>>> = (0..keys.len()).map(|_| None).collect();
        let mut misses = Vec::new();
        for (index, key) in keys.into_iter().enumerate() {
            let cache_key = (
                self.source,
                "get_value",
                DECODER_REVISION,
                self.version,
                key.clone(),
            );
            let cached = self
                .pinned
                .then(|| {
                    RECORD_CACHE.with_borrow_mut(|cache| {
                        cache.get(&cache_key, self.request.needs_wire_replies())
                    })
                })
                .flatten();
            if let Some(cached) = cached {
                self.request.cache.record_hits += 1;
                records[index] = Some(match cached.materialize(self.request)? {
                    None => Record::Missing,
                    Some((bytes, stamp)) => Self::project(&key, &bytes, stamp, project),
                });
            } else {
                self.request.cache.record_misses += u32::from(self.pinned);
                misses.push((index, key, cache_key));
            }
        }
        let replies = self
            .request
            .read(
                self.source,
                "get_value",
                misses
                    .iter()
                    .map(|(_, key, _)| {
                        let name = key.name();
                        let args = value_request_for_name(&name, self.version);
                        (name, args)
                    })
                    .collect(),
            )
            .await?;
        let decoded: Vec<_> = misses
            .into_iter()
            .zip(replies)
            .map(|((index, key, cache_key), reply)| {
                let raw = reply
                    .body
                    .and_then(|raw| decode_value_for_name(&raw, &key.name(), self.version));
                (index, key, cache_key, reply.id, raw)
            })
            .collect();
        let hashes: BTreeSet<_> = decoded
            .iter()
            .filter_map(|(_, _, _, _, row)| match row {
                Ok(Some(row)) => match &row.content {
                    ValueContent::Chunked(hashes) => Some(hashes),
                    ValueContent::Inline(_) => None,
                },
                _ => None,
            })
            .flatten()
            .filter(|hash| !self.chunks.contains_key(*hash))
            .copied()
            .collect();
        let chunk_replies = self
            .request
            .read(
                self.source,
                "get_chunk",
                hashes
                    .iter()
                    .map(|hash| {
                        (
                            hex(hash),
                            encode_one(ChunkRequest {
                                content_sha256: Some(hash.to_vec()),
                            })
                            .expect("chunk args"),
                        )
                    })
                    .collect(),
            )
            .await?;
        for (hash, reply) in hashes.into_iter().zip(chunk_replies) {
            let content = reply
                .body
                .and_then(|raw| verify_chunk(&raw, hash).map_err(|err| err.to_string()));
            self.chunks.insert(hash, (reply.id, content));
        }
        for (index, key, cache_key, id, row) in decoded {
            let (record, cache_value) = match row {
                Ok(None) => (Record::Missing, Some(None)),
                Err(reason) => (
                    Record::Unavailable {
                        reason: bounded_reason(reason),
                        stamp: None,
                    },
                    None,
                ),
                Ok(Some(row)) => {
                    let mut stamp = RecordStamp {
                        mutation_version: row.version,
                        mutation_time: row.timestamp_nanos,
                        page_observation: id,
                        chunk_observations: vec![],
                        value_hash: None,
                    };
                    match row.content {
                        ValueContent::Inline(bytes) => Ok(bytes),
                        ValueContent::Chunked(hashes) => self.assemble(hashes, &mut stamp),
                    }
                    .map_or_else(
                        |reason| {
                            (
                                Record::Unavailable {
                                    reason: bounded_reason(reason),
                                    stamp: Some(stamp.clone()),
                                },
                                None,
                            )
                        },
                        |bytes| {
                            let mut stamp = stamp.clone();
                            stamp.value_hash = Some(sha256(&bytes));
                            let record = Self::project(&key, &bytes, stamp.clone(), project);
                            let value = matches!(record, Record::Present { .. })
                                .then_some(Some((bytes, stamp)));
                            (record, value)
                        },
                    )
                }
            };
            if self.pinned
                && let Some(value) = cache_value
            {
                let receipts: Vec<_> = std::iter::once(id)
                    .chain(
                        value
                            .iter()
                            .flat_map(|(_, stamp)| stamp.chunk_observations.iter().copied()),
                    )
                    .map(|id| self.request.receipts[id as usize - 1].clone())
                    .collect();
                #[cfg(feature = "prepared-results")]
                let wire = self.request.prepared_sources.as_ref().and_then(|archive| {
                    receipts
                        .iter()
                        .map(|row| archive.lookup(row.id).cloned())
                        .collect()
                });
                let cached = CachedValue {
                    value,
                    receipts,
                    #[cfg(feature = "prepared-results")]
                    wire,
                };
                RECORD_CACHE.with_borrow_mut(|cache| {
                    self.request.cache.evictions += cache.insert(cache_key, cached);
                });
            }
            records[index] = Some(record);
        }
        self.request.cache.retained_record_bytes =
            RECORD_CACHE.with_borrow(|cache| cache.bytes as u64);
        Ok(records
            .into_iter()
            .map(|record| record.expect("one record per key"))
            .collect())
    }

    fn project<T>(
        key: &RecordKey,
        bytes: &[u8],
        stamp: RecordStamp,
        project: fn(Details) -> Option<T>,
    ) -> Record<T> {
        let value = decode_record(key, bytes).and_then(|decoded| match decoded {
            DecodedRecord::Present(details) => {
                project(details).ok_or_else(|| "Registry review schema unavailable".into())
            }
            DecodedRecord::Opaque(reason) => Err(reason.into()),
        });
        match value {
            Ok(value) => Record::Present { value, stamp },
            Err(reason) => Record::Unavailable {
                reason: bounded_reason(reason),
                stamp: Some(stamp),
            },
        }
    }

    fn assemble(&self, hashes: Vec<Hash>, stamp: &mut RecordStamp) -> Result<Vec<u8>, String> {
        let mut bytes = vec![];
        for hash in hashes {
            let (id, chunk) = &self.chunks[&hash];
            stamp.chunk_observations.push(*id);
            let chunk = chunk.as_ref().map_err(Clone::clone)?;
            if bytes.len() + chunk.len() > 1024 * 1024 {
                return Err("assembled Registry record exceeds 1 MiB".into());
            }
            bytes.extend_from_slice(chunk);
        }
        Ok(bytes)
    }
}

fn hex(hash: &Hash) -> String {
    hash.iter().map(|byte| format!("{byte:02x}")).collect()
}

pub(super) async fn activity_roster(
    request: &mut Request,
    source: Principal,
    resolve_removals: bool,
) -> Result<
    (
        Vec<Principal>,
        BTreeMap<Principal, Vec<Principal>>,
        bool,
        u32,
    ),
    LiveError,
> {
    let version = pinned_head(request, source).await?;
    let mut resolver = Resolver {
        request,
        source,
        version,
        chunks: BTreeMap::new(),
        pinned: true,
    };
    let roster = resolver
        .read(vec![RecordKey::SubnetList], review_records::roster)
        .await?;
    let listed: Vec<_> = listed_subnets(&roster[0])
        .map_err(LiveError::InvalidEvidence)?
        .into_iter()
        .collect();
    let mut owners = BTreeMap::<_, Vec<_>>::new();
    if !resolve_removals {
        return Ok((listed, owners, true, 0));
    }
    let mut complete = true;
    let mut checked = 0;
    for batch in listed.chunks(16) {
        match resolver
            .read(
                batch.iter().copied().map(RecordKey::Subnet).collect(),
                review_records::subnet,
            )
            .await
        {
            Ok(records) => {
                for (&subnet, record) in batch.iter().zip(records) {
                    if let Some(value) = record.value() {
                        checked += 1;
                        for &member in &value.members {
                            owners.entry(member).or_default().push(subnet);
                        }
                    } else {
                        complete = false;
                    }
                }
            }
            Err(_) => {
                complete = false;
                break;
            }
        }
    }
    Ok((listed, owners, complete, checked))
}

#[cfg(test)]
mod cache_tests {
    use super::*;

    fn key(version: u64, id: u32) -> CacheKey {
        (
            Principal::anonymous(),
            "get_value",
            DECODER_REVISION,
            version,
            RecordKey::DataCenter(id.to_string()),
        )
    }

    fn missing() -> CachedValue {
        CachedValue {
            value: None,
            receipts: vec![],
            #[cfg(feature = "prepared-results")]
            wire: None,
        }
    }

    #[test]
    fn version_and_source_are_exact_and_eviction_prefers_recent_use() {
        let mut cache = RecordCache::default();
        for id in 0..RECORDS as u32 {
            assert_eq!(cache.insert(key(5, id), missing()), 0);
        }
        assert!(cache.get(&key(5, 0), false).is_some());
        assert!(cache.get(&key(6, 0), false).is_none());
        let mut different_source = key(5, 0);
        different_source.0 = Principal::management_canister();
        assert!(cache.get(&different_source, false).is_none());
        assert_eq!(cache.insert(key(5, RECORDS as u32), missing()), 1);
        assert!(cache.get(&key(5, 1), false).is_none());
        assert!(cache.get(&key(5, 0), false).is_some());
    }

    #[cfg(feature = "prepared-results")]
    #[test]
    fn archive_reads_require_wire_and_charge_its_bytes_to_the_existing_cache() {
        let mut cache = RecordCache::default();
        let k = key(5, 0);
        cache.insert(k.clone(), missing());
        let receipt_only_bytes = cache.bytes;
        assert!(cache.get(&k, false).is_some());
        assert!(cache.get(&k, true).is_none());
        let mut captured = missing();
        captured.wire = Some(vec![super::super::PreparedSourceReply {
            observation: 1,
            argument: vec![0; 16],
            reply: Some(vec![0; 64]),
        }]);
        cache.insert(k.clone(), captured);
        assert!(cache.bytes >= receipt_only_bytes + 80);
        assert_eq!(cache.rows.len(), 1);
        assert_eq!(cache.order.len(), 1);
        assert!(cache.get(&k, true).is_some());
        assert!(cache.get(&key(6, 0), true).is_none());
    }

    #[test]
    fn byte_limits_hold_even_with_diverse_large_entries() {
        let mut cache = RecordCache::default();
        let entry = |n| CachedValue {
            value: Some((
                vec![0; n],
                RecordStamp {
                    mutation_version: 4,
                    mutation_time: None,
                    page_observation: 1,
                    chunk_observations: vec![],
                    value_hash: None,
                },
            )),
            receipts: vec![],
            #[cfg(feature = "prepared-results")]
            wire: None,
        };
        cache.insert(key(5, 0), entry(ENTRY_BYTES));
        assert!(cache.get(&key(5, 0), false).is_none());
        let mut evicted = 0;
        for id in 0..128 {
            evicted += cache.insert(key(5, id), entry(ENTRY_BYTES - 384));
            assert!(cache.bytes <= BYTES);
        }
        assert_eq!(cache.rows.len(), BYTES / ENTRY_BYTES);
        assert_eq!(evicted, 64);
    }
}
