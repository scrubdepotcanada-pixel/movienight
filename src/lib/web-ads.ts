/**
 * Website ad settings. Display ads appear once the ad-unit slot ids from AdSense
 * (Ads > By ad unit) are set in NEXT_PUBLIC_ADSENSE_RESULTS_SLOT / NEXT_PUBLIC_ADSENSE_CONTENT_SLOT.
 * Rewarded ads use Google's public sample unit until NEXT_PUBLIC_GAM_REWARDED_UNIT is set.
 */
export const ADSENSE_CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT || "ca-pub-7449494514130870";
export const ADSENSE_RESULTS_SLOT = process.env.NEXT_PUBLIC_ADSENSE_RESULTS_SLOT || "";
export const ADSENSE_CONTENT_SLOT = process.env.NEXT_PUBLIC_ADSENSE_CONTENT_SLOT || "";
export const REWARDED_UNIT = process.env.NEXT_PUBLIC_GAM_REWARDED_UNIT || "";
/** Google's public sample unit never counts: without a real unit there is no "watch an ad" option at all. */
export const REWARDED_ADS_ENABLED = /^\/\d+\//.test(REWARDED_UNIT) && !REWARDED_UNIT.startsWith("/22639388115/");

const ADULT_RATINGS = ["R", "NC-17", "ALL"];

/** Rewarded ads mirror the iPhone app: adult profiles, plus the shared Whole Family screen (child-directed). */
export function adsAllowedFor(audience: { age?: number | null; maxRating?: string | null }) {
  if (audience.age != null && audience.age < 18) return false;
  return ADULT_RATINGS.includes(String(audience.maxRating ?? ""));
}

type GoogleTag = {
  cmd: Array<() => void>;
  pubads: () => {
    addEventListener: (type: string, listener: (event: RewardedEvent) => void) => void;
    removeEventListener?: (type: string, listener: (event: RewardedEvent) => void) => void;
    setPrivacySettings: (settings: Record<string, unknown>) => void;
  };
  defineOutOfPageSlot: (unit: string, format: unknown) => GoogleSlot | null;
  enums: { OutOfPageFormat: { REWARDED: unknown }; TagForAgeTreatment?: { CHILD: unknown } };
  enableServices: () => void;
  display: (slot: GoogleSlot) => void;
  destroySlots: (slots: GoogleSlot[]) => void;
};
type GoogleSlot = { addService: (service: unknown) => GoogleSlot };
type RewardedEvent = { slot: GoogleSlot; isEmpty?: boolean; makeRewardedVisible?: () => void };

let gptLoading: Promise<GoogleTag | null> | null = null;

function loadGpt(): Promise<GoogleTag | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (gptLoading) return gptLoading;
  gptLoading = new Promise((resolve) => {
    const w = window as unknown as { googletag?: GoogleTag };
    w.googletag = w.googletag || ({ cmd: [] } as unknown as GoogleTag);
    const script = document.createElement("script");
    script.src = "https://securepubads.g.doubleclick.net/tag/js/gpt.js";
    script.async = true;
    script.onload = () => resolve(w.googletag ?? null);
    script.onerror = () => { gptLoading = null; resolve(null); };
    document.head.appendChild(script);
  });
  return gptLoading;
}

/**
 * Shows one rewarded ad. Resolves "granted" only when Google reports the reward was earned;
 * "closed" if the viewer closed it early, "unavailable" if no ad could be shown.
 */
export async function showRewardedAd(childDirected = false): Promise<"granted" | "closed" | "unavailable"> {
  if (!REWARDED_ADS_ENABLED) return "unavailable";
  const googletag = await loadGpt();
  if (!googletag) return "unavailable";
  return new Promise((resolve) => {
    let granted = false;
    let settled = false;
    let slot: GoogleSlot | null = null;
    const finish = (result: "granted" | "closed" | "unavailable") => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (slot) googletag.destroySlots([slot]);
      resolve(result);
    };
    const timer = setTimeout(() => finish("unavailable"), 15000);
    googletag.cmd.push(() => {
      slot = googletag.defineOutOfPageSlot(REWARDED_UNIT, googletag.enums.OutOfPageFormat.REWARDED);
      if (!slot) return finish("unavailable");
      slot.addService(googletag.pubads());
      const pubads = googletag.pubads();
      // No consent platform yet, so only non-personalized ads. Family screens use Google's child
      // age treatment (TFAT), which replaced the deprecated childDirectedTreatment flag.
      pubads.setPrivacySettings(childDirected
        ? { nonPersonalizedAds: true, tagForAgeTreatment: googletag.enums.TagForAgeTreatment?.CHILD ?? 1 }
        : { nonPersonalizedAds: true });
      pubads.addEventListener("rewardedSlotReady", (event) => {
        if (event.slot !== slot) return;
        clearTimeout(timer);
        event.makeRewardedVisible?.();
      });
      pubads.addEventListener("rewardedSlotGranted", (event) => { if (event.slot === slot) granted = true; });
      pubads.addEventListener("rewardedSlotClosed", (event) => {
        if (event.slot === slot) finish(granted ? "granted" : "closed");
      });
      pubads.addEventListener("slotRenderEnded", (event) => {
        if (event.slot === slot && event.isEmpty) finish("unavailable");
      });
      googletag.enableServices();
      googletag.display(slot);
    });
  });
}

/** The viewer's local calendar date (YYYY-MM-DD). Rewarded unlocks last until local midnight. */
export function localDay(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** GA4 events for rewarded ads: reward_offer_view, reward_unlocked, reward_daily_cap. */
export function trackReward(event: "reward_offer_view" | "reward_unlocked" | "reward_daily_cap", feature: string) {
  try {
    (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag?.("event", event, { feature });
  } catch {}
}
