/**
 * Every marketplace number lives here — docs/SPEC.md "Build defaults" and the rules it references.
 * No magic numbers elsewhere: import from this module.
 *
 * Units are part of every name: *Cents (integer cents), *Seconds, *Hours, *Days, *Miles,
 * *Bytes, *Bps (basis points: 1000 bps = 10%). Per-metro values (Closing Night schedule,
 * time zone) are stored on the metro row; the values here are the defaults new metros get.
 */

const HOUR_SECONDS = 60 * 60;

export const marketplaceConfig = {
  fees: {
    /** Buyer's premium: 10% of the winning price, rounded to the nearest cent (half up). */
    buyerPremiumBps: 1000,
    /** …with a $2 minimum, so small sales cover card and payout fees. The bid sheet says why. */
    buyerPremiumMinCents: 200,
    /** Free items ($0 start) carry no premium. */
    freeItemPremiumCents: 0,
    /** Sellers pay nothing to list or sell. */
    sellerFeeBps: 0,
  },

  payouts: {
    /** Sellers are paid out on a schedule, not per sale: at most once in this many days… */
    intervalDays: 7,
    /** …by a job that runs once a week, on this UTC day (0 = Sunday) and hour: Monday morning. */
    runWeekdayUtc: 1,
    runHourUtc: 15,
    /** Balances under this roll over to the next payout… */
    minimumBalanceCents: 1500,
    /** …until a sale has waited this long since its release; then it's sent anyway. */
    maxHoldDays: 30,
    /**
     * Payment protection: money is released to the seller when the buyer taps "Picked up", or
     * this long after the last pickup window the seller offered (or after payment, if later)
     * with no problem reported (Decisions log, Nov 19).
     */
    autoReleaseHours: 72,
    /** A sale is paid out only once its charge is this old, so Stripe has settled the funds. */
    settleDays: 3,
  },

  payments: {
    /** A winner whose card fails has this long to fix it before the second-highest bidder gets the offer. */
    failedChargeGraceHours: 24,
    /** The runner-up has this long to take a second-chance offer. */
    secondChanceOfferHours: 24,
    /** Backup for the order timers: charges, deadlines and transfers a lost event missed. */
    sweepCron: "*/15 * * * *",
    /** The sweep charges an order still awaiting payment after this long (its event was lost). */
    sweepChargeAfterSeconds: 120,
    /** Longest note a buyer can attach to "not as described". */
    problemNoteMaxLength: 1000,
  },

  closingNight: {
    /** Defaults for a new metro; each metro stores its own schedule. Sunday = 0 (JS getDay()). */
    defaultWeekday: 0,
    defaultStartLocalTime: "19:00",
    defaultEndLocalTime: "21:00",
    defaultTimeZone: "America/Chicago",
    /** Items close one per minute. */
    slotIntervalSeconds: 60,
    /** New listings default to the next Closing Night at least this far out. */
    minDaysBeforeClosingNight: 3,
    /** An unsold item relists into the Closing Night this many days later ("next week"). */
    relistAfterDays: 7,
    /**
     * Backup for the per-auction closing timers: how often a sweep closes anything overdue.
     * Inngest's free tier is 50,000 runs and steps a month, then jobs pause. The three sweeps
     * run without steps: about 16,000 a month between them (`sweeps.test.ts` holds them to it).
     */
    sweepCron: "*/5 * * * *",
    /** Closing timers sleep at most this long per step (Inngest's free tier caps a sleep at 7 days). */
    maxSleepDays: 6,
  },

  bids: {
    /** Accepted bids per person, across all auctions (SPEC "Rate-limit … bidding"). */
    maxPerMinute: 6,
    maxPerHour: 60,
  },

  softClose: {
    /** A bid inside this window before ends_at extends the auction… */
    windowSeconds: 120,
    /** …to this many seconds after the bid. */
    extendToSeconds: 120,
  },

  /**
   * Minimum raise over the current price, by price band. Bands are checked in order;
   * a price below `belowCents` uses that band's step. Spec: $1 under $20, $2 under $100, $5 above.
   */
  bidIncrements: [
    { belowCents: 2000, stepCents: 100 },
    { belowCents: 10000, stepCents: 200 },
    { belowCents: Number.POSITIVE_INFINITY, stepCents: 500 },
  ],

  pricing: {
    /** Default visible starting price. Sellers may set a higher one; there are no hidden reserves. */
    defaultStartPriceCents: 100,
    freeItemStartPriceCents: 0,
    /**
     * Brand-name items at or above this price (the start price, or the AI's suggested price)
     * need tag, interior and serial photos plus an authenticity confirmation.
     */
    brandedItemProofThresholdCents: 5000,
    /** Upper bound on a seller's custom visible start, to catch typos ($100,000 for $100). */
    maxStartPriceCents: 500_000,
  },

  radius: {
    defaultMiles: 15,
    minMiles: 5,
    maxMiles: 50,
    /** Fewer results than this inside the radius → widen automatically and say so. */
    autoWidenBelowResults: 12,
    /** The slider and auto-widen move in steps of this size (15 → 20 → 25 … 50). */
    stepMiles: 5,
    /** "Use my location" maps to the nearest zip centroid within this distance, or fails. */
    nearestZipMaxMiles: 25,
  },

  wall: {
    /** "Nice Finds": the seller set a starting price at least this high (Decisions log, Nov 27). */
    niceFindMinStartCents: 1000,
    /** The landing page's live strip of real auctions. */
    liveStripCount: 8,
  },

  metros: {
    /** Unused since every metro is open (Decisions log, Nov 29, 2026); kept for the column. */
    listingsToOpen: 50,
    /**
     * The first zip used outside every metro gets a metro of its own, centered there, covering
     * zips this close that have no metro yet ("Los Angeles, CA").
     */
    automaticServiceRadiusMiles: 25,
  },

  listings: {
    maxPhotosItem: 8,
    maxPhotosLot: 12,
    maxPhotosFree: 8,
    /** After this many unsold runs the seller is asked: make it free, bundle it, or end it. */
    unsoldRunsBeforePrompt: 2,
    /** What happens to an unsold auction unless the seller picks otherwise. */
    defaultUnsoldAction: "relist_once",
    titleMaxLength: 80,
    descriptionMaxLength: 1000,
    whyItsHereMaxLength: 500,
    lotContentsMaxLength: 1000,
    lotMaxItemCount: 500,
    /** The street line of the pickup address (number, street, unit); city and zip come from the zip. */
    pickupAddressMaxLength: 120,
  },

  images: {
    /** Server rejects anything larger. */
    maxUploadBytes: 15 * 1024 * 1024,
    /** Client resizes to this long edge before upload. */
    clientMaxLongEdgePx: 2048,
    clientJpegQuality: 0.8,
    /** Served sizes, generated on demand by the CDN. */
    sizes: { thumbPx: 400, cardPx: 800, fullPx: 1600 },
  },

  freeItems: {
    /** No deposit in V1; this many free-item no-shows pauses claiming… */
    noShowsBeforePause: 2,
    /** …for this long. */
    claimPauseDays: 30,
  },

  messages: {
    /** Chat between a paid winner and the seller. */
    maxLength: 1000,
    /** Messages per person, across all chats (SPEC "Rate-limit … messaging"). */
    maxPerMinute: 10,
    maxPerHour: 120,
    /** Chat turns read-only this long after pickup (or the money's release). */
    openDaysAfterPickup: 14,
    /** Backup for live updates: the open chat checks for new messages this often. */
    pollSeconds: 20,
  },

  ratings: {
    /** Both sides can rate for this long after pickup (or the money's release). */
    openDays: 30,
    /** The optional note with a rating; public, so it goes through the contact filter. */
    noteMaxLength: 280,
  },

  /**
   * Rate limits for actions that don't count their own rows (bids, messages, questions and reports
   * do). Each is `max` tries per `windowSeconds`, per person or per hashed IP.
   */
  rateLimits: {
    /** Sign-in emails: per address and per IP (Supabase Auth also limits; Turnstile stops bots). */
    signInEmail: { max: 5, windowSeconds: 3600 },
    signInEmailIp: { max: 20, windowSeconds: 3600 },
    /** Typing the 6-digit sign-in code. */
    signInCode: { max: 10, windowSeconds: 900 },
    /** Texting a phone code costs money (Twilio): per account and per IP. */
    phoneCodeSend: { max: 5, windowSeconds: 3600 },
    phoneCodeSendIp: { max: 15, windowSeconds: 3600 },
    phoneCodeCheck: { max: 10, windowSeconds: 3600 },
    /** Selling: new drafts, photo uploads and posts per member per day. */
    newDraft: { max: 40, windowSeconds: 86_400 },
    photoUpload: { max: 300, windowSeconds: 86_400 },
    postListing: { max: 30, windowSeconds: 86_400 },
    /** "New message" notices: one an hour per chat and person, however many messages arrive. */
    messageNotice: { max: 1, windowSeconds: 3600 },
    /** "I want it" taps. */
    wantTap: { max: 60, windowSeconds: 3600 },
    /** Messages to us from the Help page, per member per day. */
    supportMessage: { max: 5, windowSeconds: 86_400 },
  },

  biddingFlags: {
    /** Look at activity this far back. */
    lookbackDays: 60,
    /** "Bids only on one seller": an account this new… */
    newAccountDays: 30,
    /** …with at least this many bids, all on one seller's items. */
    oneSellerMinBids: 3,
    /** "Pushes prices then loses": closed auctions bid on and lost, mostly one seller's. */
    runUpMinLosses: 3,
    runUpOneSellerSharePercent: 80,
    /** "Repeat non-payer": wins cancelled because the payment was never fixed. */
    nonPaymentsToFlag: 2,
    /** "Keeps withdrawing": items pulled after bids or a sale, within the lookback. */
    withdrawalsToFlag: 2,
    /** A dismissed flag stays hidden this long. */
    dismissDays: 90,
  },

  support: {
    /** A message from the Help page. */
    minLength: 10,
    maxLength: 2000,
  },

  questions: {
    /** Public questions on a listing (and the seller's answers). */
    minLength: 5,
    maxLength: 300,
    answerMaxLength: 500,
    /** Questions per person, across all listings (SPEC "Rate-limit … messaging"). */
    maxPerHour: 5,
  },

  pickup: {
    /** A missed pickup gets one reschedule; the next miss refunds the buyer and marks the no-show. */
    reschedulesAllowed: 1,
    /** After a missed pickup, the winner has this long to pick a new time, or the sale is undone. */
    rescheduleWithinHours: 48,
    /**
     * The winner picks from the seller's windows in the week after Closing Night and the week
     * after that (a late pick or a reschedule), …
     */
    optionWeeks: 2,
    /** …only times with at least this long left, … */
    minLeadHours: 1,
    /** …showing at most this many. */
    maxOptions: 8,
    /** Sellers offer pickup windows in the week after Closing Night (weekday + time block). */
    minWindows: 1,
    maxWindows: 6,
    /** Local hours (24h) for each block, in the metro's time zone. */
    blocks: {
      morning: { startHour: 9, endHour: 12 },
      afternoon: { startHour: 12, endHour: 17 },
      evening: { startHour: 17, endHour: 20 },
    },
  },

  accounts: {
    /** Public display names are trimmed and capped at this many characters. */
    displayNameMaxLength: 40,
    /**
     * Reject internet (VoIP) numbers with Twilio Lookup's line-type check before texting a code.
     * About $0.008 per lookup; turned on by the owner (Decisions log, Nov 20).
     */
    rejectVoipNumbers: true,
  },

  ai: {
    /**
     * Listing help and moderation (SPEC "Listing help", "Moderation"). Runs only when
     * ANTHROPIC_API_KEY is set. Claude Haiku 5.5: about 0.1¢ per listing (Decisions log, Nov 20).
     */
    model: "claude-haiku-5-5",
    /** Low effort: these are short extraction and classification calls. */
    effort: "low",
    /** Photos sent for a suggestion, each resized to this long edge. */
    maxPhotosForSuggestion: 4,
    photoLongEdgePx: 768,
  },

  notifications: {
    /** "Ending soon" goes out this long before ends_at. */
    endingSoonSeconds: 1 * HOUR_SECONDS,
    /** The pickup reminder goes out this long before the agreed time starts. */
    pickupReminderSeconds: 3 * HOUR_SECONDS,
    /** How often the reminder sweep looks (well inside Inngest's free tier). */
    sweepCron: "*/10 * * * *",
  },

  devFastClock: {
    /** FAST_CLOCK=1 (dev only): a new Closing Night starts this soon after it's needed… */
    closingNightStartsInSeconds: 10 * 60,
    /**
     * …and a listing joins it only while it's at least this far away, so every auction runs at
     * least this long; after that, listings (and relists) start the next fast night.
     */
    auctionDurationSeconds: 5 * 60,
  },
} as const;

export type MarketplaceConfig = typeof marketplaceConfig;
export type UnsoldAction = "relist_once" | "drop_to_free" | "end";
