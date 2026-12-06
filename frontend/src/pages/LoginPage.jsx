import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, KeyRound, Sparkles, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DEMO_ACCOUNTS = [
  {
    label: 'Donor Account',
    roleTag: 'Donor',
    email: 'donor@ngotracker.org',
    pass: 'Donor@123',
    desc: 'Donate, download SHA-256 receipts & track milestone timeline',
  },
  {
    label: 'Asha Health (Verified NGO)',
    roleTag: 'NGO Admin',
    email: 'ashahealth@ngo.org',
    pass: 'Ngo@1234',
    desc: 'Create campaigns, upload milestone evidence & GST invoices',
  },
  {
    label: 'Platform Compliance Admin',
    roleTag: 'Admin',
    email: 'admin@ngotracker.org',
    pass: 'Admin@123',
    desc: 'Verify NGOs, release escrow funds & audit SHA-256 hash chain',
  },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const redirectByRole = (role) => {
    if (role === 'admin') navigate('/admin');
    else if (role === 'ngo') navigate('/ngo');
    else navigate('/donor');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      redirectByRole(user.role);
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemo = async (demo) => {
    setEmail(demo.email);
    setPassword(demo.pass);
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
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Login Card */}
        <div className="card p-8 lg:col-span-7">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-emerald-600 p-2 text-white">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900">Sign in to TrustLedger</h1>
              <p className="text-xs text-slate-500">Access your Donor, NGO, or Platform Admin portal</p>
            </div>
          </div>

          {error && (
            <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.org"
                className="input-field"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input-field"
              />
            </div>
            <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
              {submitting ? 'Authenticating...' : 'Sign In'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500">
            New to TrustLedger?{' '}
            <Link to="/register" className="font-bold text-emerald-600 hover:underline">
              Create a Donor or NGO Account
            </Link>
          </p>
        </div>

        {/* One-Click Demo Quick Login */}
        <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 via-white to-slate-50 p-6 lg:col-span-5">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
            <Sparkles className="h-4 w-4" />
            Instant Demo Role Switcher
          </div>
          <p className="mt-1.5 text-xs text-slate-600">
            Click any pre-seeded role below to sign in immediately and explore all 3 tiers:
          </p>

          <div className="mt-4 space-y-3">
            {DEMO_ACCOUNTS.map((d) => (
              <button
                key={d.email}
                type="button"
                disabled={submitting}
                onClick={() => handleQuickDemo(d)}
                className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-left shadow-sm transition hover:border-emerald-400 hover:shadow"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900">{d.label}</span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    {d.roleTag}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{d.desc}</p>
                <div className="mt-1.5 font-mono text-[11px] text-slate-400">
                  {d.email} • {d.pass}
                </div>
              </button>
            ))}
          </div>

          <div className="mt-5 flex items-center gap-2 rounded-xl bg-slate-900/95 p-3 text-xs text-slate-200">
            <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400" />
            <span>JWT HS256 Bearer tokens + bcrypt cost-10 hashing active</span>
          </div>
        </div>
      </div>
    </div>
  );
}
