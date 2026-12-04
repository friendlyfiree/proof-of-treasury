# Counterparty labels

Exchange, custodian and OTC addresses on Solana are the analyst's private research and are **not in this repository**.
The pipeline reads them from the `POT_LABELS` secret (gzip, then base64, of the file) or from `.private/labels.json`,
which git ignores. What gets published is only the name matched on each fund transfer, never the list:

- `data/onchain/flows.json`: a transfer to or from a labeled address carries `counterparty_label` (for example
  "Coinbase Prime") and `counterparty_kind`, and the address itself is dropped.
- `data/onchain/forwards.json`: a fund's transfer to an unlabeled address that passed the SOL on to a labeled exchange
  within 48 hours, shown on the site as "Coinbase deposit, via forward".
- `/api/live` names a labeled counterparty from the same secret on the server; the page gets the name only.

Any other address is shown as an unlabeled wallet. Nothing is guessed.

Private file format (`npm run check:registry` validates it and reports problems by row, never by address):

```json
{ "labels": [["<base58 address>", "Coinbase Prime", "exchange", "high", "<source url>"]] }
```

Columns: address, label, kind (`exchange`, `custodian` or `otc`), confidence (`high`, `medium` or `low`), source.
The secret may carry only the first three columns.
