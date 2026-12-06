import React from 'react';
import { ShieldCheck, Lock, FileCheck2 } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2 font-extrabold text-slate-900">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              TrustLedger NGO Platform
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              Ensuring 100% financial transparency in charitable giving via phased milestone-gated fund releases and invoice-backed utilization tracking.
            </p>
          </div>
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <div className="text-xs font-bold text-slate-900">SHA-256 Cryptographic Audit Trail</div>
              <p className="mt-1 text-xs text-slate-500">
                Every verification, donation, fund tranche release, and vendor invoice is chained in an immutable PostgreSQL ledger.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <FileCheck2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <div className="text-xs font-bold text-slate-900">Verifiable Donor Receipts</div>
              <p className="mt-1 text-xs text-slate-500">
                Instant SHA-256 fingerprinted tax &amp; escrow receipts with live field evidence updates.
              </p>
            </div>
          </div>
        </div>
        <div className="mt-8 border-t border-slate-100 pt-6 text-center text-xs text-slate-400">
          © {new Date().getFullYear()} NGO Donation Transparency Tracker • React 18 + Go (Gin/GORM) + PostgreSQL
        </div>
      </div>
    </footer>
  );
}
