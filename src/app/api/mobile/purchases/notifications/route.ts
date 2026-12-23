import { initDB } from "@/lib/db";
import { recordApple, verifyApple } from "@/lib/apple-purchases";

export async function POST(req: Request) {
  const jws = (await req.json().catch(() => null))?.signedPayload;
  if (typeof jws !== "string" || jws.length > 128000) return new Response(null, { status: 400 });
  const tx = await verifyApple(jws, true);
  if (tx) {
    await initDB();
    await recordApple(tx);
  }
  return Response.json({ received: true });
}
