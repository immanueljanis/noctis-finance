use std::collections::HashMap;
use std::marker::PhantomData;
use std::str::FromStr;

use cosmwasm_std::testing::{mock_env, mock_info, MockApi, MockQuerier, MockStorage};
use cosmwasm_std::{
    from_json, to_json_binary, Addr, ContractResult, CosmosMsg, Empty, Env, Order, OwnedDeps,
    Querier, QuerierResult, QueryRequest, Response, StdResult, SystemError, SystemResult,
    Timestamp, Uint128, Uint256, WasmMsg,
};
use cw20::{Cw20ExecuteMsg, Cw20ReceiveMsg};
use serde_json::{json, Value};

use crate::contract::{execute, instantiate, query};
use crate::did::DID_QUERY_PATH;
use crate::error::ContractError;
use crate::msg::{
    AccountResponse, ExecuteMsg, InstantiateMsg, NoteMsg, NoteScopeMsg, PoolResponse,
    PositionResponse, QueryMsg, ReceiveMsg, SemaphoreProof, TreeResponse,
};
use crate::state::{Plan, PlanStatus, TenorFee, ACCOUNT_UNPAID};
use crate::zk::text_to_uint256;

const T: u128 = 1_000_000;
const T0: u64 = 1_000_000;
const MONTH: u64 = 120;
const GRACE: u64 = 120;

/// MockQuerier plus ME's DID Stargate query, answered from a table like the chain does.
struct MeQuerier {
    base: MockQuerier,
    dids: HashMap<String, (String, u8)>,
}

impl Querier for MeQuerier {
    fn raw_query(&self, bin: &[u8]) -> QuerierResult {
        let req: QueryRequest<Empty> = match from_json(bin) {
            Ok(r) => r,
            Err(e) => {
                return SystemResult::Err(SystemError::InvalidRequest {
                    error: e.to_string(),
                    request: bin.into(),
                })
            }
        };
        if let QueryRequest::Stargate { path, data } = &req {
            if path == DID_QUERY_PATH {
                let address = String::from_utf8(data.0[2..].to_vec()).unwrap();
                return match self.dids.get(&address) {
                    Some((did, level)) => {
                        let kyc = ["KYC_LEVEL_NONE", "KYC_LEVEL_ONE", "KYC_LEVEL_TWO", "KYC_LEVEL_THREE", "KYC_LEVEL_FOUR", "KYC_LEVEL_FIVE"][*level as usize];
                        let body = json!({"info": {"did": did, "address": address, "pubkey": "", "status": "DID_STATUS_ACTIVE", "regionId": "IDN", "kycLevel": kyc, "sub_account": ""}});
                        SystemResult::Ok(ContractResult::Ok(to_json_binary(&body).unwrap()))
                    }
                    None => SystemResult::Ok(ContractResult::Err(
                        "rpc error: codespace: did, code: 111".to_string(),
                    )),
                };
            }
        }
        self.base.raw_query(bin)
    }
}

type Deps = OwnedDeps<MockStorage, MockApi, MeQuerier>;

fn fx() -> Value {
    serde_json::from_str(include_str!("../tests/fixtures/semaphore.json")).unwrap()
}

fn u256(v: &Value) -> Uint256 {
    Uint256::from_str(v.as_str().unwrap()).unwrap()
}

/// Notes A and B in the 10 tUSDT tree, with proofs against that 2-leaf root (make-notes2.mjs).
fn fx2() -> Value {
    serde_json::from_str(include_str!("../tests/fixtures/notes2.json")).unwrap()
}

fn proof(name: &str) -> SemaphoreProof {
    proof_of(&fx()[name])
}

fn proof2(name: &str) -> SemaphoreProof {
    proof_of(&fx2()[name])
}

fn proof_of(p: &Value) -> SemaphoreProof {
    let points: Vec<Uint256> = p["points"].as_array().unwrap().iter().map(u256).collect();
    SemaphoreProof {
        merkle_tree_depth: p["merkle_tree_depth"].as_u64().unwrap() as u8,
        merkle_tree_root: u256(&p["merkle_tree_root"]),
        nullifier: u256(&p["nullifier"]),
        message: u256(&p["message"]),
        scope: u256(&p["scope"]),
        points: points.try_into().unwrap(),
    }
}

fn deps_with(extra_dids: &[(&str, &str, u8)]) -> Deps {
    deps_init(extra_dids, init_msg())
}

fn deps_init(extra_dids: &[(&str, &str, u8)], msg: InstantiateMsg) -> Deps {
    let mut dids: HashMap<String, (String, u8)> = [
        ("alice", "100", 2),
        ("bob", "101", 2),
        ("carol", "102", 2),
        ("melder", "103", 2),
        ("low", "104", 1),
    ]
    .iter()
    .map(|(a, d, l)| (a.to_string(), (d.to_string(), *l)))
    .collect();
    for (a, d, l) in extra_dids {
        dids.insert(a.to_string(), (d.to_string(), *l));
    }
    let mut deps = OwnedDeps {
        storage: MockStorage::default(),
        api: MockApi::default(),
        querier: MeQuerier {
            base: MockQuerier::new(&[]),
            dids,
        },
        custom_query_type: PhantomData,
    };
    instantiate(deps.as_mut(), at(T0), mock_info("deployer", &[]), msg).unwrap();
    deps
}

fn init_msg() -> InstantiateMsg {
    let f = fx();
    InstantiateMsg {
        admin: "admin".into(),
        treasury: "treasury".into(),
        tusdt: "tusdt".into(),
        min_kyc_level: 2,
        month_seconds: MONTH,
        grace_seconds: GRACE,
        limits: vec![Uint128::new(25 * T), Uint128::new(50 * T), Uint128::new(100 * T)],
        cash_limit_bps: 5000,
        paylater_fees: [(1, 0), (3, 0), (6, 260), (12, 260)]
            .iter()
            .map(|(tenor, bps)| TenorFee {
                tenor: *tenor,
                bps_per_month: *bps,
            })
            .collect(),
        cash_fee_bps_per_month: 260,
        merchant_fee_bps: 300,
        lender_share_bps: 8000,
        account_scope: u256(&f["account_scope"]),
        note_scopes: vec![
            NoteScopeMsg {
                denom: Uint128::new(T),
                scope: text_to_uint256("noctis-note-1"),
            },
            NoteScopeMsg {
                denom: Uint128::new(10 * T),
                scope: u256(&f["note_scope_10"]),
            },
            NoteScopeMsg {
                denom: Uint128::new(100 * T),
                scope: text_to_uint256("noctis-note-100"),
            },
        ],
        root_history: 30,
        min_installment: Uint128::new(T),
        min_member_set: 2,
        min_note_set: 1,
    }
}

/// One block per second: calls at the same time share a block height.
fn at(seconds: u64) -> Env {
    let mut env = mock_env();
    env.block.time = Timestamp::from_seconds(seconds);
    env.block.height = seconds;
    env
}

fn exec(deps: &mut Deps, sender: &str, t: u64, msg: ExecuteMsg) -> Result<Response, ContractError> {
    execute(deps.as_mut(), at(t), mock_info(sender, &[]), msg)
}

fn send_tusdt(deps: &mut Deps, from: &str, t: u64, amount: u128, msg: ReceiveMsg) -> Result<Response, ContractError> {
    let wrapper = Cw20ReceiveMsg {
        sender: from.into(),
        amount: Uint128::new(amount),
        msg: to_json_binary(&msg).unwrap(),
    };
    exec(deps, "tusdt", t, ExecuteMsg::Receive(wrapper))
}

fn q<R: serde::de::DeserializeOwned>(deps: &Deps, msg: QueryMsg) -> R {
    from_json(query(deps.as_ref(), at(T0), msg).unwrap()).unwrap()
}

