"use client";

import { useRouter } from "next/navigation";

interface PremiumModalProps {
  onClose: () => void;
  feature?: string;
  onPlans?: () => void;
  featureTitle?: string;
}

export default function PremiumModal({ onClose, feature, onPlans, featureTitle }: PremiumModalProps) {
  const router = useRouter();

  return (
    <div className="fixed inset-0 z-[210] flex items-end justify-center px-4 pb-4 sm:items-center sm:pb-0">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Unlock Premium" className="relative bg-gray-900 border border-gray-700/50 rounded-3xl max-w-sm w-full p-6 shadow-2xl shadow-purple-900/30">
        <button aria-label="Close" onClick={onClose} className="absolute top-4 right-4 text-gray-500 hover:text-white text-xl">
          &times;
        </button>

        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/popcorn--king.png" alt="" className="w-20 h-20 mx-auto mb-3 object-contain" />
          <div className="inline-flex items-center gap-1 bg-gradient-to-r from-purple-600 to-pink-600 text-white text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full mb-3">
            Premium
          </div>
          <h2 className="text-xl font-bold text-white mb-1">{featureTitle || "Unlock Premium"}</h2>
          {feature && (
            <p className="text-gray-400 text-sm mb-4">{feature}</p>
          )}
          {!feature && <div className="mb-4" />}

          <p className="mb-4 text-sm text-gray-300">
            <strong className="text-white">US$4.99/mo</strong> or <strong className="text-white">US$49.99/yr</strong>
          </p>

          <button
            onClick={() => { onPlans?.(); onClose(); router.push("/premium"); }}
            className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white py-3 rounded-2xl font-bold transition-all hover:scale-[1.02] mb-3"
          >
            {featureTitle ? "See Premium" : "See Plans & Features →"}
          </button>
          <button
            onClick={onClose}
            className="w-full bg-gray-800 hover:bg-gray-700 text-gray-300 py-2.5 rounded-2xl text-sm transition-colors"
          >
            Maybe later
          </button>
        </div>
      </div>
    </div>
  );
}
