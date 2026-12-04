"use client";

import type { Address } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { IS_LIVE, SITE } from "@/config/site";
import { oracle } from "@/lib/coins";
import { amount as fmt } from "@/lib/format";
import { ClaimBox, FeedRow } from "./oracle-boxes";
import { Section } from "./ui";

/** The newest feeds, with their price and a poke button each. */
export function LatestFeeds({ index }: { index: string }) {
  const q = { enabled: IS_LIVE, refetchInterval: 30_000 };
  const count = Number((useReadContract({ ...oracle, functionName: "coinCount", query: q }).data as bigint | undefined) ?? 0n);
  const start = Math.max(0, count - SITE.feedsShown);
  const coins = (useReadContract({ ...oracle, functionName: "coins", args: [BigInt(start), BigInt(SITE.feedsShown)], query: { ...q, enabled: IS_LIVE && count > 0 } }).data as
    | readonly Address[]
    | undefined) ?? [];
  return (
    <Section id="feeds" index={index} title="Feeds" right={<span className="num text-[11.5px] text-muted">{count} coins tracked</span>}>
      {!IS_LIVE ? (
        <p className="text-[13px] text-muted">Feeds appear here once Oracle is live.</p>
      ) : coins.length === 0 ? (
        <p className="text-[13px] text-muted">No feeds yet. Open any coin above and poke it to start one.</p>
      ) : (
        <div>
          {[...coins].reverse().map((c) => (
            <FeedRow key={c} coin={c} />
          ))}
        </div>
      )}
    </Section>
  );
}

/** What the connected wallet has poked and earned, and any creator earnings. */
export function Mine({ index }: { index: string }) {
  const { address } = useAccount();
  const q = { enabled: IS_LIVE && !!address, refetchInterval: 15_000 };
  const pokes = useReadContract({ ...oracle, functionName: "pokedBy", args: [address as Address], query: q }).data as bigint | undefined;
  const paid = useReadContract({ ...oracle, functionName: "paidTo", args: [address as Address], query: q }).data as bigint | undefined;
  return (
    <Section id="mine" index={index} title="My pokes">
      {!address ? (
        <p className="text-[13px] text-muted">Connect a wallet to see your pokes and what they earned.</p>
      ) : (
        <div className="space-y-3">
          <p className="num text-[13px] text-soft">
            {String(pokes ?? 0n)} pokes · {fmt(paid ?? 0n)} HYPE earned from tips
          </p>
          <ClaimBox />
        </div>
      )}
    </Section>
  );
}
