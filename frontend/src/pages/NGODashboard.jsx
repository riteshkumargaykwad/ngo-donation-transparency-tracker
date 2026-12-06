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
} from 'lucide-react';
import api, { uploadFile } from '../services/api';
import { formatINR } from '../utils/format';
import { StatusBadge, TransparencyBadge } from '../components/StatusBadge';

export default function NGODashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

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

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadDashboard = useCallback(async () => {
    try {
      const res = await api.get('/ngo/dashboard');
      setData(res.data.data);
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
      showToast('Verification document uploaded and submitted to Platform Admin!');
      await loadDashboard();
    } catch (err) {
      alert(err.response?.data?.error || 'Upload failed');
    } finally {
      setUploading(false);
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
      alert(err.response?.data?.error || 'Banner upload failed');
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
      await loadDashboard();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed creating campaign');
    }
  };

  const handleSubmitDraft = async (campaignId) => {
    try {
      await api.patch(`/ngo/campaigns/${campaignId}/submit`);
      showToast('Campaign submitted for Admin approval!');
      await loadDashboard();
    } catch (err) {
      alert(err.response?.data?.error || 'Submission failed');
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
      alert(err.response?.data?.error || 'Upload failed');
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
      alert('Please upload a file or paste at least one evidence URL.');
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
      showToast('Milestone evidence submitted! Platform Admin notified for escrow fund release.');
      await loadDashboard();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed submitting milestone evidence');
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
      alert(err.response?.data?.error || 'Invoice upload failed');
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
      alert(err.response?.data?.error || 'Failed logging expense');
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
  const analytics = data?.analytics || {};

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
        label: 'Invoice Utilized (INR)',
        data: campaigns.map((c) => c.utilized_amount),
        backgroundColor: '#059669',
        borderRadius: 6,
      },
    ],
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {toast && (
        <div className="mb-6 flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {toast}
        </div>
      )}

      {/* NGO Header & Verification Banner */}
      <div className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-extrabold text-slate-900">{ngo.org_name}</h1>
              <StatusBadge status={ngo.verified_status} />
              <TransparencyBadge score={ngo.transparency_score} />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Reg No: <span className="font-mono font-semibold">{ngo.reg_number}</span> • {ngo.address}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="btn-secondary cursor-pointer text-xs">
              <Upload className="h-4 w-4" />
              {uploading ? 'Uploading...' : 'Upload Verification Docs'}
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
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-medium text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Your NGO status is currently <strong>{ngo.verified_status}</strong>. Upload your registration certificate above so a Platform Compliance Admin can verify your organization and unlock campaign creation.
              {ngo.rejection_reason ? ` (Note: ${ngo.rejection_reason})` : ''}
            </span>
          </div>
        )}
      </div>

      {/* Analytics KPIs */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-5">
          <div className="text-xs font-bold uppercase text-slate-500">Total Raised</div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {formatINR(analytics.total_raised)}
          </div>
        </div>
        <div className="card p-5">
          <div className="text-xs font-bold uppercase text-amber-700">Held in Platform Escrow</div>
          <div className="mt-1.5 text-2xl font-extrabold text-amber-800">
            {formatINR(analytics.held_in_escrow)}
          </div>
        </div>
        <div className="card p-5">
          <div className="text-xs font-bold uppercase text-sky-700">Released to NGO</div>
          <div className="mt-1.5 text-2xl font-extrabold text-sky-800">
            {formatINR(analytics.total_released)}
          </div>
        </div>
        <div className="card p-5">
          <div className="text-xs font-bold uppercase text-emerald-700">Invoice-Verified Utilized</div>
          <div className="mt-1.5 text-2xl font-extrabold text-emerald-800">
            {formatINR(analytics.total_utilized)}
          </div>
        </div>
      </div>

      {/* Chart.js Campaign Financial Analytics */}
      {campaigns.length > 0 && (
        <div className="card mt-6 p-6">
          <h2 className="text-base font-extrabold text-slate-900">
            Campaign Escrow vs Utilization Analytics
          </h2>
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
        </div>
      )}

      {/* Campaigns & Milestone Manager */}
      <div className="mt-8 space-y-6">
        <h2 className="text-lg font-extrabold text-slate-900">
          Your Campaigns &amp; Phased Milestones ({campaigns.length})
        </h2>

        {campaigns.map((camp) => (
          <div key={camp.campaign_id} className="card p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2.5">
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
                  Raised: <strong>{formatINR(camp.raised_amount)}</strong> / {formatINR(camp.target_amount)} • Released:{' '}
                  <strong className="text-sky-700">{formatINR(camp.released_amount)}</strong> • Invoices Logged:{' '}
                  <strong className="text-emerald-700">{formatINR(camp.utilized_amount)}</strong>
                </p>
              </div>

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
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {(camp.milestones || []).map((m) => (
                <div
                  key={m.milestone_id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900">
                      Phase {m.phase_order}: {m.title}
                    </span>
                    <StatusBadge status={m.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Target: {formatINR(m.target_amount)} • Released: {formatINR(m.released_amount)} • Invoices:{' '}
                    {(m.expenses || []).length}
                  </p>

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
                        Upload Evidence &amp; Request Release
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
        ))}
      </div>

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

              {/* Phased Milestones Builder */}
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
                Submit Milestone Evidence (Phase {evidenceMs.phase_order})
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
                Submit for Admin Escrow Release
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
                Save Expense &amp; Update Trust Score
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
