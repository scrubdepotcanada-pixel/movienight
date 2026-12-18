"use client";

import { useSyncExternalStore } from "react";

// Appended to the WebView user agent by mobile/capacitor.config.json.
export const NATIVE_APP_UA_TOKEN = "NextMovieApp/";

const subscribe = () => () => {};

// True inside the Next Movie iPhone app. Always false during server render and hydration.
export function useInNativeApp() {
  return useSyncExternalStore(
    subscribe,
    () => navigator.userAgent.includes(NATIVE_APP_UA_TOKEN),
    () => false,
  );
}
