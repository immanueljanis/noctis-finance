use cosmwasm_std::{
    from_json, to_json_vec, Binary, ContractResult, Empty, QuerierWrapper, QueryRequest, StdError,
    StdResult, SystemResult,
};
use serde::Deserialize;

/// The one DID query path that ME lets contracts call (me-hub app/keepers/wasm_me_query.go).
pub const DID_QUERY_PATH: &str = "/metaearth.did.Query/Did";
/// The did module error for an address without an ME ID.
const DID_NOT_FOUND: &str = "codespace: did, code: 111";
const DID_STATUS_ACTIVE: &str = "DID_STATUS_ACTIVE";

/// The part of `DidInfo` that Noctis reads. The chain answers in proto-JSON with enum names.
#[derive(Deserialize, Clone, Debug, PartialEq)]
pub struct DidInfo {
    #[serde(default)]
    pub did: String,
    #[serde(default)]
    pub status: String,
    #[serde(default, rename = "kycLevel")]
    pub kyc_level: String,
}

#[derive(Deserialize)]
struct DidResponse {
    info: DidInfo,
}

impl DidInfo {
    pub fn is_active(&self) -> bool {
        !self.did.is_empty() && self.status == DID_STATUS_ACTIVE
    }

    pub fn kyc(&self) -> u8 {
        match self.kyc_level.as_str() {
            "KYC_LEVEL_ONE" => 1,
            "KYC_LEVEL_TWO" => 2,
            "KYC_LEVEL_THREE" => 3,
            "KYC_LEVEL_FOUR" => 4,
            "KYC_LEVEL_FIVE" => 5,
            _ => 0,
        }
    }
}

/// The ME ID of `address`, or `None` if it has none. Other failures are errors.
pub fn query_did(querier: &QuerierWrapper, address: &str) -> StdResult<Option<DidInfo>> {
    let request: QueryRequest<Empty> = QueryRequest::Stargate {
        path: DID_QUERY_PATH.to_string(),
        data: Binary(proto_string_field(1, address)),
    };
    match querier.raw_query(&to_json_vec(&request)?) {
        SystemResult::Ok(ContractResult::Ok(bin)) => {
            let resp: DidResponse = from_json(&bin)?;
            Ok(Some(resp.info).filter(|i| !i.did.is_empty()))
        }
        SystemResult::Ok(ContractResult::Err(e)) if e.contains(DID_NOT_FOUND) => Ok(None),
        SystemResult::Ok(ContractResult::Err(e)) => Err(StdError::generic_err(format!(
            "ME ID query failed: {e}"
        ))),
        SystemResult::Err(e) => Err(StdError::generic_err(format!(
            "ME ID query failed: {e:?}"
        ))),
    }
}

/// Protobuf field `field` of wire type 2 (length-delimited) holding `s`.
pub fn proto_string_field(field: u32, s: &str) -> Vec<u8> {
    let mut out = Vec::with_capacity(s.len() + 4);
    varint(u64::from(field) << 3 | 2, &mut out);
    varint(s.len() as u64, &mut out);
    out.extend_from_slice(s.as_bytes());
    out
}

fn varint(mut v: u64, out: &mut Vec<u8>) {
    while v >= 0x80 {
        out.push((v as u8) | 0x80);
        v >>= 7;
    }
    out.push(v as u8);
}
