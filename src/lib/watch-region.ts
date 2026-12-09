export const WATCH_REGION_COOKIE = "nextmovie_region";
export const WATCH_REGIONS = {
  US: "United States",
  CA: "Canada",
} as const;

export type WatchRegion = keyof typeof WATCH_REGIONS;

export function watchRegion(value?: string | null): WatchRegion {
  return value?.toUpperCase() === "CA" ? "CA" : "US";
}

export function watchRegionFromCookie(cookie: string): WatchRegion {
  const value = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${WATCH_REGION_COOKIE}=`));
  return watchRegion(value?.slice(WATCH_REGION_COOKIE.length + 1));
}
