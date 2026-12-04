# Oracle ($TICK)

Time-averaged prices for any coin launched on Montra on **Elysium mainnet** (chain 99901), on-chain. Anyone can poke a
coin to record its pool's price; the contract keeps the last 320 samples per coin and answers "what was the average
price over the last hour (or day)?" and "what's the median of the last few samples?". Other contracts, bots and sites
can use those instead of the spot price, which one big trade can move for a block.

| Folder | What's in it |
|---|---|
| `contracts/` | Foundry: `Oracle`, `OracleFeeVault`, tests (incl. a fuzz test against a hand-computed time-weighted average and a fork test on the real $ROOM pool with a real buy), deploy and verify scripts |
| `web/` | Next.js site: each coin's feed (spot, 1h/24h averages, median, samples), poking, funding tips, feeds list, docs |
| `brand/` | Token image, X profile picture and banner |

## The contract

- **Poke.** `poke(coin)` records the coin's current pool tick, at most once per `minGap` (5 minutes). A coin's first
  poke starts its feed. If the coin has tips, the poker gets `reward` (0.0005 HYPE) from them.
- **Fund.** `fund(coin)` (payable) adds HYPE tips so bots keep a feed fresh. `feeBps` (1%) is taken up front:
  `creatorShareBps` (half) to the coin's `creator()`, the rest to the fee vault.
- **Average.** `consult(coin, window)` returns the time-weighted average tick and price over the last `window`
  seconds; it reverts with `NotEnoughHistory(oldest)` if the feed doesn't reach back that far. Each sample's tick
  counts until the next sample, so moving the pool for one block shifts an average by at most one sample's share.
- **Median.** `median(coin, n)` returns the median of the last `n` samples (1 to 31): one outlier can't move it.
- **Reading.** `spot`, `priceAt(tick)`, `samples(coin, n)`, `nextPoke`, `feeds`, `coins(start, n)`, `coinCount`,
  `tips`, `pokedBy`, `paidTo`, `owed`/`earned`; events `Poked`, `Funded`, `Claimed`.
- **Prices** are HYPE per whole coin, scaled by 1e18. Ticks are the pool's (coin per HYPE), so a higher tick is a
  cheaper coin.
- **Owner:** can change only the fee (at most 5%), the creator's share, the reward (at most 0.01 HYPE) and the gap
  (1 minute to 1 hour). It can't touch tips or samples.

A feed is only as fresh as its pokes: an average over a window with no pokes uses the last sample's tick for all of
it. Funded coins draw pokers; the site shows when each feed was last poked.

## Tests

```bash
cd contracts && npm install && forge test        # 8 tests incl. a fuzz test of consult against a hand-computed average
ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract OracleFork -vv   # real $ROOM pool
cd ../web && npm install && npm run typecheck && npm run build
```

On the fork, $ROOM's pool read 0.0423 HYPE per 1M $ROOM; a real 2 HYPE buy moved it to 0.0462. With one hour at
each price, the 2-hour average came out halfway between and the 1-hour average matched the new price. The poker
was paid 0.0005 HYPE per poke from 1 HYPE of tips, and $ROOM's real creator claimed its share of the fee.

## Launch runbook

1. **Deploy** from a fresh wallet: `forge script script/Deploy.s.sol --rpc-url https://rpc.elysium.kinetiq.xyz --broadcast --account <keystore>`.
   Optional env: `OWNER`, `TREASURY`, `POOL_MANAGER`, `MONTRA_HOOK`, `POOL_FEE`, `TICK_SPACING`, `FEE_BPS`,
   `CREATOR_SHARE_BPS`, `REWARD`, `MIN_GAP`.
2. **Verify**: `OWNER=0x… ./script/verify.sh <vault> <oracle>`.
3. **Fill in `web/src/config/site.ts`** (`oracle`, `feeVault`, `deployBlock`) and put the site on Vercel (root `web`).
4. **Before launching $TICK**: `python3 tools/launch-check.py bots` from the Flip repo; afterwards its `report` command.
5. **After $TICK launches**: set `addresses.token`, then poke $TICK and fund it a little so its feed keeps going.
