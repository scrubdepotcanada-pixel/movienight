import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Saved Picks",
  robots: { index: false, follow: true },
};

export default function SavedPicksLayout({ children }: { children: React.ReactNode }) {
  return children;
}
