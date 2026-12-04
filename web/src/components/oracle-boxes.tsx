"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { parseEther, type Address } from "viem";
import { useAccount, useBalance, usePublicClient, useReadContract, useReadContracts, useWriteContract } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { oracle, useCoin, useTickers } from "@/lib/coins";
import { explorerTx } from "@/lib/chain";
import { amount as fmt, short } from "@/lib/format";
import { confirmed, explain, useNow, useReadyWallet } from "@/lib/hooks";
import { agoText, change, priceText, scaleFor, toSample, windowText } from "@/lib/feeds";

type Msg = { text: string; tx?: string } | null;
type Hash = `0x${string}`;
const chip = (on: boolean) => `chip ${on ? "border-gold/60 text-gold" : "text-muted"}`;

/** Runs a write: wallet checks, confirmation, a message, and a refresh. */
export function useSend() {
  const qc = useQueryClient();
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const { ensure } = useReadyWallet();
  const { writeContractAsync } = useWriteContract();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const run = async (steps: (w: typeof writeContractAsync) => Promise<Hash>, done: string) => {
    setMsg(null);
    try {
      setBusy("Preparing…");
      await ensure();
      setBusy("Confirm in your wallet…");
      const hash = await steps(writeContractAsync);
      setBusy("Confirming…");
      await confirmed(pc!, hash);
      setMsg({ text: done, tx: hash });
      await qc.invalidateQueries();
      return true;
    } catch (e) {
      setMsg({ text: explain(e) });
      return false;
    } finally {
      setBusy(null);
    }
  };
  return { busy, msg, run };
}

export function Note({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <p className="num text-[12px] text-soft">
      {msg.text}{" "}
      {msg.tx && (
        <a href={explorerTx(msg.tx)} target="_blank" rel="noreferrer" className="text-sea hover:underline">
          tx ↗
        </a>
      )}
    </p>
  );
}

type Quote = { tick: number; price: bigint } | null;
const quote = (r: { result?: unknown; status: string } | undefined): Quote => {
  if (!r || r.status !== "success") return null;
  const [tick, price] = r.result as readonly [number, bigint];
  return { tick: Number(tick), price };
};

/** Everything about one coin's feed: spot, averages, median, freshness and tips. */
export function useFeed(coin: Address) {
  const reads = useReadContracts({
    allowFailure: true,
    contracts: [
      { ...oracle, functionName: "feeds", args: [coin] },
      { ...oracle, functionName: "spot", args: [coin] },
      { ...oracle, functionName: "median", args: [coin, BigInt(SITE.medianOf)] },
      { ...oracle, functionName: "tips", args: [coin] },
      { ...oracle, functionName: "nextPoke", args: [coin] },
      { ...oracle, functionName: "reward" },
    ],
    query: { enabled: IS_LIVE, refetchInterval: 15_000 },
  });
  const avgs = useReadContracts({
    allowFailure: true,
    contracts: SITE.windows.map((w) => ({ ...oracle, functionName: "consult" as const, args: [coin, BigInt(w.seconds)] as const })),
    query: { enabled: IS_LIVE, refetchInterval: 15_000 },
  });
  const d = reads.data;
  const f = d?.[0]?.result as readonly [boolean, number, number, number] | undefined;
  return {
    listed: !!f?.[0],
    count: Number(f?.[2] ?? 0),
    last: Number(f?.[3] ?? 0),
    spot: quote(d?.[1]),
    median: quote(d?.[2]),
    tips: d?.[3]?.result as bigint | undefined,
    nextPoke: Number((d?.[4]?.result as bigint | undefined) ?? 0n),
    reward: d?.[5]?.result as bigint | undefined,
    averages: SITE.windows.map((w, i) => ({ ...w, q: quote(avgs.data?.[i]) })),
    noPool: d?.[1]?.status === "failure",
    loading: reads.isLoading,
    refetch: () => Promise.all([reads.refetch(), avgs.refetch()]),
  };
}

/** Records the coin's price now; pays the reward from its tips if there are enough. */
export function PokeButton({ coin, wide = false }: { coin: Address; wide?: boolean }) {
  const feed = useFeed(coin);
  const now = useNow();
  const { busy, msg, run } = useSend();
  const wait = feed.listed ? feed.nextPoke - now : 0;
  const pays = feed.reward != null && feed.tips != null && feed.reward > 0n && feed.tips >= feed.reward;
  return (
    <div className={wide ? "space-y-1.5" : ""}>
      <button
        onClick={() => void run((w) => w({ ...oracle, functionName: "poke", args: [coin] }), pays ? `Poked. You got ${fmt(feed.reward!)} HYPE.` : "Poked.")}
        disabled={!IS_LIVE || !!busy || wait > 0 || feed.noPool}
        className={`btn ${wide ? "btn-gold h-11 w-full" : "h-9"}`}
      >
        {busy ??
          (!IS_LIVE
            ? "Opens at launch"
            : feed.noPool
              ? "No Montra pool"
              : wait > 0
                ? `Poke in ${wait >= 60 ? `${Math.ceil(wait / 60)}m` : `${wait}s`}`
                : !feed.listed
                  ? "Start this feed"
                  : pays
                    ? `Poke · earn ${fmt(feed.reward!)} HYPE`
                    : "Poke")}
      </button>
      {wide && <Note msg={msg} />}
    </div>
  );
}

