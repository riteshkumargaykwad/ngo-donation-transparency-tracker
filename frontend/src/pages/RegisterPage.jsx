import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus, Building2, HeartHandshake } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState('donor');
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    org_name: '',
    reg_number: '',
    address: '',
    website: '',
    description: '',
    docs_url: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const update = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        name: form.name,
        email: form.email,
        password: form.password,
        role,
        ...(role === 'ngo'
          ? {
              org_name: form.org_name,
              reg_number: form.reg_number,
              address: form.address,
              website: form.website,
              description: form.description,
              docs_url: form.docs_url,
            }
          : {}),
      };
      const user = await register(payload);
      navigate(user.role === 'ngo' ? '/ngo' : '/donor');
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <div className="card p-8">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-emerald-600 p-2.5 text-white">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">Create Your Account</h1>
            <p className="text-xs text-slate-500">
              Join as an Individual Donor or register a Verified NGO
            </p>
          </div>
        </div>

        {/* Role Selector */}
        <div className="mt-6 grid grid-cols-2 gap-3 rounded-2xl bg-slate-100 p-1.5">
          <button
            type="button"
            onClick={() => setRole('donor')}
            className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${
              role === 'donor' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            <HeartHandshake className="h-4 w-4" />
            Individual Donor
          </button>
          <button
            type="button"
            onClick={() => setRole('ngo')}
            className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${
              role === 'ngo' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Building2 className="h-4 w-4" />
            NGO Organization
          </button>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                {role === 'ngo' ? 'Authorized Representative Name' : 'Full Name'}
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={update('name')}
                placeholder="Ritesh Kumar"
                className="input-field"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Email Address</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={update('email')}
                placeholder="contact@organization.org"
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Password (minimum 6 characters)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={form.password}
              onChange={update('password')}
              placeholder="Create a strong password"
              className="input-field"
            />
          </div>

          {role === 'ngo' && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                NGO Compliance &amp; Verification Details
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Registered NGO Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.org_name}
                    onChange={update('org_name')}
                    placeholder="Sankalp Rural Trust"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Trust / 80G / Darpan Reg. Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.reg_number}
                    onChange={update('reg_number')}
                    placeholder="MH-NGO-2025-10492"
                    className="input-field"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Registered Office Address *
                </label>
                <input
                  type="text"
                  required
                  value={form.address}
                  onChange={update('address')}
                  placeholder="Full street address, city, state & PIN"
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Mission Description
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={update('description')}
                  placeholder="Briefly describe your NGO's core mission and beneficiaries..."
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Verification Document URL (optional — you can also upload PDFs inside NGO Panel)
                </label>
                <input
                  type="url"
                  value={form.docs_url}
                  onChange={update('docs_url')}
                  placeholder="https://..."
                  className="input-field"
                />
              </div>
            </div>
          )}

          <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
            {submitting
              ? 'Creating Account...'
              : role === 'ngo'
                ? 'Submit NGO for Verification'
                : 'Create Donor Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-500">
          Already have an account?{' '}
          <Link to="/login" className="font-bold text-emerald-600 hover:underline">
            Sign in here
          </Link>
        </p>
      </div>
    </div>
  );
}
