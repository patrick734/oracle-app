"use client";

import type { Address } from "viem";
import { IS_LIVE, SITE } from "@/config/site";
import { oracle, useCoin } from "@/lib/coins";
import { explorerAddress } from "@/lib/chain";
import { short } from "@/lib/format";
import { CoinArt } from "./coin-art";
import { FeedPanel, FundBox, PokeButton } from "./oracle-boxes";

/** A coin's price feed: spot, averages and median, the samples behind them, poking, funding and how to read it. */
export function CoinView({ coin }: { coin: Address }) {
  const c = useCoin(coin);
  return (
    <div className="space-y-4">
      <div className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-4">
          <CoinArt src={c.image} symbol={c.symbol} size={72} />
          <div className="min-w-0 flex-1">
            <span className="label">Price feed</span>
            <h1 className="mt-1 break-words text-[24px] font-semibold tracking-tight sm:text-[32px]">
              {c.name ?? "…"} <span className="text-gold">{c.symbol ? `$${c.symbol}` : ""}</span>
            </h1>
            <a href={explorerAddress(coin)} target="_blank" rel="noreferrer" className="num text-[12px] text-muted hover:text-sea">
              {short(coin)} ↗
            </a>
          </div>
        </div>
        <div className="mt-4">
          <FeedPanel coin={coin} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="panel space-y-3 p-4 sm:p-5">
          <span className="label block">Read it from a contract</span>
          <pre className="num overflow-x-auto border border-line bg-panel-2 p-3 text-[12px] leading-relaxed text-soft">
            {`interface IOracle {
  function consult(address coin, uint256 window)
    external view returns (int24 tick, uint256 priceE18);
  function median(address coin, uint256 n)
    external view returns (int24 tick, uint256 priceE18);
}

// ${SITE.windows[0].label} of ${c.symbol ? "$" + c.symbol : "this coin"}, HYPE per coin x 1e18
(, uint256 price) = IOracle(${IS_LIVE ? oracle.address : "ORACLE"}).consult(
  ${coin}, ${SITE.windows[0].seconds});`}
          </pre>
          <p className="text-[12.5px] leading-relaxed text-muted">
            <span className="num">consult</span> reverts with <span className="num">NotEnoughHistory</span> if the feed doesn&apos;t go back that far. A feed is only
            as fresh as its pokes: fund it so bots keep poking.
          </p>
        </div>
        <div className="panel space-y-4 self-start p-4 sm:p-5">
          <PokeButton coin={coin} wide />
          <FundBox coin={coin} />
        </div>
      </div>
    </div>
  );
}
