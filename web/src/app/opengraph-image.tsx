import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { EYE, PUPIL } from "@/components/logo";
import { SITE } from "@/config/site";

export const alt = `${SITE.brand.name} ($${SITE.brand.ticker})`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The card shown when the site's link is shared on X, Telegram and elsewhere. */
export default async function OpengraphImage() {
  const [semibold, medium] = await Promise.all([
    readFile(path.join(process.cwd(), "assets", "InterDisplay-SemiBold.otf")),
    readFile(path.join(process.cwd(), "assets", "Inter-Medium.otf")),
  ]);
  const chips: [string, string][] = [
    ["Price feeds", "#C084FC"],
    ["1h · 24h averages", "#FB923C"],
    ["Elysium mainnet", "#7D8A96"],
  ];
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 70,
        background: "#050607",
        backgroundImage: "linear-gradient(rgba(192,132,252,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(192,132,252,0.05) 1px, transparent 1px)",
        backgroundSize: "44px 44px",
        color: "#E6EDF3",
        fontFamily: "Inter",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
        <svg width="84" height="84" viewBox="0 0 64 64" fill="none">
          <path d={EYE} fill="#C084FC" fillRule="evenodd" />
          <path d={PUPIL} fill="#FB923C" />
        </svg>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              fontSize: 56,
              fontWeight: 600,
              letterSpacing: -1.5,
            }}
          >
            <span style={{ color: "#C084FC" }}>{SITE.brand.name}</span>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 24,
              fontWeight: 500,
              color: "#7D8A96",
              letterSpacing: 2,
            }}
          >{`$${SITE.brand.ticker} · PRICE FEEDS · ELYSIUM`}</div>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          fontSize: 62,
          fontWeight: 600,
          lineHeight: 1.12,
          letterSpacing: -1.5,
        }}
      >
        <span>Prices one trade can't fake.</span>
        <span style={{ color: "#C084FC" }}>Time-averaged, on-chain.</span>
      </div>
      <div style={{ display: "flex", gap: 16, fontSize: 24, fontWeight: 500 }}>
        {chips.map(([t, c]) => (
          <div
            key={t}
            style={{
              display: "flex",
              border: `2px solid ${c}`,
              color: c,
              padding: "8px 16px",
            }}
          >
            {t}
          </div>
        ))}
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: "Inter", data: semibold, weight: 600, style: "normal" },
        { name: "Inter", data: medium, weight: 500, style: "normal" },
      ],
    },
  );
}
