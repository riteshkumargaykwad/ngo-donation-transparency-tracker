import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  UserPlus,
  Building2,
  HeartHandshake,
  ShieldCheck,
  Smartphone,
  Upload,
  CheckCircle2,
  Eye,
  EyeOff,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { uploadPublicKYCDoc } from '../services/api';
import { OtpInput, SimulatedSmsToast } from '../components/OtpInput';
import PasswordStrengthMeter, {
  evaluatePasswordPolicy,
} from '../components/PasswordStrengthMeter';

export default function RegisterPage() {
  const { sendOTP, register } = useAuth();
  const navigate = useNavigate();

  // Step 1: Details & Password Policy | Step 2: Mobile OTP Verification
  const [step, setStep] = useState(1);
  const [role, setRole] = useState('donor');
  const [showPass, setShowPass] = useState(false);

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirm_password: '',
    accept_terms: false,
    org_name: '',
    reg_number: '',
    address: '',
    website: '',
    description: '',
    docs_url: '',
  });

  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [uploadedDocName, setUploadedDocName] = useState('');

  // Step 2 OTP state
  const [otpCode, setOtpCode] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [devOtpPreview, setDevOtpPreview] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const update = (field) => (e) => {
    const val = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [field]: val }));
  };

  const handleKYCUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    setError('');
    try {
      const url = await uploadPublicKYCDoc(file);
      setForm((f) => ({ ...f, docs_url: url }));
      setUploadedDocName(file.name);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed uploading KYC certificate.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleProceedToOTP = async (e) => {
    e.preventDefault();
    setError('');

    const policy = evaluatePasswordPolicy(form.password, form.email, form.name);
    if (!policy.allValid) {
      setError('Please satisfy all 5 enterprise password security requirements before continuing.');
      return;
    }
    if (form.password !== form.confirm_password) {
      setError('Password and Confirm Password do not match.');
      return;
    }
    if (role === 'ngo' && !form.docs_url.trim()) {
      setError('Please upload your NGO Trust / 80G / Darpan Registration Certificate (PDF or Image) for compliance verification.');
      return;
    }
    if (!form.accept_terms) {
      setError('Please accept the AML/KYC & Milestone-Gated Escrow Compliance Attestation.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await sendOTP(form.phone, 'signup_verify');
      setMaskedPhone(res.masked_phone);
      setDevOtpPreview(res.dev_otp_preview || '');
      setCooldown(res.resend_cooldown_seconds || 30);
      setOtpCode('');
      setStep(2);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not dispatch verification OTP to this mobile number.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendSignupOTP = async () => {
    setError('');
    setSubmitting(true);
    try {
      const res = await sendOTP(form.phone, 'signup_verify');
      setMaskedPhone(res.masked_phone);
      setDevOtpPreview(res.dev_otp_preview || '');
      setCooldown(res.resend_cooldown_seconds || 30);
      setOtpCode('');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to resend OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteRegistration = async (e) => {
    e.preventDefault();
    if (otpCode.length !== 6) {
      setError('Please enter the 6-digit OTP sent to your mobile number.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        name: form.name,
        email: form.email,
        phone: form.phone,
        otp_code: otpCode,
        password: form.password,
        role,
        accept_terms: form.accept_terms,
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
      setError(err.response?.data?.error || 'Registration verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="card p-7 sm:p-9">
        {/* Header & Stepper */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-600 p-2.5 text-white shadow-sm">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900">
                Enterprise Verified Onboarding
              </h1>
              <p className="text-xs text-slate-500">
                NIST Password Policy • Mobile OTP Identity • KYC Audit Trail
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-bold">
            <span
              className={`rounded-full px-3 py-1 ${
                step === 1
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              1. Identity &amp; KYC
            </span>
            <span className="text-slate-300">→</span>
            <span
              className={`rounded-full px-3 py-1 ${
                step === 2
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              2. Mobile OTP
            </span>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {/* STEP 1: DETAILS, PASSWORD POLICY & NGO KYC */}
        {step === 1 ? (
          <form onSubmit={handleProceedToOTP} className="mt-6 space-y-5">
            {/* Role Selector */}
            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-100 p-1.5">
              <button
                type="button"
                onClick={() => setRole('donor')}
                className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs sm:text-sm font-bold transition ${
                  role === 'donor' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
                }`}
              >
                <HeartHandshake className="h-4 w-4" />
                Individual Donor
              </button>
              <button
                type="button"
                onClick={() => setRole('ngo')}
                className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs sm:text-sm font-bold transition ${
                  role === 'ngo' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
                }`}
              >
                <Building2 className="h-4 w-4" />
                Registered NGO / Trust
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {role === 'ngo' ? 'Authorized Signatory Full Name *' : 'Legal Full Name *'}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={form.name}
                  onChange={update('name')}
                  placeholder="Aarav Deshmukh"
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Official Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={update('email')}
                  placeholder="signatory@organization.org"
                  className="input-field"
                />
              </div>
            </div>

            {/* Mobile Number for OTP Verification */}
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Mobile Number (Verified via 6-Digit SMS OTP) *
              </label>
              <div className="flex">
                <span className="inline-flex items-center rounded-l-xl border border-r-0 border-slate-300 bg-slate-100 px-3.5 text-sm font-bold text-slate-700">
                  +91
                </span>
                <input
                  type="tel"
                  required
                  value={form.phone}
                  onChange={update('phone')}
                  placeholder="98765 43210"
                  className="input-field rounded-l-none font-mono"
                />
              </div>
            </div>

            {/* Password & Confirm Password + NIST Meter */}
            <div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Enterprise Password *
                  </label>
                  <div className="relative">
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      value={form.password}
                      onChange={update('password')}
                      placeholder="Min 8 chars, A-z, 0-9, symbol"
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
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Confirm Password *
                  </label>
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={form.confirm_password}
                    onChange={update('confirm_password')}
                    placeholder="Re-enter password"
                    className={`input-field ${
                      form.confirm_password && form.confirm_password !== form.password
                        ? 'border-rose-400 focus:border-rose-500'
                        : ''
                    }`}
                  />
                </div>
              </div>

              <PasswordStrengthMeter
                password={form.password}
                email={form.email}
                fullName={form.name}
              />
            </div>

            {/* NGO KYC Compliance Dossier */}
            {role === 'ngo' && (
              <div className="space-y-4 rounded-2xl border border-emerald-200/80 bg-emerald-50/30 p-5">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-900">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Statutory NGO KYC &amp; Registration Dossier
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Registered Legal NGO Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.org_name}
                      onChange={update('org_name')}
                      placeholder="Sankalp Rural Development Trust"
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      NITI Aayog Darpan / 80G / Trust Reg. ID *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.reg_number}
                      onChange={update('reg_number')}
                      placeholder="MH/2026/0419281"
                      className="input-field font-mono"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Registered Office Address *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.address}
                      onChange={update('address')}
                      placeholder="Street, District, State & PIN"
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Official Website (Optional)
                    </label>
                    <input
                      type="url"
                      value={form.website}
                      onChange={update('website')}
                      placeholder="https://sankalptrust.org"
                      className="input-field"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Core Mission &amp; Beneficiary Scope *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={form.description}
                    onChange={update('description')}
                    placeholder="Summarize primary focus areas, geographies served, and governance board..."
                    className="input-field"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Registration / 80G Certificate (PDF, PNG, or JPG — Max 10 MB) *
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="btn-secondary cursor-pointer text-xs">
                      <Upload className="h-4 w-4" />
                      {uploadingDoc ? 'Uploading Certificate...' : 'Upload Official Certificate'}
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        className="hidden"
                        onChange={handleKYCUpload}
                      />
                    </label>
                    {form.docs_url && (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800">
                        <CheckCircle2 className="h-4 w-4" />
                        {uploadedDocName || 'Document Attached'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Compliance Attestation */}
            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={form.accept_terms}
                onChange={update('accept_terms')}
                className="mt-0.5 rounded text-emerald-600"
              />
              <span>
                I attest that the identity and mobile details provided are accurate, and I consent to{' '}
                <strong>Milestone-Gated Escrow Custody</strong> and immutable{' '}
                <strong>SHA-256 Cryptographic Audit Logging</strong> of all financial transactions.
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting || uploadingDoc}
              className="btn-primary w-full py-3"
            >
              <Smartphone className="h-4 w-4" />
              {submitting ? 'Sending Verification OTP...' : 'Continue & Send 6-Digit Mobile OTP'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        ) : (
          /* STEP 2: LIVE MOBILE OTP VERIFICATION */
          <form onSubmit={handleCompleteRegistration} className="mt-6 space-y-5">
            {devOtpPreview && (
              <SimulatedSmsToast
                otpPreview={devOtpPreview}
                maskedPhone={maskedPhone}
                onAutofill={(code) => setOtpCode(code)}
                onDismiss={() => setDevOtpPreview('')}
              />
            )}

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950">
              <div className="font-extrabold">
                Verify Mobile Ownership ({maskedPhone})
              </div>
              <p className="mt-1 text-emerald-800">
                Enter the 6-digit OTP dispatched to your phone to cryptographically bind your mobile number for passwordless OTP login &amp; transaction alerts.
              </p>
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold text-slate-700">
                6-Digit Verification Code
              </label>
              <OtpInput value={otpCode} onChange={setOtpCode} disabled={submitting} />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setError('');
                }}
                className="btn-secondary sm:w-44"
              >
                <ArrowLeft className="h-4 w-4" />
                Edit Details
              </button>
              <button
                type="submit"
                disabled={submitting || otpCode.length !== 6}
                className="btn-primary flex-1 py-3"
              >
                {submitting
                  ? 'Verifying & Activating...'
                  : role === 'ngo'
                    ? 'Verify OTP & Submit NGO KYC'
                    : 'Verify OTP & Activate Donor Account'}
              </button>
            </div>

            <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
              <span>Code expires in 5 minutes</span>
              <button
                type="button"
                disabled={cooldown > 0 || submitting}
                onClick={handleResendSignupOTP}
                className="inline-flex items-center gap-1 font-bold text-emerald-700 disabled:text-slate-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
              </button>
            </div>
          </form>
        )}

        <p className="mt-7 border-t border-slate-100 pt-5 text-center text-xs text-slate-500">
          Already registered?{' '}
          <Link to="/login" className="font-bold text-emerald-600 hover:underline">
            Sign in via Mobile OTP or Password
          </Link>
        </p>
      </div>
    </div>
  );
}
