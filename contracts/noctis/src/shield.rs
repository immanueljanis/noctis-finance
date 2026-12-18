use cosmwasm_std::{Addr, DepsMut, Env, MessageInfo, Response, StdError, Uint128, Uint256};

use crate::contract::{ensure_not_paused, load_account, note_tree, tusdt_transfer, NOTE_DENOMS};
use crate::credit::usable_account;
use crate::did::query_did;
use crate::error::ContractError;
use crate::msg::{NoteMsg, SemaphoreProof};
use crate::state::{Config, ACCOUNTS, CONFIG, NOTE_NULLIFIERS};
use crate::zk::{text_to_uint256, verify_semaphore};

const MAX_NOTES_PER_TX: usize = 20;

/// An ME ID wallet puts tUSDT into Private Transfer as fixed notes (1, 10, 100 tUSDT).
pub fn deposit(
    deps: DepsMut,
    env: Env,
    depositor: Addr,
    amount: Uint128,
    notes: Vec<NoteMsg>,
) -> Result<Response, ContractError> {
    ensure_not_paused(deps.storage)?;
    let active = query_did(&deps.querier, depositor.as_str())?
        .map(|d| d.is_active())
        .unwrap_or(false);
    if !active {
        return Err(ContractError::NoActiveDid {
            address: depositor.to_string(),
        });
    }
    if notes_total(&notes)? != amount {
        return Err(ContractError::InvalidAmount);
    }
    let cfg = CONFIG.load(deps.storage)?;
    insert_notes(deps, &cfg, &notes, env.block.height)?;
    Ok(Response::new()
        .add_attribute("action", "shield_deposit")
        .add_attribute("depositor", depositor)
        .add_attribute("amount", amount)
        .add_attribute("notes", notes.len().to_string()))
}

/// A Noctis account spends one note into its own Noctis balance.
pub fn to_balance(
    mut deps: DepsMut,
    info: MessageInfo,
    denom: Uint128,
    proof: SemaphoreProof,
) -> Result<Response, ContractError> {
    let cfg = CONFIG.load(deps.storage)?;
    let mut acc = load_account(deps.storage, &info.sender)?;
    spend_note(deps.branch(), &cfg, denom, &proof, info.sender.as_str())?;
    acc.balance += denom;
    ACCOUNTS.save(deps.storage, &info.sender, &acc)?;
    Ok(Response::new()
        .add_attribute("action", "shield_to_balance")
        .add_attribute("denom", denom))
}

/// A Noctis account turns part of its balance into notes, the first step of a withdrawal.
/// Same gate as new credit: a blocked or overdue account keeps its balance for repayment.
pub fn balance_to_shield(
    deps: DepsMut,
    env: Env,
    info: MessageInfo,
    notes: Vec<NoteMsg>,
) -> Result<Response, ContractError> {
    let cfg = CONFIG.load(deps.storage)?;
    let mut acc = usable_account(deps.storage, &cfg, &info.sender, env.block.time.seconds())?;
    let total = notes_total(&notes)?;
    if acc.balance < total {
        return Err(ContractError::BalanceTooLow {
            need: total,
            have: acc.balance,
        });
    }
    acc.balance -= total;
    ACCOUNTS.save(deps.storage, &info.sender, &acc)?;
    insert_notes(deps, &cfg, &notes, env.block.height)?;
    Ok(Response::new()
        .add_attribute("action", "balance_to_shield")
        .add_attribute("notes", notes.len().to_string()))
}

/// Anyone (the relayer) pays one note out to an active ME ID wallet named in the proof message.
/// The Noctis account never signs this, so no tx links it to the receiver.
pub fn withdraw(
    mut deps: DepsMut,
    denom: Uint128,
    proof: SemaphoreProof,
    recipient: String,
) -> Result<Response, ContractError> {
    let cfg = CONFIG.load(deps.storage)?;
    let recipient = deps.api.addr_validate(&recipient)?;
    let active = query_did(&deps.querier, recipient.as_str())?
        .map(|d| d.is_active())
        .unwrap_or(false);
    if !active {
        return Err(ContractError::NoActiveDid {
            address: recipient.to_string(),
        });
    }
    spend_note(deps.branch(), &cfg, denom, &proof, recipient.as_str())?;
    Ok(Response::new()
        .add_message(tusdt_transfer(&cfg, &recipient, denom)?)
        .add_attribute("action", "shield_withdraw")
        .add_attribute("denom", denom))
}

/// Checks the note count (1 to `MAX_NOTES_PER_TX`) and each denomination before it sums the
/// notes, so a long list or an unknown denomination gets its own error and never an overflow.
fn notes_total(notes: &[NoteMsg]) -> Result<Uint128, ContractError> {
    if notes.is_empty() || notes.len() > MAX_NOTES_PER_TX {
        return Err(ContractError::InvalidAmount);
    }
    if notes.iter().any(|n| !NOTE_DENOMS.contains(&n.denom.u128())) {
        return Err(ContractError::WrongDenomination);
    }
    notes
        .iter()
        .try_fold(Uint128::zero(), |sum, n| sum.checked_add(n.denom))
        .map_err(|e| StdError::from(e).into())
}

/// Adds checked notes to their denomination trees, one ring root per tree for this block.
fn insert_notes(
    deps: DepsMut,
    cfg: &Config,
    notes: &[NoteMsg],
    height: u64,
) -> Result<(), ContractError> {
    for denom in NOTE_DENOMS.map(Uint128::new) {
        let leaves: Vec<Uint256> = notes
            .iter()
            .filter(|n| n.denom == denom)
            .map(|n| n.commitment)
            .collect();
        if !leaves.is_empty() {
            note_tree(cfg, denom)?
                .0
                .insert(deps.storage, &leaves, cfg.root_history, height)?;
        }
    }
    Ok(())
}

/// Checks a note proof bound to `bound_to` and marks the note nullifier as spent.
fn spend_note(
    deps: DepsMut,
    cfg: &Config,
    denom: Uint128,
    proof: &SemaphoreProof,
    bound_to: &str,
) -> Result<(), ContractError> {
    let (tree, scope) = note_tree(cfg, denom)?;
    if proof.scope != scope {
        return Err(ContractError::WrongScope);
    }
    if proof.message != text_to_uint256(bound_to) {
        return Err(ContractError::WrongMessage);
    }
    tree.check_root(
        deps.storage,
        proof.merkle_tree_root,
        cfg.root_history,
        cfg.min_note_set,
    )?;
    let key = proof.nullifier.to_be_bytes();
    if NOTE_NULLIFIERS.has(deps.storage, &key) {
        return Err(ContractError::NullifierUsed);
    }
    verify_semaphore(proof)?;
    NOTE_NULLIFIERS.save(deps.storage, &key, &())?;
    Ok(())
}
