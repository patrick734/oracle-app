import type { Metadata } from "next";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";

export const metadata: Metadata = { title: `Docs · ${SITE.brand.name}` };

function A({ address }: { address?: string }) {
  if (!address) return <span className="num text-[12px] text-dim">at launch</span>;
  return (
    <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="num break-all text-[12px] text-sea hover:underline">
      {address} ↗
    </a>
  );
}

export default function Docs() {
  const t = SITE.brand.ticker;
  const sections: DocSection[] = [
    {
      id: "what",
      title: "What Oracle does",
      body: (
        <p>
          Oracle keeps a price feed for any coin launched on Montra on Elysium (chain {ELYSIUM.id}). Each poke records the coin&apos;s pool price; the contract keeps the
          last 320 samples and answers the average over any window they cover, or the median of the newest ones. A spot price can be pushed for a block by one big
          trade; an average over an hour can&apos;t, cheaply.
        </p>
      ),
    },
    {
      id: "read",
      title: "Reading a feed",
      body: (
        <Bullets
          items={[
            <>Open a coin to see its spot price, its averages and the median, with the samples behind them.</>,
            <>Contracts call <span className="num">consult(coin, seconds)</span> for an average or <span className="num">median(coin, n)</span> for a median. Both return the tick and the price in HYPE per coin x 1e18.</>,
            <>A window longer than the feed&apos;s history reverts. Check <span className="num">feeds(coin)</span> for when it was last poked before trusting it.</>,
          ]}
        />
      ),
    },
    {
      id: "poke",
      title: "Poking and tips",
      body: (
        <Bullets
          items={[
            <>Anyone can poke a coin, at most once every 5 minutes. The first poke starts its feed.</>,
            <>Anyone can fund a coin&apos;s tips. Each poke then pays the poker 0.0005 HYPE from them, so bots keep funded feeds fresh.</>,
            <>Tips only ever pay pokers. They can&apos;t be withdrawn by whoever funded them or by the team.</>,
          ]}
        />
      ),
    },
    {
      id: "token",
      title: `Fees and $${t}`,
      body: (
        <p>
          Funding pays a 1% fee up front: half to the coin&apos;s creator, who can claim it any time, and half to the fee vault, which sends it only to the treasury.
          Poking and reading are free. The owner can change the fee (up to 5%), the creator&apos;s share, the reward (up to 0.01 HYPE) and the gap between pokes (1 to
          60 minutes). ${t} is Oracle&apos;s token on Montra.
        </p>
      ),
    },
    {
      id: "contracts",
      title: "Contracts & addresses",
      body: (
        <div className="space-y-2">
          {[
            ["Oracle", SITE.addresses.oracle],
            ["Fee vault", SITE.addresses.feeVault],
            [`$${t} token`, SITE.addresses.token],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <span className="text-text">{k}</span>
              <A address={v || undefined} />
            </div>
          ))}
        </div>
      ),
    },
    {
      id: "devs",
      title: "For developers",
      body: (
        <p>
          <span className="num">poke(coin)</span>, <span className="num">fund(coin)</span> (payable), <span className="num">claim(wallet)</span>. Reads:{" "}
          <span className="num">consult(coin, window)</span>, <span className="num">median(coin, n)</span>, <span className="num">spot(coin)</span>,{" "}
          <span className="num">priceAt(tick)</span>, <span className="num">samples(coin, n)</span>, <span className="num">feeds(coin)</span>, <span className="num">nextPoke</span>,{" "}
          <span className="num">coins(start, n)</span>, <span className="num">tips</span>. Prices are HYPE per whole coin x 1e18. Events: <span className="num">Poked</span>,{" "}
          <span className="num">Funded</span>, <span className="num">Claimed</span>.
        </p>
      ),
    },
  ];
  return (
    <DocLayout
      label="Docs"
      title={`How ${SITE.brand.name} works`}
      summary={<p>Time-averaged prices for any Montra coin, on-chain: averages and medians one trade can&apos;t fake.</p>}
      sections={sections}
    />
  );
}