fn transfers(res: &Response) -> Vec<(String, u128)> {
    res.messages
        .iter()
        .map(|m| match &m.msg {
            CosmosMsg::Wasm(WasmMsg::Execute { contract_addr, msg, .. }) => {
                assert_eq!(contract_addr, "tusdt");
                match from_json(msg).unwrap() {
                    Cw20ExecuteMsg::Transfer { recipient, amount } => (recipient, amount.u128()),
                    other => panic!("unexpected cw20 msg {other:?}"),
                }
            }
            other => panic!("unexpected msg {other:?}"),
        })
        .collect()
}

fn account(deps: &Deps, who: &str) -> AccountResponse {
    q::<Option<AccountResponse>>(deps, QueryMsg::Account { address: who.into() }).unwrap()
}

fn pool(deps: &Deps) -> PoolResponse {
    q(deps, QueryMsg::Pool {})
}

fn register_members(deps: &mut Deps) {
    let commitments = fx()["member_commitments"].clone();
    for (who, c) in ["alice", "bob", "carol"].iter().zip(commitments.as_array().unwrap()) {
        exec(deps, who, T0, ExecuteMsg::Register { commitment: u256(c) }).unwrap();
    }
}

fn open(deps: &mut Deps, account: &str, proof_name: &str) -> Result<Response, ContractError> {
    exec(
        deps,
        "relayer",
        T0,
        ExecuteMsg::OpenAccount {
            account: account.into(),
            proof: proof(proof_name),
        },
    )
}

/// Members registered, anon1 open, merchant "shop" allowed, a lender with 500 tUSDT in the pool.
fn world() -> Deps {
    world_with(init_msg())
}

fn world_with(msg: InstantiateMsg) -> Deps {
    let mut deps = deps_init(&[], msg);
    register_members(&mut deps);
    open(&mut deps, "anon1", "open_anon1_by_member0").unwrap();
    exec(&mut deps, "admin", T0, ExecuteMsg::AddMerchant { address: "shop".into(), name: "Demo store".into() }).unwrap();
    send_tusdt(&mut deps, "lender", T0, 500 * T, ReceiveMsg::PoolDeposit {}).unwrap();
    deps
}

fn checkout(deps: &mut Deps, t: u64, order: &str, price: u128, tenor: u8) -> Result<Response, ContractError> {
    exec(
        deps,
        "anon1",
        t,
        ExecuteMsg::Checkout {
            merchant: "shop".into(),
            order_id: order.into(),
            price: Uint128::new(price),
            tenor,
        },
    )
}

fn plan(deps: &Deps, id: u64) -> Plan {
    q(deps, QueryMsg::Plan { id })
}

fn pay(deps: &mut Deps, t: u64, plan_id: u64) -> Result<Response, ContractError> {
    exec(deps, "anon1", t, ExecuteMsg::PayInstallment { plan_id })
}

#[test]
fn register_checks_did_kyc_and_uniqueness() {
    let mut deps = deps_with(&[]);
    let c = u256(&fx()["member_commitments"][0]);
    assert_eq!(
        exec(&mut deps, "nodid", T0, ExecuteMsg::Register { commitment: c }).unwrap_err(),
        ContractError::NoActiveDid { address: "nodid".into() }
    );
    assert_eq!(
        exec(&mut deps, "low", T0, ExecuteMsg::Register { commitment: c }).unwrap_err(),
        ContractError::KycTooLow { need: 2, have: 1 }
    );
    exec(&mut deps, "alice", T0, ExecuteMsg::Register { commitment: c }).unwrap();
    let c2 = u256(&fx()["member_commitments"][1]);
    assert_eq!(
        exec(&mut deps, "alice", T0, ExecuteMsg::Register { commitment: c2 }).unwrap_err(),
        ContractError::AlreadyRegistered
    );
    assert_eq!(
        exec(&mut deps, "bob", T0, ExecuteMsg::Register { commitment: c }).unwrap_err(),
        ContractError::CommitmentUsed
    );
    assert_eq!(
        exec(&mut deps, "bob", T0, ExecuteMsg::Register { commitment: Uint256::zero() }).unwrap_err(),
        ContractError::NotAFieldElement
    );
    assert!(q::<bool>(&deps, QueryMsg::IsRegistered { address: "alice".into() }));
}

#[test]
fn member_root_matches_semaphore_group() {
    let mut deps = deps_with(&[]);
    register_members(&mut deps);
    let tree: TreeResponse = q(&deps, QueryMsg::MemberTree {});
    assert_eq!(tree.root, u256(&fx()["member_root"]));
    assert_eq!(tree.size, 3);
    let leaves: Vec<Uint256> = q(&deps, QueryMsg::Members { start_after: None, limit: None });
    assert_eq!(leaves.len(), 3);
}

#[test]
fn open_account_needs_a_valid_proof_for_that_address() {
    let mut deps = deps_with(&[]);
    assert_eq!(open(&mut deps, "anon1", "open_anon1_by_member0").unwrap_err(), ContractError::UnknownRoot);
    register_members(&mut deps);

    assert_eq!(open(&mut deps, "anon2", "open_anon1_by_member0").unwrap_err(), ContractError::WrongMessage);
    let mut wrong_scope = proof("open_anon2_by_member1");
    wrong_scope.scope = text_to_uint256("other-app");
    assert_eq!(
        exec(&mut deps, "relayer", T0, ExecuteMsg::OpenAccount { account: "anon2".into(), proof: wrong_scope }).unwrap_err(),
        ContractError::WrongScope
    );
    let mut tampered = proof("open_anon2_by_member1");
    tampered.points[6] = proof("open_anon1_by_member0").points[6];
    assert_eq!(
        exec(&mut deps, "relayer", T0, ExecuteMsg::OpenAccount { account: "anon2".into(), proof: tampered }).unwrap_err(),
        ContractError::InvalidProof
    );
    let mut wrong_depth = proof("open_anon2_by_member1");
    wrong_depth.merkle_tree_depth = 10;
    assert_eq!(
        exec(&mut deps, "relayer", T0, ExecuteMsg::OpenAccount { account: "anon2".into(), proof: wrong_depth }).unwrap_err(),
        ContractError::WrongDepth
    );

    open(&mut deps, "anon1", "open_anon1_by_member0").unwrap();
    assert_eq!(open(&mut deps, "anon1", "open_anon1_by_member0").unwrap_err(), ContractError::AccountExists);
    assert_eq!(open(&mut deps, "anon3", "open_anon3_by_member0").unwrap_err(), ContractError::NullifierUsed);
    open(&mut deps, "anon2", "open_anon2_by_member1").unwrap();

    let acc = account(&deps, "anon1");
    assert_eq!(acc.tier, 0);
    assert_eq!(acc.limit.u128(), 25 * T);
}

#[test]
fn an_me_id_wallet_cannot_be_a_noctis_account() {
    let mut deps = deps_with(&[("anon2", "999", 2)]);
    register_members(&mut deps);
    assert_eq!(open(&mut deps, "anon2", "open_anon2_by_member1").unwrap_err(), ContractError::AccountHasDid);
}

