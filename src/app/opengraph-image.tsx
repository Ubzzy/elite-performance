import { ImageResponse } from "next/og";

import { MARK_PATH } from "@/components/app/logo";
import { APP_NAME, WORDMARK } from "@/lib/brand";

export const alt = `${APP_NAME}: a plan built for you, logged in seconds.`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Share image: the ember mark and wordmark on coal, with the one-line promise. */
export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#0c0b0a",
        color: "#f2ede4",
        padding: "72px 80px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
        <svg width="96" height="96" viewBox="0 0 32 32">
          <path d={MARK_PATH} fill="#ff6b2c" />
        </svg>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 64, fontWeight: 800, letterSpacing: 2, lineHeight: 1 }}>
            {WORDMARK.main}
          </div>
          <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: 10, color: "#b3aa9c", marginTop: 6 }}>
            {WORDMARK.sub}
          </div>
        </div>
      </div>
      <div
        style={{ display: "flex", flexDirection: "column", fontSize: 84, fontWeight: 800, lineHeight: 1.02 }}
      >
        <span>A PLAN BUILT FOR YOU.</span>
        <span style={{ color: "#ff6b2c" }}>LOGGED IN SECONDS.</span>
      </div>
      <div style={{ fontSize: 28, color: "#b3aa9c" }}>
        Training plans, fast workout logging, food and recovery.
      </div>
    </div>,
    size,
  );
}
