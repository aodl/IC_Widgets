//! Ordered rule projection and canonical rule hashes for certified preparation.
use std::net::{Ipv4Addr, Ipv6Addr};

use candid::{CandidType, DecoderConfig, IDLArgs, IDLValue, idl_hash};
use nexus_domain::{Hash, sha256};
use nexus_ic_sources::decode_candid;
use prost::{
    Message,
    encoding::{WireType, decode_key, decode_varint},
};
use serde::Deserialize;

use super::{
    FirewallCapture, LiveError, ProposalInfo, Request, Sources, ValueContent,
    decode_value_for_name, read,
};

#[derive(CandidType)]
pub(in crate::on_demand) struct PreparedFirewall {
    capture: FirewallCapture,
    projection: Option<Result<Projection, String>>,
}

#[derive(CandidType, Deserialize)]
struct Projection {
    order: Vec<Position>,
    baseline_hash: Hash,
    result_hash: Hash,
}

#[derive(CandidType, Deserialize, Clone, Copy)]
enum Position {
    Retained(u32),
    Inserted(u32),
    Updated(u32, u32),
}

// The ordered hash concatenates canonical individual rule messages, without
// the repeated field tags of the enclosing Registry rule-set message.
#[derive(Clone, CandidType, Deserialize, Message)]
struct Rule {
    #[prost(string, repeated, tag = "1")]
    ipv4_prefixes: Vec<String>,
    #[prost(string, repeated, tag = "2")]
    ipv6_prefixes: Vec<String>,
    #[prost(uint32, repeated, packed = "true", tag = "3")]
    ports: Vec<u32>,
    #[prost(int32, tag = "4")]
    action: i32,
    #[prost(string, tag = "5")]
    comment: String,
    #[prost(string, optional, tag = "6")]
    user: Option<String>,
    #[prost(int32, optional, tag = "7")]
    direction: Option<i32>,
}

#[derive(CandidType, Deserialize)]
struct Instruction {
    positions: Vec<i32>,
    expected_hash: String,
}

#[derive(CandidType, Deserialize)]
struct SuppliedRules {
    rules: Vec<Rule>,
}

impl PreparedFirewall {
    pub(in crate::on_demand) fn matches_preparation(&self, action: Option<(i32, Hash)>) -> bool {
        decode_candid::<Option<ProposalInfo>>(&self.capture.initial_governance)
            .ok()
            .flatten()
            .is_some_and(|info| {
                info.status == 1
                    && info
                        .executable()
                        .map(|executable| (executable.nns_function, sha256(&executable.payload)))
                        == action
            })
    }

    pub(in crate::on_demand) fn projected(&self) -> bool {
        self.projection.as_ref().is_some_and(Result::is_ok)
    }
}

pub(in crate::on_demand) async fn prepare(
    request: &mut Request,
    sources: Sources,
    id: u64,
) -> Result<PreparedFirewall, LiveError> {
    let capture = read(request, sources, id).await?;
    let projection = capture
        .limitation
        .is_none()
        .then(|| project_capture(&capture, request.version));
    Ok(PreparedFirewall {
        capture,
        projection,
    })
}

fn project_capture(capture: &FirewallCapture, pin: Option<u64>) -> Result<Projection, String> {
    let initial = decode_candid::<Option<ProposalInfo>>(&capture.initial_governance)?
        .ok_or("Individual Firewall proposal unavailable.")?;
    let action = initial
        .executable()
        .ok_or("Firewall executable unavailable.")?;
    let key = capture
        .registry_key
        .as_deref()
        .ok_or("Firewall Registry key unavailable.")?;
    let raw = capture
        .registry_reply
        .as_deref()
        .ok_or("Firewall Registry reply unavailable.")?;
    let record = decode_value_for_name(raw, key, pin.ok_or("Firewall Registry pin unavailable.")?)?
        .ok_or("Pinned Firewall record unavailable.")?;
    let ValueContent::Inline(rules) = record.content else {
        return Err("Firewall rule set is chunked.".into());
    };
    project(action.nns_function, &action.payload, &rules)
}

