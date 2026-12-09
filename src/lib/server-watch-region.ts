import { cookies } from "next/headers";
import { watchRegion, WATCH_REGION_COOKIE } from "./watch-region";

export async function getWatchRegion() {
  return watchRegion((await cookies()).get(WATCH_REGION_COOKIE)?.value);
}
