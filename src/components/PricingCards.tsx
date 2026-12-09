"use client";

import { useState } from "react";
import { useSession, signIn } from "next-auth/react";

export default function PricingCards() {
  const { data: session, status } = useSession();
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function openBilling(path: string, selection: string, plan?: string) {
    setLoading(selection);
    setError(null);
    try {
      if (!session) {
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
  const busy = loading !== null || status === "loading";

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto mb-6">
        {/* Monthly */}
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-2xl p-6 text-center">
          <p className="text-gray-400 text-sm mb-1">Monthly</p>
          <p className="text-white text-4xl font-bold">$4.99</p>
          <p className="text-gray-500 text-xs mt-1 mb-6">per month</p>
          <button
            onClick={() => handleCheckout("monthly")}
            disabled={busy}
            className="w-full bg-gray-700 hover:bg-gray-600 text-white py-3 rounded-xl font-semibold transition-colors disabled:opacity-50"
          >
            {loading === "monthly" ? "..." : session ? "Subscribe" : "Sign in to subscribe"}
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
            disabled={busy}
            className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white py-3 rounded-xl font-bold transition-all hover:scale-[1.02] disabled:opacity-50"
          >
            {loading === "yearly" ? "..." : session ? "Subscribe" : "Sign in to subscribe"}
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
            disabled={busy}
            className="w-full bg-gray-700 hover:bg-gray-600 text-white py-3 rounded-xl font-semibold transition-colors disabled:opacity-50"
          >
            {loading === "lifetime" ? "..." : session ? "Buy Lifetime" : "Sign in to buy"}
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
        {session && (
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
