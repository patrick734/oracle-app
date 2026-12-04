/**
 * Every setting for the Oracle site lives here. Until Oracle's address is set, the site shows its pre-launch state.
 */

export const SITE = {
  brand: {
    name: "Oracle",
    ticker: "TICK",
    tagline: "Time-averaged prices for any Montra coin on Elysium, on-chain. Anyone can poke a feed; tips pay whoever keeps it fresh.",
  },

  /** On-chain addresses on Elysium mainnet (chain 99901). Empty = not deployed yet. */
  addresses: {
    oracle: "0xB6be33897B40B163753Ea0076ECf0c191Dd89C20" as `0x${string}` | "",
    feeVault: "0xf13ac5bf90BFc73a7be28c8ca68DDFE74D172CE6" as `0x${string}` | "",
    /** The $TICK token, once launched on Montra. */
    token: "0x0a6448e8871e3aA52709d6CB8d3ab6C781450e98" as `0x${string}` | "",
  },
  /** Block Oracle was deployed at. */
  deployBlock: 17188953,

  /** ElyNames on Elysium, for showing names next to wallets. */
  elyNames: {
    resolver: "0xa4E247B5ACE7c8dCD0215018B296e6FBE2AD0B25" as `0x${string}`,
    reverse: "0xCa82F7456C08E7412F5F861D1eBA488428D9f283" as `0x${string}`,
  },

  /** How ipfs:// links (coin metadata and images) are fetched. */
  ipfsGateway: "https://ipfs.io/ipfs/",
  /** The averages each feed shows: a label and a window in seconds. */
  windows: [
    { label: "1h average", seconds: 3600 },
    { label: "24h average", seconds: 86_400 },
  ],
  /** How many of the newest samples the median uses (the contract allows 1 to 31). */
  medianOf: 9,
  /** How many samples a coin page lists. */
  samplesShown: 24,
  /** How many feeds the home page lists, newest first. */
  feedsShown: 30,
  /** Quick picks for funding a feed's tips, in HYPE. */
  fundPresets: ["0.01", "0.05", "0.1", "0.5"],

  links: {
    /** The site's own address: share cards and links on X use it. NEXT_PUBLIC_SITE_URL overrides it. */
    site: process.env.NEXT_PUBLIC_SITE_URL || "https://oracle.example",
    montraTrade: "https://montramarkets.xyz",
    x: "",
    telegram: "",
  },
} as const;

/** Elysium mainnet (Kinetiq's Hyperliquid L2). */
export const ELYSIUM = {
  id: 99901,
  name: "Elysium",
  rpc: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11" as `0x${string}`,
} as const;

/** Live once Oracle's address is set. */
export const IS_LIVE = Boolean(SITE.addresses.oracle);
