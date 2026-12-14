// Small checks of the rules behind the figures, on fixed inputs. Run with: npm run test:analytics
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { statusOf, atLeast } from "../src/lib/status.ts";
import { pct, ratio } from "../src/lib/format.ts";
import { valueTx } from "../pipeline/lib/price-check.ts";
import { parseStake } from "../pipeline/lib/solana.ts";
import { validateEntity } from "../pipeline/lib/registry.ts";
import { BATCH_GAP_MS, checkFlows, finalAt, windowEnd } from "../pipeline/lib/flow-check.ts";
import { isharesBitcoin } from "../pipeline/lib/ishares.ts";

test("coverage status: 98% to 102% matches, a missing figure is never a match or a zero", () => {
  assert.equal(statusOf(null), "no_figure");
  assert.equal(statusOf(undefined), "no_figure");
  assert.equal(statusOf(0), "not_found");
  assert.equal(statusOf(0.5), "partial");
  assert.equal(statusOf(0.979), "partial");
  assert.equal(statusOf(0.98), "matches");
  assert.equal(statusOf(1.02), "matches");
  assert.equal(statusOf(1.021), "above");
  assert.equal(atLeast(null), false);
  assert.equal(atLeast(0.98), true);
});

test("a missing or impossible ratio shows a dash, not 0% or NaN%", () => {
  assert.equal(pct(null), "--");
  assert.equal(pct(undefined), "--");
  assert.equal(pct(NaN), "--");
  assert.equal(pct(Infinity), "--");
  assert.equal(pct(0), "0.0%");
  assert.equal(pct(0.9681), "96.8%");
  assert.equal(ratio(null), "--");
});

test("treasury purchase value: no division by zero, no made-up zero, an impossible price is replaced", () => {
  assert.deepEqual(valueTx(0, 100, 60), { value: 100, source: "cg", cg_value: null });
  assert.deepEqual(valueTx(10, 0, null), { value: null, source: null, cg_value: null });
  assert.deepEqual(valueTx(10, 0, 60), { value: 600, source: "price", cg_value: null });
  assert.deepEqual(valueTx(10, 6000, 60), { value: 600, source: "fixed", cg_value: 6000 });
  assert.deepEqual(valueTx(10, 650, 60), { value: 650, source: "cg", cg_value: null });
});

const U64_MAX = "18446744073709551615";
const stakeAccount = (delegation) => ({
  lamports: 5_000_000_000,
  owner: "Stake11111111111111111111111111111111111111",
  data: {
    parsed: {
      type: delegation ? "delegated" : "initialized",
      info: {
        meta: { authorized: { staker: "S", withdrawer: "W" } },
        ...(delegation ? { stake: { delegation } } : {}),
      },
    },
  },
});

test("stake accounts: only active delegations count as stake", () => {
  const active = parseStake("A", stakeAccount({ voter: "V", stake: "4997717120", activationEpoch: "900", deactivationEpoch: U64_MAX }));
  assert.equal(active.status, "active");
  assert.equal(active.delegated_lamports, 4997717120);
  assert.equal(active.lamports, 5_000_000_000);
  const off = parseStake("B", stakeAccount({ voter: "V", stake: "4997717120", activationEpoch: "900", deactivationEpoch: "950" }));
  assert.equal(off.status, "deactivated");
  assert.equal(off.delegated_lamports, 0);
  const idle = parseStake("C", stakeAccount(null));
  assert.equal(idle.status, "undelegated");
  assert.equal(idle.delegated_lamports, 0);
  assert.equal(parseStake("D", { lamports: 1, owner: "x", data: { parsed: { type: "uninitialized", info: {} } } }), null);
});

test("registry: an address listed twice in one holder is rejected", () => {
  const wallet = (address) => ({
    address,
    role: "custody",
    custodian: null,
    label_status: "manual_verified",
    confidence: 0.9,
    evidence: [{ type: "onchain", description: "test" }],
    added: "2026-12-13",
  });
  const entity = (wallets) => ({ entity_id: "t", name: "T", kind: "etf", disclosure: { source: "issuer", url: null }, wallets });
  const a = "Bn2VYv4oKxkdc586de3tBuQK7Yd1uSaAmTH7sntHXS3y";
  assert.deepEqual(validateEntity(entity([wallet(a)]), "t"), []);
  assert.ok(validateEntity(entity([wallet(a), wallet(a)]), "t").some((p) => p.includes("listed twice")));
});

