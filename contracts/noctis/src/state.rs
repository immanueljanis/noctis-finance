use cosmwasm_schema::cw_serde;
use cosmwasm_std::{Addr, Uint128, Uint256};
use cw_storage_plus::{Item, Map};

#[cw_serde]
pub struct TenorFee {
    pub tenor: u8,
    pub bps_per_month: u16,
}

#[cw_serde]
pub struct NoteScope {
    pub denom: Uint128,
    pub scope: Uint256,
}

/// All parameters, fixed at instantiate. Nothing changes them later.
#[cw_serde]
pub struct Config {
    pub admin: Addr,
    pub treasury: Addr,
    pub tusdt: Addr,
    pub min_kyc_level: u8,
    pub month_seconds: u64,
    pub grace_seconds: u64,
    pub limits: Vec<Uint128>,
    pub cash_limit_bps: u16,
    pub paylater_fees: Vec<TenorFee>,
    pub cash_fee_bps_per_month: u16,
    pub merchant_fee_bps: u16,
    pub lender_share_bps: u16,
    pub account_scope: Uint256,
    pub note_scopes: Vec<NoteScope>,
    pub root_history: u32,
    pub min_installment: Uint128,
    pub min_member_set: u32,
    pub min_note_set: u32,
}

/// An anonymous Noctis account. It holds the debt; nothing here names the ME ID.
#[cw_serde]
pub struct Account {
    pub nullifier: Uint256,
    pub opened_at: u64,
    pub on_time: u32,
    pub defaults: u32,
    pub blocked: bool,
    pub default_plans_open: u32,
    pub balance: Uint128,
    pub open_principal: Uint128,
    pub open_cash: Uint128,
    pub autodebit: bool,
}

#[cw_serde]
pub enum PlanKind {
    Paylater,
    Cash,
}

#[cw_serde]
pub enum PlanStatus {
    Open,
    Paid,
    Default,
}

#[cw_serde]
pub struct Installment {
    pub due: u64,
    pub amount: Uint128,
    pub principal_part: Uint128,
    pub fee_part: Uint128,
    pub paid_at: Option<u64>,
    pub on_time: Option<bool>,
}

#[cw_serde]
pub struct Plan {
    pub id: u64,
    pub account: Addr,
    pub kind: PlanKind,
    pub merchant: Option<Addr>,
    pub order_id: Option<String>,
    pub principal: Uint128,
    pub fee: Uint128,
    pub tenor: u8,
    pub start: u64,
    pub installments: Vec<Installment>,
    pub status: PlanStatus,
}

impl Plan {
    /// Index of the first unpaid installment, if any.
    pub fn next_unpaid(&self) -> Option<usize> {
        self.installments.iter().position(|i| i.paid_at.is_none())
    }

    /// Principal of all unpaid installments.
    pub fn unpaid_principal(&self) -> Uint128 {
        self.installments
            .iter()
            .filter(|i| i.paid_at.is_none())
            .map(|i| i.principal_part)
            .sum()
    }

    /// True if an unpaid installment is past its due time plus the grace period.
    pub fn is_overdue(&self, now: u64, grace: u64) -> bool {
        self.installments
            .iter()
            .any(|i| i.paid_at.is_none() && now > i.due + grace)
    }
}

/// The lender pool. Value = `cash + outstanding`.
#[cw_serde]
#[derive(Default)]
pub struct Pool {
    pub cash: Uint128,
    pub outstanding: Uint128,
    pub total_shares: Uint128,
    pub written_off: Uint128,
    pub recovered: Uint128,
    pub fees_to_lenders: Uint128,
    pub protocol_fees: Uint128,
}

impl Pool {
    pub fn value(&self) -> Uint128 {
        self.cash + self.outstanding
    }
}

#[cw_serde]
#[derive(Default)]
pub struct Stats {
    pub accounts: u64,
    pub plans: u64,
    pub defaults: u64,
}

pub const CONFIG: Item<Config> = Item::new("config");
pub const PAUSED: Item<bool> = Item::new("paused");
pub const POOL: Item<Pool> = Item::new("pool");
pub const STATS: Item<Stats> = Item::new("stats");
pub const NEXT_PLAN_ID: Item<u64> = Item::new("next_plan");

pub const REGISTERED_DIDS: Map<&str, ()> = Map::new("dids");
pub const REGISTERED_ADDRS: Map<&Addr, ()> = Map::new("reg_addrs");
pub const ACCOUNTS: Map<&Addr, Account> = Map::new("accounts");
pub const NULLIFIERS: Map<&[u8], Addr> = Map::new("nullifiers");
pub const NOTE_NULLIFIERS: Map<&[u8], ()> = Map::new("note_nullifiers");
pub const PLANS: Map<u64, Plan> = Map::new("plans");
/// Every plan an account ever had. Only the paged `Plans` query reads it.
pub const ACCOUNT_PLANS: Map<(&Addr, u64), ()> = Map::new("account_plans");
/// The account's plans that are not Paid (Open or Default), at most `MAX_UNPAID_PLANS`.
/// Every execute path scans this index, so its cost stays bounded.
pub const ACCOUNT_UNPAID: Map<(&Addr, u64), ()> = Map::new("account_unpaid");
/// Every plan that is not Paid (Open or Default), for the keeper.
pub const OPEN_PLANS: Map<u64, ()> = Map::new("open_plans");
pub const ORDERS: Map<(&Addr, &str), u64> = Map::new("orders");
pub const SHARES: Map<&Addr, Uint128> = Map::new("shares");
pub const MERCHANTS: Map<&Addr, String> = Map::new("merchants");
