export const UPGRADE_PLACEMENT_KEY = "nextmovie_results_upgrade_placement";
export const PENDING_SAVED_PICK_KEY = "nextmovie_pending_saved_pick";

export type SavedPick = { id: number; title: string; kind: "movie" | "show" };

export function trackResults(action: string, placement: string, detail?: string) {
  const windowWithAnalytics = window as Window & {
    gtag?: (command: string, event: string, data: Record<string, string>) => void;
  };
  windowWithAnalytics.gtag?.("event", `results_${action}`, {
    placement,
    transport_type: "beacon",
    ...(detail ? { detail } : {}),
  });
}

export function rememberUpgradePlacement(placement: string) {
  try { sessionStorage.setItem(UPGRADE_PLACEMENT_KEY, placement); } catch {}
}

export function getUpgradePlacement() {
  try { return sessionStorage.getItem(UPGRADE_PLACEMENT_KEY); } catch { return null; }
}
