"use client";

import { SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";
import { Section } from "./ui";

/** What the contracts guarantee, and every address worth checking. */
export function Contracts() {
  const a = SITE.addresses;
  const rows: [string, string][] = [
    ["Oracle", a.oracle],
    ["Fee vault", a.feeVault],
    ["$" + SITE.brand.ticker + " token", a.token],
  ];
  const rules = [
    "Prices come straight from each coin's Montra pool (Uniswap v4). A poke records the pool's tick; the last 320 samples per coin are kept, at least 5 minutes apart.",
    "Averages weight each sample by how long it stood, so pushing the pool for one block moves a 1-hour average by at most one sample's share. The median ignores single outliers.",
    "Tips sit in the Oracle contract and only ever pay pokers, one reward per poke. Nobody can withdraw them, including the Oracle team.",
    "Funding pays a 1% fee up front, half to the coin's creator and half to the fee vault. The team can change only the fee (never above 5%), that split, the reward (at most 0.01 HYPE) and the gap between pokes.",
  ];
  return (
    <Section id="contracts" index="04" title="Contracts & guarantees">
      <div className="grid gap-5 lg:grid-cols-2">
        <ul className="space-y-2 text-[13.5px] leading-relaxed text-soft">
          {rules.map((r) => (
            <li key={r} className="flex gap-2.5">
              <span className="num text-gold">›</span>
              {r}
            </li>
          ))}
        </ul>
        <div className="divide-y divide-line self-start border border-line">
          {rows.map(([label, addr]) => (
            <div key={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5">
              <span className="text-[13px] text-soft">{label}</span>
              {addr ? (
                <a href={explorerAddress(addr)} target="_blank" rel="noreferrer" className="num break-all text-[11.5px] text-sea hover:underline">
                  {addr} ↗
                </a>
              ) : (
                <span className="num text-[11.5px] text-dim">at launch</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
