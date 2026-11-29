import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'full'
            ? 'w-full min-h-[44px] px-4 rounded-xl bg-[#0F766E] text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#0d655e] transition-colors'
            : 'min-h-[36px] px-2.5 rounded-xl bg-[#0F766E] text-white text-[11px] font-semibold flex items-center gap-1.5 hover:bg-[#0d655e] transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (variant === 'full') {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          <span>{isIOS ? 'Install on iOS' : 'How to Install'}</span>
        </button>

        {showGuide && (
          <div
            className="absolute inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Install VaultKeep app"
          >
            <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Install VaultKeep
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install instructions"
                  className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {isIOS ? (
                <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-decimal list-inside">
                  <li>
                    Tap the <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white"><Share className="h-3.5 w-3.5" /> Share</span> button in Safari&apos;s toolbar.
                  </li>
                  <li>
                    Scroll down and select <strong className="text-slate-900 dark:text-white">Add to Home Screen</strong>.
                  </li>
                  <li>
                    Tap <strong className="text-slate-900 dark:text-white">Add</strong> to launch VaultKeep fullscreen.
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-decimal list-inside">
                  <li>
                    Open VaultKeep in Chrome or Edge using its deployed HTTPS URL.
                  </li>
                  <li>
                    Tap the browser menu and select <strong className="text-slate-900 dark:text-white">Install App</strong> or <strong className="text-slate-900 dark:text-white">Add to Home screen</strong>.
                  </li>
                  <li>
                    For Google Play Store packaging, pass your deployed URL into <strong className="text-slate-900 dark:text-white">PWABuilder</strong> or <strong className="text-slate-900 dark:text-white">Bubblewrap</strong> to export an <code className="font-mono-num">.aab</code>.
                  </li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0d655e] transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