test("registry data: no Solana address is attributed to two holders, so none is counted twice", () => {
  const dir = new URL("../data/registry/entities/", import.meta.url);
  const owner = new Map();
  const clashes = [];
  for (const f of readdirSync(dir)) {
    const e = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
    for (const w of e.wallets) {
      if (owner.has(w.address) && owner.get(w.address) !== e.entity_id) clashes.push(`${w.address}: ${owner.get(w.address)} and ${e.entity_id}`);
      owner.set(w.address, e.entity_id);
    }
  }
  assert.deepEqual(clashes, []);
});

test("flow check: a reported flow is matched by the fund's own transfers, failures and open windows are kept apart", () => {
  const day = Date.parse("2026-12-08T00:00:00Z");
  const h = 3_600_000;
  // Tuesday 8 December: the window runs to the end of Friday 11 December
  assert.equal(new Date(windowEnd("2026-12-08")).toISOString(), "2026-12-11T23:59:59.999Z");
  // Friday 11 December: the weekend is skipped
  assert.equal(new Date(windowEnd("2026-12-11")).toISOString(), "2026-12-16T23:59:59.999Z");
  const input = {
    days: { "2026-12-08": { AAA: { flow: -6_000_000 }, BBB: { flow: 1_200_000 }, CCC: { flow: -500_000 }, DDD: { flow: 50_000 } } },
    idOf: { AAA: "fund-a", BBB: "fund-b" },
    addressesSince: { "fund-a": "2026-12-04", "fund-b": "2026-12-04" },
    closeOn: () => 60,
    transfers: [
      // two outflows that add up to the 100,000 SOL of AAA, and one too early to count
      { id: "fund-a", type: "OUT", amount: 60_500, time: day + 40 * h, tx: "a1" },
      { id: "fund-a", type: "OUT", amount: 39_300, time: day + 50 * h, tx: "a2" },
      { id: "fund-a", type: "OUT", amount: 100_000, time: day + 10 * h, tx: "early" },
      // BBB expects 20,000 SOL in and gets 12,000
      { id: "fund-b", type: "IN", amount: 12_000, time: day + 30 * h, tx: "b1" },
      { id: "fund-b", type: "OUT", amount: 20_000, time: day + 30 * h, tx: "wrong-way" },
    ],
  };
  const closed = checkFlows({ ...input, now: Date.parse("2026-12-14T00:00:00Z") });
  const by = Object.fromEntries(closed.map((c) => [c.ticker, c]));
  assert.equal(by.AAA.status, "matched");
  assert.deepEqual(by.AAA.txs.map((t) => t.tx), ["a1", "a2"]);
  assert.ok(Math.abs(by.AAA.diff) <= 0.02);
  assert.equal(by.BBB.status, "no_match");
  assert.deepEqual(by.BBB.txs.map((t) => t.tx), ["b1"]);
  assert.equal(by.CCC.status, "not_traced");
  assert.equal(by.DDD, undefined, "a flow under 100,000 USD is not checked");
  // before the window closes a miss is only waiting
  const open = checkFlows({ ...input, now: Date.parse("2026-12-10T00:00:00Z") });
  assert.equal(open.find((c) => c.ticker === "BBB").status, "waiting");
  // a result whose window closed is kept as it was, even when the transfers are gone from the file
  const later = checkFlows({ ...input, transfers: [], now: Date.parse("2026-12-20T00:00:00Z"), previous: closed });
  assert.equal(later.find((c) => c.ticker === "AAA").status, "matched");
  // a transfer that made one match is not used for a second flow
  const twice = checkFlows({
    ...input,
    days: { "2026-12-08": { AAA: { flow: -6_000_000 } }, "2026-12-09": { AAA: { flow: -6_000_000 } } },
    now: Date.parse("2026-12-20T00:00:00Z"),
  });
  assert.equal(twice[0].status, "matched");
  assert.equal(twice[1].status, "no_match");
});

