import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  KeyRound,
  Smartphone,
  Mail,
  Sparkles,
  ArrowRight,
  Eye,
  EyeOff,
  RotateCcw,
  Lock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { OtpInput, SimulatedSmsToast } from '../components/OtpInput';

const DEMO_ACCOUNTS = [
  {
    label: 'Ritesh Kumar (Donor)',
    roleTag: 'Donor',
    email: 'donor@ngotracker.org',
    phone: '9876543210',
    pass: 'Donor@123',
    desc: 'Portfolio escrow analytics, 80G tax summary & SHA-256 receipts',
  },
  {
    label: 'Asha Health Foundation',
    roleTag: 'Verified NGO',
    email: 'ashahealth@ngo.org',
    phone: '9820112233',
    pass: 'Ngo@1234',
    desc: 'Campaign operations, milestone releases & GST expense ledger',
  },
  {
    label: 'Paws & Wildlife Rescue',
    roleTag: 'Pending NGO',
    email: 'pawsrescue@ngo.org',
    phone: '9845012345',
    pass: 'Ngo@1234',
    desc: 'Test NGO KYC onboarding & compliance certificate submission',
  },
  {
    label: 'Platform Compliance Admin',
    roleTag: 'Admin',
    email: 'admin@ngotracker.org',
    phone: '9900001111',
    pass: 'Admin@123',
    desc: 'KYC approvals, escrow disbursements, user access & SHA-256 chain',
  },
];

