import { notFound } from "next/navigation";
import IranianGuide, { iranMetadata } from "@/components/IranianGuide";
import { translated } from "@/lib/locales";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props) {
  const { lang } = await params;
  if (!translated(lang)) notFound();
  return iranMetadata(lang);
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!translated(lang)) notFound();
  return <IranianGuide lang={lang} />;
}
