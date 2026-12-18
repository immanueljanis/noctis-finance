use cosmwasm_schema::cw_serde;
use cosmwasm_std::{Order, StdResult, Storage, Uint256};
use cw_storage_plus::{Bound, Item, Map};

use crate::error::ContractError;
use crate::zk::{from_fr, poseidon2, to_fr, PROOF_DEPTH};

#[cw_serde]
#[derive(Default)]
pub struct TreeMeta {
    pub size: u64,
    pub depth: u8,
}

/// One zk-kit LeanIMT in contract storage, plus a ring of recent roots with the tree size
/// at each root, one slot per block. Same rules as InternalLeanIMT._insert: no zero hashes, a
/// lone node moves up unchanged, side node `[depth]` is the root. Leaves are unique and nonzero.
/// `next_root` holds the next ring slot and the block height of the last slot written.
pub struct Tree<'a> {
    meta: Item<'a, TreeMeta>,
    side: Map<'a, u8, Uint256>,
    leaves: Map<'a, u64, Uint256>,
    index: Map<'a, &'a [u8], u64>,
    roots: Map<'a, u32, (Uint256, u64)>,
    next_root: Item<'a, (u32, u64)>,
}

impl<'a> Tree<'a> {
    pub const fn new(
        meta: &'a str,
        side: &'a str,
        leaves: &'a str,
        index: &'a str,
        roots: &'a str,
        next_root: &'a str,
    ) -> Self {
        Tree {
            meta: Item::new(meta),
            side: Map::new(side),
            leaves: Map::new(leaves),
            index: Map::new(index),
            roots: Map::new(roots),
            next_root: Item::new(next_root),
        }
    }

    pub fn meta(&self, store: &dyn Storage) -> StdResult<TreeMeta> {
        Ok(self.meta.may_load(store)?.unwrap_or_default())
    }

    /// Current root, or zero for an empty tree.
    pub fn root(&self, store: &dyn Storage) -> StdResult<Uint256> {
        let meta = self.meta(store)?;
        if meta.size == 0 {
            return Ok(Uint256::zero());
        }
        self.side.load(store, meta.depth)
    }

    /// Inserts the leaves in order and returns the final root. The ring of `history` roots keeps
    /// one root per block: a second insert at the same `height` overwrites that block's slot.
    /// Clients only see the root at the end of a block, so many execute calls in one block (one
    /// per cw20 `Send`) evict at most one old root and no client proof loses its root.
    pub fn insert(
        &self,
        store: &mut dyn Storage,
        leaves: &[Uint256],
        history: u32,
        height: u64,
    ) -> Result<Uint256, ContractError> {
        let mut meta = self.meta(store)?;
        let mut root = Uint256::zero();
        for leaf in leaves {
            root = self.insert_leaf(store, &mut meta, *leaf)?;
        }
        self.meta.save(store, &meta)?;
        let (next, last_height) = self.next_root.may_load(store)?.unwrap_or_default();
        let slot = if next > 0 && last_height == height { next - 1 } else { next };
        self.roots.save(store, slot % history.max(1), &(root, meta.size))?;
        self.next_root.save(store, &(slot.wrapping_add(1), height))?;
        Ok(root)
    }

    /// Adds one leaf, updates `meta` in memory, and returns the new root.
    fn insert_leaf(
        &self,
        store: &mut dyn Storage,
        meta: &mut TreeMeta,
        leaf: Uint256,
    ) -> Result<Uint256, ContractError> {
        let leaf_fr = to_fr(leaf)?;
        if leaf.is_zero() {
            return Err(ContractError::NotAFieldElement);
        }
        let key = leaf.to_be_bytes();
        if self.index.has(store, &key) {
            return Err(ContractError::CommitmentUsed);
        }
        let index = meta.size;
        let mut depth = meta.depth;
        if (1u64 << depth) < index + 1 {
            depth += 1;
        }
        if depth > PROOF_DEPTH {
            return Err(ContractError::TreeFull);
        }
        let mut node = leaf_fr;
        for level in 0..depth {
            if (index >> level) & 1 == 1 {
                let left = to_fr(self.side.load(store, level)?)?;
                node = poseidon2(left, node)?;
            } else {
                self.side.save(store, level, &from_fr(node))?;
            }
        }
        let root = from_fr(node);
        self.side.save(store, depth, &root)?;
        meta.size = index + 1;
        meta.depth = depth;
        self.leaves.save(store, index, &leaf)?;
        self.index.save(store, &key, &index)?;
        Ok(root)
    }

    /// Fails unless `root` is a field element, is one of the last `history` roots, and the tree
    /// held at least `min` leaves at that root. A small set would let a proof point at its leaf.
    pub fn check_root(
        &self,
        store: &dyn Storage,
        root: Uint256,
        history: u32,
        min: u32,
    ) -> Result<(), ContractError> {
        to_fr(root)?;
        let filled = self.next_root.may_load(store)?.unwrap_or_default().0.min(history.max(1));
        for slot in 0..filled {
            let (known, leaves) = self.roots.load(store, slot)?;
            if known == root {
                if leaves < u64::from(min) {
                    return Err(ContractError::AnonymitySetTooSmall { leaves, min });
                }
                return Ok(());
            }
        }
        Err(ContractError::UnknownRoot)
    }

    /// Leaves in insert order, for clients that rebuild the tree to make a proof.
    pub fn leaves(
        &self,
        store: &dyn Storage,
        start_after: Option<u64>,
        limit: u32,
    ) -> StdResult<Vec<Uint256>> {
        self.leaves
            .range(store, start_after.map(Bound::exclusive), None, Order::Ascending)
            .take(limit as usize)
            .map(|r| r.map(|(_, v)| v))
            .collect()
    }
}

pub const MEMBERS: Tree = Tree::new("m_meta", "m_side", "m_leaf", "m_idx", "m_roots", "m_next");
pub const NOTES_1: Tree = Tree::new("n1_meta", "n1_side", "n1_leaf", "n1_idx", "n1_roots", "n1_next");
pub const NOTES_10: Tree =
    Tree::new("n10_meta", "n10_side", "n10_leaf", "n10_idx", "n10_roots", "n10_next");
pub const NOTES_100: Tree =
    Tree::new("n100_meta", "n100_side", "n100_leaf", "n100_idx", "n100_roots", "n100_next");
