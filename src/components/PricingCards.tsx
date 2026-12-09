"use client";

import { useEffect, useState } from "react";
import type { PremiumStatus } from "@/lib/premium";
import { useSession, signIn } from "next-auth/react";

const planLabels = {
  monthly: "Monthly plan",
  yearly: "Yearly plan",
  lifetime: "Lifetime plan",
  gifted: "Gifted access",
} as const;

type BillingStatus = PremiumStatus & { renewalAt: string | null; isAdmin: boolean };

function formatDate(date: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(new Date(date));
}

export default function PricingCards() {
  const { data: session, status } = useSession();
  return (
    <PricingOptions
      key={session?.user?.id ?? status}
      signedIn={status === "authenticated"}
      sessionLoading={status === "loading"}
    />
  );
}

function PricingOptions({ signedIn, sessionLoading }: { signedIn: boolean; sessionLoading: boolean }) {
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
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

  async function openBilling(path: string, selection: string, plan?: string) {
    setLoading(selection);
    setError(null);
    try {
      if (!signedIn) {
        await signIn("google", { redirectTo: "/premium" });
        return;
      }

      const res = await fetch(path, {
        method: "POST",
        ...(plan && {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plan }),
        }),
      });

      const data = await res.json().catch(() => null);
      if (res.ok && typeof data?.url === "string") {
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

  const handleCheckout = (plan: string) => openBilling("/api/stripe/checkout", plan, plan);
  const handlePortal = () => openBilling("/api/stripe/portal", "portal");
  const busy = loading !== null || sessionLoading;
  const premiumActive = billing?.isPremium === true;
  const checkoutDisabled = busy || premiumActive || (signedIn && !billing);

  function checkoutLabel(plan: "monthly" | "yearly" | "lifetime") {
    if (loading === plan) return "Opening checkout…";
    if (premiumActive) return billing.plan === plan ? "Current plan" : "Premium already active";
    if (sessionLoading || (signedIn && !billing)) {
      return statusError ? "Premium status unavailable" : "Checking Premium status…";
    }
    if (plan === "lifetime") return signedIn ? "Buy Lifetime" : "Sign in to buy";
    return signedIn ? "Subscribe" : "Sign in to subscribe";
  }

  return (
    <div>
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
            onClick={() => { setStatusError(false); setAttempt((value) => value + 1); }}
          >
            Try again
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto mb-6">
        {/* Monthly */}
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-2xl p-6 text-center">
          <p className="text-gray-400 text-sm mb-1">Monthly</p>
          <p className="text-white text-4xl font-bold">$4.99</p>
          <p className="text-gray-500 text-xs mt-1 mb-6">per month</p>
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
            Save 17%
          </span>
          <p className="text-purple-300 text-sm mb-1">Yearly</p>
          <p className="text-white text-4xl font-bold">$49.99</p>
          <p className="text-gray-500 text-xs mt-1 mb-1">per year</p>
          <p className="text-purple-400 text-xs mb-5">$4.17/month</p>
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
          <p className="text-white text-4xl font-bold">$99.99</p>
          <p className="text-gray-500 text-xs mt-1 mb-1">one-time</p>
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

      {error && (
        <p role="alert" className="mx-auto mb-4 max-w-3xl text-center text-sm text-red-300">
          {error}
        </p>
      )}
      <p className="text-center text-gray-600 text-xs">
        Cancel anytime. No questions asked.
        {signedIn && (
          <>
            {" · "}
            <button onClick={handlePortal} disabled={busy} className="text-purple-400 hover:text-purple-300 transition-colors">
              Manage billing
            </button>
          </>
        )}
      </p>
    </div>
  );
}
