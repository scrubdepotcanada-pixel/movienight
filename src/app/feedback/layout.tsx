import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = {
  ...pageMetadata({
    path: "/feedback",
    title: "Share Feedback",
    description: "Tell Next Movie what worked or share an idea for a better family movie night.",
  }),
  robots: { index: false, follow: true, googleBot: { index: false, follow: true } },
};

export default function FeedbackLayout({ children }: { children: ReactNode }) {
  return children;
}