#[test]
fn checkout_pays_merchant_and_books_the_plan() {
    let mut deps = world();
    let res = checkout(&mut deps, T0, "order-1", 20 * T, 6).unwrap();
    assert_eq!(transfers(&res), vec![("shop".to_string(), 19_400_000), ("treasury".to_string(), 120_000)]);

    let p = plan(&deps, 1);
    assert_eq!(p.fee.u128(), 3_120_000);
    assert_eq!(p.installments.len(), 6);
    assert_eq!(p.installments[0].due, T0 + MONTH);
    assert_eq!(p.installments[5].amount.u128(), 3_853_335);

    let pl = pool(&deps);
    assert_eq!(pl.cash.u128(), 500 * T - 19_520_000);
    assert_eq!(pl.outstanding.u128(), 20 * T);
    assert_eq!(pl.value.u128(), 500 * T + 480_000);
    assert_eq!(account(&deps, "anon1").free_limit.u128(), 5 * T);

    let order: Option<Plan> = q(&deps, QueryMsg::Order { merchant: "shop".into(), order_id: "order-1".into() });
    assert_eq!(order.unwrap().id, 1);

    assert_eq!(checkout(&mut deps, T0, "order-1", T, 1).unwrap_err(), ContractError::DuplicateOrder);
    assert_eq!(
        checkout(&mut deps, T0, "order-2", 6 * T, 1).unwrap_err(),
        ContractError::LimitExceeded { free: Uint128::new(5 * T) }
    );
    assert_eq!(checkout(&mut deps, T0, "order-3", T, 2).unwrap_err(), ContractError::InvalidTenor);
    assert_eq!(
        exec(&mut deps, "anon1", T0, ExecuteMsg::Checkout { merchant: "fake".into(), order_id: "x".into(), price: Uint128::new(T), tenor: 1 }).unwrap_err(),
        ContractError::MerchantNotAllowed
    );
    assert_eq!(
        exec(&mut deps, "stranger", T0, ExecuteMsg::Checkout { merchant: "shop".into(), order_id: "y".into(), price: Uint128::new(T), tenor: 1 }).unwrap_err(),
        ContractError::NoAccount
    );
    exec(&mut deps, "admin", T0, ExecuteMsg::SetPaused { paused: true }).unwrap();
    assert_eq!(checkout(&mut deps, T0, "order-4", T, 1).unwrap_err(), ContractError::Paused);
}

#[test]
fn on_time_payments_raise_the_tier_and_pay_lenders() {
    let mut deps = world();
    checkout(&mut deps, T0, "order-1", 20 * T, 6).unwrap();
    send_tusdt(&mut deps, "anon1", T0, 30 * T, ReceiveMsg::TopUp {}).unwrap();
    for k in 1..=6u64 {
        let res = pay(&mut deps, T0 + k * MONTH, 1).unwrap();
        assert_eq!(transfers(&res), vec![("treasury".to_string(), 104_000)]);
        if k == 3 {
            assert_eq!(account(&deps, "anon1").tier, 1);
        }
    }
    assert_eq!(plan(&deps, 1).status, PlanStatus::Paid);
    let acc = account(&deps, "anon1");
    assert_eq!(acc.account.on_time, 6);
    assert_eq!(acc.tier, 2);
    assert_eq!(acc.limit.u128(), 100 * T);
    assert_eq!(acc.account.balance.u128(), 30 * T - 23_120_000);
    assert_eq!(acc.account.open_principal.u128(), 0);

    let pl = pool(&deps);
    assert_eq!(pl.outstanding.u128(), 0);
    assert_eq!(pl.value.u128(), 502_976_000);
    assert_eq!(pl.fees_to_lenders.u128(), 2_976_000);
    assert_eq!(pl.protocol_fees.u128(), 744_000);
    let pos: PositionResponse = q(&deps, QueryMsg::Position { address: "lender".into() });
    assert_eq!(pos.value.u128(), 502_976_000);
    assert_eq!(pay(&mut deps, T0 + 7 * MONTH, 1).unwrap_err(), ContractError::NothingDue);
}

#[test]
fn a_payment_inside_the_grace_period_counts_as_on_time() {
    let mut deps = world();
    checkout(&mut deps, T0, "order-1", 15 * T, 3).unwrap();
    send_tusdt(&mut deps, "anon1", T0, 15 * T, ReceiveMsg::TopUp {}).unwrap();
    pay(&mut deps, T0 + MONTH + GRACE, 1).unwrap();
    let acc = account(&deps, "anon1");
    assert_eq!(acc.account.on_time, 1);
    assert!(!acc.account.blocked);
}

#[test]
fn default_blocks_and_full_repayment_unblocks_at_tier_zero() {
    let mut deps = world();
    checkout(&mut deps, T0, "order-1", 20 * T, 6).unwrap();
    let due1 = T0 + MONTH;
    assert_eq!(
        exec(&mut deps, "keeper", due1 + GRACE, ExecuteMsg::MarkDefault { account: "anon1".into() }).unwrap_err(),
        ContractError::NotOverdue
    );
    exec(&mut deps, "keeper", due1 + GRACE + 1, ExecuteMsg::MarkDefault { account: "anon1".into() }).unwrap();

    let acc = account(&deps, "anon1");
    assert!(acc.account.blocked);
    assert_eq!(acc.account.defaults, 1);
    let pl = pool(&deps);
    assert_eq!(pl.outstanding.u128(), 0);
    assert_eq!(pl.written_off.u128(), 20 * T);
    assert_eq!(plan(&deps, 1).status, PlanStatus::Default);
    assert_eq!(checkout(&mut deps, due1 + GRACE + 1, "order-2", T, 1).unwrap_err(), ContractError::AccountBlocked);
    assert_eq!(
        exec(&mut deps, "keeper", due1 + GRACE + 2, ExecuteMsg::MarkDefault { account: "anon1".into() }).unwrap_err(),
        ContractError::NotOverdue
    );

    send_tusdt(&mut deps, "anon1", due1 + GRACE + 5, 30 * T, ReceiveMsg::TopUp {}).unwrap();
    for _ in 0..6 {
        pay(&mut deps, due1 + GRACE + 10, 1).unwrap();
    }
    let acc = account(&deps, "anon1");
    assert!(!acc.account.blocked);
    assert_eq!(acc.account.on_time, 0);
    assert_eq!(acc.tier, 0);
    assert_eq!(acc.account.defaults, 1);
    assert_eq!(plan(&deps, 1).status, PlanStatus::Paid);
    let pl = pool(&deps);
    assert_eq!(pl.recovered.u128(), 20 * T);
    assert_eq!(pl.value.u128(), 502_976_000);
    checkout(&mut deps, due1 + GRACE + 20, "order-3", T, 1).unwrap();
}

#[test]
fn a_payment_after_the_grace_period_records_the_default_first() {
    let mut deps = world();
    checkout(&mut deps, T0, "order-1", 15 * T, 3).unwrap();
    send_tusdt(&mut deps, "anon1", T0, 5 * T, ReceiveMsg::TopUp {}).unwrap();
    pay(&mut deps, T0 + MONTH + GRACE + 1, 1).unwrap();
    let acc = account(&deps, "anon1");
    assert!(acc.account.blocked);
    assert_eq!(acc.account.defaults, 1);
    assert_eq!(acc.account.on_time, 0);
    assert_eq!(plan(&deps, 1).installments[0].on_time, Some(false));
    assert_eq!(pool(&deps).written_off.u128(), 15 * T);
}

#[test]
fn borrow_needs_tier_one_and_keeps_to_the_cash_limit() {
    let mut deps = world();
    assert_eq!(
        exec(&mut deps, "anon1", T0, ExecuteMsg::Borrow { amount: Uint128::new(5 * T), tenor: 1 }).unwrap_err(),
        ContractError::TierTooLow
    );
    checkout(&mut deps, T0, "order-1", 15 * T, 3).unwrap();
    send_tusdt(&mut deps, "anon1", T0, 15 * T, ReceiveMsg::TopUp {}).unwrap();
    for k in 1..=3u64 {
        pay(&mut deps, T0 + k * MONTH, 1).unwrap();
    }
    let t = T0 + 3 * MONTH + 1;
    assert_eq!(account(&deps, "anon1").tier, 1);
    assert_eq!(
        exec(&mut deps, "anon1", t, ExecuteMsg::Borrow { amount: Uint128::new(30 * T), tenor: 3 }).unwrap_err(),
        ContractError::CashLimitExceeded { free: Uint128::new(25 * T) }
    );
    exec(&mut deps, "anon1", t, ExecuteMsg::Borrow { amount: Uint128::new(20 * T), tenor: 3 }).unwrap();
    let acc = account(&deps, "anon1");
    assert_eq!(acc.account.balance.u128(), 20 * T);
    assert_eq!(acc.account.open_cash.u128(), 20 * T);
    assert_eq!(acc.free_cash_limit.u128(), 5 * T);
    let p = plan(&deps, 2);
    assert_eq!(p.fee.u128(), 1_560_000);
    assert_eq!(p.installments.iter().map(|i| i.amount.u128()).collect::<Vec<_>>(), vec![7_186_666, 7_186_666, 7_186_668]);
}

