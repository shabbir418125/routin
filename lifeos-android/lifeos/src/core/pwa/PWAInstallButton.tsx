import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from './usePWAInstall';

export const PWAInstallButton: React.FC<{ label?: string }> = ({ label = 'Install App' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#7C5CFC] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#6D4AFF] whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4" />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#172033] px-4 py-2 text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4 text-[#7C5CFC]" />
        <span>{label}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] dark:border-[#243047] bg-white dark:bg-[#111827] p-6">
            <h3 className="text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {isIOS ? 'Install LifeOS on iPhone / iPad' : 'Install LifeOS on Android / Desktop'}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
              {isIOS
                ? '1. Tap the Share button in Safari.\n2. Scroll down and select Add to Home Screen.'
                : 'Open your browser menu (three dots) and choose "Install App" or "Add to Home Screen" to run LifeOS in standalone offline mode.'}
            </p>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 min-h-[44px] w-full rounded-xl bg-[#7C5CFC] py-2.5 text-sm font-medium text-white hover:bg-[#6D4AFF]"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};
