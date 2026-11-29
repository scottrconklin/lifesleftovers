import { ImageResponse } from "next/og";
import { ogFonts } from "@/server/og-fonts";
import { connection } from "next/server";
import { squareForShare } from "@/server/images/process";
import { getObject } from "@/server/images/storage";
import { shareFacts } from "@/server/listings/share";
import { resolveListingRoute } from "@/server/listings/share-links";

export const alt = "A Life's Leftovers auction";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const NAVY = "#1B385B";
const CREAM = "#F4EBDD";
const MUSTARD = "#F5B82E";

/**
 * The share image for a listing (SPEC "Exports needed before launch"): the photo, the price, the
 * end time and a small logo. Made fresh each time, because the price and clock change.
 */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const route = await resolveListingRoute((await params).id);
  const facts = route ? await shareFacts(route.id) : null;
  // Embedded rather than linked: the renderer won't fetch private network addresses (local
  // storage), and this way the photo is the same processed one the listing shows.
  const photo = facts?.coverKey
    ? await getObject(facts.coverKey)
        .then((jpeg) => squareForShare(jpeg, size.height))
        .then((jpeg) => `data:image/jpeg;base64,${jpeg.toString("base64")}`)
        .catch(() => null)
    : null;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        background: CREAM,
        color: NAVY,
        fontFamily: "DM Sans",
      }}
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- rendered to a PNG, not a page
        <img src={photo} width={630} height={630} style={{ objectFit: "cover" }} alt="" />
      ) : (
        <div style={{ width: 630, height: 630, display: "flex", background: MUSTARD }} />
      )}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 52px",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 46, fontWeight: 800, fontFamily: "Manrope", lineHeight: 1.1 }}>
            {(facts?.title ?? "Life's leftovers, auctioned locally.").slice(0, 70)}
          </div>
          {facts ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 16 }}>
                <span style={{ fontSize: 72, fontWeight: 800, fontFamily: "Manrope" }}>
                  {facts.price}
                </span>
                <span style={{ fontSize: 30 }}>{facts.bids}</span>
              </div>
              {facts.ends ? (
                <div
                  style={{
                    display: "flex",
                    alignSelf: "flex-start",
                    background: MUSTARD,
                    padding: "8px 16px",
                    fontSize: 30,
                    fontWeight: 700,
                  }}
                >
                  {facts.ends}
                </div>
              ) : null}
              {facts.area ? <div style={{ fontSize: 28 }}>{`Pickup in ${facts.area}`}</div> : null}
            </div>
          ) : (
            <div style={{ fontSize: 32 }}>Too good to toss. Not worth shipping.</div>
          )}
        </div>
        <div style={{ fontSize: 30, fontWeight: 800, fontFamily: "Manrope" }}>
          Life&apos;s Leftovers
        </div>
      </div>
    </div>,
    { ...size, fonts: await ogFonts() },
  );
}
