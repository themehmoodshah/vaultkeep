import { ShieldCheck, X } from 'lucide-react';

interface PrivacyPolicyModalProps {
  open: boolean;
  standalonePage?: boolean;
  onClose: () => void;
}

export function PrivacyPolicyModal({
  open,
  standalonePage = false,
  onClose,
}: PrivacyPolicyModalProps) {
  if (!open && !standalonePage) return null;

  const content = (
    <div className="space-y-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
      <div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          VaultKeep Privacy Policy
        </h3>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          Effective Date: November 29, 2026
        </p>
      </div>

      <section className="space-y-1.5">
        <h4 className="font-semibold text-slate-900 dark:text-slate-100">
          1. Local-First Data Storage
        </h4>
        <p>
          VaultKeep stores your tracked subscriptions, warranty records, serial numbers,
          attached receipt photos, and preferences locally on your device using browser
          storage (<code className="font-mono-num">localStorage</code>). We do not
          require user accounts, and we do not maintain a remote user database of your
          vault records.
        </p>
      </section>

      <section className="space-y-1.5">
        <h4 className="font-semibold text-slate-900 dark:text-slate-100">
          2. Smart Receipt Scanning (AI Processing)
        </h4>
        <p>
          When you choose to scan a receipt photo with Smart Scan, the selected image is
          transmitted securely over HTTPS to our backend endpoint solely to extract
          merchant name, total amount, purchase date, serial number, and suggested
          warranty or return windows via the Google Gemini API. Uploaded receipt images
          are not permanently stored on our servers after extraction completes.
        </p>
      </section>

      <section className="space-y-1.5">
        <h4 className="font-semibold text-slate-900 dark:text-slate-100">
          3. Exports &amp; Backups
        </h4>
        <p>
          Insurance &amp; Warranty Dossier reports, JSON backups, and calendar reminder
          files (<code className="font-mono-num">.ics</code>) are generated directly on
          your device for your personal records.
        </p>
      </section>

      <section className="space-y-1.5">
        <h4 className="font-semibold text-slate-900 dark:text-slate-100">
          4. Your Control &amp; Data Deletion
        </h4>
        <p>
          You can delete individual items, clear sample items, export a JSON backup, or
          clear browser storage at any time to permanently erase all VaultKeep data from
          your device.
        </p>
      </section>
    </div>
  );

  if (standalonePage) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F19] px-4 py-8">
        <div className="max-w-xl mx-auto rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#0F766E] text-white flex items-center justify-center">
                <ShieldCheck className="h-4.5 w-4.5" />
              </div>
              <span className="text-base font-bold text-slate-900 dark:text-white">
                VaultKeep
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0d655e] transition-colors"
            >
              Open App
            </button>
          </div>
          {content}
        </div>
      </div>
    );
  }

  return (
    <div
      className="absolute inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="VaultKeep Privacy Policy"
    >
      <div className="w-full max-h-[90%] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-xl bg-[#0F766E] text-white flex items-center justify-center">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Privacy Policy
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy policy"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{content}</div>
        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0d655e] transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
