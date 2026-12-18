use cosmwasm_std::{DepsMut, Env, MessageInfo, Response, Uint128, Uint256};

use crate::did::query_did;
use crate::error::ContractError;
use crate::msg::SemaphoreProof;
use crate::state::{
    Account, CONFIG, ACCOUNTS, NULLIFIERS, REGISTERED_ADDRS, REGISTERED_DIDS, STATS,
};
use crate::tree::MEMBERS;
use crate::zk::{text_to_uint256, verify_semaphore};

/// The ME ID wallet adds its Semaphore identity commitment to the member tree, once per DID
/// and once per address, so a DID change on one wallet cannot register it twice.
pub fn register(
    deps: DepsMut,
    env: Env,
    info: MessageInfo,
    commitment: Uint256,
) -> Result<Response, ContractError> {
    let cfg = CONFIG.load(deps.storage)?;
    let did = query_did(&deps.querier, info.sender.as_str())?
        .filter(|d| d.is_active())
        .ok_or_else(|| ContractError::NoActiveDid {
            address: info.sender.to_string(),
        })?;
    if did.kyc() < cfg.min_kyc_level {
        return Err(ContractError::KycTooLow {
            need: cfg.min_kyc_level,
            have: did.kyc(),
        });
    }
    if REGISTERED_DIDS.has(deps.storage, &did.did)
        || REGISTERED_ADDRS.has(deps.storage, &info.sender)
    {
        return Err(ContractError::AlreadyRegistered);
    }
    let root = MEMBERS.insert(deps.storage, &[commitment], cfg.root_history, env.block.height)?;
    REGISTERED_DIDS.save(deps.storage, &did.did, &())?;
    REGISTERED_ADDRS.save(deps.storage, &info.sender, &())?;
    Ok(Response::new()
        .add_attribute("action", "register")
        .add_attribute("root", root.to_string()))
}

/// Opens the anonymous account named in the proof message. Anyone may send it (the relayer does),
/// because the proof binds the account address and the nullifier allows one account per person.
pub fn open_account(
    deps: DepsMut,
    env: Env,
    account: String,
    proof: SemaphoreProof,
) -> Result<Response, ContractError> {
    let cfg = CONFIG.load(deps.storage)?;
    let account = deps.api.addr_validate(&account)?;
    if ACCOUNTS.has(deps.storage, &account) {
        return Err(ContractError::AccountExists);
    }
    if proof.scope != cfg.account_scope {
        return Err(ContractError::WrongScope);
    }
    if proof.message != text_to_uint256(account.as_str()) {
        return Err(ContractError::WrongMessage);
    }
    MEMBERS.check_root(
        deps.storage,
        proof.merkle_tree_root,
        cfg.root_history,
        cfg.min_member_set,
    )?;
    let key = proof.nullifier.to_be_bytes();
    if NULLIFIERS.has(deps.storage, &key) {
        return Err(ContractError::NullifierUsed);
    }
    if query_did(&deps.querier, account.as_str())?.is_some() {
        return Err(ContractError::AccountHasDid);
    }
    verify_semaphore(&proof)?;

    NULLIFIERS.save(deps.storage, &key, &account)?;
    ACCOUNTS.save(
        deps.storage,
        &account,
        &Account {
            nullifier: proof.nullifier,
            opened_at: env.block.time.seconds(),
            on_time: 0,
            defaults: 0,
            blocked: false,
            default_plans_open: 0,
            balance: Uint128::zero(),
            open_principal: Uint128::zero(),
            open_cash: Uint128::zero(),
            autodebit: false,
        },
    )?;
    STATS.update(deps.storage, |mut s| -> Result<_, ContractError> {
        s.accounts += 1;
        Ok(s)
    })?;
    Ok(Response::new()
        .add_attribute("action", "open_account")
        .add_attribute("account", account))
}
