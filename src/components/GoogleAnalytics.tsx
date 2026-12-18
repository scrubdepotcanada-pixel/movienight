"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";

const GA_ID = "G-322V3KQPHK";

export default function GoogleAnalytics() {
  const pathname = usePathname();

  // Don't track admin page visits
  if (pathname?.startsWith("/admin")) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
        strategy="afterInteractive"
      />
      <Script id="gtag-init" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
var ui = document.documentElement.lang.split('-')[0];
var entry = ui;
try {
  if (!sessionStorage.nextmovie_entry_language) sessionStorage.nextmovie_entry_language = ui;
  entry = sessionStorage.nextmovie_entry_language;
} catch {}
gtag('set', {ui_language: ui, entry_language: entry});
gtag('config', '${GA_ID}');
function recordNewAccount() {
  if (document.cookie.split('; ').includes('nm_new_signup=1')) {
    document.cookie = 'nm_new_signup=; path=/; max-age=0; secure; samesite=lax';
    gtag('event', 'sign_up', {method:'Google'});
  }
}
recordNewAccount();
[1500,5000,15000].forEach(function(ms){setTimeout(recordNewAccount, ms);});
try {
  if (!sessionStorage.nextmovie_visit) {
    gtag('event', 'movie_visit', {visit_type: localStorage.nextmovie_visited ? 'returning' : 'first'});
    var elapsed = Date.now() - Number(localStorage.nextmovie_last_visit);
    if (elapsed >= 86400000 && elapsed <= 604800000) gtag('event','return_within_week');
    localStorage.nextmovie_last_visit = String(Date.now());
    sessionStorage.nextmovie_visit = '1';
    localStorage.nextmovie_visited = '1';
  }
} catch {}`}
      </Script>
    </>
  );
}