fn project(function: i32, payload: &[u8], rules: &[u8]) -> Result<Projection, String> {
    let mut decoder = DecoderConfig::new();
    decoder.set_decoding_quota(4_000_000);
    decoder.set_skipping_quota(100_000);
    let args = IDLArgs::from_bytes_with_config(payload, &decoder)
        .map_err(|_| "Malformed Firewall payload or decoding limit exceeded.")?;
    let [IDLValue::Record(fields)] = args.args.as_slice() else {
        return Err("Malformed Firewall payload.".into());
    };
    let allowed = ["scope", "positions", "expected_hash", "rules"];
    if fields.iter().any(|field| {
        !allowed
            .iter()
            .take(if function == 26 { 3 } else { 4 })
            .any(|name| idl_hash(name) == field.id.get_id())
    }) {
        return Err("Unsupported Firewall instruction field.".into());
    }
    if let Some(field) = fields
        .iter()
        .find(|field| field.id.get_id() == idl_hash("rules"))
    {
        let IDLValue::Vec(rules) = &field.val else {
            return Err("Malformed supplied Firewall rules.".into());
        };
        let allowed = [
            "ipv4_prefixes",
            "ipv6_prefixes",
            "ports",
            "action",
            "comment",
            "user",
            "direction",
        ];
        for rule in rules {
            let IDLValue::Record(fields) = rule else {
                return Err("Malformed supplied Firewall rule.".into());
            };
            if fields.iter().any(|field| {
                !allowed
                    .iter()
                    .any(|name| idl_hash(name) == field.id.get_id())
            }) {
                return Err("Unsupported supplied Firewall rule field.".into());
            }
        }
    }
    let instruction: Instruction = decode_candid(payload)?;
    if instruction.expected_hash.len() != 64
        || !instruction
            .expected_hash
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'A'..=b'F').contains(&byte))
    {
        return Err("Invalid expected Firewall result SHA-256.".into());
    }
    let supplied = if function == 26 {
        vec![]
    } else {
        decode_candid::<SuppliedRules>(payload)?.rules
    };
    let before = read_rules(rules)?;
    if instruction.positions.len() > 64
        || supplied.len() > 64
        || (function != 26 && supplied.len() != instruction.positions.len())
    {
        return Err("Invalid Firewall rule positions or rule count.".into());
    }
    for rule in before.iter().chain(&supplied) {
        validate_rule(rule)?;
    }
    let mut positions = instruction
        .positions
        .into_iter()
        .map(usize::try_from)
        .collect::<Result<Vec<_>, _>>()
        .map_err(|_| "Negative Firewall rule position.")?;
    let mut order: Vec<_> = (0..before.len() as u32).map(Position::Retained).collect();
    match function {
        25 => {
            let mut insertions: Vec<_> = positions.into_iter().enumerate().collect();
            insertions.sort_by_key(|(_, position)| *position);
            for (offset, (index, position)) in insertions.into_iter().enumerate() {
                if position > before.len() {
                    return Err("Insertion position is outside the Firewall baseline.".into());
                }
                order.insert(position + offset, Position::Inserted(index as u32));
            }
        }
        26 => {
            positions.sort_unstable_by(|a, b| b.cmp(a));
            for position in positions {
                if position >= order.len() {
                    return Err("Removal position is outside the remaining Firewall rules.".into());
                }
                order.remove(position);
            }
        }
        27 => {
            for (index, position) in positions.into_iter().enumerate() {
                let slot = order
                    .get_mut(position)
                    .ok_or("Update position is outside the Firewall baseline.")?;
                *slot = Position::Updated(position as u32, index as u32);
            }
        }
        _ => return Err("Unsupported Firewall mutation.".into()),
    }
    let result = order.iter().map(|position| match *position {
        Position::Retained(index) => &before[index as usize],
        Position::Inserted(index) | Position::Updated(_, index) => &supplied[index as usize],
    });
    Ok(Projection {
        baseline_hash: rule_hash(before.iter()),
        result_hash: rule_hash(result),
        order,
    })
}

fn rule_hash<'a>(rules: impl Iterator<Item = &'a Rule>) -> Hash {
    let mut bytes = Vec::new();
    for rule in rules {
        rule.encode_raw(&mut bytes);
    }
    sha256(&bytes)
}

fn read_blob<'a>(bytes: &mut &'a [u8]) -> Result<&'a [u8], String> {
    let length = decode_varint(bytes).map_err(|_| "Malformed Firewall protobuf length.")?;
    let length = usize::try_from(length).map_err(|_| "Oversized Firewall protobuf field.")?;
    let (value, next) = bytes
        .split_at_checked(length)
        .ok_or("Truncated Firewall protobuf field.")?;
    *bytes = next;
    Ok(value)
}

fn read_uint(bytes: &mut &[u8]) -> Result<u32, String> {
    decode_varint(bytes)
        .ok()
        .and_then(|value| u32::try_from(value).ok())
        .ok_or("Malformed Firewall protobuf number.".into())
}

