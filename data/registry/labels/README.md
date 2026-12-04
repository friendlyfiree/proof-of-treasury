# Counterparty labels

Exchange and custodian addresses on Solana, one JSON file per organization (`coinbase.json`, `anchorage.json`, ...).
The live feed names the other side of a fund's transfer only when its address is in one of these files.
Any other address is shown as an unlabeled wallet. Nothing here is guessed or copied from a source we cannot check.

```json
{
  "org": "Coinbase",
  "kind": "exchange",
  "addresses": [
    {
      "address": "<base58 address>",
      "label": "Coinbase Prime",
      "role": "prime",
      "status": "manual_verified",
      "confidence": "high",
      "evidence": [{ "type": "onchain", "note": "what shows the address belongs to the organization", "url": "https://solscan.io/account/<address>" }],
      "added": "2026-12-04"
    }
  ]
}
```

- `kind`: `exchange` or `custodian`.
- `role`: `hot_wallet`, `deposit`, `prime`, `custody` or another short word.
- `status`: `manual_verified` (checked by the analyst) or `algorithm_found`.
- `confidence`: `high`, `medium` or `low`.
- `evidence`: at least one item, each with a `type` and a `note`, and a `url` where there is one.

A deposit is detected when a fund sends SOL to an unlabeled address that passes it on to a labeled exchange address
within 48 hours (`pipeline/fetch-forwards.ts`, written to `data/onchain/forwards.json`). The feed then shows
"Coinbase deposit, via forward".

`npm run check:registry` validates these files.
