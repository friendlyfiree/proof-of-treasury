// Small checks of the rules behind the figures, on fixed inputs. Run with: npm run test:analytics
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { statusOf, atLeast } from "../src/lib/status.ts";
import { pct, ratio } from "../src/lib/format.ts";
import { valueTx } from "../pipeline/lib/price-check.ts";
import { parseStake } from "../pipeline/lib/solana.ts";
import { validateEntity } from "../pipeline/lib/registry.ts";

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