#[test]
fn autodebit_pays_only_when_on_and_due() {
    let mut deps = world();
    checkout(&mut deps, T0, "order-1", 10 * T, 1).unwrap();
    send_tusdt(&mut deps, "anon1", T0, 10 * T, ReceiveMsg::TopUp {}).unwrap();
    let run = |deps: &mut Deps, t| exec(deps, "keeper", t, ExecuteMsg::Autodebit { account: "anon1".into(), plan_id: 1 });
    assert_eq!(run(&mut deps, T0 + MONTH).unwrap_err(), ContractError::AutodebitOff);
    exec(&mut deps, "anon1", T0, ExecuteMsg::SetAutodebit { on: true }).unwrap();
    assert_eq!(run(&mut deps, T0 + MONTH - 1).unwrap_err(), ContractError::NothingDue);
    run(&mut deps, T0 + MONTH).unwrap();
    assert_eq!(plan(&deps, 1).status, PlanStatus::Paid);
    assert_eq!(account(&deps, "anon1").account.on_time, 1);
}

#[test]
fn pool_withdraw_is_limited_by_shares_and_free_cash() {
    let mut deps = world();
    assert_eq!(
        exec(&mut deps, "lender", T0, ExecuteMsg::PoolWithdraw { shares: Uint128::new(501 * T) }).unwrap_err(),
        ContractError::NotEnoughShares
    );
    checkout(&mut deps, T0, "order-1", 20 * T, 6).unwrap();
    assert_eq!(
        exec(&mut deps, "lender", T0, ExecuteMsg::PoolWithdraw { shares: Uint128::new(500 * T) }).unwrap_err(),
        ContractError::PoolCashTooLow { free: Uint128::new(480_480_000) }
    );
    let res = exec(&mut deps, "lender", T0, ExecuteMsg::PoolWithdraw { shares: Uint128::new(100 * T) }).unwrap();
    assert_eq!(transfers(&res), vec![("lender".to_string(), 100_096_000)]);
    exec(&mut deps, "admin", T0, ExecuteMsg::SetPaused { paused: true }).unwrap();
    exec(&mut deps, "lender", T0, ExecuteMsg::PoolWithdraw { shares: Uint128::new(T) }).unwrap();
    assert_eq!(send_tusdt(&mut deps, "lender", T0, T, ReceiveMsg::PoolDeposit {}).unwrap_err(), ContractError::Paused);
}

#[test]
fn shield_note_moves_into_a_noctis_balance_once() {
    let mut deps = world();
    let note = || vec![NoteMsg { denom: Uint128::new(10 * T), commitment: u256(&fx()["note_commitment_10"]) }];
    assert_eq!(
        send_tusdt(&mut deps, "nodid", T0, 10 * T, ReceiveMsg::ShieldDeposit { notes: note() }).unwrap_err(),
        ContractError::NoActiveDid { address: "nodid".into() }
    );
    assert_eq!(
        send_tusdt(&mut deps, "alice", T0, 11 * T, ReceiveMsg::ShieldDeposit { notes: note() }).unwrap_err(),
        ContractError::InvalidAmount
    );
    assert_eq!(
        send_tusdt(&mut deps, "alice", T0, 5 * T, ReceiveMsg::ShieldDeposit { notes: vec![NoteMsg { denom: Uint128::new(5 * T), commitment: Uint256::one() }] }).unwrap_err(),
        ContractError::WrongDenomination
    );
    send_tusdt(&mut deps, "alice", T0, 10 * T, ReceiveMsg::ShieldDeposit { notes: note() }).unwrap();
    let tree: TreeResponse = q(&deps, QueryMsg::NoteTree { denom: Uint128::new(10 * T) });
    assert_eq!(tree.root, u256(&fx()["note_root_10"]));

    let spend = || ExecuteMsg::ShieldToBalance { denom: Uint128::new(10 * T), proof: proof("spend_note_to_anon1") };
    assert_eq!(exec(&mut deps, "anon2", T0, spend()).unwrap_err(), ContractError::NoAccount);
    exec(&mut deps, "anon1", T0, spend()).unwrap();
    assert_eq!(account(&deps, "anon1").account.balance.u128(), 10 * T);
    assert_eq!(exec(&mut deps, "anon1", T0, spend()).unwrap_err(), ContractError::NullifierUsed);
}

#[test]
fn shield_withdraw_pays_an_me_id_wallet_and_spends_the_note() {
    let mut deps = world();
    let commitment = u256(&fx()["note_commitment_10"]);
    send_tusdt(&mut deps, "alice", T0, 10 * T, ReceiveMsg::ShieldDeposit { notes: vec![NoteMsg { denom: Uint128::new(10 * T), commitment }] }).unwrap();
    let withdraw = |to: &str| ExecuteMsg::ShieldWithdraw { denom: Uint128::new(10 * T), proof: proof("spend_note_to_withdraw"), recipient: to.into() };
    assert_eq!(
        exec(&mut deps, "relayer", T0, withdraw("nodid")).unwrap_err(),
        ContractError::NoActiveDid { address: "nodid".into() }
    );
    assert_eq!(exec(&mut deps, "relayer", T0, withdraw("bob")).unwrap_err(), ContractError::WrongMessage);
    let res = exec(&mut deps, "relayer", T0, withdraw("melder")).unwrap();
    assert_eq!(transfers(&res), vec![("melder".to_string(), 10 * T)]);
    assert_eq!(
        exec(&mut deps, "anon1", T0, ExecuteMsg::ShieldToBalance { denom: Uint128::new(10 * T), proof: proof("spend_note_to_anon1") }).unwrap_err(),
        ContractError::NullifierUsed
    );
}

#[test]
fn balance_to_shield_needs_enough_balance_and_no_block() {
    let mut deps = world();
    let notes = vec![NoteMsg { denom: Uint128::new(10 * T), commitment: Uint256::from(7u8) }];
    assert_eq!(
        exec(&mut deps, "anon1", T0, ExecuteMsg::BalanceToShield { notes: notes.clone() }).unwrap_err(),
        ContractError::BalanceTooLow { need: Uint128::new(10 * T), have: Uint128::zero() }
    );
    send_tusdt(&mut deps, "anon1", T0, 12 * T, ReceiveMsg::TopUp {}).unwrap();
    exec(&mut deps, "anon1", T0, ExecuteMsg::BalanceToShield { notes }).unwrap();
    assert_eq!(account(&deps, "anon1").account.balance.u128(), 2 * T);
}

#[test]
fn only_the_admin_manages_merchants_and_pause() {
    let mut deps = world();
    assert_eq!(
        exec(&mut deps, "eve", T0, ExecuteMsg::AddMerchant { address: "evil".into(), name: "x".into() }).unwrap_err(),
        ContractError::Unauthorized
    );
    assert_eq!(exec(&mut deps, "eve", T0, ExecuteMsg::SetPaused { paused: true }).unwrap_err(), ContractError::Unauthorized);
    exec(&mut deps, "admin", T0, ExecuteMsg::RemoveMerchant { address: "shop".into() }).unwrap();
    assert_eq!(checkout(&mut deps, T0, "o", T, 1).unwrap_err(), ContractError::MerchantNotAllowed);
}

