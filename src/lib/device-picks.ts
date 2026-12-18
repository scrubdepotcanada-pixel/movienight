import type { SavedPick } from "./results-funnel";

const key = "nextmovie_device_picks_v1";
export const pickKey = (pick: SavedPick) => pick.kind + "-" + pick.id;
export function devicePicks(): SavedPick[] {
  const list = JSON.parse(localStorage.getItem(key) || "[]");
  if (!Array.isArray(list)) throw new Error("Saved picks unavailable");
  return list.filter(p => p && Number.isSafeInteger(p.id) && typeof p.title === "string" && ["movie","show"].includes(p.kind));
}
export function updateDevicePick(pick: SavedPick, remove = false) {
  const list = devicePicks().filter(p => pickKey(p) !== pickKey(pick));
  if (!remove) list.unshift(pick);
  localStorage.setItem(key, JSON.stringify(list));
  return list;
}
