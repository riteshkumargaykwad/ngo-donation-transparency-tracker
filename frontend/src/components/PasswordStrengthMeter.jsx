import React from 'react';
import { CheckCircle2, Circle } from 'lucide-react';

const WEAK_PATTERNS = ['password', '123456', 'qwerty', 'welcome', 'letmein', 'admin1234'];

export function evaluatePasswordPolicy(password = '', email = '', fullName = '') {
  const hasMinLen = password.length >= 8;
  const hasCase = /[A-Z]/.test(password) && /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(password);

  const lower = password.toLowerCase();
  let noBreachOrPII = password.length > 0;
  if (WEAK_PATTERNS.some((w) => lower.includes(w))) {
    noBreachOrPII = false;
  }
  const emailLocal = (email.split('@')[0] || '').toLowerCase();
  if (emailLocal.length >= 3 && lower.includes(emailLocal)) {
    noBreachOrPII = false;
  }
  const nameTokens = fullName
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 3);
  if (nameTokens.some((t) => lower.includes(t))) {
    noBreachOrPII = false;
  }

  const rules = [
    { id: 'len', label: 'At least 8+ characters', met: hasMinLen },
    { id: 'case', label: 'Uppercase & lowercase letters (A-Z, a-z)', met: hasCase },
    { id: 'num', label: 'At least one number (0-9)', met: hasDigit },
    { id: 'sym', label: 'At least one special character (!@#$%^&*)', met: hasSpecial },
    { id: 'pii', label: 'No personal name, email ID, or breached pattern', met: noBreachOrPII },
  ];

  const passedCount = rules.filter((r) => r.met).length;
  const allValid = passedCount === rules.length;

  let label = 'Enter Password';
  let barColor = 'bg-slate-200';
  if (password.length > 0) {
    if (passedCount <= 2) {
      label = 'Weak';
      barColor = 'bg-rose-500';
    } else if (passedCount <= 4) {
      label = 'Moderate';
      barColor = 'bg-amber-500';
    } else if (password.length >= 12) {
      label = 'Enterprise Strong';
      barColor = 'bg-emerald-600';
    } else {
      label = 'Strong';
      barColor = 'bg-emerald-500';
    }
  }

  return { rules, passedCount, allValid, label, barColor };
}

export default function PasswordStrengthMeter({ password, email, fullName }) {
  const { rules, passedCount, label, barColor } = evaluatePasswordPolicy(password, email, fullName);

  return (
    <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
      <div className="flex items-center justify-between text-[11px] font-bold">
        <span className="text-slate-600">NIST SP 800-63B Password Strength</span>
        <span
          className={
            passedCount === 5
              ? 'text-emerald-700'
              : passedCount >= 3
                ? 'text-amber-700'
                : 'text-rose-600'
          }
        >
          {label} ({passedCount}/5)
        </span>
      </div>

      <div className="mt-1.5 grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((idx) => (
          <div
            key={idx}
            className={`h-1.5 rounded-full transition-all ${
              idx <= passedCount ? barColor : 'bg-slate-200'
            }`}
          />
        ))}
      </div>

      <div className="mt-2.5 grid gap-1 sm:grid-cols-2">
        {rules.map((r) => (
          <div
            key={r.id}
            className={`flex items-center gap-1.5 text-[11px] ${
              r.met ? 'font-semibold text-emerald-700' : 'text-slate-500'
            }`}
          >
            {r.met ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <Circle className="h-3.5 w-3.5 shrink-0 text-slate-300" />
            )}
            <span>{r.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
