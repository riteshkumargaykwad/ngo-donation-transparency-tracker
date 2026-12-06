import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Doughnut } from 'react-chartjs-2';
import {
  MapPin,
  Calendar,
  ShieldCheck,
  Lock,
  ExternalLink,
  Flag,
  CheckCircle2,
  Clock,
  FileText,
  CreditCard,
  Download,
  X,
} from 'lucide-react';
import api, { getReceiptUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatINR, formatDate, calcPercent, categoryLabel } from '../utils/format';
import { StatusBadge, TransparencyBadge } from '../components/StatusBadge';

export default function CampaignDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);

  // Donation Form & Checkout Modal state
  const [amount, setAmount] = useState(2000);
  const [selectedTier, setSelectedTier] = useState(null);
  const [donorMessage, setDonorMessage] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [checkoutOrder, setCheckoutOrder] = useState(null);
  const [capturedDonation, setCapturedDonation] = useState(null);
  const [donating, setDonating] = useState(false);
  const [donateError, setDonateError] = useState('');

  // Flag Modal state
  const [flagOpen, setFlagOpen] = useState(false);
  const [flagReason, setFlagReason] = useState('Invoice discrepancy');
  const [flagDetails, setFlagDetails] = useState('');
  const [flagSuccess, setFlagSuccess] = useState('');

  const loadDetail = useCallback(async () => {
    try {
      const res = await api.get(`/campaigns/${id}`);
      setDetail(res.data.data);
    } catch {
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
      </div>
    );
  }

  if (!detail?.campaign) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h2 className="text-xl font-bold text-slate-800">Campaign not found</h2>
        <Link to="/" className="btn-primary mt-4">
          Back to Campaigns
        </Link>
      </div>
    );
  }

  const { campaign: camp, recent_donations: recentDonations = [], escrow_balance: escrowBalance = 0 } = detail;
  const pct = calcPercent(camp.raised_amount, camp.target_amount);
  const canDonate = camp.status === 'active' || camp.status === 'in_progress';

  const chartData = {
    labels: ['Invoice-Verified Utilized', 'Released (Awaiting Invoice)', 'Protected in Escrow'],
    datasets: [
      {
        data: [
          Math.max(0, camp.utilized_amount),
          Math.max(0, camp.released_amount - camp.utilized_amount),
          Math.max(0, escrowBalance),
        ],
        backgroundColor: ['#059669', '#0ea5e9', '#f59e0b'],
        borderWidth: 0,
      },
    ],
  };

  const handleStartCheckout = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/login');
      return;
    }
    setDonateError('');
    setDonating(true);
    try {
      const res = await api.post('/donations/initiate', {
        campaign_id: camp.campaign_id,
        tier_id: selectedTier,
        amount: Number(amount),
        is_recurring: isRecurring,
        is_anonymous: isAnonymous,
        donor_message: donorMessage,
      });
      setCheckoutOrder(res.data.data);
    } catch (err) {
      setDonateError(err.response?.data?.error || 'Could not initiate payment order.');
    } finally {
      setDonating(false);
    }
  };

  const handleCompleteMockGateway = async (simulateFail = false) => {
    if (!checkoutOrder) return;
    setDonating(true);
    setDonateError('');
    try {
      const res = await api.post('/donations/verify', {
        donation_id: checkoutOrder.donation.donation_id,
        gateway_order_id: checkoutOrder.order.order_id,
        gateway_payment_id: `pay_mock_${Date.now()}`,
        gateway_signature: simulateFail ? 'FAIL_SIGNATURE' : `sig_verified_${Date.now()}`,
      });
      setCapturedDonation(res.data.data);
      setCheckoutOrder(null);
      setDonorMessage('');
      await loadDetail();
    } catch (err) {
      setDonateError(err.response?.data?.error || 'Payment verification failed.');
      setCheckoutOrder(null);
    } finally {
      setDonating(false);
    }
  };

  const handleFlagSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/campaigns/${camp.campaign_id}/flag`, {
        reason: flagReason,
        details: flagDetails,
      });
      setFlagSuccess('Flag submitted to Platform Compliance Admin & logged in SHA-256 audit ledger.');
      setFlagDetails('');
      setTimeout(() => {
        setFlagOpen(false);
        setFlagSuccess('');
      }, 2000);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed submitting report');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-12">
        {/* LEFT COLUMN: Story, Fund Breakdown, Milestones & Invoices */}
        <div className="space-y-8 lg:col-span-8">
          <div className="card overflow-hidden">
            {camp.banner_url && (
              <img
                src={camp.banner_url}
                alt={camp.title}
                className="h-72 w-full object-cover"
              />
            )}
            <div className="p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                  {categoryLabel(camp.category)}
                </span>
                <StatusBadge status={camp.status} />
                {camp.ngo && <TransparencyBadge score={camp.ngo.transparency_score} />}
              </div>

              <h1 className="mt-3 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                {camp.title}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-5 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  {camp.ngo?.org_name} (Reg: {camp.ngo?.reg_number})
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-4 w-4 text-slate-400" />
                  {camp.location}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-4 w-4 text-slate-400" />
                  Ends {formatDate(camp.end_date)}
                </span>
              </div>

              <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {camp.description}
              </p>

              {user && (
                <div className="mt-6 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setFlagOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition hover:text-rose-600"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    Flag Suspicious Activity or Invoice Discrepancy
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Live Financial Accountability & Chart.js Breakdown */}
          <div className="card p-6 sm:p-8">
            <h2 className="text-lg font-extrabold text-slate-900">
              Live Escrow &amp; Utilization Ledger
            </h2>
            <p className="text-xs text-slate-500">
              Real-time split of every rupee raised between Platform Escrow, Released Tranches, and Vendor GST Invoices
            </p>

            <div className="mt-6 grid items-center gap-6 sm:grid-cols-12">
              <div className="grid grid-cols-2 gap-3 sm:col-span-7">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-[11px] font-bold uppercase text-slate-500">Total Raised</div>
                  <div className="mt-1 text-lg font-extrabold text-slate-900">
                    {formatINR(camp.raised_amount)}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                  <div className="text-[11px] font-bold uppercase text-amber-800">Held in Escrow</div>
                  <div className="mt-1 text-lg font-extrabold text-amber-900">
                    {formatINR(escrowBalance)}
                  </div>
                </div>
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4">
                  <div className="text-[11px] font-bold uppercase text-sky-800">Released to NGO</div>
                  <div className="mt-1 text-lg font-extrabold text-sky-900">
                    {formatINR(camp.released_amount)}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                  <div className="text-[11px] font-bold uppercase text-emerald-800">
                    Invoice-Backed Utilized
                  </div>
                  <div className="mt-1 text-lg font-extrabold text-emerald-900">
                    {formatINR(camp.utilized_amount)}
                  </div>
                </div>
              </div>

              <div className="mx-auto w-48 sm:col-span-5">
                {camp.raised_amount > 0 ? (
                  <Doughnut
                    data={chartData}
                    options={{
                      cutout: '68%',
                      plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } },
                    }}
                  />
                ) : (
                  <p className="text-center text-xs text-slate-400">
                    Be the first donor to initiate escrow tracking!
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Phased Milestones & Vendor GST Invoices */}
          <div className="card p-6 sm:p-8">
            <h2 className="text-lg font-extrabold text-slate-900">
              Milestone-Gated Fund Release Roadmap
            </h2>
            <p className="text-xs text-slate-500">
              Next-phase funds unlock only after field evidence &amp; invoices are verified by Platform Admin
            </p>

            <div className="mt-6 space-y-5">
              {(camp.milestones || []).map((m) => (
                <div
                  key={m.milestone_id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">
                          Phase {m.phase_order}
                        </span>
                        <h3 className="text-sm font-extrabold text-slate-900">{m.title}</h3>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-600">{m.description}</p>
                    </div>
                    <StatusBadge status={m.status} />
                  </div>

                  <div className="mt-3 flex flex-wrap gap-4 text-xs font-semibold text-slate-600">
                    <span>Phase Budget: {formatINR(m.target_amount)}</span>
                    <span className="text-emerald-700">
                      Released: {formatINR(m.released_amount)}
                    </span>
                    {m.due_date && (
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Clock className="h-3.5 w-3.5" /> Due {formatDate(m.due_date)}
                      </span>
                    )}
                  </div>

                  {m.progress_notes && (
                    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700">
                      <span className="font-bold text-slate-900">Field Update: </span>
                      {m.progress_notes}
                    </div>
                  )}

                  {/* Evidence Links */}
                  {m.evidence_files && m.evidence_files.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {m.evidence_files.map((url, idx) => (
                        <a
                          key={idx}
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Field Evidence #{idx + 1}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Vendor Invoices Table */}
                  {m.expenses && m.expenses.length > 0 && (
                    <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white">
                      <div className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        Verified Vendor Expenses &amp; GST Invoices
                      </div>
                      <div className="divide-y divide-slate-100">
                        {m.expenses.map((exp) => (
                          <div
                            key={exp.expense_id}
                            className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                          >
                            <div>
                              <div className="font-bold text-slate-900">{exp.item_name}</div>
                              <div className="text-[11px] text-slate-500">
                                Vendor: {exp.vendor_name || 'Verified Supplier'} • {exp.notes}
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-extrabold text-slate-900">
                                {formatINR(exp.amount)}
                              </span>
                              <a
                                href={exp.invoice_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700"
                              >
                                <FileText className="h-3 w-3" />
                                Invoice
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Sticky Donation Box & Supporter Wall */}
        <div className="space-y-6 lg:col-span-4">
          <div className="card sticky top-20 p-6">
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-extrabold text-slate-900">
                {formatINR(camp.raised_amount)}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                of {formatINR(camp.target_amount)} goal
              </span>
            </div>
            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-600"
                style={{ width: `${pct}%` }}
              />
            </div>

            {capturedDonation && (
              <div className="mt-5 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-900">
                <div className="font-extrabold">
                  Thank you! Receipt {capturedDonation.receipt_number} Issued
                </div>
                <p className="mt-1">
                  Your donation of {formatINR(capturedDonation.amount)} is locked in milestone-gated escrow.
                </p>
                <a
                  href={getReceiptUrl(capturedDonation.donation_id)}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-primary mt-3 w-full py-2 text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  View / Print Official SHA-256 Receipt
                </a>
              </div>
            )}

            {donateError && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                {donateError}
              </div>
            )}

            {/* Suggested Tiers */}
            {camp.tiers && camp.tiers.length > 0 && (
              <div className="mt-5 space-y-2">
                <div className="text-xs font-bold text-slate-700">Select an Impact Tier</div>
                {camp.tiers.map((t) => (
                  <button
                    key={t.tier_id}
                    type="button"
                    onClick={() => {
                      setSelectedTier(t.tier_id);
                      setAmount(t.amount);
                    }}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      Number(amount) === Number(t.amount)
                        ? 'border-emerald-500 bg-emerald-50/70'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-extrabold text-slate-900">
                      <span>{t.title}</span>
                      <span className="text-emerald-700">{formatINR(t.amount)}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600">{t.impact_description}</p>
                  </button>
                ))}
              </div>
            )}

            {canDonate ? (
              <form onSubmit={handleStartCheckout} className="mt-5 space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Donation Amount (INR)
                  </label>
                  <input
                    type="number"
                    min={100}
                    step={100}
                    required
                    value={amount}
                    onChange={(e) => {
                      setSelectedTier(null);
                      setAmount(e.target.value);
                    }}
                    className="input-field font-bold"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Message of Encouragement (Optional)
                  </label>
                  <input
                    type="text"
                    value={donorMessage}
                    onChange={(e) => setDonorMessage(e.target.value)}
                    placeholder="Keep up the impactful work!"
                    className="input-field"
                  />
                </div>

                <div className="flex items-center justify-between text-xs text-slate-600">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isAnonymous}
                      onChange={(e) => setIsAnonymous(e.target.checked)}
                      className="rounded text-emerald-600"
                    />
                    Donate anonymously
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isRecurring}
                      onChange={(e) => setIsRecurring(e.target.checked)}
                      className="rounded text-emerald-600"
                    />
                    Monthly pledge
                  </label>
                </div>

                <button type="submit" disabled={donating} className="btn-primary w-full py-3">
                  <Lock className="h-4 w-4" />
                  {donating ? 'Preparing Escrow Order...' : `Donate ${formatINR(amount)}`}
                </button>
              </form>
            ) : (
              <div className="mt-5 rounded-xl bg-slate-100 p-4 text-center text-xs font-semibold text-slate-600">
                This campaign is {camp.status} and no longer accepting donations.
              </div>
            )}

            {/* Recent Supporters */}
            <div className="mt-6 border-t border-slate-100 pt-5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Recent Verified Contributions ({recentDonations.length})
              </h3>
              <div className="mt-3 max-h-56 space-y-2.5 overflow-y-auto">
                {recentDonations.map((d) => (
                  <div
                    key={d.donation_id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-bold text-slate-900">
                      <span>{d.donor_name}</span>
                      <span className="text-emerald-700">{formatINR(d.amount)}</span>
                    </div>
                    {d.donor_message && (
                      <p className="mt-1 italic text-slate-600">“{d.donor_message}”</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Payment Gateway Checkout Modal */}
      {checkoutOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-emerald-600 p-2 text-white">
                  <CreditCard className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-slate-900">
                    TrustLedger Escrow Gateway
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">
                    Order: {checkoutOrder.order.order_id}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOrder(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 rounded-xl bg-emerald-50 p-4 text-center">
              <div className="text-xs font-semibold text-emerald-800">Escrow Contribution Amount</div>
              <div className="mt-1 text-2xl font-extrabold text-emerald-950">
                {formatINR(checkoutOrder.order.amount)}
              </div>
              <div className="mt-1 text-[11px] text-emerald-700">
                Ref: {checkoutOrder.donation.transaction_ref}
              </div>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-slate-600">
              In local development (<code className="font-mono">PAYMENT_DRIVER=mock</code>), confirm below to simulate a verified Razorpay/UPI webhook capture, update PostgreSQL escrow, and append a SHA-256 audit entry.
            </p>

            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                disabled={donating}
                onClick={() => handleCompleteMockGateway(false)}
                className="btn-primary w-full py-3"
              >
                {donating ? 'Verifying Signature...' : 'Complete Verified Payment (UPI / Card)'}
              </button>
              <button
                type="button"
                disabled={donating}
                onClick={() => handleCompleteMockGateway(true)}
                className="btn-secondary w-full py-2 text-xs text-rose-600"
              >
                Simulate Invalid Signature Failure
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Flag Suspicious Campaign Modal */}
      {flagOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                Flag Suspicious Campaign
              </h3>
              <button
                type="button"
                onClick={() => setFlagOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {flagSuccess ? (
              <div className="mt-4 rounded-xl bg-emerald-50 p-4 text-xs font-bold text-emerald-800">
                {flagSuccess}
              </div>
            ) : (
              <form onSubmit={handleFlagSubmit} className="mt-4 space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Reason</label>
                  <select
                    value={flagReason}
                    onChange={(e) => setFlagReason(e.target.value)}
                    className="input-field"
                  >
                    <option value="Invoice discrepancy">Vendor Invoice Discrepancy</option>
                    <option value="Unverified field photos">Suspicious / Unverified Field Photos</option>
                    <option value="Misleading campaign claims">Misleading Campaign Claims</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Detailed Observation *
                  </label>
                  <textarea
                    rows={3}
                    required
                    minLength={10}
                    value={flagDetails}
                    onChange={(e) => setFlagDetails(e.target.value)}
                    placeholder="Provide details so Platform Compliance Admins can audit..."
                    className="input-field"
                  />
                </div>
                <button type="submit" className="btn-primary w-full bg-rose-600 hover:bg-rose-700">
                  Submit Compliance Flag
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
