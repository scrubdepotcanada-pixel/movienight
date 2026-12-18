"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useInNativeApp } from "@/lib/native-app";
import Link from "next/link";
import { getUpgradePlacement, rememberUpgradePlacement, trackResults } from "@/lib/results-funnel";
import type { PremiumStatus } from "@/lib/premium";
import { useSession, signIn } from "next-auth/react";

  const prices = {monthly:"Monthly · US$4.99/month",yearly:"Yearly · US$49.99/year",lifetime:"Lifetime · US$99.99 once",trial:"7 days free · No card or automatic renewal"};
  type Choice = keyof typeof prices;

const planLabels = {
  monthly: "Monthly plan",
  yearly: "Yearly plan",
  lifetime: "Lifetime plan",
  gifted: "Gifted access",
  trial: "7-day trial · No automatic charges",
} as const;

type BillingStatus = PremiumStatus & { verified:boolean; eligible:boolean; canManage:boolean; renewalAt: string | null; isAdmin: boolean };

function formatDate(date: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(new Date(date));
}

const BillingContext = createContext<{
  signedIn: boolean;
  sessionLoading: boolean;
  billing: BillingStatus | null;
  statusError: boolean;
  retry: () => void;
} | null>(null);

function usePremiumBilling() {
  const billing = useContext(BillingContext);
  if (!billing) throw new Error("Premium billing provider is missing");
  return billing;
}

export function PremiumBillingProvider({ children, className }: { children: ReactNode; className: string }) {
  const { data: session, status } = useSession();
  return (
    <BillingState
      key={session?.user?.id ?? status}
      signedIn={status === "authenticated"}
      sessionLoading={status === "loading"}
    >
      <div className={className}>{children}</div>
    </BillingState>
  );
}

function BillingState({ signedIn, sessionLoading, children }: {
  signedIn: boolean;
  sessionLoading: boolean;
  children: ReactNode;
}) {
  const [billing, setBilling] = useState<BillingStatus | null>(null);
  const [statusError, setStatusError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    fetch("/api/premium?billing=1", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Premium status unavailable");
        const data: BillingStatus = await response.json();
        if (typeof data.isPremium !== "boolean") throw new Error("Invalid Premium status");
        if (!controller.signal.aborted) setBilling(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatusError(true);
      });
    return () => controller.abort();
  }, [signedIn, attempt]);

  function retry() {
    setStatusError(false);
    setAttempt((value) => value + 1);
  }

  return (
    <BillingContext.Provider value={{ signedIn, sessionLoading, billing, statusError, retry }}>
      {children}
    </BillingContext.Provider>
  );
}

export function PremiumHeaderAction() {
  const { signedIn, sessionLoading, billing } = usePremiumBilling();
  if (sessionLoading || (signedIn && billing?.isPremium !== false)) return null;

  return (
    <Link
      href="/?fresh=1"
      className="rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 px-5 py-2 text-sm font-bold text-white transition-all hover:from-purple-500 hover:to-pink-500"
    >
      Try It Free
    </Link>
  );
}

