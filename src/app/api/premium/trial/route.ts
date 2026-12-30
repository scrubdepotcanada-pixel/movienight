import {auth} from "@/auth";
import db from "@/lib/db";
import {getOrCreateFamily,isAdminEmail} from "@/lib/session";
import {isLikelyBotEmail} from "@/lib/bot-signups";

export async function POST(req:Request) {
  const session=await auth();
  if (!session?.user?.id || !session.user.email || !("verifiedForTrial" in session) || session.verifiedForTrial!==true)
    return Response.json({error:"Verify your Google account first."},{status:401});
  const body=await req.json().catch(()=>null);
  if (body?.email!==session.user.email || isAdminEmail(session.user.email))
    return Response.json({error:"Check your account and Premium status."},{status:403});
  // Automated sign-ups (lib/bot-signups.ts) can't start a free trial; they can still buy Premium.
  if (isLikelyBotEmail(session.user.email))
    return Response.json({error:"This account can't start a free trial. Premium plans are still available."},{status:403});
  const family=await getOrCreateFamily();
  if (!family) return Response.json({error:"Account unavailable."},{status:409});
  const args=[family,session.user.id];
  // One write transaction. Never overwrite a subscription, gift or admin grant.
  const [claim]=await db.batch([
    {sql:`UPDATE families SET subscription_plan='trial', premium_until=strftime('%Y-%m-%dT%H:%M:%fZ','now','+7 days')
      WHERE id=? AND google_id=? AND subscription_plan IS NULL AND premium_until IS NULL
      AND NOT EXISTS (SELECT 1 FROM premium_trials WHERE family_id=? OR account_id=?)`,args:[...args,...args]},
    {sql:`INSERT INTO premium_trials(family_id,account_id) SELECT ?,? WHERE changes()=1`,args},
  ],"write");
  return claim.rowsAffected===1 ? Response.json({started:true}) :
    Response.json({error:"This account is not eligible for another trial."},{status:409});
}
