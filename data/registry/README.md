# Registry

Hand-curated list of the entities we track and the Solana wallets that hold their SOL.
One file per entity: `entities/<entity_id>.json` for Solana wallets, `btc/<entity_id>.json` for Bitcoin addresses (same format, with `"chain": "bitcoin"`), `evm/<entity_id>.json` for EVM addresses (`"chain": "evm"` and `"coins"`, the Coingecko ids to read). Check all of them with `npm run check:registry`.

- `entity_id`: the Coingecko entity id for treasury companies (for example `upexi`), a short slug for ETFs (for example `bitwise-bsol`).
- `kind`: `treasury_company`, `etf` or `government` (seized or held coins of a state, in `btc/` and `evm/`).
- `disclosure.source`: `coingecko` (company holdings from Coingecko) or `issuer` (ETF holdings published by the issuer, with `url`).
- `wallets[]`:
  - `role`: `custody`, `stake_authority`, `withdraw_authority`, `deposit`, `other`, or `unclassified` (attributed to the entity, role not yet determined on-chain). Stake accounts are found through their authorities, so authority wallets count.
  - `custodian`: the custody provider, if known.
  - `label_status`: `manual_verified` (checked by an analyst) or `algorithm_found` (found by a heuristic, not yet checked).
  - `confidence`: 0 to 1.
  - `evidence[]`: at least one item, each with `type` (`filing`, `issuer`, `onchain`, `analyst_note`), a `description` and, where possible, a `url`.
  - `added`: date the wallet was added (`YYYY-MM-DD`).

A wallet that is not yet verified on-chain is shown as "not yet verified on-chain". It never implies anything about the entity.

Example:

```json
{
  "entity_id": "example-co",
  "name": "Example Co",
  "kind": "treasury_company",
  "ticker": "EXMP",
  "coingecko_entity_id": "example-co",
  "disclosure": { "source": "coingecko", "url": null },
  "wallets": [
    {
      "address": "11111111111111111111111111111111",
      "role": "withdraw_authority",
      "custodian": null,
      "label_status": "manual_verified",
      "confidence": 0.95,
      "evidence": [
        { "type": "onchain", "description": "Funded the stake accounts right after the purchase in the filing", "url": "https://solscan.io/account/11111111111111111111111111111111" }
      ],
      "added": "2026-12-03"
    }
  ]
}
```
