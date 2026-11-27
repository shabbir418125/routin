import React, { useState } from 'react';
import { Fingerprint, Lock, ShieldCheck } from 'lucide-react';
import { hashPin } from '../utils/dateAndMoney';
import { useTranslation } from '../i18n/translations';
import { Language } from '../types/lifeos';

interface AppLockScreenProps {
  language: Language;
  pinHash: string;
  pinSalt: string;
  biometricEnabled: boolean;
  webauthnCredentialId: string | null;
  onUnlock: () => void;
}

export const AppLockScreen: React.FC<AppLockScreenProps> = ({
  language,
  pinHash,
  pinSalt,
  biometricEnabled,
  webauthnCredentialId,
  onUnlock,
}) => {
  const t = useTranslation(language);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setChecking(true);
    try {
      const res = await hashPin(pin, pinSalt);
      if (res.hash === pinHash) {
        onUnlock();
      } else {
        setError(language === 'bn' ? 'ভুল পিন। আবার চেষ্টা করুন।' : 'Incorrect PIN. Please try again.');
        setPin('');
      }
    } finally {
      setChecking(false);
    }
  };

  const handleBiometric = async () => {
    setError('');
    try {
      if (!window.PublicKeyCredential || !webauthnCredentialId) {
        setError(language === 'bn' ? 'এই ডিভাইসে বায়োমেট্রিক পাওয়া যায়নি।' : 'Biometric credential unavailable on this browser.');
        return;
      }
      const rawId = Uint8Array.from(atob(webauthnCredentialId), (c) => c.charCodeAt(0));
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          allowCredentials: [{ id: rawId, type: 'public-key' }],
          userVerification: 'required',
          timeout: 30000,
        },
      });
      if (assertion) {
        onUnlock();
      }
    } catch {
      setError(language === 'bn' ? 'বায়োমেট্রিক যাচাই ব্যর্থ হয়েছে। পিন ব্যবহার করুন।' : 'Biometric verification canceled. Enter your PIN.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0F1E] p-4 text-[#F1F5F9]">
      <div className="w-full max-w-sm rounded-2xl border border-[#243047] bg-[#111827] p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7C5CFC]/15 text-[#9F85FF]">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold">{t('unlockTitle')}</h1>
            <p className="text-xs text-[#94A3B8]">{t('unlockPrompt')}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <input
            type="password"
            inputMode="numeric"
            maxLength={8}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            placeholder="••••"
            autoFocus
            className="font-mono-tabular w-full rounded-xl border border-[#243047] bg-[#0A0F1E] px-4 py-3 text-center text-2xl tracking-[0.4em] text-[#F1F5F9] focus:border-[#7C5CFC] focus:outline-none"
          />

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={checking || pin.length < 4}
            className="min-h-[44px] w-full rounded-xl bg-[#7C5CFC] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#6D4AFF] disabled:opacity-50"
          >
            <span className="inline-flex items-center justify-center gap-2">
              <ShieldCheck className="h-4 w-4" />
              {language === 'bn' ? 'আনলক করুন' : 'Unlock LifeOS'}
            </span>
          </button>
        </form>

        {biometricEnabled && webauthnCredentialId && (
          <button
            type="button"
            onClick={handleBiometric}
            className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#243047] bg-[#172033] px-4 py-2 text-sm font-medium text-[#CBD5E1] hover:bg-[#1E293B]"
          >
            <Fingerprint className="h-4 w-4 text-[#9F85FF]" />
            <span>{language === 'bn' ? 'বায়োমেট্রিক দিয়ে খুলুন' : 'Unlock with Biometrics'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
