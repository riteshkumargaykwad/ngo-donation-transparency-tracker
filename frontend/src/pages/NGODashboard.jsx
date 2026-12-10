import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Bar } from 'react-chartjs-2';
import {
  Plus,
  Upload,
  FileSpreadsheet,
  Send,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  X,
  ShieldCheck,
  Smartphone,
  Award,
  Search,
} from 'lucide-react';
import api, { uploadFile } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  formatINR,
  formatDateTime,
  maskPhoneDisplay,
  exportToCSV,
} from '../utils/format';
import { StatusBadge, TransparencyBadge } from '../components/StatusBadge';

const TABS = [
  { id: 'overview', label: 'Executive Analytics & Trust Score' },
  { id: 'campaigns', label: 'Campaigns & Milestone Operations' },
  { id: 'expenses', label: 'Vendor GST Invoice Ledger' },
  { id: 'supporters', label: 'Supporter Contributions' },
  { id: 'kyc', label: 'Organization KYC & Profile' },
];

const LIFECYCLE_STEPS = ['draft', 'pending_approval', 'active', 'in_progress', 'completed'];

export default function NGODashboard() {
  const { user } = useAuth();
  const [tab, setTab] = useState('overview');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [campFilter, setCampFilter] = useState('all');
  const [expSearch, setExpSearch] = useState('');

  // Create Campaign Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [campForm, setCampForm] = useState({
    title: '',
    category: 'health',
    location: '',
    target_amount: 200000,
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
    banner_url: '',
    description: '',
    submit_for_review: true,
    tiers: [
      { title: 'Field Kit Supporter', amount: 1500, impact_description: 'Supports 10 rural beneficiaries' },
      { title: 'Village Impact Patron', amount: 10000, impact_description: 'Sponsors 1 full community unit' },
    ],
    milestones: [
      { phase_order: 1, title: 'Phase 1: Procurement & Site Mobilization', description: 'Initial equipment procurement with vendor proforma invoices', target_amount: 100000 },
      { phase_order: 2, title: 'Phase 2: Field Deployment & Impact Audit', description: 'Complete installation and publish beneficiary verification', target_amount: 100000 },
    ],
  });

  // Milestone Evidence Modal
  const [evidenceMs, setEvidenceMs] = useState(null);
  const [evidenceUrls, setEvidenceUrls] = useState('');
  const [progressNotes, setProgressNotes] = useState('');

  // Expense Invoice Modal
  const [expenseMs, setExpenseMs] = useState(null);
  const [expForm, setExpForm] = useState({
    item_name: '',
    vendor_name: '',
    amount: '',
    invoice_url: '',
    notes: '',
  });

  // Final Completion Report Modal
  const [completeCamp, setCompleteCamp] = useState(null);
  const [completeForm, setCompleteForm] = useState({
    completion_report_url: '',
    completion_notes: '',
  });

  // KYC Profile Edit state
  const [kycForm, setKycForm] = useState({
    org_name: '',
    description: '',
    address: '',
    website: '',
    docs_url: '',
  });

  const showToast = (msg) => {
    setToast(msg);
    setErrorMsg('');
    setTimeout(() => setToast(''), 4500);
  };

  const loadDashboard = useCallback(async () => {
    try {
      const res = await api.get('/ngo/dashboard');
      const payload = res.data.data;
      setData(payload);
      if (payload?.ngo) {
        setKycForm({
          org_name: payload.ngo.org_name || '',
          description: payload.ngo.description || '',
          address: payload.ngo.address || '',
          website: payload.ngo.website || '',
          docs_url: payload.ngo.docs_url || '',
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleUploadNGODoc = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadFile(file, 'ngo_docs');
      await api.put('/ngo/profile', { docs_url: url });
      showToast('Statutory KYC certificate uploaded & queued for Platform Admin verification!');
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveKYCProfile = async (e) => {
    e.preventDefault();
    try {
      await api.put('/ngo/profile', kycForm);
      showToast('Organization KYC profile saved & recorded in SHA-256 audit log!');
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Profile update failed');
    }
  };

  const handleBannerUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadFile(file, 'banners');
      setCampForm((f) => ({ ...f, banner_url: url }));
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Banner upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateCampaign = async (e) => {
    e.preventDefault();
    try {
      await api.post('/ngo/campaigns', {
        ...campForm,
        target_amount: Number(campForm.target_amount),
        tiers: campForm.tiers.map((t) => ({ ...t, amount: Number(t.amount) })),
        milestones: campForm.milestones.map((m, idx) => ({
          ...m,
          phase_order: idx + 1,
          target_amount: Number(m.target_amount),
        })),
      });
      setCreateOpen(false);
      showToast('Campaign created and logged in SHA-256 audit ledger!');
      setTab('campaigns');
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Failed creating campaign');
    }
  };

  const handleSubmitDraft = async (campaignId) => {
    try {
      await api.patch(`/ngo/campaigns/${campaignId}/submit`);
      showToast('Campaign submitted to Platform Compliance Admin for approval!');
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Submission failed');
    }
  };

  const handleEvidenceFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadFile(file, 'evidence');
      setEvidenceUrls((prev) => (prev ? `${prev}\n${url}` : url));
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitEvidence = async (e) => {
    e.preventDefault();
    const files = evidenceUrls
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (files.length === 0) {
      setErrorMsg('Upload or enter at least one photo/PDF evidence URL.');
      return;
    }
    try {
      await api.post(`/ngo/milestones/${evidenceMs.milestone_id}/submit`, {
        evidence_files: files,
        progress_notes: progressNotes,
      });
      setEvidenceMs(null);
      setEvidenceUrls('');
      setProgressNotes('');
      showToast('Milestone evidence submitted! Admin notified for escrow tranche disbursement.');
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Failed submitting milestone evidence');
    }
  };

  const handleInvoiceFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadFile(file, 'invoices');
      setExpForm((f) => ({ ...f, invoice_url: url }));
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Invoice upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitExpense = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/ngo/milestones/${expenseMs.milestone_id}/expenses`, {
        ...expForm,
        amount: Number(expForm.amount),
      });
      setExpenseMs(null);
      setExpForm({ item_name: '', vendor_name: '', amount: '', invoice_url: '', notes: '' });
      showToast('Vendor GST invoice logged & Transparency Score recalculated!');
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Failed logging expense');
    }
  };

  const handleCompletionReportUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadFile(file, 'reports');
      setCompleteForm((f) => ({ ...f, completion_report_url: url }));
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Report upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitCompletion = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/ngo/campaigns/${completeCamp.campaign_id}/complete`, completeForm);
      setCompleteCamp(null);
      setCompleteForm({ completion_report_url: '', completion_notes: '' });
      showToast('Final impact report published — campaign marked Completed!');
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Could not complete campaign');
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
      </div>
    );
  }

  const ngo = data?.ngo || {};
  const campaigns = data?.campaigns || [];
  const expenseLedger = data?.expense_ledger || [];
  const recentDonations = data?.recent_donations || [];
  const scoreBreakdown = data?.score_breakdown || {};
  const analytics = data?.analytics || {};

  const filteredCampaigns =
    campFilter === 'all'
      ? campaigns
      : campaigns.filter((c) => c.status === campFilter);

  const filteredExpenses = expenseLedger.filter((ex) => {
    if (!expSearch.trim()) return true;
    const q = expSearch.toLowerCase();
    return (
      (ex.item_name || '').toLowerCase().includes(q) ||
      (ex.vendor_name || '').toLowerCase().includes(q) ||
      (ex.campaign_title || '').toLowerCase().includes(q)
    );
  });

  const chartData = {
    labels: campaigns.map((c) => c.title.slice(0, 22) + '…'),
    datasets: [
      {
        label: 'Raised (INR)',
        data: campaigns.map((c) => c.raised_amount),
        backgroundColor: '#0f172a',
        borderRadius: 6,
      },
      {
        label: 'Released (INR)',
        data: campaigns.map((c) => c.released_amount),
        backgroundColor: '#0ea5e9',
        borderRadius: 6,
      },
      {
        label: 'GST Invoice Utilized (INR)',
        data: campaigns.map((c) => c.utilized_amount),
        backgroundColor: '#059669',
        borderRadius: 6,
      },
    ],
  };

  const handleExportExpensesCSV = () => {
    exportToCSV(
      `ngo-gst-expense-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
      expenseLedger.map((e) => ({
        Date: e.uploaded_at,
        Campaign: e.campaign_title,
        Phase: e.phase_order,
        Item: e.item_name,
        Vendor: e.vendor_name,
        Amount_INR: e.amount,
        Notes: e.notes,
        Invoice_URL: e.invoice_url,
      }))
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {toast && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {toast}
        </div>
      )}
      {errorMsg && (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Executive NGO Banner */}
      <div className="card bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 p-6 text-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-extrabold">{ngo.org_name}</h1>
              <StatusBadge status={ngo.verified_status} />
              <TransparencyBadge score={ngo.transparency_score} />
            </div>
            <p className="mt-1.5 text-xs text-slate-300">
              Reg ID: <span className="font-mono font-bold text-emerald-300">{ngo.reg_number}</span> • Signatory Mobile:{' '}
              <span className="font-mono">{maskPhoneDisplay(user?.phone)}</span> • {ngo.address}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/20">
              <Upload className="h-4 w-4" />
              {uploading ? 'Uploading...' : 'Upload KYC Certificate'}
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={handleUploadNGODoc}
              />
            </label>

            <button
              type="button"
              disabled={ngo.verified_status !== 'approved'}
              onClick={() => setCreateOpen(true)}
              className="btn-primary text-xs"
            >
              <Plus className="h-4 w-4" />
              Launch New Campaign
            </button>
          </div>
        </div>

        {ngo.verified_status !== 'approved' && (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-amber-400/40 bg-amber-500/15 p-3.5 text-xs text-amber-100">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
            <span>
              Your NGO compliance status is <strong>{ngo.verified_status}</strong>. Upload your registration certificate so a Platform Compliance Admin can verify your organization and unlock public fundraising.
              {ngo.rejection_reason ? ` (Admin Note: ${ngo.rejection_reason})` : ''}
            </span>
          </div>
        )}
      </div>

      {/* 5 Financial KPIs */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="card p-5">
          <div className="text-[11px] font-bold uppercase text-slate-500">Gross Funds Raised</div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {formatINR(analytics.total_raised)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {analytics.unique_donors || 0} unique donor(s)
          </div>
        </div>
        <div className="card p-5">
          <div className="text-[11px] font-bold uppercase text-amber-700">Platform Escrow Custody</div>
          <div className="mt-1.5 text-2xl font-extrabold text-amber-800">
            {formatINR(analytics.held_in_escrow)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Unlocks via milestone proof</div>
        </div>
        <div className="card p-5">
          <div className="text-[11px] font-bold uppercase text-sky-700">Disbursed to NGO</div>
          <div className="mt-1.5 text-2xl font-extrabold text-sky-800">
            {formatINR(analytics.total_released)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Unreconciled: {formatINR(analytics.unaccounted_released)}
          </div>
        </div>
        <div className="card p-5">
          <div className="text-[11px] font-bold uppercase text-emerald-700">GST Invoice Utilized</div>
          <div className="mt-1.5 text-2xl font-extrabold text-emerald-800">
            {formatINR(analytics.total_utilized)}
          </div>
          <div className="mt-1 text-[11px] font-semibold text-emerald-700">
            {Number(analytics.utilization_rate_pct || 0).toFixed(1)}% invoice reconciliation
          </div>
        </div>
        <div className="card p-5">
          <div className="text-[11px] font-bold uppercase text-indigo-700">Live Trust Rating</div>
          <div className="mt-1.5 text-2xl font-extrabold text-indigo-900">
            {Number(ngo.transparency_score || 0).toFixed(1)} / 100
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Auto-computed on every invoice</div>
        </div>
      </div>

      {/* Tabs */}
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

      {/* TAB 1: OVERVIEW & TRANSPARENCY SCORE BREAKDOWN */}
      {tab === 'overview' && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="card p-6 lg:col-span-7">
            <h2 className="text-sm font-extrabold text-slate-900">
              Campaign Escrow vs GST Utilization Telemetry
            </h2>
            {campaigns.length > 0 ? (
              <div className="mt-4 h-64">
                <Bar
                  data={chartData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { position: 'top' } },
                  }}
                />
              </div>
            ) : (
              <p className="py-12 text-center text-xs text-slate-400">
                No campaigns published yet.
              </p>
            )}
          </div>

          {/* Algorithmic Transparency Score Breakdown */}
          <div className="card p-6 lg:col-span-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              <h2 className="text-sm font-extrabold text-slate-900">
                Transparency Score Algorithm Breakdown
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              How your public <strong>{Number(ngo.transparency_score || 0).toFixed(1)}/100</strong> rating is calculated:
            </p>

            <div className="mt-5 space-y-3.5 text-xs">
              {[
                {
                  label: 'Statutory KYC Approval Baseline',
                  val: scoreBreakdown.base_kyc_points || 0,
                  max: 60,
                  color: 'bg-slate-900',
                },
                {
                  label: 'Milestone Admin Verification Ratio',
                  val: scoreBreakdown.milestone_points || 0,
                  max: 20,
                  color: 'bg-indigo-600',
                },
                {
                  label: 'GST Invoice-Backed Fund Utilization',
                  val: scoreBreakdown.invoice_utilization_points || 0,
                  max: 15,
                  color: 'bg-emerald-600',
                },
                {
                  label: 'Field Photo & Completion Report Proof',
                  val: scoreBreakdown.evidence_bonus_points || 0,
                  max: 5,
                  color: 'bg-sky-500',
                },
              ].map((item) => (
                <div key={item.label}>
                  <div className="flex justify-between font-bold text-slate-700">
                    <span>{item.label}</span>
                    <span>
                      {Number(item.val).toFixed(1)} / {item.max} pts
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${item.color}`}
                      style={{ width: `${Math.min(100, (item.val / item.max) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}

              {Number(scoreBreakdown.compliance_penalty_points || 0) > 0 && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 font-bold text-rose-700">
                  Compliance Fraud Flag Deduction: -{scoreBreakdown.compliance_penalty_points} pts
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CAMPAIGNS, LIFECYCLE STEPPER & MILESTONE OPERATIONS */}
      {tab === 'campaigns' && (
        <div className="mt-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'All Campaigns' },
                { id: 'draft', label: 'Drafts' },
                { id: 'pending_approval', label: 'Pending Approval' },
                { id: 'active', label: 'Active' },
                { id: 'in_progress', label: 'In Progress' },
                { id: 'completed', label: 'Completed' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCampFilter(f.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    campFilter === f.id
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredCampaigns.length === 0 ? (
            <div className="card p-10 text-center text-xs text-slate-500">
              No campaigns in this state.
            </div>
          ) : (
            filteredCampaigns.map((camp) => {
              const allVerified =
                (camp.milestones || []).length > 0 &&
                (camp.milestones || []).every((m) => m.status === 'verified');
              const activeStepIdx = LIFECYCLE_STEPS.indexOf(camp.status);

              return (
                <div key={camp.campaign_id} className="card p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Link
                          to={`/campaigns/${camp.campaign_id}`}
                          className="text-lg font-extrabold text-slate-900 hover:text-emerald-700"
                        >
                          {camp.title}
                        </Link>
                        <StatusBadge status={camp.status} />
                        <Link
                          to={`/campaigns/${camp.campaign_id}`}
                          className="text-slate-400 hover:text-emerald-600"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </Link>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Raised: <strong>{formatINR(camp.raised_amount)}</strong> /{' '}
                        {formatINR(camp.target_amount)} • Released:{' '}
                        <strong className="text-sky-700">{formatINR(camp.released_amount)}</strong> • GST Invoices:{' '}
                        <strong className="text-emerald-700">{formatINR(camp.utilized_amount)}</strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {(camp.status === 'draft' || camp.status === 'rejected') && (
                        <button
                          type="button"
                          onClick={() => handleSubmitDraft(camp.campaign_id)}
                          className="btn-primary text-xs"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Submit for Admin Approval
                        </button>
                      )}
                      {allVerified && camp.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => setCompleteCamp(camp)}
                          className="btn-primary bg-indigo-600 text-xs hover:bg-indigo-700"
                        >
                          <Award className="h-3.5 w-3.5" />
                          Publish Final Completion Report
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Lifecycle State Machine Visualizer */}
                  {activeStepIdx >= 0 && (
                    <div className="mt-4 grid grid-cols-5 gap-1.5">
                      {LIFECYCLE_STEPS.map((st, idx) => (
                        <div key={st} className="text-center">
                          <div
                            className={`h-1.5 rounded-full ${
                              idx <= activeStepIdx ? 'bg-emerald-600' : 'bg-slate-200'
                            }`}
                          />
                          <div
                            className={`mt-1 text-[10px] font-bold uppercase ${
                              idx === activeStepIdx ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          >
                            {st.replace('_', ' ')}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Milestones Grid */}
                  <div className="mt-5 grid gap-4 md:grid-cols-2">
                    {(camp.milestones || []).map((m) => (
                      <div
                        key={m.milestone_id}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-900">
                            Phase {m.phase_order}: {m.title}
                          </span>
                          <StatusBadge status={m.status} />
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          Phase Budget: {formatINR(m.target_amount)} • Disbursed:{' '}
                          <strong className="text-emerald-700">{formatINR(m.released_amount)}</strong> • Invoices:{' '}
                          {(m.expenses || []).length}
                        </p>
                        {m.admin_feedback && (
                          <p className="mt-1.5 rounded-lg bg-white p-2 text-[11px] text-slate-600">
                            <strong>Admin Note:</strong> {m.admin_feedback}
                          </p>
                        )}

                        <div className="mt-3 flex flex-wrap gap-2">
                          {m.status !== 'verified' && (
                            <button
                              type="button"
                              onClick={() => {
                                setEvidenceMs(m);
                                setEvidenceUrls((m.evidence_files || []).join('\n'));
                                setProgressNotes(m.progress_notes || '');
                              }}
                              className="btn-primary px-3 py-1.5 text-xs"
                            >
                              <Upload className="h-3.5 w-3.5" />
                              Submit Proof &amp; Request Release
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setExpenseMs(m)}
                            className="btn-secondary px-3 py-1.5 text-xs"
                          >
                            <FileSpreadsheet className="h-3.5 w-3.5" />
                            Log GST Invoice
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: VENDOR GST EXPENSE LEDGER */}
      {tab === 'expenses' && (
        <div className="card mt-6 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Vendor Expense &amp; GST Invoice Reconciliation Ledger ({expenseLedger.length})
              </h2>
              <p className="text-xs text-slate-500">
                Immutable public accounting of every rupee spent across campaign milestones
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="relative w-56">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={expSearch}
                  onChange={(e) => setExpSearch(e.target.value)}
                  placeholder="Filter vendor or item..."
                  className="input-field py-1.5 pl-9 text-xs"
                />
              </div>
              {expenseLedger.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportExpensesCSV}
                  className="btn-secondary text-xs"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Export CSV
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Logged At</th>
                  <th className="px-4 py-3">Campaign &amp; Phase</th>
                  <th className="px-4 py-3">Line Item</th>
                  <th className="px-4 py-3">Vendor</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3 text-right">GST Proof</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExpenses.map((ex) => (
                  <tr key={ex.expense_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-slate-500">{formatDateTime(ex.uploaded_at)}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{ex.campaign_title}</div>
                      <div className="text-[11px] text-slate-500">Phase {ex.phase_order}</div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {ex.item_name}
                      {ex.notes && <div className="text-[11px] font-normal text-slate-500">{ex.notes}</div>}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{ex.vendor_name}</td>
                    <td className="px-4 py-3 font-extrabold text-emerald-700">
                      {formatINR(ex.amount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <a
                        href={ex.invoice_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700 hover:bg-emerald-100"
                      >
                        View Invoice <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: SUPPORTER CONTRIBUTIONS */}
      {tab === 'supporters' && (
        <div className="card mt-6 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
            <h2 className="text-base font-extrabold text-slate-900">
              Incoming Escrow Contributions ({recentDonations.length})
            </h2>
            {recentDonations.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  exportToCSV(
                    `ngo-supporters-${new Date().toISOString().slice(0, 10)}.csv`,
                    recentDonations
                  )
                }
                className="btn-secondary text-xs"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Export Supporters CSV
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Donor</th>
                  <th className="px-4 py-3">Campaign</th>
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">Message</th>
                  <th className="px-4 py-3 text-right">Escrow Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentDonations.map((d) => (
                  <tr key={d.donation_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-slate-500">{formatDateTime(d.donated_at)}</td>
                    <td className="px-4 py-3 font-bold text-slate-900">{d.donor_name}</td>
                    <td className="px-4 py-3 text-slate-700">{d.campaign_title}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">{d.transaction_ref}</td>
                    <td className="px-4 py-3 italic text-slate-500">{d.donor_message || '—'}</td>
                    <td className="px-4 py-3 text-right font-extrabold text-emerald-700">
                      {formatINR(d.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: ORGANIZATION KYC & PROFILE */}
      {tab === 'kyc' && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleSaveKYCProfile} className="card space-y-4 p-6 lg:col-span-8">
            <h2 className="text-base font-extrabold text-slate-900">
              Statutory Organization Profile &amp; KYC Dossier
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Registered NGO Name
                </label>
                <input
                  type="text"
                  required
                  value={kycForm.org_name}
                  onChange={(e) => setKycForm((f) => ({ ...f, org_name: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Official Website
                </label>
                <input
                  type="text"
                  value={kycForm.website}
                  onChange={(e) => setKycForm((f) => ({ ...f, website: e.target.value }))}
                  placeholder="https://..."
                  className="input-field"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Registered Office Address
              </label>
              <input
                type="text"
                required
                value={kycForm.address}
                onChange={(e) => setKycForm((f) => ({ ...f, address: e.target.value }))}
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Mission &amp; Governance Statement
              </label>
              <textarea
                rows={3}
                value={kycForm.description}
                onChange={(e) => setKycForm((f) => ({ ...f, description: e.target.value }))}
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Uploaded Registration / 80G Certificate URL
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={kycForm.docs_url}
                  onChange={(e) => setKycForm((f) => ({ ...f, docs_url: e.target.value }))}
                  className="input-field flex-1 font-mono text-xs"
                />
                {kycForm.docs_url && (
                  <a
                    href={kycForm.docs_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary text-xs"
                  >
                    Preview <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>

            <button type="submit" className="btn-primary">
              Save Organization Dossier
            </button>
          </form>

          <div className="card space-y-3 p-6 text-xs lg:col-span-4">
            <h3 className="text-sm font-extrabold text-slate-900">Signatory Security</h3>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <div className="text-slate-500">Signatory Representative</div>
              <div className="mt-0.5 font-bold text-slate-900">{user?.name}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <div className="text-slate-500">Official Email</div>
              <div className="mt-0.5 font-bold text-slate-900">{user?.email}</div>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3.5">
              <div className="text-emerald-800">Verified OTP Mobile</div>
              <div className="mt-0.5 flex items-center gap-1.5 font-mono font-bold text-emerald-900">
                <Smartphone className="h-4 w-4" />
                {user?.phone || 'Not linked'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 1: Create Campaign */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="my-8 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-slate-900">
                Launch Milestone-Gated Campaign
              </h3>
              <button type="button" onClick={() => setCreateOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleCreateCampaign} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Campaign Title *</label>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={campForm.title}
                  onChange={(e) => setCampForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Clean Drinking Water RO Units for 8 Rural Schools"
                  className="input-field"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Category</label>
                  <select
                    value={campForm.category}
                    onChange={(e) => setCampForm((f) => ({ ...f, category: e.target.value }))}
                    className="input-field"
                  >
                    <option value="health">Healthcare</option>
                    <option value="education">Education</option>
                    <option value="animal_welfare">Animal Welfare</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Target Amount (INR)
                  </label>
                  <input
                    type="number"
                    min={1000}
                    required
                    value={campForm.target_amount}
                    onChange={(e) => setCampForm((f) => ({ ...f, target_amount: e.target.value }))}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Location *</label>
                  <input
                    type="text"
                    required
                    value={campForm.location}
                    onChange={(e) => setCampForm((f) => ({ ...f, location: e.target.value }))}
                    placeholder="Nashik, Maharashtra"
                    className="input-field"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Start Date</label>
                  <input
                    type="date"
                    required
                    value={campForm.start_date}
                    onChange={(e) => setCampForm((f) => ({ ...f, start_date: e.target.value }))}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">End Date</label>
                  <input
                    type="date"
                    required
                    value={campForm.end_date}
                    onChange={(e) => setCampForm((f) => ({ ...f, end_date: e.target.value }))}
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Campaign Banner (Upload Image or Paste URL)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={campForm.banner_url}
                    onChange={(e) => setCampForm((f) => ({ ...f, banner_url: e.target.value }))}
                    placeholder="https://... or click Upload"
                    className="input-field flex-1"
                  />
                  <label className="btn-secondary shrink-0 cursor-pointer text-xs">
                    <Upload className="h-4 w-4" />
                    Upload
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      className="hidden"
                      onChange={handleBannerUpload}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Detailed Mission &amp; Budget Plan *
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={20}
                  value={campForm.description}
                  onChange={(e) => setCampForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Describe beneficiary count, vendors, and phased deliverables..."
                  className="input-field"
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase text-slate-700">
                    Phased Escrow Milestones
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCampForm((f) => ({
                        ...f,
                        milestones: [
                          ...f.milestones,
                          {
                            phase_order: f.milestones.length + 1,
                            title: `Phase ${f.milestones.length + 1}`,
                            description: 'Deliverable verification',
                            target_amount: 50000,
                          },
                        ],
                      }))
                    }
                    className="text-xs font-bold text-emerald-700 hover:underline"
                  >
                    + Add Phase
                  </button>
                </div>
                <div className="mt-3 space-y-3">
                  {campForm.milestones.map((ms, idx) => (
                    <div key={idx} className="grid gap-2 rounded-lg bg-white p-3 sm:grid-cols-3">
                      <input
                        type="text"
                        required
                        value={ms.title}
                        onChange={(e) => {
                          const copy = [...campForm.milestones];
                          copy[idx].title = e.target.value;
                          setCampForm((f) => ({ ...f, milestones: copy }));
                        }}
                        placeholder="Phase Title"
                        className="input-field text-xs"
                      />
                      <input
                        type="text"
                        required
                        value={ms.description}
                        onChange={(e) => {
                          const copy = [...campForm.milestones];
                          copy[idx].description = e.target.value;
                          setCampForm((f) => ({ ...f, milestones: copy }));
                        }}
                        placeholder="Deliverables"
                        className="input-field text-xs"
                      />
                      <input
                        type="number"
                        required
                        min={1000}
                        value={ms.target_amount}
                        onChange={(e) => {
                          const copy = [...campForm.milestones];
                          copy[idx].target_amount = e.target.value;
                          setCampForm((f) => ({ ...f, milestones: copy }));
                        }}
                        placeholder="Budget (INR)"
                        className="input-field text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={campForm.submit_for_review}
                  onChange={(e) =>
                    setCampForm((f) => ({ ...f, submit_for_review: e.target.checked }))
                  }
                />
                Submit immediately for Platform Admin approval (uncheck to save as Draft)
              </label>

              <button type="submit" className="btn-primary w-full py-3">
                Publish Campaign
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Upload Milestone Evidence */}
      {evidenceMs && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                Submit Milestone Proof (Phase {evidenceMs.phase_order})
              </h3>
              <button type="button" onClick={() => setEvidenceMs(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSubmitEvidence} className="mt-4 space-y-4">
              <div>
                <div className="mb-1 flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>Evidence File URLs (one per line) *</span>
                  <label className="cursor-pointer text-emerald-600 hover:underline">
                    + Upload Photo/PDF
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.pdf"
                      className="hidden"
                      onChange={handleEvidenceFileSelect}
                    />
                  </label>
                </div>
                <textarea
                  rows={3}
                  required
                  value={evidenceUrls}
                  onChange={(e) => setEvidenceUrls(e.target.value)}
                  placeholder="Upload a file above or paste image/PDF URL..."
                  className="input-field font-mono text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Field Progress &amp; Deliverable Notes *
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  value={progressNotes}
                  onChange={(e) => setProgressNotes(e.target.value)}
                  placeholder="Describe completed work, serial numbers, and beneficiary count..."
                  className="input-field"
                />
              </div>

              <button type="submit" disabled={uploading} className="btn-primary w-full py-2.5">
                Submit for Admin Escrow Disbursement
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Log Vendor Expense & GST Invoice */}
      {expenseMs && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                Log Vendor Expense &amp; GST Invoice
              </h3>
              <button type="button" onClick={() => setExpenseMs(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSubmitExpense} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Line Item *</label>
                <input
                  type="text"
                  required
                  value={expForm.item_name}
                  onChange={(e) => setExpForm((f) => ({ ...f, item_name: e.target.value }))}
                  placeholder="Portable Hematology Analyzer"
                  className="input-field"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Vendor Name *</label>
                  <input
                    type="text"
                    required
                    value={expForm.vendor_name}
                    onChange={(e) => setExpForm((f) => ({ ...f, vendor_name: e.target.value }))}
                    placeholder="MedTech Solutions Pvt Ltd"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Amount (INR) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={expForm.amount}
                    onChange={(e) => setExpForm((f) => ({ ...f, amount: e.target.value }))}
                    className="input-field"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  GST Invoice PDF / Photo *
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={expForm.invoice_url}
                    onChange={(e) => setExpForm((f) => ({ ...f, invoice_url: e.target.value }))}
                    placeholder="Upload file or paste invoice URL"
                    className="input-field flex-1 text-xs"
                  />
                  <label className="btn-secondary shrink-0 cursor-pointer text-xs">
                    <Upload className="h-4 w-4" />
                    Upload
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      className="hidden"
                      onChange={handleInvoiceFileSelect}
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">GST / Serial Notes</label>
                <input
                  type="text"
                  value={expForm.notes}
                  onChange={(e) => setExpForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="GST Invoice #INV-2026-441"
                  className="input-field"
                />
              </div>
              <button type="submit" disabled={uploading} className="btn-primary w-full py-2.5">
                Save Expense &amp; Recalculate Trust Score
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal 4: Publish Final Completion Report */}
      {completeCamp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                Publish Final Campaign Completion Report
              </h3>
              <button type="button" onClick={() => setCompleteCamp(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSubmitCompletion} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Final Impact Audit Report PDF / Image *
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={completeForm.completion_report_url}
                    onChange={(e) =>
                      setCompleteForm((f) => ({ ...f, completion_report_url: e.target.value }))
                    }
                    placeholder="Upload PDF or paste report URL"
                    className="input-field flex-1 text-xs"
                  />
                  <label className="btn-secondary shrink-0 cursor-pointer text-xs">
                    <Upload className="h-4 w-4" />
                    Upload
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="hidden"
                      onChange={handleCompletionReportUpload}
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Beneficiary Outcome Summary *
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  value={completeForm.completion_notes}
                  onChange={(e) =>
                    setCompleteForm((f) => ({ ...f, completion_notes: e.target.value }))
                  }
                  placeholder="Summarize total beneficiaries served and final audit sign-off..."
                  className="input-field"
                />
              </div>
              <button type="submit" disabled={uploading} className="btn-primary w-full py-2.5">
                Mark Campaign Completed
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