export default function LoginPage() {
  const { login, sendOTP, loginWithOTP } = useAuth();
  const navigate = useNavigate();

  // 'otp' | 'password'
  const [authMode, setAuthMode] = useState('otp');

  // Mobile OTP state
  const [phone, setPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [maskedPhone, setMaskedPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [devOtpPreview, setDevOtpPreview] = useState('');
  const [cooldown, setCooldown] = useState(0);

  // Email & Password state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const redirectByRole = (role) => {
    if (role === 'admin') navigate('/admin');
    else if (role === 'ngo') navigate('/ngo');
    else navigate('/donor');
  };

  const triggerSendOTP = async (targetPhone) => {
    setError('');
    setSubmitting(true);
    try {
      const res = await sendOTP(targetPhone, 'login');
      setOtpSent(true);
      setOtpCode('');
      setMaskedPhone(res.masked_phone);
      setDevOtpPreview(res.dev_otp_preview || '');
      setCooldown(res.resend_cooldown_seconds || 30);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to dispatch OTP to this mobile number.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOTPSubmit = async (e) => {
    e.preventDefault();
    await triggerSendOTP(phone);
  };

  const handleVerifyOTPSubmit = async (e) => {
    e.preventDefault();
    if (otpCode.length !== 6) {
      setError('Please enter all 6 digits of your verification code.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const user = await loginWithOTP(phone, otpCode);
      redirectByRole(user.role);
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid or expired OTP code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      redirectByRole(user.role);
    } catch (err) {
      setError(err.response?.data?.error || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoTestOTP = async (demo) => {
    setAuthMode('otp');
    setPhone(demo.phone);
    await triggerSendOTP(demo.phone);
  };

  const handleQuickPasswordLogin = async (demo) => {
    setError('');
    setSubmitting(true);
    try {
      const user = await login(demo.email, demo.pass);
      redirectByRole(user.role);
    } catch (err) {
      setError(err.response?.data?.error || 'Ensure the Go API server is running on port 8080.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="grid gap-8 lg:grid-cols-12">
        {/* LEFT: Enterprise Authentication Card */}
        <div className="card p-7 sm:p-9 lg:col-span-7">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-emerald-600 p-2.5 text-white shadow-sm">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold text-slate-900">
                  Enterprise Portal Sign In
                </h1>
                <p className="text-xs text-slate-500">
                  Passwordless Mobile OTP or Brute-Force Protected Credentials
                </p>
              </div>
            </div>
            <span className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800 sm:inline-flex items-center gap-1">
              <Lock className="h-3 w-3" /> TLS / HMAC-SHA256
            </span>
          </div>

          {/* Auth Method Switcher */}
          <div className="mt-6 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
            <button
              type="button"
              onClick={() => {
                setAuthMode('otp');
                setError('');
              }}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs sm:text-sm font-bold transition ${
                authMode === 'otp'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Smartphone className="h-4 w-4" />
              Mobile OTP Login
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('password');
                setError('');
              }}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs sm:text-sm font-bold transition ${
                authMode === 'password'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Mail className="h-4 w-4" />
              Email &amp; Password
            </button>
          </div>

          {error && (
            <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          {/* MODE 1: MOBILE OTP LOGIN */}
          {authMode === 'otp' ? (
            <div className="mt-6 space-y-5">
              {devOtpPreview && otpSent && (
                <SimulatedSmsToast
                  otpPreview={devOtpPreview}
                  maskedPhone={maskedPhone}
                  onAutofill={(code) => setOtpCode(code)}
                  onDismiss={() => setDevOtpPreview('')}
                />
              )}

              {!otpSent ? (
                <form onSubmit={handleSendOTPSubmit} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Registered Mobile Number
                    </label>
                    <div className="flex">
                      <span className="inline-flex items-center rounded-l-xl border border-r-0 border-slate-300 bg-slate-100 px-3.5 text-sm font-bold text-slate-700">
                        +91
                      </span>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="98765 43210"
                        className="input-field rounded-l-none font-mono text-base tracking-wide"
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      A single-use 6-digit cryptographic OTP (5-minute validity) will be sent via SMS.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || !phone.trim()}
                    className="btn-primary w-full py-3"
                  >
                    {submitting ? 'Dispatching OTP...' : 'Send 6-Digit Verification OTP'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOTPSubmit} className="space-y-5">
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                    <div>
                      <span className="text-slate-500">OTP sent to </span>
                      <strong className="font-mono text-slate-900">{maskedPhone}</strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpSent(false);
                        setOtpCode('');
                        setDevOtpPreview('');
                      }}
                      className="font-bold text-emerald-600 hover:underline"
                    >
                      Change Number
                    </button>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-bold text-slate-700">
                      Enter 6-Digit One-Time Password
                    </label>
                    <OtpInput value={otpCode} onChange={setOtpCode} disabled={submitting} />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || otpCode.length !== 6}
                    className="btn-primary w-full py-3"
                  >
                    {submitting ? 'Verifying Cryptographic OTP...' : 'Verify OTP & Sign In'}
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Valid for 5 minutes (max 5 attempts)</span>
                    <button
                      type="button"
                      disabled={cooldown > 0 || submitting}
                      onClick={() => triggerSendOTP(phone)}
                      className="inline-flex items-center gap-1 font-bold text-emerald-700 disabled:text-slate-400"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            /* MODE 2: EMAIL & PASSWORD LOGIN */
            <form onSubmit={handlePasswordSubmit} className="mt-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Official Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@organization.org"
                  className="input-field"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">Password</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="input-field pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Protected by 5-attempt automatic 15-minute brute-force lockout &amp; audit logging.
                </p>
              </div>

              <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
                {submitting ? 'Authenticating...' : 'Sign In with Password'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}

          <div className="mt-7 border-t border-slate-100 pt-5 text-center text-xs text-slate-500">
            New Donor or NGO Organization?{' '}
            <Link to="/register" className="font-bold text-emerald-600 hover:underline">
              Complete Verified Mobile KYC Sign Up
            </Link>
          </div>
        </div>

        {/* RIGHT: Enterprise Sandbox Quick-Test Panel */}
        <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 via-white to-slate-50 p-6 lg:col-span-5">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
            <Sparkles className="h-4 w-4" />
            Enterprise Role &amp; OTP Sandbox
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Test live <strong>6-digit Mobile OTP</strong> or <strong>1-Click Sign In</strong> for any role:
          </p>

          <div className="mt-4 space-y-3">
            {DEMO_ACCOUNTS.map((d) => (
              <div
                key={d.email}
                className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900">{d.label}</span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    {d.roleTag}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">{d.desc}</p>
                <div className="mt-1.5 font-mono text-[11px] text-slate-500">
                  +91 {d.phone} • {d.email}
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDemoTestOTP(d)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 transition hover:bg-emerald-100"
                  >
                    <Smartphone className="h-3 w-3" />
                    Send Live OTP
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleQuickPasswordLogin(d)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-slate-800"
                  >
                    1-Click Sign In
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-900 p-3 text-[11px] text-slate-200">
            <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400" />
            <span>
              OTPs are hashed via keyed HMAC-SHA256 in <code className="font-mono">otp_codes</code> &amp; logged to the SHA-256 audit chain.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