/** One row per feed on the home page: coin, spot, the first average, freshness, tips, and a poke button. */
export function FeedRow({ coin }: { coin: Address }) {
  const feed = useFeed(coin);
  const now = useNow();
  const tickers = useTickers([coin]);
  const [scale, unit] = scaleFor(feed.spot?.price);
  const first = feed.averages[0];
  const ch = change(first?.q?.price, feed.spot?.price);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-line py-2.5 last:border-0">
      <Link href={`/coin/${coin}`} className="num w-28 truncate text-[13px] text-sea hover:underline">
        {tickers(coin) ?? short(coin)}
      </Link>
      <div className="min-w-[150px] flex-1">
        <span className="num text-[14px] font-semibold">{priceText(feed.spot?.price, scale)}</span>{" "}
        <span className="num text-[11px] text-muted">HYPE{unit ? ` / ${unit}` : ""}</span>
        {ch != null && <span className={`num ml-2 text-[11px] ${Number(ch) >= 0 ? "text-sea" : "text-red"}`}>{`${Number(ch) >= 0 ? "+" : ""}${ch}% vs ${windowText(first.seconds)}`}</span>}
      </div>
      <span className="num text-[11px] text-dim">{feed.last ? `poked ${agoText(feed.last, now)}` : "…"}</span>
      <span className="num text-[11px] text-dim">tips {fmt(feed.tips ?? 0n)}</span>
      <PokeButton coin={coin} />
    </div>
  );
}

