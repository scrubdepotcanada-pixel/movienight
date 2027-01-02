import db from "@/lib/db";

const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};

function page(content: string) {
  return new Response(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="robots" content="noindex"><title>Next Movie emails</title></head>
    <body style="background:#090b19;color:white;font:18px system-ui;margin:10% auto;padding:24px;max-width:540px">
    <h1>Next Movie</h1>${content}</body></html>`, { headers });
}

// One click for people: the page submits itself. Mail scanners that only fetch links (no JavaScript)
// don't change anything; Gmail and Apple Mail use the List-Unsubscribe-Post header instead.
export function GET() {
  return page(`<form id="u" method="post"><p>Unsubscribing…</p><noscript><button style="font:inherit;padding:12px">Unsubscribe from Next Movie emails</button></noscript></form>
    <script>document.getElementById("u").submit()</script>`);
}

export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  if (!token || !/^[a-f0-9-]{36}$/.test(token)) return new Response("Invalid link", { status: 400 });
  const result = await db.execute({
    sql: `UPDATE newsletter_subscriptions SET unsubscribed_at = COALESCE(unsubscribed_at, CURRENT_TIMESTAMP)
          WHERE token = ? RETURNING token`,
    args: [token],
  });
  return page(result.rows.length
    ? '<p>You’re unsubscribed from Next Movie emails. <a style="color:#d8b4fe" href="/newsletter">Changed your mind?</a></p>'
    : '<p>This link has expired. <a style="color:#d8b4fe" href="/newsletter">Manage your email preferences</a>.</p>');
}
