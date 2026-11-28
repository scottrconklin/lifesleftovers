import { ImageResponse } from "next/og";
import { ogFonts } from "@/server/og-fonts";

/**
 * The email header (SPEC "Exports needed before launch"): the wordmark with its three mustard
 * rays, at 2x for sharp phones (shown 600 px wide). Emails also carry the name as text, for
 * inboxes that block images.
 */
export async function GET() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        padding: "0 48px",
        background: "#F4EBDD",
        color: "#1B385B",
        fontFamily: "Manrope",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", lineHeight: 1 }}>
        <div style={{ display: "flex", alignItems: "flex-start" }}>
          <span style={{ fontSize: 64, fontWeight: 800 }}>Life&apos;s</span>
          <svg width="56" height="56" viewBox="0 0 40 40" style={{ marginTop: -18, marginLeft: 4 }}>
            <g stroke="#F5B82E" strokeWidth="5.5" strokeLinecap="round" fill="none">
              <line x1="8" y1="22" x2="15" y2="8" />
              <line x1="16" y1="28" x2="30" y2="17" />
              <line x1="20" y1="35" x2="35" y2="32" />
            </g>
          </svg>
        </div>
        <span style={{ fontSize: 64, fontWeight: 800 }}>Leftovers</span>
      </div>
    </div>,
    {
      width: 1200,
      height: 240,
      fonts: await ogFonts(),
      // It never changes between deploys: let inboxes and proxies keep it.
      headers: { "Cache-Control": "public, max-age=604800" },
    },
  );
}