test("flow check: exactly 2% is a match, a late transfer still counts before final_at", () => {
  const day = "2026-12-08";
  const base = { days: { [day]: { X: { flow: 200_000 } } }, idOf: { X: "x" }, addressesSince: { x: "2026-12-01" }, closeOn: () => 100, closeAt: () => Date.parse(`${day}T21:00:00Z`) };
  const t0 = Date.parse(`${day}T22:00:00Z`);
  const end = windowEnd(day);
  const one = (amount, type = "IN") => [{ id: "x", type, amount, time: t0, tx: "t" }];
  for (const [a, want] of [[1960, "matched"], [2040, "matched"], [1959.999, "no_match"], [2040.001, "no_match"]]) {
    assert.equal(checkFlows({ ...base, transfers: one(a), now: finalAt(day) + 1 })[0].status, want, `IN ${a}`);
    const out = { ...base, days: { [day]: { X: { flow: -200_000 } } } };
    assert.equal(checkFlows({ ...out, transfers: one(a, "OUT"), now: finalAt(day) + 1 })[0].status, want, `OUT ${a}`);
  }
  // the window has closed but our data had nothing yet: still open, and a transfer that arrives late is matched
  const empty = checkFlows({ ...base, transfers: [], now: end + 1 });
  assert.equal(empty[0].status, "waiting");
  const late = [{ id: "x", type: "IN", amount: 2000, time: end - 1000, tx: "late" }];
  assert.equal(checkFlows({ ...base, transfers: late, now: end + 86_400_000, previous: empty })[0].status, "matched");
  // a closer transfer inside the window replaces an earlier match until final_at
  const early = checkFlows({ ...base, transfers: one(1980), now: t0 + 1000 });
  const both = [...one(1980), { id: "x", type: "IN", amount: 2000, time: end - 1000, tx: "better" }];
  assert.equal(checkFlows({ ...base, transfers: both, now: end + 3_600_000, previous: early })[0].observed_sol, 2000);
  // the same input gives the same result with or without the stored file once it is final
  const fixed = checkFlows({ ...base, transfers: both, now: finalAt(day) + 1 });
  assert.deepEqual(checkFlows({ ...base, transfers: both, now: finalAt(day) + 86_400_000, previous: fixed }), fixed);
  // 25 December is not a business day: Wednesday 23 December closes on Tuesday 29 December
  assert.equal(new Date(windowEnd("2026-12-23")).toISOString(), "2026-12-29T23:59:59.999Z");
});

test("flow check: a basket settled as a batch of stake accounts counts as one leg", () => {
  const day = "2026-12-10";
  const base = { days: { [day]: { G: { flow: 3_300_000 } } }, idOf: { G: "g" }, addressesSince: { g: "2026-12-01" }, closeOn: () => 60, closeAt: () => Date.parse(`${day}T21:00:00Z`) };
  const t0 = Date.parse("2026-12-11T20:06:00Z");
  // 55,000 SOL in eight transfers within one minute: more than three legs one by one, one leg as a batch
  const batch = Array.from({ length: 8 }, (_, i) => ({ id: "g", type: "IN", amount: i < 7 ? 7000 : 6000, time: t0 + i * 5000, tx: `b${i}` }));
  const out = checkFlows({ ...base, transfers: batch, now: finalAt(day) + 1 })[0];
  assert.equal(out.status, "matched");
  assert.equal(out.txs.length, 8);
  assert.equal(out.observed_sol, 55_000);
  // transfers further apart than the batch gap are separate legs, so eight of them still cannot add up
  const apart = batch.map((t, i) => ({ ...t, time: t0 + i * (BATCH_GAP_MS + 60_000) }));
  assert.equal(checkFlows({ ...base, transfers: apart, now: finalAt(day) + 1 })[0].status, "no_match");
  // a batch and one of its own transfers are never added together
  const two = [
    { id: "g", type: "IN", amount: 30_000, time: t0, tx: "x" },
    { id: "g", type: "IN", amount: 25_000, time: t0 + 1000, tx: "y" },
  ];
  const pair = checkFlows({ ...base, days: { [day]: { G: { flow: 6_600_000 } } }, transfers: two, now: finalAt(day) + 1 })[0];
  assert.equal(pair.status, "no_match");
  assert.equal(pair.observed_sol, 55_000);
});

test("iShares page: a series value in full or shortened to millions gives the same bitcoin, an unknown unit is refused", () => {
  const page = (value) => `Key Facts Series Value as of 11/Dec/2026 USD ${value} Base Currency USD Index Level as of 11/Dec/2026 USD 46,219.86 Standard Deviation`;
  const full = isharesBitcoin(page("1,078,000,000"));
  assert.equal(full.as_of, "2026-12-11");
  assert.equal(Math.round(full.amount), 23_323);
  assert.deepEqual(isharesBitcoin(page("1,078 M")), full);
  assert.deepEqual(isharesBitcoin(page("1.078 B")), full);
  // without its unit the value would read as 1,078 dollars: refused, so the last figure is kept
  assert.throws(() => isharesBitcoin(page("1,078 Mio")), /too small/);
  assert.throws(() => isharesBitcoin("Key Facts"), /not found/);
});
