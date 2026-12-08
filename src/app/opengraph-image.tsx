import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/site";

/** The picture shown when a Vellumic link is shared (chat apps, social networks). Built once at build time. */
export const alt = `${SITE_NAME} — ${SITE_TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const mark = await readFile(join(process.cwd(), "public", "vellumic-mark.svg"), "utf8");
  const markSrc = `data:image/svg+xml;base64,${Buffer.from(mark).toString("base64")}`;

  const chip = (label: string) => (
    <div
      style={{
        display: "flex",
        padding: "12px 26px",
        borderRadius: 999,
        border: "2px solid rgba(255,255,255,0.22)",
        color: "rgba(255,255,255,0.86)",
        fontSize: 28,
      }}
    >
      {label}
    </div>
  );

  // A few calendar-ish rows on the right, drawn with plain boxes.
  const row = (w: number, accent: string) => (
    <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
      <div style={{ width: 22, height: 22, borderRadius: 999, background: accent }} />
      <div style={{ width: w, height: 22, borderRadius: 11, background: "rgba(255,255,255,0.18)" }} />
    </div>
  );

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "radial-gradient(circle at 18% 12%, #2b2b2b 0%, #0a0a0a 55%, #000 100%)",
          color: "#fff",
          padding: "72px 80px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- rendered to a PNG by ImageResponse */}
            <img src={markSrc} width={96} height={96} alt="" style={{ borderRadius: 26 }} />
            <div style={{ fontSize: 54, fontWeight: 700, letterSpacing: -1 }}>{SITE_NAME}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ fontSize: 58, fontWeight: 800, lineHeight: 1.08, letterSpacing: -2, maxWidth: 640 }}>{`${SITE_TAGLINE}.`}</div>
            <div style={{ fontSize: 28, color: "rgba(255,255,255,0.7)", maxWidth: 600 }}>Plan your days, write a little every day, keep what matters.</div>
          </div>
          <div style={{ display: "flex", gap: 14 }}>
            {chip("Calendar")}
            {chip("Journal")}
            {chip("Archive")}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 26,
            width: 330,
            alignSelf: "center",
            padding: 36,
            borderRadius: 36,
            background: "rgba(255,255,255,0.06)",
            border: "2px solid rgba(255,255,255,0.12)",
          }}
        >
          <div style={{ display: "flex", fontSize: 26, color: "rgba(255,255,255,0.7)" }}>Today</div>
          {row(210, "#6ea8ff")}
          {row(170, "#7bd88f")}
          {row(230, "#ffb86b")}
          {row(150, "#f78fb3")}
          {row(190, "#b9a4ff")}
        </div>
      </div>
    ),
    size,
  );
}
