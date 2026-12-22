import IranianGuide, { iranMetadata } from "@/components/IranianGuide";

export const metadata = iranMetadata("en");

export default function Page() {
  return <IranianGuide lang="en" />;
}
