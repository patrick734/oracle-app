import { Contracts } from "@/components/contracts";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { LatestFeeds, Mine } from "@/components/home-boxes";
import { Lookup } from "@/components/lookup";

export default function Home() {
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-4 px-4 pb-16 sm:px-6">
        <div className="py-8 sm:py-12">
          <span className="label !text-sea">Price feeds on Elysium mainnet</span>
          <h1 className="mt-3 max-w-[900px] text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[48px]">
            Prices one trade can&apos;t fake. <span className="text-gold">Time-averaged, on-chain.</span>
          </h1>
          <p className="mt-4 max-w-[720px] text-[15px] leading-relaxed text-soft">
            Oracle keeps a price feed for any coin launched on Montra: anyone can poke a coin to record its pool price, and contracts, bots and sites read the
            1-hour or 24-hour average, or the median of recent samples, instead of a spot price one big trade can move. Tips pay whoever keeps a feed fresh.
          </p>
        </div>
        <Lookup />
        <LatestFeeds index="02" />
        <Mine index="03" />
        <Contracts />
      </main>
      <Footer />
    </div>
  );
}
