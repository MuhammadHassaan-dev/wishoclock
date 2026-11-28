import { ImageResponse } from "next/og";
import { siteConfig } from "@/lib/site";

export const alt = `${siteConfig.name} — ${siteConfig.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background:
            "radial-gradient(circle at 20% 20%, #3b2c9c 0%, #07060f 55%), radial-gradient(circle at 85% 80%, #ef3e70 0%, transparent 45%)",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 18,
              background: "linear-gradient(135deg,#6d5dfc,#ff5c8a)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 36,
            }}
          >
            🎁
          </div>
          <div style={{ fontSize: 36, fontWeight: 700 }}>{siteConfig.name}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              fontSize: 76,
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: -2,
              maxWidth: 900,
            }}
          >
            Never miss a moment that matters
          </div>
          <div style={{ fontSize: 30, color: "#c9c3ff", maxWidth: 900 }}>
            Video greetings on WhatsApp &amp; email, delivered at midnight in
            their time zone.
          </div>
        </div>

        <div style={{ display: "flex", gap: 14, fontSize: 24, color: "#a7a3c4" }}>
          <span>🎂 Birthdays</span>
          <span>·</span>
          <span>💍 Anniversaries</span>
          <span>·</span>
          <span>🏆 Work anniversaries</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
