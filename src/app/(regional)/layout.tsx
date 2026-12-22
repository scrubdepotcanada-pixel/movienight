import { WatchRegionProvider } from "@/components/WatchRegionProvider";
import { getWatchSettings } from "@/lib/server-watch-region";

// Resolve the visitor's region when entering the picker or catalog, even
// on a client navigation from a pre-rendered guide.
export default async function RegionalLayout({ children }: { children: React.ReactNode }) {
  return <WatchRegionProvider initial={await getWatchSettings()}>{children}</WatchRegionProvider>;
}