#[test]
fn only_tusdt_can_send_funds() {
    let mut deps = world();
    let wrapper = Cw20ReceiveMsg { sender: "anon1".into(), amount: Uint128::new(T), msg: to_json_binary(&ReceiveMsg::TopUp {}).unwrap() };
    assert_eq!(exec(&mut deps, "fake", T0, ExecuteMsg::Receive(wrapper)).unwrap_err(), ContractError::WrongToken);
}

#[test]
fn instantiate_rejects_bad_parameters() {
    let mut deps = deps_with(&[]);
    let mut msg = init_msg();
    msg.limits.pop();
    assert!(matches!(
        instantiate(deps.as_mut(), at(T0), mock_info("deployer", &[]), msg).unwrap_err(),
        ContractError::InvalidConfig(_)
    ));
    let mut msg = init_msg();
    msg.paylater_fees.push(TenorFee { tenor: 2, bps_per_month: 0 });
    assert!(matches!(
        instantiate(deps.as_mut(), at(T0), mock_info("deployer", &[]), msg).unwrap_err(),
        ContractError::InvalidConfig(_)
    ));
}

/// BN254 scalar field modulus r: roots, nullifiers and leaves must be below it.
const FR_MODULUS: &str = "21888242871839275222246405745257275088548364400416034343698204186575808495617";
/// BN254 base field modulus q: proof point coordinates must be below it.
const FQ_MODULUS: &str = "21888242871839275222246405745257275088696311157297823662689037894645226208583";

/// Three on-time payments on plan 1 (15 tUSDT over 3 months) lift anon1 to tier 1.
/// Call it before any other checkout. Returns a time after the last payment.
fn reach_tier_one(deps: &mut Deps) -> u64 {
    checkout(deps, T0, "tier-1", 15 * T, 3).unwrap();
    send_tusdt(deps, "anon1", T0, 15 * T, ReceiveMsg::TopUp {}).unwrap();
    for k in 1..=3u64 {
        pay(deps, T0 + k * MONTH, 1).unwrap();
    }
    T0 + 3 * MONTH + 1
}

fn borrow(deps: &mut Deps, t: u64, amount: u128, tenor: u8) -> Result<Response, ContractError> {
    exec(deps, "anon1", t, ExecuteMsg::Borrow { amount: Uint128::new(amount), tenor })
}

fn mark_default(deps: &mut Deps, t: u64) -> Result<Response, ContractError> {
    exec(deps, "keeper", t, ExecuteMsg::MarkDefault { account: "anon1".into() })
}

/// The plan ids in the account's unpaid index, read straight from storage.
fn unpaid_ids(deps: &Deps, who: &str) -> Vec<u64> {
    ACCOUNT_UNPAID
        .prefix(&Addr::unchecked(who))
        .keys(&deps.storage, None, None, Order::Ascending)
        .collect::<StdResult<_>>()
        .unwrap()
}

fn note10(commitment: Uint256) -> NoteMsg {
    NoteMsg { denom: Uint128::new(10 * T), commitment }
}

fn spend(deps: &mut Deps, sender: &str, p: SemaphoreProof) -> Result<Response, ContractError> {
    exec(deps, sender, T0, ExecuteMsg::ShieldToBalance { denom: Uint128::new(10 * T), proof: p })
}

#[test]
fn a_dust_checkout_is_rejected_and_the_minimum_checkout_has_no_tiny_installment() {
    let mut deps = world();
    assert_eq!(
        checkout(&mut deps, T0, "dust", 1, 12).unwrap_err(),
        ContractError::AmountTooSmall { min: Uint128::new(12 * T) }
    );
    assert_eq!(
        checkout(&mut deps, T0, "dust-3", 3 * T - 1, 3).unwrap_err(),
        ContractError::AmountTooSmall { min: Uint128::new(3 * T) }
    );
    checkout(&mut deps, T0, "exact", 12 * T, 12).unwrap();
    let p = plan(&deps, 1);
    assert_eq!(p.installments.len(), 12);
    assert!(p.installments.iter().all(|i| i.principal_part.u128() >= T));
}

#[test]
fn a_dust_borrow_is_rejected() {
    let mut deps = world();
    let t = reach_tier_one(&mut deps);
    assert_eq!(borrow(&mut deps, t, 1, 3).unwrap_err(), ContractError::AmountTooSmall { min: Uint128::new(3 * T) });
    borrow(&mut deps, t, 3 * T, 3).unwrap();
}

#[test]
fn an_account_holds_at_most_ten_unpaid_plans() {
    let mut deps = world();
    for k in 0..10 {
        checkout(&mut deps, T0, &format!("o{k}"), T, 1).unwrap();
    }
    assert_eq!(checkout(&mut deps, T0, "o10", T, 1).unwrap_err(), ContractError::TooManyPlans);
    send_tusdt(&mut deps, "anon1", T0, T, ReceiveMsg::TopUp {}).unwrap();
    pay(&mut deps, T0, 1).unwrap();
    checkout(&mut deps, T0, "o10", T, 1).unwrap();
}

#[test]
fn paid_plans_leave_the_unpaid_index() {
    let mut deps = world();
    checkout(&mut deps, T0, "a", T, 1).unwrap();
    checkout(&mut deps, T0, "b", 3 * T, 3).unwrap();
    assert_eq!(unpaid_ids(&deps, "anon1"), vec![1, 2]);
    send_tusdt(&mut deps, "anon1", T0, T, ReceiveMsg::TopUp {}).unwrap();
    pay(&mut deps, T0, 1).unwrap();
    assert_eq!(unpaid_ids(&deps, "anon1"), vec![2]);
}

#[test]
fn a_defaulted_plan_stays_in_open_plans_until_fully_paid() {
    let mut deps = world();
    checkout(&mut deps, T0, "a", 3 * T, 3).unwrap();
    let late = T0 + MONTH + GRACE + 1;
    mark_default(&mut deps, late).unwrap();
    let open = |deps: &Deps| -> Vec<(u64, PlanStatus)> {
        q::<Vec<Plan>>(deps, QueryMsg::OpenPlans { start_after: None, limit: None })
            .into_iter()
            .map(|p| (p.id, p.status))
            .collect()
    };
    assert_eq!(open(&deps), vec![(1, PlanStatus::Default)]);
    send_tusdt(&mut deps, "anon1", late, 3 * T, ReceiveMsg::TopUp {}).unwrap();
    pay(&mut deps, late, 1).unwrap();
    pay(&mut deps, late, 1).unwrap();
    assert_eq!(open(&deps), vec![(1, PlanStatus::Default)]);
    exec(&mut deps, "anon1", late, ExecuteMsg::SetAutodebit { on: true }).unwrap();
    exec(&mut deps, "keeper", T0 + 3 * MONTH, ExecuteMsg::Autodebit { account: "anon1".into(), plan_id: 1 }).unwrap();
    assert!(open(&deps).is_empty());
    assert!(!account(&deps, "anon1").account.blocked);
}

#[test]
fn mark_default_and_late_payment_work_after_many_paid_plans() {
    let mut deps = world();
    send_tusdt(&mut deps, "anon1", T0, 40 * T, ReceiveMsg::TopUp {}).unwrap();
    for k in 1..=30u64 {
        checkout(&mut deps, T0, &format!("paid-{k}"), T, 1).unwrap();
        pay(&mut deps, T0, k).unwrap();
    }
    checkout(&mut deps, T0, "late", 5 * T, 1).unwrap();
    assert_eq!(unpaid_ids(&deps, "anon1"), vec![31]);
    let late = T0 + MONTH + GRACE + 1;
    mark_default(&mut deps, late).unwrap();
    assert!(account(&deps, "anon1").account.blocked);
    pay(&mut deps, late, 31).unwrap();
    assert!(!account(&deps, "anon1").account.blocked);
    assert!(unpaid_ids(&deps, "anon1").is_empty());
}

