import type { TapeValidator } from "@/components/staking/block-tape";
import { insights, validators as validatorFile } from "@/lib/data";
import { flagLogo } from "@/lib/logos";

/** The validators the funds stake with, as the block tape draws them: node identity, country and the funds staked there. */
export function tapeValidators(): TapeValidator[] {
  const meta = validatorFile()?.validators ?? {};
  return insights().validators.flatMap((v) => {
    const identity = meta[v.vote]?.identity;
    if (!identity) return [];
    const code = meta[v.vote]?.country;
    const funds = [...v.entities].sort((a, b) => b.sol - a.sol).map((e) => ({ id: e.id, name: e.name, logo: e.logo, sol: e.sol }));
    return [{ identity, vote: v.vote, name: v.name, logo: v.logo, flag: code ? { code, file: flagLogo(code) } : null, funds }];
  });
}