/** A coin's feed in full: prices, the samples behind them, and poking and funding. */
export function FeedPanel({ coin }: { coin: Address }) {
  const feed = useFeed(coin);
  const now = useNow();
  const c = useCoin(coin);
  const sym = c.symbol ? `$${c.symbol}` : "coins";
  const [scale, unit] = scaleFor(feed.spot?.price);
  const per = unit ? `HYPE per ${unit} ${sym}` : `HYPE per ${sym.replace(/^\$/, "")}`;
  const samples = (useReadContract({ ...oracle, functionName: "samples", args: [coin, BigInt(SITE.samplesShown)], query: { enabled: IS_LIVE && feed.listed, refetchInterval: 15_000 } })
    .data as unknown[] | undefined)?.map(toSample);
  const rows: [string, Quote, string][] = [
    ["Spot", feed.spot, "the pool right now"],
    ...feed.averages.map((a): [string, Quote, string] => [a.label, a.q, a.q ? `over ${windowText(a.seconds)}` : feed.listed ? "not enough history yet" : "no feed yet"]),
    [`Median of ${SITE.medianOf}`, feed.median, feed.median ? `last ${SITE.medianOf} samples` : `needs ${SITE.medianOf} samples`],
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {rows.map(([label, q, sub], i) => (
          <div key={label} className="min-w-0 border border-line bg-panel-2 px-3.5 py-3">
            <div className="label">{label}</div>
            <div className={`num mt-1.5 truncate text-[17px] font-semibold leading-tight sm:text-[22px] ${i === 0 ? "text-gold" : "text-text"}`}>{priceText(q?.price, scale)}</div>
            <div className="num mt-1 truncate text-[11.5px] text-muted">{q ? `${sub} · tick ${q.tick}` : sub}</div>
          </div>
        ))}
      </div>
      <p className="num text-[11.5px] text-muted">
        Prices are {per}. {feed.listed ? `${feed.count} samples kept · last poked ${agoText(feed.last, now)}.` : "This coin has no feed yet: the first poke starts it."}
      </p>
      {samples && samples.length > 0 && (
        <div className="border border-line">
          <div className="label border-b border-line px-3 py-2">Newest samples</div>
          <div className="max-h-[320px] overflow-y-auto">
            {samples.map((s, i) => {
              const older = samples[i + 1];
              return (
                <div key={`${s.time}-${i}`} className="num flex justify-between gap-3 border-b border-line px-3 py-1.5 text-[12px] last:border-0">
                  <span className="text-muted">{agoText(s.time, now)}</span>
                  <span className="text-dim">tick {s.tick}</span>
                  <span className={older ? (s.tick < older.tick ? "text-sea" : s.tick > older.tick ? "text-red" : "text-soft") : "text-soft"}>
                    {priceText(feedPrice(s.tick), scale)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/** HYPE per coin (1e18) at a pool tick: 1.0001^-tick. Matches the contract's `priceAt` to within display rounding. */
function feedPrice(tick: number): bigint {
  const p = Math.pow(1.0001, -tick);
  if (!Number.isFinite(p)) return 0n;
  return BigInt(Math.round(p * 1e18));
}

/** Adds HYPE tips to a coin's feed, so pokers get paid to keep it fresh. */
export function FundBox({ coin }: { coin: Address }) {
  const { address } = useAccount();
  const c = useCoin(coin);
  const feed = useFeed(coin);
  const [value, setValue] = useState<string>(SITE.fundPresets[1]);
  const { busy, msg, run } = useSend();
  const hype = useBalance({ address, chainId: ELYSIUM.id, query: { enabled: !!address } }).data?.value;
  const feeBps = useReadContract({ ...oracle, functionName: "feeBps", query: { enabled: IS_LIVE } }).data as number | undefined;
  const shareBps = useReadContract({ ...oracle, functionName: "creatorShareBps", query: { enabled: IS_LIVE } }).data as number | undefined;
  const minGap = useReadContract({ ...oracle, functionName: "minGap", query: { enabled: IS_LIVE } }).data as bigint | undefined;
  let v = 0n;
  try {
    v = value ? parseEther(value) : 0n;
  } catch {}
  const fee = (v * BigInt(feeBps ?? 100)) / 10_000n;
  const pokes = feed.reward ? (v - fee) / feed.reward : 0n;
  const problem = v === 0n ? "Enter an amount." : hype != null && v > hype ? "Not that much HYPE in your wallet." : feed.noPool ? "This coin has no Montra pool." : null;
  return (
    <div className="space-y-3">
      <span className="label block">Fund {c.symbol ? `$${c.symbol}` : "this"} feed</span>
      <p className="text-[12.5px] leading-relaxed text-muted">
        Tips pay {feed.reward != null ? fmt(feed.reward) : "…"} HYPE to whoever pokes, at most once every {minGap != null ? `${Number(minGap) / 60} minutes` : "…"}. Bots
        keep funded feeds fresh. Tips now: {fmt(feed.tips ?? 0n)} HYPE.
      </p>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, ""))}
        inputMode="decimal"
        aria-label="HYPE to fund"
        className="num h-10 w-full border border-line bg-panel-2 px-3 text-[14px] outline-none focus:border-gold/60"
      />
      <div className="flex flex-wrap gap-1.5">
        {SITE.fundPresets.map((p) => (
          <button key={p} onClick={() => setValue(p)} className={chip(value === p)}>
            {p}
          </button>
        ))}
      </div>
      <p className="num text-[11.5px] text-dim">
        ≈ {String(pokes)} pokes · {(feeBps ?? 100) / 100}% fee ({fmt(fee)} HYPE), {(shareBps ?? 5000) / 100}% of it to the coin&apos;s creator
      </p>
      <button
        onClick={() => void run((w) => w({ ...oracle, functionName: "fund", args: [coin], value: v }), "Funded. Pokes of this coin now pay from your tips.")}
        disabled={!IS_LIVE || !!busy || !!problem}
        className="btn btn-gold h-11 w-full"
      >
        {busy ?? (!IS_LIVE ? "Opens at launch" : (problem ?? `Fund ${fmt(v)} HYPE`))}
      </button>
      <Note msg={msg} />
    </div>
  );
}

/** A coin creator's share of the fees, with a button to claim it. Shows nothing when there's nothing owed. */
export function ClaimBox() {
  const { address } = useAccount();
  const owed = useReadContract({ ...oracle, functionName: "owed", args: [address!], query: { enabled: IS_LIVE && !!address, refetchInterval: 15_000 } }).data as bigint | undefined;
  const { busy, msg, run } = useSend();
  if (!owed && !msg) return null;
  return (
    <div className="space-y-2 border border-sea/40 bg-panel-2 p-3.5">
      <span className="label block">Creator earnings</span>
      <p className="text-[13px] text-soft">Tips on coins you launched earned you {fmt(owed ?? 0n)} HYPE.</p>
      <button onClick={() => void run((w) => w({ ...oracle, functionName: "claim", args: [address!] }), "Claimed.")} disabled={!!busy || !owed} className="btn btn-sea h-10 w-full">
        {busy ?? `Claim ${fmt(owed ?? 0n)} HYPE`}
      </button>
      <Note msg={msg} />
    </div>
  );
}
