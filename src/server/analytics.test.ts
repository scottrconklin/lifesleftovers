import { afterEach, describe, expect, it, vi } from "vitest";
import { track } from "./analytics";

const fetchMock = vi.fn();

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

const bid = { event: "bid_placed", properties: { auctionId: "a1", leading: true } } as const;

describe("launch events", () => {
  it("sends nothing locally or without a key", async () => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    await track("u1", bid);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "");
    await track("u1", bid);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts ids and counts to PostHog without building a person profile", async () => {
    vi.stubGlobal("fetch", fetchMock.mockResolvedValue(new Response("{}")));
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://eu.i.posthog.com/");
    await track("u1", bid);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://eu.i.posthog.com/i/v0/e/");
    expect(JSON.parse(init.body)).toEqual({
      api_key: "phc_test",
      event: "bid_placed",
      distinct_id: "u1",
      properties: { auctionId: "a1", leading: true, $process_person_profile: false },
    });
  });

  it("never lets an analytics outage break the caller", async () => {
    vi.stubGlobal("fetch", fetchMock.mockRejectedValue(new Error("down")));
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    await expect(track("u1", bid)).resolves.toBeUndefined();
  });
});