#[test]
fn the_plans_query_pages() {
    let mut deps = world();
    for k in 0..3 {
        checkout(&mut deps, T0, &format!("o{k}"), T, 1).unwrap();
    }
    let ids = |start_after, limit| -> Vec<u64> {
        q::<Vec<Plan>>(&deps, QueryMsg::Plans { account: "anon1".into(), start_after, limit })
            .into_iter()
            .map(|p| p.id)
            .collect()
    };
    assert_eq!(ids(None, None), vec![1, 2, 3]);
    assert_eq!(ids(Some(1), Some(1)), vec![2]);
}

#[test]
fn an_address_registers_once_even_if_its_did_changes() {
    let mut deps = deps_with(&[]);
    let c = fx()["member_commitments"].clone();
    exec(&mut deps, "alice", T0, ExecuteMsg::Register { commitment: u256(&c[0]) }).unwrap();
    deps.querier.dids.insert("alice".into(), ("200".into(), 2));
    assert_eq!(
        exec(&mut deps, "alice", T0, ExecuteMsg::Register { commitment: u256(&c[1]) }).unwrap_err(),
        ContractError::AlreadyRegistered
    );
}

#[test]
fn a_twenty_note_insert_keeps_older_note_roots_known() {
    let mut msg = init_msg();
    msg.root_history = 2;
    let mut deps = world_with(msg);
    let first = vec![note10(u256(&fx()["note_commitment_10"]))];
    send_tusdt(&mut deps, "alice", T0, 10 * T, ReceiveMsg::ShieldDeposit { notes: first }).unwrap();
    let many: Vec<NoteMsg> = (1..=20u32).map(|i| note10(Uint256::from(1000u32 + i))).collect();
    send_tusdt(&mut deps, "bob", T0 + 1, 200 * T, ReceiveMsg::ShieldDeposit { notes: many }).unwrap();
    spend(&mut deps, "anon1", proof("spend_note_to_anon1")).unwrap();
}

#[test]
fn a_note_spend_needs_a_root_that_covers_enough_notes() {
    let mut msg = init_msg();
    msg.min_note_set = 2;
    let mut deps = world_with(msg);
    let c = fx2()["note_commitments_10"].clone();
    send_tusdt(&mut deps, "alice", T0, 10 * T, ReceiveMsg::ShieldDeposit { notes: vec![note10(u256(&c[0]))] }).unwrap();
    let too_small = ContractError::AnonymitySetTooSmall { leaves: 1, min: 2 };
    assert_eq!(spend(&mut deps, "anon1", proof("spend_note_to_anon1")).unwrap_err(), too_small);
    assert_eq!(
        exec(&mut deps, "relayer", T0, ExecuteMsg::ShieldWithdraw { denom: Uint128::new(10 * T), proof: proof("spend_note_to_withdraw"), recipient: "melder".into() }).unwrap_err(),
        too_small
    );
    send_tusdt(&mut deps, "bob", T0 + 1, 10 * T, ReceiveMsg::ShieldDeposit { notes: vec![note10(u256(&c[1]))] }).unwrap();
    let tree: TreeResponse = q(&deps, QueryMsg::NoteTree { denom: Uint128::new(10 * T) });
    assert_eq!(tree.root, u256(&fx2()["note_root_10"]));
    assert_eq!(spend(&mut deps, "anon1", proof("spend_note_to_anon1")).unwrap_err(), too_small);
    spend(&mut deps, "anon1", proof2("spend_a_to_anon1")).unwrap();
    assert_eq!(account(&deps, "anon1").account.balance.u128(), 10 * T);
}

#[test]
fn open_account_needs_a_member_root_that_covers_enough_members() {
    let mut msg = init_msg();
    msg.min_member_set = 4;
    let mut deps = deps_init(&[], msg);
    register_members(&mut deps);
    assert_eq!(
        open(&mut deps, "anon1", "open_anon1_by_member0").unwrap_err(),
        ContractError::AnonymitySetTooSmall { leaves: 3, min: 4 }
    );
    let mut msg = init_msg();
    msg.min_member_set = 3;
    let mut deps = deps_init(&[], msg);
    register_members(&mut deps);
    open(&mut deps, "anon1", "open_anon1_by_member0").unwrap();
}

#[test]
fn balance_to_shield_refuses_an_overdue_account_before_mark_default() {
    let mut deps = world();
    checkout(&mut deps, T0, "a", 3 * T, 3).unwrap();
    send_tusdt(&mut deps, "anon1", T0, 12 * T, ReceiveMsg::TopUp {}).unwrap();
    let late = T0 + MONTH + GRACE + 1;
    assert_eq!(
        exec(&mut deps, "anon1", late, ExecuteMsg::BalanceToShield { notes: vec![note10(Uint256::from(7u8))] }).unwrap_err(),
        ContractError::AccountBlocked
    );
    assert!(!account(&deps, "anon1").account.blocked);
}

#[test]
fn a_pool_withdraw_worth_zero_burns_the_shares_without_a_transfer() {
    let mut deps = world();
    checkout(&mut deps, T0, "a", 20 * T, 6).unwrap();
    mark_default(&mut deps, T0 + MONTH + GRACE + 1).unwrap();
    let res = exec(&mut deps, "lender", T0, ExecuteMsg::PoolWithdraw { shares: Uint128::one() }).unwrap();
    assert!(res.messages.is_empty());
    let pos: PositionResponse = q(&deps, QueryMsg::Position { address: "lender".into() });
    assert_eq!(pos.shares.u128(), 500 * T - 1);
    assert_eq!(pool(&deps).total_shares.u128(), 500 * T - 1);
}

#[test]
fn kyc_level_five_meets_a_minimum_of_two() {
    let mut deps = deps_with(&[("vip", "300", 5)]);
    exec(&mut deps, "vip", T0, ExecuteMsg::Register { commitment: u256(&fx()["member_commitments"][0]) }).unwrap();
}

#[test]
fn instantiate_rejects_each_bad_parameter() {
    let cases: [(&str, fn(&mut InstantiateMsg)); 26] = [
        ("two limits", |m| {
            m.limits.pop();
        }),
        ("four limits", |m| m.limits.push(Uint128::new(200 * T))),
        ("zero limit", |m| m.limits[0] = Uint128::zero()),
        ("limit below the tier below", |m| m.limits[2] = Uint128::new(40 * T)),
        ("no paylater fees", |m| m.paylater_fees.clear()),
        ("tenor outside 1, 3, 6, 12", |m| m.paylater_fees[0].tenor = 2),
        ("duplicate tenor", |m| m.paylater_fees.push(TenorFee { tenor: 6, bps_per_month: 0 })),
        ("paylater fee over 10000", |m| m.paylater_fees[0].bps_per_month = 10_001),
        ("cash limit over 10000", |m| m.cash_limit_bps = 10_001),
        ("merchant fee over 10000", |m| m.merchant_fee_bps = 10_001),
        ("lender share over 10000", |m| m.lender_share_bps = 10_001),
        ("cash fee over 10000", |m| m.cash_fee_bps_per_month = 10_001),
        ("month_seconds 0", |m| m.month_seconds = 0),
        ("root_history 0", |m| m.root_history = 0),
        ("root_history 101", |m| m.root_history = 101),
        ("min_member_set 0", |m| m.min_member_set = 0),
        ("min_note_set 0", |m| m.min_note_set = 0),
        ("min_installment 0", |m| m.min_installment = Uint128::zero()),
        ("min_kyc_level 0", |m| m.min_kyc_level = 0),
        ("min_kyc_level 6", |m| m.min_kyc_level = 6),
        ("zero account scope", |m| m.account_scope = Uint256::zero()),
        ("wrong note denomination", |m| m.note_scopes[0].denom = Uint128::new(5 * T)),
        ("missing note denomination", |m| {
            m.note_scopes.pop();
        }),
        ("zero note scope", |m| m.note_scopes[0].scope = Uint256::zero()),
        ("account scope equals a note scope", |m| m.account_scope = m.note_scopes[1].scope),
        ("two equal note scopes", |m| m.note_scopes[2].scope = m.note_scopes[0].scope),
    ];
    let mut deps = deps_with(&[]);
    for (name, change) in cases {
        let mut msg = init_msg();
        change(&mut msg);
        let res = instantiate(deps.as_mut(), at(T0), mock_info("deployer", &[]), msg);
        assert!(matches!(res, Err(ContractError::InvalidConfig(_))), "{name}: {res:?}");
    }
    let edges: [fn(&mut InstantiateMsg); 4] = [
        |m| m.min_kyc_level = 1,
        |m| m.min_kyc_level = 5,
        |m| m.root_history = 100,
        |_| {},
    ];
    for change in edges {
        let mut msg = init_msg();
        change(&mut msg);
        instantiate(deps.as_mut(), at(T0), mock_info("deployer", &[]), msg).unwrap();
    }
}

