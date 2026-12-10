import React, { useRef } from 'react';
import { Smartphone, Sparkles, X } from 'lucide-react';

export function OtpInput({ value = '', onChange, disabled = false }) {
  const inputsRef = useRef([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');

  const focusBox = (idx) => {
    if (idx >= 0 && idx < 6 && inputsRef.current[idx]) {
      inputsRef.current[idx].focus();
      inputsRef.current[idx].select();
    }
  };

  const handleDigitChange = (idx, raw) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[idx] = '';
      onChange(next.join(''));
      return;
    }

    // Handle multi-digit typing or mobile autocomplete
    const next = [...digits];
    for (let i = 0; i < clean.length && idx + i < 6; i += 1) {
      next[idx + i] = clean[i];
    }
    onChange(next.join(''));
    const nextFocus = Math.min(5, idx + clean.length);
    focusBox(nextFocus);
  };

  const handleKeyDown = (idx, e) => {
    if (e.key === 'Backspace') {
      if (digits[idx]) {
        const next = [...digits];
        next[idx] = '';
        onChange(next.join(''));
      } else if (idx > 0) {
        const next = [...digits];
        next[idx - 1] = '';
        onChange(next.join(''));
        focusBox(idx - 1);
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      focusBox(idx - 1);
    } else if (e.key === 'ArrowRight' && idx < 5) {
      focusBox(idx + 1);
    }
  };

  const handlePaste = (e) => {
    const pasted = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (pasted) {
      e.preventDefault();
      onChange(pasted);
      focusBox(Math.min(5, pasted.length - 1));
    }
  };

  return (
    <div className="flex items-center justify-between gap-2 sm:gap-3" onPaste={handlePaste}>
      {digits.map((d, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputsRef.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          disabled={disabled}
          value={d}
          onChange={(e) => handleDigitChange(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          className="h-12 w-11 sm:h-14 sm:w-12 rounded-xl border-2 border-slate-300 bg-white text-center font-mono text-xl font-extrabold text-slate-900 shadow-sm transition focus:border-emerald-600 focus:outline-none focus:ring-4 focus:ring-emerald-500/15 disabled:bg-slate-100"
        />
      ))}
    </div>
  );
}

export function SimulatedSmsToast({ otpPreview, maskedPhone, onAutofill, onDismiss }) {
  if (!otpPreview) return null;

  return (
    <div className="rounded-2xl border border-emerald-400/50 bg-slate-900 p-4 text-white shadow-xl">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-300">
              <span>SMS • VM-TRSTLG</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                LOCAL SMS SANDBOX
              </span>
            </div>
            <div className="text-[11px] text-slate-400">To: {maskedPhone || 'Mobile Device'} • now</div>
          </div>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <p className="mt-2.5 rounded-xl bg-slate-800/90 p-3 text-xs leading-relaxed text-slate-200">
        TrustLedger Security: Your one-time verification code is{' '}
        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-sm font-extrabold tracking-widest text-emerald-300">
          {otpPreview}
        </span>
        . Valid for 5 minutes. Never share this OTP.
      </p>

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[10px] text-slate-400">
          Set <code className="font-mono">SMS_DRIVER=twilio</code> or <code className="font-mono">fast2sms</code> for live carrier SMS
        </span>
        {onAutofill && (
          <button
            type="button"
            onClick={() => onAutofill(otpPreview)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-500"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Tap to Autofill
          </button>
        )}
      </div>
    </div>
  );
}
