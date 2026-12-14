// Small checks of the rules behind the figures, on fixed inputs. Run with: npm run test:analytics
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { statusOf, atLeast } from "../src/lib/status.ts";
import { pct, ratio } from "../src/lib/format.ts";
import { valueTx } from "../pipeline/lib/price-check.ts";
import { parseStake } from "../pipeline/lib/solana.ts";
import { validateEntity } from "../pipeline/lib/registry.ts";
import { checkFlows, windowEnd } from "../pipeline/lib/flow-check.ts";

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
