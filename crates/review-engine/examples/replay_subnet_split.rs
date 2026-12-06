//! Offline diagnostic. Never acquires evidence or substitutes a newer Registry pin.
use candid::Principal;
use nexus_domain::sha256;
use nexus_ic_sources::{
    decode_candid,
    governance::{self, ProposalInfo},
    projection::{DecodedRecord, Details, RecordKey, decode_record},
    registry::{ValueContent, decode_value_for_name, wire::registry as pb},
};
use nexus_review_engine::{
    Coordinates, DataCenter, MembershipState, Node, Operator, ProposalEvidence, Record,
    RecordStamp, SplitIncomingAssignment, SplitPreparation, SplitPrerequisites, TopologyEvidence,
    compare_split, data_center_key,
};
use prost::Message;
use serde_json::{Value, json};
use std::{collections::BTreeMap, error::Error, fs, path::Path};

type Failure = Box<dyn Error>;

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn observation(
    root: &Path,
    id: u64,
    relative: &str,
) -> Result<(ProposalInfo, ProposalEvidence, String), Failure> {
    let raw = fs::read(root.join(relative).join(format!("{id}.governance.candid")))?;
    if raw.len() > 256 * 1024 {
        return Err("Governance reply exceeds replay bound".into());
    }
    let info = decode_candid::<Option<ProposalInfo>>(&raw)?.ok_or("Governance reply missing")?;
    if info.id.is_none_or(|row| row.id != id) {
        return Err("Proposal ID differs from capture".into());
    }
    let instruction = info.executable().ok_or("Execution instruction missing")?;
    let id_text = id.to_string();
    let receipt = fs::read_to_string(root.join(relative).join("governance.jsonl"))?
        .lines()
        .map(serde_json::from_str::<Value>)
        .collect::<Result<Vec<_>, _>>()?
        .into_iter()
        .find(|row| row["id"].as_str() == Some(id_text.as_str()))
        .ok_or("Governance query metadata missing")?;
    let evidence = ProposalEvidence {
        id,
        observation: 0,
        observed_at_nanos: 0,
        raw_hash: sha256(&raw),
        payload_hash: sha256(&instruction.payload),
        decoder: "split-offline-v1".into(),
        function: instruction.nns_function,
        lifecycle_status: info.status,
        proposed_at_seconds: Some(info.proposal_timestamp_seconds),
        executed_at_seconds: (info.executed_timestamp_seconds != 0)
            .then_some(info.executed_timestamp_seconds),
    };
    if receipt["replySha256"] != hex(&evidence.raw_hash)
        || receipt["payloadSha256"] != hex(&evidence.payload_hash)
        || receipt["source"] != "rrkah-fqaaa-aaaaa-aaaaq-cai"
        || receipt["method"] != "get_proposal_info"
    {
        return Err("Governance reply differs from query metadata".into());
    }
    if fs::read(root.join(relative).join(format!("{id}.payload.candid")))? != instruction.payload {
        return Err("Executable payload differs from Governance reply".into());
    }
    let observed_at = receipt["observedAt"]
        .as_str()
        .ok_or("Missing Governance query timestamp")?;
    Ok((info, evidence, observed_at.to_owned()))
}

struct Snapshot<'a> {
    root: &'a Path,
    pin: u64,
    receipts: BTreeMap<String, (u64, Value)>,
}

impl Snapshot<'_> {
    fn raw(&self, key: &str) -> Result<Option<(Vec<u8>, RecordStamp)>, Failure> {
        let (observation, receipt) = self
            .receipts
            .get(key)
            .ok_or("Registry query metadata missing")?;
        let bytes = fs::read(
            self.root
                .join("registry")
                .join(format!("{}-{key}.reply.pb", self.pin)),
        )?;
        if bytes.len() > 4 * 1024 * 1024
            || receipt["replySha256"] != hex(&sha256(&bytes))
            || receipt["argumentHex"]
                != hex(&nexus_ic_sources::registry::value_request_for_name(
                    key, self.pin,
                ))
            || receipt["source"] != "rwlgt-iiaaa-aaaaa-aaaaa-cai"
            || receipt["method"] != "get_value"
        {
            return Err("Registry query metadata does not match reply and pin".into());
        }
        let Some(record) = decode_value_for_name(&bytes, key, self.pin)? else {
            return Ok(None);
        };
        let ValueContent::Inline(body) = record.content else {
            return Err("Chunked record outside this replay".into());
        };
        let stamp = RecordStamp {
            mutation_version: record.version,
            mutation_time: record.timestamp_nanos,
            page_observation: *observation,
            chunk_observations: vec![],
            value_hash: Some(sha256(&body)),
        };
        Ok(Some((body, stamp)))
    }

    fn project<T>(
        &self,
        key: RecordKey,
        conversion: impl FnOnce(Details) -> Option<T>,
    ) -> Record<T> {
        match self.raw(&key.name()) {
            Ok(Some((body, stamp))) => match decode_record(&key, &body) {
                Ok(DecodedRecord::Present(row)) => match conversion(row) {
                    Some(value) => Record::Present { value, stamp },
                    None => Record::Unavailable {
                        reason: "Unexpected Registry record type".into(),
                        stamp: Some(stamp),
                    },
                },
                Ok(DecodedRecord::Opaque(reason)) => Record::Unavailable {
                    reason: reason.into(),
                    stamp: Some(stamp),
                },
                Err(reason) => Record::Unavailable {
                    reason,
                    stamp: Some(stamp),
                },
            },
            Ok(None) => Record::Missing,
            Err(error) => Record::Unavailable {
                reason: error.to_string(),
                stamp: None,
            },
        }
    }
}