#[test]
fn pause_stops_new_credit_and_deposits_but_not_repayment() {
    let mut deps = world();
    checkout(&mut deps, T0, "a", 3 * T, 3).unwrap();
    let note = vec![note10(u256(&fx()["note_commitment_10"]))];
    send_tusdt(&mut deps, "alice", T0, 10 * T, ReceiveMsg::ShieldDeposit { notes: note }).unwrap();
    exec(&mut deps, "admin", T0, ExecuteMsg::SetPaused { paused: true }).unwrap();

    send_tusdt(&mut deps, "anon1", T0, 3 * T, ReceiveMsg::TopUp {}).unwrap();
    pay(&mut deps, T0 + MONTH, 1).unwrap();
    spend(&mut deps, "anon1", proof("spend_note_to_anon1")).unwrap();

    assert_eq!(checkout(&mut deps, T0 + MONTH, "b", T, 1).unwrap_err(), ContractError::Paused);
    assert_eq!(borrow(&mut deps, T0 + MONTH, T, 1).unwrap_err(), ContractError::Paused);
    assert_eq!(
        send_tusdt(&mut deps, "alice", T0 + MONTH, 10 * T, ReceiveMsg::ShieldDeposit { notes: vec![note10(Uint256::from(9u8))] }).unwrap_err(),
        ContractError::Paused
    );
}

#[test]
fn an_overdue_account_cannot_take_new_credit_before_mark_default() {
    let mut deps = world();
    let t = reach_tier_one(&mut deps);
    checkout(&mut deps, t, "a", 3 * T, 3).unwrap();
    let late = t + MONTH + GRACE + 1;
    assert_eq!(checkout(&mut deps, late, "b", T, 1).unwrap_err(), ContractError::AccountBlocked);
    assert_eq!(borrow(&mut deps, late, T, 1).unwrap_err(), ContractError::AccountBlocked);
    assert!(!account(&deps, "anon1").account.blocked);
}

#[test]
fn two_plans_default_together_and_a_partial_repayment_keeps_the_block() {
    let mut deps = world();
    checkout(&mut deps, T0, "a", 3 * T, 3).unwrap();
    checkout(&mut deps, T0, "b", 2 * T, 1).unwrap();
    let late = T0 + MONTH + GRACE + 1;
    mark_default(&mut deps, late).unwrap();
    assert_eq!(plan(&deps, 1).status, PlanStatus::Default);
    assert_eq!(plan(&deps, 2).status, PlanStatus::Default);
    assert_eq!(pool(&deps).written_off.u128(), 5 * T);
    send_tusdt(&mut deps, "anon1", late, 5 * T, ReceiveMsg::TopUp {}).unwrap();
    pay(&mut deps, late, 2).unwrap();
    pay(&mut deps, late, 1).unwrap();
    let acc = account(&deps, "anon1").account;
    assert!(acc.blocked);
    assert_eq!(acc.default_plans_open, 1);
    assert_eq!(acc.defaults, 1);
    pay(&mut deps, late, 1).unwrap();
    pay(&mut deps, late, 1).unwrap();
    assert!(!account(&deps, "anon1").account.blocked);
}

#[test]
fn a_defaulted_cash_plan_recovers_and_lowers_open_cash() {
    let mut deps = world();
    let t = reach_tier_one(&mut deps);
    borrow(&mut deps, t, 6 * T, 3).unwrap();
    assert_eq!(account(&deps, "anon1").account.open_cash.u128(), 6 * T);
    let late = t + MONTH + GRACE + 1;
    mark_default(&mut deps, late).unwrap();
    assert_eq!(plan(&deps, 2).status, PlanStatus::Default);
    assert_eq!(pool(&deps).written_off.u128(), 6 * T);
    send_tusdt(&mut deps, "anon1", late, T, ReceiveMsg::TopUp {}).unwrap();
    pay(&mut deps, late, 2).unwrap();
    assert_eq!(account(&deps, "anon1").account.open_cash.u128(), 4 * T);
    assert_eq!(pool(&deps).recovered.u128(), 2 * T);
    pay(&mut deps, late, 2).unwrap();
    pay(&mut deps, late, 2).unwrap();
    let acc = account(&deps, "anon1").account;
    assert_eq!(acc.open_cash.u128(), 0);
    assert!(!acc.blocked);
    assert_eq!(pool(&deps).recovered.u128(), 6 * T);
}

#[test]
fn an_old_member_root_is_forgotten_after_root_history_new_roots() {
    let mut msg = init_msg();
    msg.root_history = 2;
    let mut deps = deps_init(&[("dave", "105", 2), ("erin", "106", 2)], msg);
    register_members(&mut deps);
    exec(&mut deps, "dave", T0 + 1, ExecuteMsg::Register { commitment: Uint256::from(11u8) }).unwrap();
    open(&mut deps, "anon2", "open_anon2_by_member1").unwrap();
    exec(&mut deps, "erin", T0 + 2, ExecuteMsg::Register { commitment: Uint256::from(12u8) }).unwrap();
    assert_eq!(open(&mut deps, "anon1", "open_anon1_by_member0").unwrap_err(), ContractError::UnknownRoot);
}

#[test]
fn values_at_or_above_the_field_modulus_are_rejected() {
    let mut deps = deps_with(&[]);
    register_members(&mut deps);
    let r = Uint256::from_str(FR_MODULUS).unwrap();
    let q_mod = Uint256::from_str(FQ_MODULUS).unwrap();
    let try_open = |deps: &mut Deps, p: SemaphoreProof| {
        exec(deps, "relayer", T0, ExecuteMsg::OpenAccount { account: "anon1".into(), proof: p })
    };
    let mut p = proof("open_anon1_by_member0");
    p.nullifier += r;
    assert_eq!(try_open(&mut deps, p).unwrap_err(), ContractError::NotAFieldElement);
    let mut p = proof("open_anon1_by_member0");
    p.merkle_tree_root += r;
    assert_eq!(try_open(&mut deps, p).unwrap_err(), ContractError::NotAFieldElement);
    let mut p = proof("open_anon1_by_member0");
    p.points[0] += q_mod;
    assert_eq!(try_open(&mut deps, p).unwrap_err(), ContractError::NotAFieldElement);
    open(&mut deps, "anon1", "open_anon1_by_member0").unwrap();
}

/// Test ledger: the tUSDT the contract holds and the value of its unspent notes.
struct Book {
    held: u128,
    notes: u128,
}

