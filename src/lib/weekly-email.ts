import { Resend } from "resend";
import { WATCH_REGIONS } from "./watch-region";
import type { Item, PersonalPick, WeeklyContent } from "./weekly-newsletter";

const resend = new Resend(process.env.RESEND_API_KEY);
const FROM = "Next Movie <support@nextmovie.app>";
const SITE = "https://www.nextmovie.app";

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const longDate = (d: string | null) => d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "";
// Movies open their page; shows open Where to watch for that title (the site has no show pages).
const link = (i: Item) => i.kind === "movie" ? `${SITE}/movies/${i.id}` : `${SITE}/watch?type=show&q=${encodeURIComponent(i.title)}`;
const withRating = (i: Item, text: string) => (i.rating ? `${i.rating} · ` : "") + text;
const CAP_TEXT = { G: "G (little kids)", PG: "PG", "PG-13": "PG-13", R: "R" } as const;

function section(title: string, items: Item[], detail: (i: Item) => string) {
  if (!items.length) return "";
  const rows = items.map((i) => `
    <tr><td style="padding:8px 0;vertical-align:top;width:64px">
      ${i.poster ? `<a href="${link(i)}"><img src="${esc(i.poster)}" width="56" height="84" alt="" style="border-radius:8px;display:block"></a>` : ""}
    </td><td style="padding:8px 0 8px 12px;vertical-align:top">
      <a href="${link(i)}" style="color:#f3f4f6;font-weight:700;font-size:16px;text-decoration:none">${esc(i.title)}</a>
      <p style="margin:4px 0 0;color:#9ca3af;font-size:14px">${esc(withRating(i, detail(i)))}</p>
    </td></tr>`).join("");
  return `<h2 style="margin:28px 0 4px;font-size:18px;color:#c084fc">${esc(title)}</h2><table width="100%" cellpadding="0" cellspacing="0">${rows}</table>`;
}

export function weeklyContent(c: WeeklyContent, unsubscribe: string, pick: PersonalPick | null = null) {
  const country = WATCH_REGIONS[c.region] ?? c.region;
  const services = c.services.map((s) => s.name).join(", ") || "Netflix, Prime Video and Disney+";
  const blocks = [
    pick ? section("Your pick this week", [pick], (i) => `Because you liked ${(i as PersonalPick).because} · on ${i.services.join(", ")}`) : "",
    section(`New in theaters in ${country}`, c.theaters, (i) => `In theaters since ${longDate(i.date)}`),
    section("Coming soon to theaters", c.comingSoon, (i) => `Opens ${longDate(i.date)}`),
    c.leaving?.length ? section("Leaving soon", c.leaving, (i) => `Leaves ${i.services.join(", ")} ${longDate(i.date)}`) : "",
    section("New on your services", c.newOnServices, (i) => `${i.kind === "show" ? "New series" : "Now streaming"} on ${i.services.join(", ")}`),
  ].join("");
  const sources = ["Release dates and streaming availability from TMDB; streaming data by JustWatch."];
  if (c.leaving?.length) sources.push("Leaving dates reported by Watchmode; services can change them.");
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#0a0a0f;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#e5e7eb">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%">
<tr><td style="padding-bottom:20px;text-align:center;font-size:22px;font-weight:800;color:#a855f7">🎬 Next Movie · This week</td></tr>
<tr><td style="background:#111827;border:1px solid #1f2937;border-radius:20px;padding:28px">
<p style="margin:0;color:#d1d5db;font-size:15px">Your Friday guide for ${esc(country)} and ${esc(services)}. ${c.cap === "R" ? "Your profiles are all adults, so every rating is included." : `Family-safe: everything is rated ${CAP_TEXT[c.cap]} or lower, based on your youngest profile.`}</p>
${blocks}
<p style="margin:28px 0 0"><a href="${SITE}/" style="background:#7c3aed;color:#fff;padding:12px 18px;border-radius:12px;text-decoration:none;font-weight:700">Find tonight’s movie</a></p>
</td></tr>
<tr><td style="padding:20px 8px;color:#6b7280;font-size:12px;line-height:1.6;text-align:center">
${sources.map(esc).join("<br>")}<br>
You get this because you turned on weekly movie emails at nextmovie.app. Update your country and services in the app.<br>
<a href="${unsubscribe}" style="color:#d8b4fe">Unsubscribe in one click</a> · <a href="${SITE}/newsletter" style="color:#9ca3af">Email settings</a> · support@nextmovie.app
</td></tr></table></td></tr></table></body></html>`;
  const list = (title: string, items: Item[], detail: (i: Item) => string) =>
    items.length ? `\n${title}\n${items.map((i) => `- ${i.title}: ${detail(i)} ${link(i)}`).join("\n")}\n` : "";
  const text = `Next Movie · This week for ${country}\n` +
    (pick ? `\nYour pick this week: ${pick.title} (because you liked ${pick.because}) on ${pick.services.join(", ")} ${link(pick)}\n` : "") +
    list(`New in theaters in ${country}`, c.theaters, (i) => `in theaters since ${longDate(i.date)}`) +
    list("Coming soon to theaters", c.comingSoon, (i) => `opens ${longDate(i.date)}`) +
    list("Leaving soon", c.leaving ?? [], (i) => `leaves ${i.services.join(", ")} ${longDate(i.date)}`) +
    list("New on your services", c.newOnServices, (i) => `on ${i.services.join(", ")}`) +
    `\n${sources.join(" ")}\nUnsubscribe: ${unsubscribe}\n`;
  const lead = c.theaters[0]?.title ?? c.newOnServices[0]?.title;
  const subject = pick ? `Your pick this week: ${pick.title}` : lead ? `This week: ${lead} and more for movie night` : "This week’s movie night guide";
  return { subject, html, text, empty: !pick && !c.theaters.length && !c.comingSoon.length && !c.newOnServices.length && !c.leaving?.length };
}

export async function sendWeekly(c: WeeklyContent, email: string, token: string, hash: string, pick: PersonalPick | null = null) {
  const unsubscribe = `${SITE}/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
  const { subject, html, text } = weeklyContent(c, unsubscribe, pick);
  const result = await resend.emails.send({
    from: FROM, to: email, subject, html, text,
    // Gmail / Apple Mail one-click unsubscribe (RFC 8058).
    headers: { "List-Unsubscribe": `<${unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  }, { idempotencyKey: `weekly/${c.edition}/${hash}` });
  return Boolean(result.data?.id);
}
