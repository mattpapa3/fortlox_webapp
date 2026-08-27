'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';

export default function CookieBanner() {
  const [isVisible, setIsVisible] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    const consent = localStorage.getItem('fortlox_cookie_consent');
    if (!consent) {
      // Subtle delay for smooth entrance animation
      const timer = setTimeout(() => {
        setIsVisible(true);
      }, 750);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleAcceptAll = () => {
    localStorage.setItem('fortlox_cookie_consent', 'all');
    setIsVisible(false);
    // If Google Analytics (gtag) is present, update consent
    if (typeof window !== 'undefined' && (window as any).gtag) {
      (window as any).gtag('consent', 'update', {
        analytics_storage: 'granted',
        ad_storage: 'granted',
      });
    }
  };

  const handleEssentialOnly = () => {
    localStorage.setItem('fortlox_cookie_consent', 'essential');
    setIsVisible(false);
    // If Google Analytics (gtag) is present, update consent
    if (typeof window !== 'undefined' && (window as any).gtag) {
      (window as any).gtag('consent', 'update', {
        analytics_storage: 'denied',
        ad_storage: 'denied',
      });
    }
  };

  if (!isMounted || !isVisible) {
    return null;
  }

  return (
    <aside
      aria-label="Cookie Consent Notice"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-50 animate-in fade-in slide-in-from-bottom-5 duration-300"
    >
      <div className="bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-2xl rounded-2xl p-5 text-slate-800 ring-1 ring-black/5">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0 text-xl shadow-xs">
            🍪
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-bold text-slate-900 tracking-tight">
              We value your privacy
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              We use cookies to enhance your browsing experience, secure your account, and analyze site traffic. You can read our{' '}
              <Link
                href="/cookies"
                className="font-semibold text-blue-600 hover:text-blue-700 underline underline-offset-2 transition"
              >
                Cookie Policy
              </Link>{' '}
              and{' '}
              <Link
                href="/privacy"
                className="font-semibold text-blue-600 hover:text-blue-700 underline underline-offset-2 transition"
              >
                Privacy Policy
              </Link>.
            </p>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleEssentialOnly}
            className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 rounded-lg transition"
          >
            Essential Only
          </button>
          <button
            type="button"
            onClick={handleAcceptAll}
            className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 shadow-sm shadow-blue-500/20 rounded-lg transition"
          >
            Accept All
          </button>
        </div>
      </div>
    </aside>
  );
}
