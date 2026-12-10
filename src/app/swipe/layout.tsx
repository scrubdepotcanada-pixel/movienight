import type { Metadata } from "next";
import { SITE_URL } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Family Swipe",
  description: "Everyone swipes on the same shortlist and Next Movie finds the movie your whole family agrees on.",
  alternates: { canonical: `${SITE_URL}/swipe` },
  robots: { index: false, follow: true },
};

export default function SwipeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
