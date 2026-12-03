import type { Metadata } from "next";
import { ProfileView, type ProfileEntity, type ProfileValidator } from "@/components/wallet/profile-view";
import { insights, rows } from "@/lib/data";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  const all = rows();
  const ticker = new Map(all.map((r) => [r.id, r.ticker]));
  const entities: ProfileEntity[] = all
    .map((r) => ({ id: r.id, name: r.name, ticker: r.ticker, kind: r.kind, disclosed: r.disclosed?.sol ?? null, onchain: r.onchain_sol, coverage: r.coverage }))
    .sort((a, b) => (b.disclosed ?? b.onchain ?? 0) - (a.disclosed ?? a.onchain ?? 0));
  const validators: Record<string, ProfileValidator> = {};
  for (const v of insights().validators) {
    validators[v.vote] = { name: v.name, funds: v.entities.map((e) => ({ id: e.id, label: ticker.get(e.id) ?? e.name, sol: e.sol })) };
  }
  return <ProfileView entities={entities} validators={validators} />;
}
