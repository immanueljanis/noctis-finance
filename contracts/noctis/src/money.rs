use cosmwasm_std::Uint128;

use crate::error::ContractError;
use crate::state::{Account, Config, Installment, PlanKind};

const BPS: u128 = 10_000;

/// Tier from on-time installments: one tier per 3, at most tier 2.
pub fn tier(account: &Account) -> u8 {
    (account.on_time / 3).min(2) as u8
}

pub fn limit(cfg: &Config, tier: u8) -> Uint128 {
    cfg.limits[tier as usize]
}

/// Cash limit is a share of the limit, and zero at tier 0.
pub fn cash_limit(cfg: &Config, tier: u8) -> Uint128 {
    if tier == 0 {
        return Uint128::zero();
    }
    limit(cfg, tier).multiply_ratio(u128::from(cfg.cash_limit_bps), BPS)
}

/// The buyer fee per month for this plan kind and tenor. Fails for a tenor not in the config.
pub fn fee_bps_per_month(cfg: &Config, kind: &PlanKind, tenor: u8) -> Result<u16, ContractError> {
    let paylater = cfg
        .paylater_fees
        .iter()
        .find(|t| t.tenor == tenor)
        .ok_or(ContractError::InvalidTenor)?;
    Ok(match kind {
        PlanKind::Paylater => paylater.bps_per_month,
        PlanKind::Cash => cfg.cash_fee_bps_per_month,
    })
}

/// `principal × bps × tenor / 10000`, rounded down.
pub fn plan_fee(principal: Uint128, bps_per_month: u16, tenor: u8) -> Uint128 {
    principal.multiply_ratio(u128::from(bps_per_month) * u128::from(tenor), BPS)
}

/// Equal installments, one per month. Principal and fee each split rounded down;
/// the last installment takes the rest of both, so every part stays nonnegative.
pub fn schedule(
    principal: Uint128,
    fee: Uint128,
    tenor: u8,
    start: u64,
    month_seconds: u64,
) -> Vec<Installment> {
    let n = u128::from(tenor);
    let p_each = principal.u128() / n;
    let f_each = fee.u128() / n;
    (1..=u64::from(tenor))
        .map(|k| {
            let last = k == u64::from(tenor);
            let p = if last { principal.u128() - p_each * (n - 1) } else { p_each };
            let f = if last { fee.u128() - f_each * (n - 1) } else { f_each };
            Installment {
                due: start + k * month_seconds,
                amount: Uint128::new(p + f),
                principal_part: Uint128::new(p),
                fee_part: Uint128::new(f),
                paid_at: None,
                on_time: None,
            }
        })
        .collect()
}

/// Splits a fee into (lenders, protocol). The protocol part is rounded down.
pub fn split_fee(fee: Uint128, lender_share_bps: u16) -> (Uint128, Uint128) {
    let protocol = fee.multiply_ratio(BPS - u128::from(lender_share_bps), BPS);
    (fee - protocol, protocol)
}

/// Merchant payout at checkout: (merchant gets, merchant fee).
pub fn merchant_split(price: Uint128, merchant_fee_bps: u16) -> (Uint128, Uint128) {
    let fee = price.multiply_ratio(u128::from(merchant_fee_bps), BPS);
    (price - fee, fee)
}

/// Shares for a deposit. First deposit is 1:1. Rounded down, in favor of the pool.
pub fn shares_for_deposit(
    amount: Uint128,
    total_shares: Uint128,
    value: Uint128,
) -> Result<Uint128, ContractError> {
    if total_shares.is_zero() {
        return Ok(amount);
    }
    if value.is_zero() {
        return Err(ContractError::InvalidAmount);
    }
    Ok(amount.multiply_ratio(total_shares, value))
}

/// Amount for burning shares. Rounded down, in favor of the pool.
pub fn amount_for_shares(shares: Uint128, total_shares: Uint128, value: Uint128) -> Uint128 {
    if total_shares.is_zero() {
        return Uint128::zero();
    }
    shares.multiply_ratio(value, total_shares)
}

