import { NextResponse, type NextRequest } from "next/server";
import { translated } from "@/lib/locales";

export function proxy(request: NextRequest) {
  const lang = request.nextUrl.pathname.split("/")[1];
  const headers = new Headers(request.headers);
  headers.set("x-nextmovie-language", translated(lang) ? lang : "en-US");
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/((?!api/|_next/|.*\\..*).*)"] };