fn read_rules(mut input: &[u8]) -> Result<Vec<Rule>, String> {
    let mut rules = Vec::new();
    while !input.is_empty() {
        if decode_key(&mut input).ok() != Some((1, WireType::LengthDelimited)) {
            return Err("Unsupported Registry Firewall rule-set field.".into());
        }
        if rules.len() == 256 {
            return Err("Firewall baseline exceeds the rule count limit.".into());
        }
        let message = read_blob(&mut input)?;
        let mut fields = message;
        let mut singular = 0u32;
        while !fields.is_empty() {
            let (tag, wire) =
                decode_key(&mut fields).map_err(|_| "Malformed Registry Firewall rule.")?;
            if (4..=7).contains(&tag) {
                let bit = 1 << tag;
                if singular & bit != 0 {
                    return Err("Duplicate singular Registry Firewall rule field.".into());
                }
                singular |= bit;
            }
            match (tag, wire) {
                (1 | 2 | 5 | 6, WireType::LengthDelimited) => {
                    read_blob(&mut fields)?;
                }
                (3 | 4 | 7, WireType::Varint) => {
                    read_uint(&mut fields)?;
                }
                (3, WireType::LengthDelimited) => {
                    let mut packed = read_blob(&mut fields)?;
                    while !packed.is_empty() {
                        read_uint(&mut packed)?;
                    }
                }
                _ => return Err("Unsupported Registry Firewall rule field.".into()),
            }
        }
        rules.push(Rule::decode(message).map_err(|_| "Malformed Registry Firewall rule.")?);
    }
    Ok(rules)
}

fn validate_rule(rule: &Rule) -> Result<(), String> {
    let valid_prefix = |prefix: &str, ipv6| {
        let Some((address, length)) = prefix.split_once('/') else {
            return false;
        };
        let Ok(bits) = length.parse::<u8>() else {
            return false;
        };
        bits.to_string() == length
            && if ipv6 {
                bits <= 128 && address.parse::<Ipv6Addr>().is_ok()
            } else {
                bits <= 32 && address.parse::<Ipv4Addr>().is_ok()
            }
    };
    if !matches!(rule.action, 0..=3)
        || !matches!(rule.direction, None | Some(0..=2))
        || rule.ports.iter().any(|port| *port > 65535)
        || rule.ipv4_prefixes.len() + rule.ipv6_prefixes.len() > 256
        || rule.ports.len() > 256
        || rule.comment.encode_utf16().count() > 4096
        || rule
            .user
            .as_ref()
            .is_some_and(|user| user.encode_utf16().count() > 1024)
        || !rule
            .ipv4_prefixes
            .iter()
            .all(|prefix| valid_prefix(prefix, false))
        || !rule
            .ipv6_prefixes
            .iter()
            .all(|prefix| valid_prefix(prefix, true))
    {
        return Err("Unsupported or invalid Firewall rule.".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn unhex(text: &str) -> Vec<u8> {
        text.as_bytes()
            .chunks_exact(2)
            .map(|byte| u8::from_str_radix(std::str::from_utf8(byte).unwrap(), 16).unwrap())
            .collect()
    }

    fn hex(hash: Hash) -> String {
        hash.iter().map(|byte| format!("{byte:02X}")).collect()
    }

    #[test]
    fn recorded_append_reproduces_the_verified_order_and_hash() {
        let fixture: serde_json::Value = serde_json::from_str(include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../web/src/firewall-recorded-145100.json"
        )))
        .unwrap();
        let capture = FirewallCapture {
            proposal_id: 145_100,
            initial_governance: unhex(fixture["initial"].as_str().unwrap()),
            final_governance: Some(unhex(fixture["final"].as_str().unwrap())),
            registry_key: Some(fixture["key"].as_str().unwrap().into()),
            registry_reply: Some(unhex(fixture["record"].as_str().unwrap())),
            registry_record_version: Some(
                fixture["recordVersion"].as_str().unwrap().parse().unwrap(),
            ),
            limitation: None,
        };
        let projection = project_capture(
            &capture,
            Some(fixture["registry"].as_str().unwrap().parse().unwrap()),
        )
        .unwrap();
        assert_eq!(projection.order.len(), 7);
        assert!(matches!(
            projection.order[..],
            [
                Position::Retained(0),
                Position::Retained(1),
                Position::Retained(2),
                Position::Retained(3),
                Position::Retained(4),
                Position::Retained(5),
                Position::Inserted(0)
            ]
        ));
        assert_eq!(
            hex(projection.result_hash),
            "D72C727E524AF4FAAD574C377A46C1E1C82F9930ABFDCF02358134D5DB1B253F"
        );
    }

    #[test]
    fn unknown_and_duplicate_fields_are_not_silently_hashable() {
        assert!(read_rules(&[10, 2, 0x40, 0]).is_err());
        assert!(read_rules(&[10, 4, 0x20, 1, 0x20, 1]).is_err());
        assert!(read_rules(&[10, 6, 0x18, 0x80, 0x80, 0x80, 0x80, 0x10]).is_err());
    }
}
