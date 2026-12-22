import IranianGuide, { iranMetadata } from "@/components/IranianGuide";

// English editorial content is independent of visitor cookies and location.
export const dynamic = "force-static";

export const metadata = iranMetadata("en");

export default function Page() {
  return <IranianGuide lang="en" />;
}
