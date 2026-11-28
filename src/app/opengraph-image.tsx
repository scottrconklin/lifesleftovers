import { ImageResponse } from "next/og";
import { ogFonts } from "@/server/og-fonts";

export const alt = "Life's Leftovers: life's leftovers, auctioned locally";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The site's share image: the name and the full tagline (SPEC "Logo usage"). */
export default async function Image() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0 96px",
        background: "#F4EBDD",
        color: "#1B385B",
        fontFamily: "DM Sans",
      }}
    >
      <div style={{ fontSize: 96, fontWeight: 800, fontFamily: "Manrope", lineHeight: 1 }}>
        Life&apos;s Leftovers
      </div>
      <div style={{ marginTop: 28, fontSize: 48, fontWeight: 700 }}>
        Life&apos;s leftovers, auctioned locally.
      </div>
      <div style={{ marginTop: 14, fontSize: 36 }}>Too good to toss. Not worth shipping.</div>
      <div
        style={{ display: "flex", marginTop: 44, width: 180, height: 14, background: "#F5B82E" }}
      />
    </div>,
    { ...size, fonts: await ogFonts() },
  );
}