impl Book {
    /// Runs one step that must succeed, books the tUSDT in and out, then checks
    /// that held tUSDT == pool cash + anon1 balance + unspent notes.
    fn step(
        &mut self,
        deps: &mut Deps,
        sent_in: u128,
        notes_in: i128,
        f: impl FnOnce(&mut Deps) -> Result<Response, ContractError>,
    ) {
        let res = f(deps).unwrap();
        let out: u128 = transfers(&res).iter().map(|(_, a)| a).sum();
        self.held = self.held + sent_in - out;
        self.notes = (self.notes as i128 + notes_in) as u128;
        let balance = account(deps, "anon1").account.balance.u128();
        assert_eq!(self.held, pool(deps).cash.u128() + balance + self.notes);
    }
}

#[test]
fn contract_tusdt_always_equals_pool_cash_plus_balances_plus_notes() {
    let mut msg = init_msg();
    msg.min_note_set = 2;
    let mut deps = deps_init(&[], msg);
    register_members(&mut deps);
    open(&mut deps, "anon1", "open_anon1_by_member0").unwrap();
    exec(&mut deps, "admin", T0, ExecuteMsg::AddMerchant { address: "shop".into(), name: "Demo store".into() }).unwrap();
    let mut book = Book { held: 0, notes: 0 };
    book.step(&mut deps, 500 * T, 0, |d| send_tusdt(d, "lender", T0, 500 * T, ReceiveMsg::PoolDeposit {}));
    book.step(&mut deps, 0, 0, |d| checkout(d, T0, "order-1", 20 * T, 6));
    book.step(&mut deps, 30 * T, 0, |d| send_tusdt(d, "anon1", T0, 30 * T, ReceiveMsg::TopUp {}));
    for k in 1..=3u64 {
        book.step(&mut deps, 0, 0, |d| pay(d, T0 + k * MONTH, 1));
    }
    book.step(&mut deps, 0, 0, |d| borrow(d, T0 + 3 * MONTH, 10 * T, 3));
    let late = T0 + 4 * MONTH + GRACE + 1;
    book.step(&mut deps, 0, 0, |d| mark_default(d, late));
    for plan_id in [1u64, 1, 1, 2, 2, 2] {
        book.step(&mut deps, 0, 0, |d| pay(d, late, plan_id));
    }
    let pl = pool(&deps);
    assert!(!pl.written_off.is_zero());
    assert_eq!(pl.recovered, pl.written_off);
    assert!(!account(&deps, "anon1").account.blocked);
    let c = fx2()["note_commitments_10"].clone();
    let notes = vec![note10(u256(&c[0])), note10(u256(&c[1]))];
    book.step(&mut deps, 20 * T, 20 * T as i128, |d| send_tusdt(d, "alice", late, 20 * T, ReceiveMsg::ShieldDeposit { notes }));
    book.step(&mut deps, 0, -(10 * T as i128), |d| spend(d, "anon1", proof2("spend_a_to_anon1")));
    book.step(&mut deps, 0, 10 * T as i128, |d| exec(d, "anon1", late + 1, ExecuteMsg::BalanceToShield { notes: vec![note10(Uint256::from(777u32))] }));
    book.step(&mut deps, 0, -(10 * T as i128), |d| {
        exec(d, "relayer", late + 1, ExecuteMsg::ShieldWithdraw { denom: Uint128::new(10 * T), proof: proof2("spend_b_to_melder"), recipient: "melder".into() })
    });
    book.step(&mut deps, 0, 0, |d| exec(d, "lender", late, ExecuteMsg::PoolWithdraw { shares: Uint128::new(100 * T) }));
}

/// Alice puts one 10 tUSDT note into Private Transfer at time `t`, in its own execute call.
fn deposit10(deps: &mut Deps, t: u64, commitment: Uint256) -> Result<Response, ContractError> {
    send_tusdt(deps, "alice", t, 10 * T, ReceiveMsg::ShieldDeposit { notes: vec![note10(commitment)] })
}

/// Thirty one-note Sends in one block take one ring slot, so with `root_history` 2 the root of
/// the block before stays known.
#[test]
fn many_inserts_in_one_block_keep_the_roots_of_earlier_blocks() {
    let mut msg = init_msg();
    msg.root_history = 2;
    let mut deps = world_with(msg);
    deposit10(&mut deps, T0, u256(&fx()["note_commitment_10"])).unwrap();
    for i in 1..=30u32 {
        deposit10(&mut deps, T0 + 1, Uint256::from(1000u32 + i)).unwrap();
    }
    spend(&mut deps, "anon1", proof("spend_note_to_anon1")).unwrap();
}

/// A proof against the root at the end of a block still verifies after fewer than
/// `root_history` later blocks, each with several inserts. A root from inside a block is not kept.
#[test]
fn a_proof_against_an_end_of_block_root_survives_later_blocks() {
    let mut msg = init_msg();
    msg.root_history = 3;
    let mut deps = world_with(msg);
    let c = fx2()["note_commitments_10"].clone();
    deposit10(&mut deps, T0, u256(&c[0])).unwrap();
    deposit10(&mut deps, T0, u256(&c[1])).unwrap();
    for t in [T0 + 1, T0 + 2] {
        deposit10(&mut deps, t, Uint256::from(t)).unwrap();
        deposit10(&mut deps, t, Uint256::from(t + 100)).unwrap();
    }
    assert_eq!(spend(&mut deps, "anon1", proof("spend_note_to_anon1")).unwrap_err(), ContractError::UnknownRoot);
    spend(&mut deps, "anon1", proof2("spend_a_to_anon1")).unwrap();
}

/// After `root_history` later blocks with inserts, the root of a block is gone.
#[test]
fn a_note_root_is_forgotten_after_root_history_later_blocks() {
    let mut msg = init_msg();
    msg.root_history = 2;
    let mut deps = world_with(msg);
    deposit10(&mut deps, T0, u256(&fx()["note_commitment_10"])).unwrap();
    deposit10(&mut deps, T0 + 1, Uint256::from(1001u32)).unwrap();
    deposit10(&mut deps, T0 + 2, Uint256::from(1002u32)).unwrap();
    assert_eq!(spend(&mut deps, "anon1", proof("spend_note_to_anon1")).unwrap_err(), ContractError::UnknownRoot);
}

#[test]
fn balance_to_shield_counts_the_notes_before_the_balance() {
    let mut deps = world();
    let too_many: Vec<NoteMsg> = (1..=21u32).map(|i| note10(Uint256::from(i))).collect();
    assert_eq!(
        exec(&mut deps, "anon1", T0, ExecuteMsg::BalanceToShield { notes: too_many }).unwrap_err(),
        ContractError::InvalidAmount
    );
}

/// A note denomination near `u128::MAX` is a wrong denomination, not an overflow panic in the sum.
#[test]
fn a_huge_note_denomination_is_wrong_not_an_overflow() {
    let mut deps = world();
    let huge = || vec![NoteMsg { denom: Uint128::MAX, commitment: Uint256::from(1u8) }, note10(Uint256::from(2u8))];
    assert_eq!(
        exec(&mut deps, "anon1", T0, ExecuteMsg::BalanceToShield { notes: huge() }).unwrap_err(),
        ContractError::WrongDenomination
    );
    assert_eq!(
        send_tusdt(&mut deps, "alice", T0, 10 * T, ReceiveMsg::ShieldDeposit { notes: huge() }).unwrap_err(),
        ContractError::WrongDenomination
    );
}

/// `min_installment * tenor` above `u128::MAX` makes every principal too small, without a panic.
#[test]
fn a_min_installment_too_big_to_multiply_is_an_error() {
    let mut msg = init_msg();
    msg.min_installment = Uint128::MAX;
    let mut deps = world_with(msg);
    assert_eq!(
        checkout(&mut deps, T0, "o", T, 3).unwrap_err(),
        ContractError::AmountTooSmall { min: Uint128::MAX }
    );
}