#[cfg(test)]
mod tests {
    use super::*;

    const T: u128 = 1_000_000;

    fn amounts(s: &[Installment]) -> Vec<u128> {
        s.iter().map(|i| i.amount.u128()).collect()
    }

    #[test]
    fn notion_paylater_examples() {
        let earbuds = plan_fee(Uint128::new(20 * T), 260, 6);
        assert_eq!(earbuds.u128(), 3_120_000);
        let s = schedule(Uint128::new(20 * T), earbuds, 6, 0, 120);
        assert_eq!(amounts(&s), vec![3_853_333, 3_853_333, 3_853_333, 3_853_333, 3_853_333, 3_853_335]);

        let phone = plan_fee(Uint128::new(90 * T), 260, 12);
        assert_eq!(phone.u128(), 28_080_000);
        let s = schedule(Uint128::new(90 * T), phone, 12, 0, 120);
        assert!(amounts(&s).iter().all(|a| *a == 9_840_000));

        let s = schedule(Uint128::new(15 * T), Uint128::zero(), 3, 0, 120);
        assert_eq!(amounts(&s), vec![5 * T, 5 * T, 5 * T]);
    }

    #[test]
    fn notion_cash_loan_example() {
        let fee = plan_fee(Uint128::new(20 * T), 260, 3);
        assert_eq!(fee.u128(), 1_560_000);
        let s = schedule(Uint128::new(20 * T), fee, 3, 0, 120);
        assert_eq!(amounts(&s), vec![7_186_666, 7_186_666, 7_186_668]);
        assert_eq!(split_fee(fee, 8000), (Uint128::new(1_248_000), Uint128::new(312_000)));
    }

    #[test]
    fn schedule_parts_add_up_and_due_dates_step_monthly() {
        for (p, f, n) in [(20 * T, 3_120_000, 6), (7, 1, 12), (11, 0, 3), (1, 1, 1)] {
            let s = schedule(Uint128::new(p), Uint128::new(f), n, 1000, 120);
            assert_eq!(s.len(), n as usize);
            assert_eq!(s.iter().map(|i| i.principal_part.u128()).sum::<u128>(), p);
            assert_eq!(s.iter().map(|i| i.fee_part.u128()).sum::<u128>(), f);
            assert!(s.iter().all(|i| i.amount == i.principal_part + i.fee_part));
            assert_eq!(s[0].due, 1120);
            assert_eq!(s[n as usize - 1].due, 1000 + 120 * u64::from(n));
        }
    }

    #[test]
    fn merchant_and_fee_splits() {
        assert_eq!(merchant_split(Uint128::new(20 * T), 300), (Uint128::new(19_400_000), Uint128::new(600_000)));
        assert_eq!(split_fee(Uint128::new(3_720_000), 8000), (Uint128::new(2_976_000), Uint128::new(744_000)));
        assert_eq!(split_fee(Uint128::new(1), 8000), (Uint128::new(1), Uint128::zero()));
    }

    #[test]
    fn share_math_matches_notion_lender_example() {
        let first = shares_for_deposit(Uint128::new(500 * T), Uint128::zero(), Uint128::zero()).unwrap();
        assert_eq!(first.u128(), 500 * T);
        let lender = shares_for_deposit(Uint128::new(100 * T), first, Uint128::new(500 * T)).unwrap();
        assert_eq!(lender.u128(), 100 * T);
        let total = first + lender;
        assert_eq!(amount_for_shares(lender, total, Uint128::new(602_976_000)).u128(), 100_496_000);
        assert_eq!(amount_for_shares(lender, total, Uint128::new(587_976_000)).u128(), 97_996_000);
    }

    #[test]
    fn deposit_into_a_wiped_pool_fails() {
        assert_eq!(
            shares_for_deposit(Uint128::new(1), Uint128::new(5), Uint128::zero()),
            Err(ContractError::InvalidAmount)
        );
    }
}
