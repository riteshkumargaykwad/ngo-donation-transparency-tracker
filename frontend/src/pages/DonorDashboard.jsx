import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  HeartHandshake,
  Download,
  ExternalLink,
  CheckCircle2,
  Receipt,
  Sparkles,
  ShieldCheck,
  Smartphone,
  FileSpreadsheet,
  Search,
  Lock,
} from 'lucide-react';
import api, { getReceiptUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  formatINR,
  formatDateTime,
  calcPercent,
  categoryLabel,
  maskPhoneDisplay,
  exportToCSV,
} from '../utils/format';
import { StatusBadge, TransparencyBadge } from '../components/StatusBadge';
import { OtpInput, SimulatedSmsToast } from '../components/OtpInput';

const TABS = [
  { id: 'portfolio', label: 'Portfolio & Escrow Analytics' },
  { id: 'receipts', label: 'Contributions & 80G Receipts' },
  { id: 'timeline', label: 'Field Impact & Invoice Feed' },
  { id: 'security', label: 'Security & Mobile OTP' },
];

export default function DonorDashboard() {
  const { user, sendOTP, bindPhoneWithOTP } = useAuth();
  const [tab, setTab] = useState('portfolio');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchTx, setSearchTx] = useState('');
  const [timelineFilter, setTimelineFilter] = useState('all');

  const [newPhone, setNewPhone] = useState('');
  const [bindOtpSent, setBindOtpSent] = useState(false);
  const [bindOtpCode, setBindOtpCode] = useState('');
  const [bindDevPreview, setBindDevPreview] = useState('');
  const [bindMasked, setBindMasked] = useState('');
  const [secMsg, setSecMsg] = useState('');
  const [secErr, setSecErr] = useState('');
  const [secLoading, setSecLoading] = useState(false);

  useEffect(() => {
    api
      .get('/donor/dashboard')
      .then((res) => setData(res.data.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
      </div>
    );
  }

  const summary = data?.summary || {};
  const donations = data?.donations || [];
  const supportedCampaigns = data?.supported_campaigns || [];
  const causeBreakdown = data?.cause_breakdown || {};
  const rawTimeline = data?.timeline || [];

  const timeline = [...rawTimeline].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  const filteredTimeline =
    timelineFilter === 'all'
      ? timeline
      : timeline.filter((e) => e.event_type === timelineFilter);

  const filteredDonations = donations.filter((d) => {
    if (!searchTx.trim()) return true;
    const q = searchTx.toLowerCase();
    return (
      (d.campaign?.title || '').toLowerCase().includes(q) ||
      (d.transaction_ref || '').toLowerCase().includes(q) ||
      (d.receipt_number || '').toLowerCase().includes(q)
    );
  });

  const byCampaign = {};
  donations.forEach((d) => {
    const title = d.campaign?.title
      ? d.campaign.title.slice(0, 26) + '…'
      : `Campaign #${d.campaign_id}`;
    byCampaign[title] = (byCampaign[title] || 0) + Number(d.amount || 0);
  });

  const barData = {
    labels: Object.keys(byCampaign),
    datasets: [
      {
        label: 'Contributed (INR)',
        data: Object.values(byCampaign),
        backgroundColor: '#059669',
        borderRadius: 8,
      },
    ],
  };

  const causeKeys = Object.keys(causeBreakdown);
  const doughnutData = {
    labels: causeKeys.map((k) => categoryLabel(k)),
    datasets: [
      {
        data: causeKeys.map((k) => causeBreakdown[k]),
        backgroundColor: ['#059669', '#0ea5e9', '#6366f1', '#f59e0b'],
        borderWidth: 0,
      },
    ],
  };

  const handleExportTaxCSV = () => {
    const rows = donations.map((d) => ({
      Receipt_Number: d.receipt_number || '',
      Transaction_Ref: d.transaction_ref,
      Donated_At: d.donated_at,
      Campaign: d.campaign?.title || '',
      Beneficiary_NGO: d.campaign?.ngo?.org_name || '',
      NGO_Reg_ID: d.campaign?.ngo?.reg_number || '',
      Amount_INR: d.amount,
      Est_80G_Tax_Deduction_INR: Number(d.amount || 0) * 0.5,
      Recurring: d.is_recurring ? 'Yes' : 'No',
    }));
    exportToCSV(`donor-80g-tax-ledger-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  };

  const handleSendBindOTP = async (e) => {
    e.preventDefault();
    setSecErr('');
    setSecMsg('');
    setSecLoading(true);
    try {
      const res = await sendOTP(newPhone, 'phone_bind');
      setBindOtpSent(true);
      setBindMasked(res.masked_phone);
      setBindDevPreview(res.dev_otp_preview || '');
      setBindOtpCode('');
    } catch (err) {
      setSecErr(err.response?.data?.error || 'Could not send OTP.');
    } finally {
      setSecLoading(false);
    }
  };

  const handleVerifyBindOTP = async (e) => {
    e.preventDefault();
    setSecErr('');
    setSecLoading(true);
    try {
      await bindPhoneWithOTP(newPhone, bindOtpCode);
      setBindOtpSent(false);
      setNewPhone('');
      setBindOtpCode('');
      setBindDevPreview('');
      setSecMsg('Mobile number cryptographically verified and updated on your profile!');
    } catch (err) {
      setSecErr(err.response?.data?.error || 'OTP verification failed.');
    } finally {
      setSecLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Executive Header */}
      <div className="card bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 p-6 text-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-extrabold">Donor Philanthropy &amp; Escrow Desk</h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-bold text-emerald-300">
                <Smartphone className="h-3.5 w-3.5" />
                {user?.phone_verified
                  ? `${maskPhoneDisplay(user.phone)} • OTP Verified`
                  : 'Mobile Unverified'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-300">
              Welcome back, <strong>{user?.name}</strong> • Every contribution is escrow-protected and linked to vendor GST invoices
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {donations.length > 0 && (
              <button
                type="button"
                onClick={handleExportTaxCSV}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Export 80G Tax Ledger (CSV)
              </button>
            )}
            <Link to="/" className="btn-primary text-xs">
              <HeartHandshake className="h-4 w-4" />
              Back Another Campaign
            </Link>
          </div>
        </div>
      </div>

      {/* 5 Executive KPIs */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="card p-5">
          <div className="text-[11px] font-bold uppercase text-slate-500">Gross Contributed</div>
          <div className="mt-1.5 text-2xl font-extrabold text-emerald-700">
            {formatINR(summary.total_contributed)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {summary.donation_count || 0} gifts • {summary.recurring_pledges || 0} monthly
          </div>
        </div>

        <div className="card p-5">
          <div className="text-[11px] font-bold uppercase text-amber-700">Campaign Escrow Custody</div>
          <div className="mt-1.5 text-2xl font-extrabold text-amber-800">
            {formatINR(summary.portfolio_escrow_held)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Across {summary.campaigns_supported || 0} backed campaign(s)
          </div>
        </div>

        <div className="card p-5">
          <div className="text-[11px] font-bold uppercase text-sky-700">Invoice Utilization Rate</div>
          <div className="mt-1.5 text-2xl font-extrabold text-sky-800">
            {Number(summary.portfolio_utilization_pct || 0).toFixed(1)}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {formatINR(summary.portfolio_utilized)} GST-verified
          </div>
        </div>

        <div className="card p-5">
          <div className="text-[11px] font-bold uppercase text-indigo-700">Verified Proof Items</div>
          <div className="mt-1.5 text-2xl font-extrabold text-indigo-800">
            {(summary.verified_milestones || 0) + (summary.verified_invoices || 0)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {summary.verified_milestones || 0} milestones • {summary.verified_invoices || 0} invoices
          </div>
        </div>

        <div className="card p-5">
          <div className="text-[11px] font-bold uppercase text-slate-500">Est. 80G Tax Benefit</div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {formatINR(summary.estimated_80g_deduction)}
          </div>
          <div className="mt-1 text-[11px] text-emerald-700 font-semibold">
            50% Sec. 80G deduction est.
          </div>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === t.id
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PORTFOLIO & ESCROW ANALYTICS */}
      {tab === 'portfolio' && (
        <div className="mt-6 space-y-6">
          {donations.length > 0 ? (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="card p-6 lg:col-span-8">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Contribution Allocation by Campaign
                </h2>
                <div className="mt-4 h-60">
                  <Bar
                    data={barData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { display: false } },
                    }}
                  />
                </div>
              </div>
              <div className="card p-6 lg:col-span-4">
                <h2 className="text-sm font-extrabold text-slate-900">Cause Diversification</h2>
                <div className="mx-auto mt-4 w-52">
                  <Doughnut
                    data={doughnutData}
                    options={{
                      cutout: '66%',
                      plugins: { legend: { position: 'bottom', labels: { boxWidth: 10 } } },
                    }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="card p-10 text-center text-xs text-slate-500">
              Make your first escrow-protected donation to unlock portfolio analytics!
            </div>
          )}

          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Backed Campaigns Escrow Health ({supportedCampaigns.length})
            </h2>
            <div className="mt-4 grid gap-5 md:grid-cols-2">
              {supportedCampaigns.map((c) => {
                const pct = calcPercent(c.raised_amount, c.target_amount);
                const escrow = Math.max(0, c.raised_amount - c.released_amount);
                return (
                  <div key={c.campaign_id} className="card p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge status={c.status} />
                      {c.ngo && <TransparencyBadge score={c.ngo.transparency_score} />}
                    </div>
                    <Link
                      to={`/campaigns/${c.campaign_id}`}
                      className="mt-2.5 block text-base font-extrabold text-slate-900 hover:text-emerald-700"
                    >
                      {c.title}
                    </Link>
                    <p className="mt-1 text-xs text-slate-500">
                      {c.ngo?.org_name} • {c.location}
                    </p>

                    <div className="mt-4">
                      <div className="flex justify-between text-xs font-semibold">
                        <span>Raised: {formatINR(c.raised_amount)}</span>
                        <span className="text-slate-500">{pct}% of {formatINR(c.target_amount)}</span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full bg-emerald-600" style={{ width: `${pct}%` }} />
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-[11px]">
                      <div>
                        <div className="text-slate-500">In Escrow</div>
                        <div className="font-extrabold text-amber-800">{formatINR(escrow)}</div>
                      </div>
                      <div>
                        <div className="text-slate-500">Released</div>
                        <div className="font-extrabold text-sky-800">{formatINR(c.released_amount)}</div>
                      </div>
                      <div>
                        <div className="text-slate-500">GST Invoices</div>
                        <div className="font-extrabold text-emerald-800">{formatINR(c.utilized_amount)}</div>
                      </div>
                    </div>

                    <div className="mt-4 flex justify-end">
                      <Link
                        to={`/campaigns/${c.campaign_id}`}
                        className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                      >
                        Inspect Milestones &amp; Vendor Invoices <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CONTRIBUTIONS & OFFICIAL RECEIPTS */}
      {tab === 'receipts' && (
        <div className="card mt-6 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
            <h2 className="text-base font-extrabold text-slate-900">
              Verified Contributions &amp; SHA-256 Fingerprinted Receipts
            </h2>
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchTx}
                onChange={(e) => setSearchTx(e.target.value)}
                placeholder="Search receipt or campaign..."
                className="input-field py-1.5 pl-9 text-xs"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Receipt #</th>
                  <th className="px-5 py-3">Date &amp; Time</th>
                  <th className="px-5 py-3">Campaign</th>
                  <th className="px-5 py-3">Transaction Ref</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3 text-right">Official Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDonations.map((d) => (
                  <tr key={d.donation_id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-mono font-bold text-slate-900">
                      {d.receipt_number || `RCPT-${d.donation_id}`}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500">{formatDateTime(d.donated_at)}</td>
                    <td className="px-5 py-3.5">
                      <Link
                        to={`/campaigns/${d.campaign_id}`}
                        className="font-bold text-slate-900 hover:text-emerald-700"
                      >
                        {d.campaign?.title || `Campaign #${d.campaign_id}`}
                      </Link>
                      {d.is_recurring && (
                        <span className="ml-2 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                          Monthly
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-slate-500">{d.transaction_ref}</td>
                    <td className="px-5 py-3.5 font-extrabold text-emerald-700">
                      {formatINR(d.amount)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex gap-2">
                        <a
                          href={getReceiptUrl(d.donation_id, false)}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-secondary px-3 py-1.5 text-xs"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          View / Print
                        </a>
                        <a
                          href={getReceiptUrl(d.donation_id, true)}
                          className="btn-primary px-3 py-1.5 text-xs"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: FIELD IMPACT & INVOICE FEED */}
      {tab === 'timeline' && (
        <div className="card mt-6 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-600" />
              <h2 className="text-base font-extrabold text-slate-900">
                Chronological Escrow &amp; Vendor Invoice Audit Stream
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'All Activity' },
                { id: 'donation', label: 'My Donations' },
                { id: 'milestone_verified', label: 'Escrow Releases' },
                { id: 'invoice_logged', label: 'Vendor GST Invoices' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTimelineFilter(f.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    timelineFilter === f.id
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 space-y-3.5">
            {filteredTimeline.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">No matching events yet.</p>
            ) : (
              filteredTimeline.map((ev, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3.5 rounded-xl border border-slate-100 bg-slate-50/70 p-4"
                >
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      ev.event_type === 'milestone_verified'
                        ? 'bg-emerald-100 text-emerald-700'
                        : ev.event_type === 'invoice_logged'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-indigo-100 text-indigo-700'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900">{ev.title}</span>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(ev.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{ev.subtitle}</p>
                    <div className="mt-2 flex gap-4 text-xs font-bold">
                      <Link
                        to={`/campaigns/${ev.campaign_id}`}
                        className="inline-flex items-center gap-1 text-emerald-700 hover:underline"
                      >
                        Open Campaign <ExternalLink className="h-3 w-3" />
                      </Link>
                      {ev.invoice_url && (
                        <a
                          href={ev.invoice_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-amber-700 hover:underline"
                        >
                          Inspect Vendor GST Invoice <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SECURITY & MOBILE OTP */}
      {tab === 'security' && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="card p-6 lg:col-span-6">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              <h2 className="text-base font-extrabold text-slate-900">
                Enterprise Account Security Posture
              </h2>
            </div>

            <div className="mt-5 space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                <span className="text-slate-600">Registered Email</span>
                <strong className="text-slate-900">{user?.email}</strong>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                <span className="text-slate-600">Mobile OTP Identity</span>
                <strong className="font-mono text-emerald-700">
                  {user?.phone ? `${user.phone} (Verified)` : 'Unlinked'}
                </strong>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                <span className="text-slate-600">Password &amp; OTP Cryptography</span>
                <strong className="text-slate-900">bcrypt + Keyed HMAC-SHA256</strong>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                <span className="text-slate-600">Brute-Force Lockout Protection</span>
                <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                  <Lock className="h-3.5 w-3.5" /> Active (5-Attempt Lock)
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                <span className="text-slate-600">Last Authenticated Session</span>
                <strong className="text-slate-900">
                  {user?.last_login_at ? formatDateTime(user.last_login_at) : 'Current Session'}
                </strong>
              </div>
            </div>
          </div>

          <div className="card p-6 lg:col-span-6">
            <h2 className="text-base font-extrabold text-slate-900">
              Update Verified Mobile Number (6-Digit OTP)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Rotate or bind a new mobile number for passwordless OTP login &amp; donation alerts.
            </p>

            {secMsg && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-800">
                {secMsg}
              </div>
            )}
            {secErr && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-700">
                {secErr}
              </div>
            )}

            <div className="mt-4 space-y-4">
              {bindDevPreview && bindOtpSent && (
                <SimulatedSmsToast
                  otpPreview={bindDevPreview}
                  maskedPhone={bindMasked}
                  onAutofill={(code) => setBindOtpCode(code)}
                  onDismiss={() => setBindDevPreview('')}
                />
              )}

              {!bindOtpSent ? (
                <form onSubmit={handleSendBindOTP} className="space-y-4">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      New Mobile Number
                    </label>
                    <div className="flex">
                      <span className="inline-flex items-center rounded-l-xl border border-r-0 border-slate-300 bg-slate-100 px-3.5 text-sm font-bold text-slate-700">
                        +91
                      </span>
                      <input
                        type="tel"
                        required
                        value={newPhone}
                        onChange={(e) => setNewPhone(e.target.value)}
                        placeholder="98989 89898"
                        className="input-field rounded-l-none font-mono"
                      />
                    </div>
                  </div>
                  <button type="submit" disabled={secLoading} className="btn-primary w-full">
                    <Smartphone className="h-4 w-4" />
                    {secLoading ? 'Dispatching OTP...' : 'Send Verification OTP'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyBindOTP} className="space-y-4">
                  <OtpInput
                    value={bindOtpCode}
                    onChange={setBindOtpCode}
                    disabled={secLoading}
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setBindOtpSent(false)}
                      className="btn-secondary"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={secLoading || bindOtpCode.length !== 6}
                      className="btn-primary flex-1"
                    >
                      Verify &amp; Bind Mobile Number
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