fn metrics(state: &MembershipState) -> Value {
    json!({
        "count":state.member_count,
        "dimensions":state.distributions.iter().map(|(dimension,row)|json!({
            "dimension":format!("{dimension:?}"),"distinct":row.groups.len(),"largest":row.largest,"unknown":row.unknown,
            "descriptive":row.greater_than_one_third.as_ref().map(|x|json!({"threshold":x.nodes_required,"coefficient":x.groups_to_reach})),
            "consensus":row.fault_budget_plus_one.as_ref().map(|x|json!({"threshold":x.nodes_required,"coefficient":x.groups_to_reach})),
        })).collect::<Vec<_>>(),
        "distances":{"known":state.distances.known_nodes,"unknown":state.distances.unknown_nodes,
          "minimumMetres":state.distances.minimum_metres,"maximumMetres":state.distances.maximum_metres,"meanMetres":state.distances.mean_metres}
    })
}

fn main() -> Result<(), Failure> {
    let mut args = std::env::args().skip(1);
    let directory = args.next().ok_or(
        "Usage: replay_subnet_split CAPTURE_DIR REGISTRY_PIN SPLIT_ID [PREPARATION_ID...]",
    )?;
    let pin: u64 = args
        .next()
        .ok_or("Supply pinned Registry version")?
        .parse()?;
    let split_id: u64 = args.next().ok_or("Supply split ID")?.parse()?;
    let stages = args
        .map(|arg| arg.parse::<u64>())
        .take(4)
        .collect::<Result<Vec<_>, _>>()?;
    if stages.len() > 3 {
        return Err("At most three preparatory proposals".into());
    }
    let root = Path::new(&directory);
    let (original, split_evidence, capture_started) = observation(root, split_id, "")?;
    let (_, final_evidence, capture_finished) = observation(root, split_id, "recheck")?;
    if split_evidence.payload_hash != final_evidence.payload_hash
        || split_evidence.function != final_evidence.function
    {
        return Err("Split executable changed across observations".into());
    }
    if ![
        split_evidence.lifecycle_status,
        final_evidence.lifecycle_status,
    ]
    .iter()
    .all(|status| *status == 1)
    {
        return Err("This offline replay requires a bracketed open observation".into());
    }
    let payload = governance::split_subnet(original.executable().ok_or("Missing instruction")?)?
        .ok_or("Unsupported Governance function")?;
    let binding = fs::read(root.join("reviewer-assignment-binding.json"))
        .ok()
        .map(|raw| serde_json::from_slice::<Vec<Value>>(&raw))
        .transpose()?
        .unwrap_or_default();
    let pin_text = pin.to_string();
    let mut prep = vec![];
    for id in stages {
        let (info, evidence, _) = observation(root, id, "")?;
        let (_, final_prep, _) = observation(root, id, "recheck")?;
        if (
            evidence.function,
            evidence.payload_hash,
            evidence.lifecycle_status,
        ) != (
            final_prep.function,
            final_prep.payload_hash,
            final_prep.lifecycle_status,
        ) || evidence.lifecycle_status != 1
        {
            return Err("Preparatory proposal changed across capture".into());
        }
        let action =
            governance::membership(info.executable().ok_or("Missing preparation instruction")?)?
                .ok_or("Unsupported preparatory action")?;
        let incoming_assignments = binding
            .iter()
            .find(|row| {
                row["id"] == id
                    && row["registry"].as_str() == Some(pin_text.as_str())
                    && row["payloadSha256"] == hex(&evidence.payload_hash)
            })
            .and_then(|row| row["registeredUnassigned"].as_array())
            .into_iter()
            .flatten()
            .map(|node| {
                Ok((
                    Principal::from_text(node.as_str().ok_or("Malformed assignment principal")?)?,
                    SplitIncomingAssignment::RegisteredUnassigned,
                ))
            })
            .collect::<Result<Vec<_>, Failure>>()?;
        prep.push(SplitPreparation {
            evidence,
            pin,
            action,
            incoming_assignments,
        });
    }
    let mut receipts = BTreeMap::new();
    for (index, line) in fs::read_to_string(root.join("registry/index.jsonl"))?
        .lines()
        .enumerate()
    {
        let data: Value = serde_json::from_str(line)?;
        if data["pin"].as_str() == Some(pin_text.as_str()) {
            let key = data["key"]
                .as_str()
                .ok_or("Malformed Registry receipt key")?
                .to_owned();
            if receipts.insert(key, (index as u64 + 1, data)).is_some() {
                return Err("Duplicate Registry receipt for pin and key".into());
            }
        }
    }
    if receipts.is_empty()
        || receipts.values().any(|(_, row)| {
            match (row["startedAt"].as_str(), row["completedAt"].as_str()) {
                (Some(start), Some(end)) => {
                    !(capture_started.as_str() <= start
                        && start <= end
                        && end <= capture_finished.as_str())
                }
                _ => true,
            }
        })
    {
        return Err(
            "Registry receipts fall outside the retained Governance capture interval".into(),
        );
    }
    let snapshot = Snapshot {
        root,
        pin,
        receipts,
    };
    let (source, _) = snapshot
        .raw(&RecordKey::Subnet(payload.source_subnet_id).name())?
        .ok_or("Missing pinned parent")?;
    let subnet = pb::subnet::v1::SubnetRecord::decode(source.as_slice())?;
    let observed = subnet
        .membership
        .iter()
        .map(|bytes| Principal::try_from_slice(bytes))
        .collect::<Result<Vec<_>, _>>()?;
    let roster = snapshot.project(RecordKey::SubnetList, |row| match row {
        Details::SubnetList(roster) => Some(roster),
        _ => None,
    });
    let mut nodes = BTreeMap::new();
    let mut operators = BTreeMap::new();
    let mut data_centers = BTreeMap::new();
    for &id in observed.iter().chain(&payload.destination_node_ids).chain(
        prep.iter()
            .flat_map(|stage| nexus_review_engine::requested_nodes(&stage.action).0),
    ) {
        if nodes.contains_key(&id) {
            continue;
        }
        let node = snapshot.project(RecordKey::Node(id), |row| match row {
            Details::Node {
                operator,
                reward_type,
                has_chip_id,
                ..
            } => Some(Node {
                operator,
                reward_type,
                has_chip_id: has_chip_id.unwrap_or(false),
            }),
            _ => None,
        });
        if let Some(operator) = node.value().and_then(|value| value.operator) {
            let row = operators.entry(operator).or_insert_with(|| {
                snapshot.project(RecordKey::Operator(operator), |row| match row {
                    Details::Operator {
                        provider,
                        data_center,
                        ..
                    } => Some(Operator {
                        provider,
                        data_center,
                    }),
                    _ => None,
                })
            });
            if let Some(dc) = row
                .value()
                .and_then(|value| data_center_key(&value.data_center))
            {
                data_centers.entry(dc.clone()).or_insert_with(|| {
                    snapshot.project(RecordKey::DataCenter(dc), |row| match row {
                        Details::DataCenter {
                            registered_region,
                            registered_owner,
                            gps,
                            ..
                        } => Some(DataCenter {
                            registered_region,
                            registered_owner,
                            coordinates: gps.and_then(|point| {
                                Coordinates::from_degrees(
                                    point.latitude.into(),
                                    point.longitude.into(),
                                )
                            }),
                        }),
                        _ => None,
                    })
                });
            }
        }
        nodes.insert(id, node);
    }
    let migrations = snapshot
        .raw("canister_migrations")
        .ok()
        .flatten()
        .and_then(|(bytes, _)| {
            pb::routing_table::v1::CanisterMigrations::decode(bytes.as_slice()).ok()
        })
        .map(|row| {
            row.entries
                .into_iter()
                .flat_map(|entry| entry.subnet_ids)
                .map(|id| {
                    Principal::try_from_slice(
                        &id.principal_id.ok_or("Missing migration principal")?.raw,
                    )
                    .map_err(Failure::from)
                })
                .collect::<Result<Vec<_>, Failure>>()
        })
        .transpose()?;
    let result = compare_split(
        &payload,
        &observed,
        pin,
        &prep,
        &TopologyEvidence {
            nodes: &nodes,
            operators: &operators,
            data_centers: &data_centers,
        },
        SplitPrerequisites {
            subnet_type: subnet.subnet_type,
            halted: subnet.is_halted,
            signing: subnet
                .chain_key_config
                .as_ref()
                .is_some_and(|config| !config.key_configs.is_empty()),
            rental: subnet.canister_cycles_cost_schedule == 2,
            enabled: None,
            listed_subnets: roster.value().map(Vec::as_slice),
            source_ranges: None,
            migration_subnets: migrations.as_deref(),
        },
    );
    let display_members = |state: &MembershipState| {
        state.members.iter().map(|id| {
        let operator=nodes.get(id).and_then(Record::value).and_then(|row|row.operator);
        let dc=operator.and_then(|id|operators.get(&id)).and_then(Record::value)
            .and_then(|row|data_center_key(&row.data_center));
        let metadata=dc.as_ref().and_then(|key|data_centers.get(key)).and_then(Record::value);
        json!({"id":id.to_text(),"dc":dc,"role":"Retained","region":metadata.map(|r|r.registered_region.as_str()),
          "registeredOwner":metadata.map(|r|r.registered_owner.as_str()),
          "operator":operator.map(|id|id.to_text()),
          "point":metadata.and_then(|r|r.coordinates.as_ref()).map(|p|json!({"lat":f64::from(p.latitude_e7)/1e7,"lon":f64::from(p.longitude_e7)/1e7}))})
    }).collect::<Vec<_>>()
    };
    let encode_members = |ids: &[Principal]| ids.iter().map(|id| id.to_text()).collect::<Vec<_>>();
    let comparison=result.remaining.as_ref().zip(result.destination.as_ref()).map(|(remaining,destination)|json!({
        "parent":metrics(&remaining.baseline),
        "remaining":{"metrics":metrics(&remaining.selected),"members":display_members(&remaining.selected)},
        "destination":{"metrics":metrics(&destination.selected),"members":display_members(&destination.selected)},
    }));
    let receipt_index = snapshot
        .receipts
        .values()
        .map(|(_, row)| row)
        .collect::<Vec<_>>();
    let binding_hashes = prep
        .iter()
        .map(|row| {
            (
                row.evidence.id,
                row.evidence.payload_hash,
                &row.incoming_assignments,
            )
        })
        .collect::<Vec<_>>();
    let case = sha256(&candid::encode_args((
        1u16,
        pin,
        split_evidence.raw_hash,
        final_evidence.raw_hash,
        &payload,
        &observed,
        &result.projected_stages,
        binding_hashes,
        sha256(&serde_json::to_vec(&receipt_index)?),
    ))?);
    println!(
        "{}",
        serde_json::to_string_pretty(&json!({
            "schema":"ic-widgets-split-replay/1","id":split_id,"pin":pin,"caseSha256":hex(&case),
            "payloadSha256":hex(&split_evidence.payload_hash),"source":payload.source_subnet_id.to_text(),
            "basis":if prep.is_empty(){"observed"}else{"projected"},"observedParent":encode_members(&observed),
            "projectedStages":result.projected_stages.iter().map(|(id,roster)|json!({
               "id":id,"members":encode_members(roster),"payloadSha256":prep.iter().find(|row|row.evidence.id==*id).map(|row|hex(&row.evidence.payload_hash)),
            })).collect::<Vec<_>>(),
            "observedPartitionFindings":result.observed_partition_findings.iter().map(|finding|format!("{finding:?}")).collect::<Vec<_>>(),
            "partitionFindings":result.partition_findings.iter().map(|finding|format!("{finding:?}")).collect::<Vec<_>>(),
            "prerequisiteFindings":result.prerequisite_findings.iter().map(|finding|format!("{finding:?}")).collect::<Vec<_>>(),
            "destinationRanges":payload.destination_canister_ranges.iter().map(|range|[range.start.to_text(),range.end.to_text()]).collect::<Vec<_>>(),
            "initialDkg":payload.initial_dkg_subnet_id.map(|id|id.to_text()),
            "sourceConfig":{"subnetType":subnet.subnet_type,"halted":subnet.is_halted,"replicaVersion":subnet.replica_version_id,
                "cyclesCostSchedule":subnet.canister_cycles_cost_schedule,
            "signingKeys":subnet.chain_key_config.as_ref().map_or(0,|config|config.key_configs.len()),
            "ingressBytesPerMessage":subnet.max_ingress_bytes_per_message,"dkgInterval":subnet.dkg_interval_length,
            "unitDelayMillis":subnet.unit_delay_millis},
        "captureInterval":{"firstGovernance":capture_started,"lastGovernance":capture_finished},
        "migrationPathSubnetReferencesAtPin":migrations.as_ref().map(Vec::len),
            "comparison":comparison,
            "assignmentEvidence":"User-supplied, hash-checked review packages matched by proposal payload and pin",
            "registryReceipts":receipt_index,
            "routingEvidence":"Legacy monolithic value is not the applicable routing table. The complete shard key family was not captured.",
        }))?
    );
    Ok(())
}