export default function PricingCards() {
  const { signedIn, sessionLoading, billing, statusError, retry } = usePremiumBilling();
  const {data:session}=useSession();
  const email=session?.user?.email;
  const [choice,choose]=useState<Choice|null>(null);
  useEffect(()=>{
    const plan=new URLSearchParams(location.search).get("review");
    if (plan && Object.hasOwn(prices,plan)) choose(plan as Choice);
  },[]);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function openBilling(path: string, selection: string, plan?: string) {
    setLoading(selection);
    setError(null);
    try {
      const placement = plan && plan!=="trial" ? getUpgradePlacement() || "premium_page" : null;
      if (!signedIn || !email || (plan==="trial" && !billing?.verified)) {
        if (placement) trackResults("signup_start", placement, plan);
        await signIn("google", { redirectTo: "/premium?review="+selection });
        return;
      }

      const res = await fetch(path, {
        method: "POST",
        ...(plan && {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plan, email }),
        }),
      });

      const data = await res.json().catch(() => null);
      if (res.ok && data?.started && plan==="trial") {
        trackResults("trial_start", getUpgradePlacement() || "premium_page", "trial");
        window.location.replace("/premium");
        return;
      }
      if (res.ok && typeof data?.url === "string") {
        if (placement) {
          rememberUpgradePlacement(placement);
          trackResults("subscribe_start", placement, plan);
          try { sessionStorage.setItem("nextmovie_results_checkout_started", "1"); } catch {}
        }
        window.location.assign(data.url);
        return;
      }

      const message = data?.error || `Billing returned an unexpected response (${res.status}).`;
      setError(data?.reference ? `${message} Reference: ${data.reference}` : message);
    } catch {
      setError("Couldn’t connect to billing. Please try again.");
    } finally {
      setLoading(null);
    }
  }

  const inApp = useInNativeApp();
  const handleCheckout = (plan: Choice) => {setError(null);choose(plan);};
  const handlePortal = () => openBilling("/api/stripe/portal", "portal");
  const busy = loading !== null || sessionLoading;
  const premiumActive = billing?.isPremium === true;
  const checkoutDisabled = busy || (premiumActive && billing?.plan!=="trial") || (signedIn && !billing);

  function checkoutLabel(plan: "monthly" | "yearly" | "lifetime") {
    if (premiumActive && billing.plan!=="trial") return billing.plan === plan ? "Current plan" : "Premium already active";
    return {monthly:"Review monthly plan",yearly:"Review yearly plan",lifetime:"Review lifetime plan"}[plan];
  }

  return (
    <div>
      {!sessionLoading && (!signedIn || billing?.eligible) && <div className="mb-5 text-center">
        <button disabled={busy} className="rounded-full bg-purple-700 px-5 py-3 font-semibold" onClick={()=>handleCheckout("trial")}>Try Premium free for 7 days</button>
        <p className="mt-2 text-sm text-gray-300">Once per eligible Google account. No card. Ends automatically.</p>
      </div>}
      {choice && (!inApp || choice==="trial") && !sessionLoading && (!signedIn || billing) && (!premiumActive || billing?.plan==="trial") &&
        <div className="fixed inset-0 z-[200] grid place-items-center bg-black/80 p-5">
          <section role="dialog" aria-modal="true" aria-label="Review Premium" className="max-h-[90dvh] w-full max-w-sm space-y-4 overflow-y-auto rounded-2xl bg-gray-900 p-6 text-white">
            <h2 className="text-xl font-bold">Review Premium</h2>
            <p>{prices[choice]}</p>
            {signedIn && email ? <p className="break-words">Premium account <strong>{email}</strong></p> : <p>Sign in or create a free Google account first. You’ll review the email before continuing.</p>}
            {(choice==="monthly" || choice==="yearly") && <p className="text-sm text-gray-300">Renews automatically until you cancel in Manage billing.</p>}
            {choice!=="trial" && <p className="text-sm text-gray-300">Stripe may display a converted price in your local currency. Check the final amount before paying.{billing?.plan==="trial" && " Payment starts immediately."}</p>}
            {choice==="trial" && signedIn && !billing?.eligible ? <p>This account is ineligible for a trial.</p> :
              <button disabled={busy} className="rounded-lg bg-purple-700 px-4 py-3 font-bold" onClick={()=>openBilling(choice==="trial"?"/api/premium/trial":"/api/stripe/checkout",choice,choice)}>
              {busy?"Please wait…":!signedIn || !email?"Continue with Google":choice==="trial" ? billing?.verified?"Start my free trial":"Verify with Google":"Continue to Stripe"}</button>}
            <button className="ms-4 underline" disabled={busy} onClick={()=>{choose(null);setError(null);history.replaceState(history.state,"","/premium");}}>Cancel</button>
            {error && <p role="alert">{error}</p>}
          </section>
        </div>}
      {premiumActive && (
        <div role="status" className="mx-auto mb-6 max-w-3xl rounded-2xl border border-green-700/50 bg-green-950/40 p-4 text-center">
          <p className="font-semibold text-green-200">Premium active</p>
          {billing.plan && <p className="mt-1 text-sm text-gray-200">{planLabels[billing.plan]}</p>}
          {billing.renewalAt ? (
            <p className="text-sm text-gray-300">Next renewal {formatDate(billing.renewalAt)}</p>
          ) : billing.expiresAt && billing.plan !== "lifetime" ? (
            <p className="text-sm text-gray-300">Access through {formatDate(billing.expiresAt)}</p>
          ) : null}
          {billing.isAdmin && <p className="mt-2 text-xs text-gray-400">Admin access</p>}
        </div>
      )}
      {statusError && (
        <div className="mb-6 text-center text-sm text-red-300">
          <p role="alert">We couldn’t check your Premium status.</p>
          <button
            type="button"
            className="mt-1 underline"
            onClick={retry}
          >
            Try again
          </button>
        </div>
      )}
      {/* App Store rules: paid plans in the iPhone app must go through Apple in-app purchase, not Stripe. */}
      {inApp ? (
        <p className="mx-auto mb-6 max-w-3xl rounded-2xl border border-gray-700 bg-gray-900 p-5 text-center text-sm text-gray-300">
          Premium plans are coming to the App Store soon. If you already have Premium, it’s active here too.
        </p>
      ) : (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto mb-6">
        {/* Monthly */}
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-2xl p-6 text-center">
          <p className="text-gray-400 text-sm mb-1">Monthly</p>
          <p className="text-white text-4xl font-bold">US$4.99</p>
          <p className="text-gray-300 text-xs mt-1 mb-6">per month</p>
          <button
            onClick={() => handleCheckout("monthly")}
            disabled={checkoutDisabled}
            className="w-full bg-gray-700 hover:bg-gray-600 text-white py-3 rounded-xl font-semibold transition-colors disabled:opacity-50"
          >
            {checkoutLabel("monthly")}
          </button>
        </div>

        {/* Yearly — featured */}
        <div className="bg-purple-950/50 border-2 border-purple-500 rounded-2xl p-6 text-center relative">
          <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-green-600 text-white text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-wider">
            Most popular · Save 17%
          </span>
          <p className="text-purple-300 text-sm mb-1">Yearly</p>
          <p className="text-white text-4xl font-bold">US$49.99</p>
          <p className="text-gray-300 text-xs mt-1 mb-1">per year</p>
          <p className="text-purple-400 text-xs mb-5">US$4.17/month</p>
          <button
            onClick={() => handleCheckout("yearly")}
            disabled={checkoutDisabled}
            className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white py-3 rounded-xl font-bold transition-all hover:scale-[1.02] disabled:opacity-50"
          >
            {checkoutLabel("yearly")}
          </button>
        </div>

        {/* Lifetime */}
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-2xl p-6 text-center">
          <p className="text-gray-400 text-sm mb-1">Lifetime</p>
          <p className="text-white text-4xl font-bold">US$99.99</p>
          <p className="text-gray-300 text-xs mt-1 mb-1">one-time</p>
          <p className="text-green-400 text-xs mb-5">Pay once, keep forever</p>
          <button
            onClick={() => handleCheckout("lifetime")}
            disabled={checkoutDisabled}
            className="w-full bg-gray-700 hover:bg-gray-600 text-white py-3 rounded-xl font-semibold transition-colors disabled:opacity-50"
          >
            {checkoutLabel("lifetime")}
          </button>
        </div>
      </div>
      )}

      {error && (
        <p role="alert" className="mx-auto mb-4 max-w-3xl text-center text-sm text-red-300">
          {error}
        </p>
      )}
      {signedIn && billing?.canManage && !inApp && (
        <p className="text-center text-sm">
          <button onClick={handlePortal} disabled={busy} className="text-purple-300 hover:text-white">
            Manage billing
          </button>
        </p>
      )}
    </div>
  );
}
