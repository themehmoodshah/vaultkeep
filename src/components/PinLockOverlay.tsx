import { useEffect, useRef, useState } from 'react';
import { Delete, Fingerprint, Lock } from 'lucide-react';
import {
  isBiometricUnlockAvailable,
  verifyBiometricUnlock,
} from '../services/biometrics';

import { verifyPin } from '../utils/pinSecurity';

const ATTEMPT_KEY = 'vaultkeep_pin_attempts_v1';

function readAttempts(): { failures: number; until: number } {
  try {
    const value = JSON.parse(localStorage.getItem(ATTEMPT_KEY) || '{}');
    return {
      failures: Number.isSafeInteger(value.failures) && value.failures >= 0 ? Math.min(value.failures, 20) : 0,
      until: Number.isFinite(value.until) ? Math.min(value.until, Date.now() + 300000) : 0,
    };
  } catch {
    return { failures: 0, until: 0 };
  }
}

function saveAttempts(value: { failures: number; until: number }) {
  try { localStorage.setItem(ATTEMPT_KEY, JSON.stringify(value)); } catch { /* in-memory protection remains */ }
}

interface PinLockOverlayProps {
  expectedPin: string;
  biometricEnabled?: boolean;
  onUnlock: () => void;
}

export function PinLockOverlay({
  expectedPin,
  biometricEnabled = false,
  onUnlock,
}: PinLockOverlayProps) {
  const attempts = useRef(readAttempts());
  const enteredRef = useRef('');
  const [entered, setEntered] = useState('');
  const [now, setNow] = useState(Date.now);
  const remaining = Math.max(0, Math.ceil((attempts.current.until - now) / 1000));
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const unlock = () => {
    attempts.current = { failures: 0, until: 0 };
    saveAttempts(attempts.current);
    onUnlock();
  };
  const [error, setError] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  const triggerBiometric = async () => {
    const ok = await verifyBiometricUnlock();
    if (ok) {
      unlock();
    }
  };

  useEffect(() => {
    if (!biometricEnabled) return;
    let active = true;
    void isBiometricUnlockAvailable().then((available) => {
      if (!active || !available) return;
      setBiometricAvailable(true);
      void verifyBiometricUnlock().then((ok) => {
        if (active && ok) unlock();
      });
    });
    return () => {
      active = false;
    };
  }, [biometricEnabled, onUnlock]);

  const handleDigit = async (digit: string) => {
    if (Date.now() < attempts.current.until || enteredRef.current.length >= 4) return;
    const next = enteredRef.current + digit;
    enteredRef.current = next;
    setEntered(next);
    setError(false);
    if (next.length !== 4) return;
    if (await verifyPin(next, expectedPin).catch(() => false)) {
      unlock();
      return;
    }
    const failures = Math.min(attempts.current.failures + 1, 20);
    const delay = failures < 5 ? 0 : Math.min(300000, 30000 * 2 ** (failures - 5));
    attempts.current = { failures, until: Date.now() + delay };
    saveAttempts(attempts.current);
    setNow(Date.now());
    setError(true);
    setTimeout(() => {
      enteredRef.current = '';
      setEntered('');
    }, 420);
  };

  const handleBackspace = () => {
    if (enteredRef.current.length >= 4 || Date.now() < attempts.current.until) return;
    setError(false);
    enteredRef.current = enteredRef.current.slice(0, -1);
    setEntered(enteredRef.current);
  };

  return (
    <div
      className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#F8FAFC] dark:bg-[#0B0F19] px-6 py-8"
      role="dialog"
      aria-modal="true"
      aria-label="Unlock VaultKeep with PIN or biometrics"
    >
      <div className="w-full max-w-[280px] flex flex-col items-center text-center space-y-6">
        <div className="space-y-2">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-[#0F766E] text-white flex items-center justify-center shadow-md">
            <Lock className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            VaultKeep Locked
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {remaining > 0
              ? 'Too many attempts. Try again in ' + remaining + ' seconds.'
              : error
              ? 'Incorrect PIN. Please try again.'
              : biometricAvailable
              ? 'Use biometrics or enter your 4-digit PIN'
              : 'Enter your 4-digit Vault PIN'}
          </p>
        </div>

        {/* PIN Dots */}
        <div className="flex items-center gap-3.5" aria-hidden="true">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < entered.length;
            return (
              <span
                key={idx}
                className={`h-3.5 w-3.5 rounded-full border transition-all ${
                  error
                    ? 'border-rose-500 bg-rose-500'
                    : filled
                    ? 'border-[#0F766E] bg-[#0F766E] scale-110'
                    : 'border-slate-300 dark:border-slate-600 bg-transparent'
                }`}
              />
            );
          })}
        </div>

        {/* Numeric Keypad */}
        <div className="grid grid-cols-3 gap-3 w-full">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={remaining > 0}
              onClick={() => handleDigit(digit)}
              className="h-14 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-lg font-semibold text-slate-900 dark:text-white tabular-nums hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition-all"
            >
              {digit}
            </button>
          ))}
          {biometricAvailable ? (
            <button
              type="button"
              onClick={() => void triggerBiometric()}
              aria-label="Unlock with biometrics"
              className="h-14 rounded-2xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-900 text-[#0F766E] dark:text-teal-300 flex items-center justify-center hover:bg-teal-100 dark:hover:bg-teal-900/60 active:scale-95 transition-all"
            >
              <Fingerprint className="h-5 w-5" />
            </button>
          ) : (
            <div />
          )}
          <button
            type="button"
            disabled={remaining > 0}
            onClick={() => handleDigit('0')}
            className="h-14 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-lg font-semibold text-slate-900 dark:text-white tabular-nums hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition-all"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Delete last digit"
            className="h-14 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition-all"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
