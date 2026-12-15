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

// A mail scanner opening the link must not change a subscription.
export function GET() {
  return page(`<form method="post"><button style="font:inherit;padding:12px">Unsubscribe from movie picks</button></form>`);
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
    ? "<p>You’re unsubscribed from Next Movie’s movie picks.</p>"
    : '<p>This link has expired. <a style="color:#d8b4fe" href="/newsletter">Manage your email preferences</a>.</p>');
}
