import React, { useRef, useState } from 'react';
import { Download, Save, Trash2, Upload } from 'lucide-react';
import {
  CompanyProfile,
  JobCardFormat,
  JobCardRecord,
  RecentActivityItem,
} from '../types/jobCard';
import { exportFullBackup, parseFullBackup } from '../utils/storage';

interface CompanyProfileViewProps {
  profile: CompanyProfile;
  format: JobCardFormat;
  savedCards: JobCardRecord[];
  recent: RecentActivityItem[];
  lastBackupAt?: string | null;
  onSaveProfile: (next: CompanyProfile) => void;
  onRestoreBackup: (payload: {
    format: JobCardFormat;
    companyProfile: CompanyProfile;
    cards: JobCardRecord[];
    recent: RecentActivityItem[];
  }) => void;
  onBackupExported?: () => void;
  onNotify: (msg: string) => void;
}

export const CompanyProfileView: React.FC<CompanyProfileViewProps> = ({
  profile,
  format,
  savedCards,
  recent,
  lastBackupAt,
  onSaveProfile,
  onRestoreBackup,
  onBackupExported,
  onNotify,
}) => {
  const [draft, setDraft] = useState<CompanyProfile>(profile);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      onNotify('Logo chhota image chunein (1.5 MB se kam)');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const next = { ...draft, logoDataUrl: String(reader.result || '') };
      setDraft(next);
      onSaveProfile(next);
    };
    reader.readAsDataURL(file);
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

  const handleRemoveLogo = () => {
    const next = { ...draft, logoDataUrl: '' };
    setDraft(next);
    onSaveProfile(next);
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseFullBackup(String(reader.result || ''));
      if (!parsed) {
        onNotify('Invalid backup file — sahi JSON file chunein');
      } else {
        setDraft(parsed.companyProfile);
        onRestoreBackup(parsed);
      }
      if (backupInputRef.current) backupInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-3 sm:px-6 py-5 space-y-5">
      <div>
        <h1 className="text-lg font-bold text-slate-900 font-display">Company Profile</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Ye details card ke header mein dikhengi. Jo field khaali chhodenge woh print nahi hogi.
        </p>
      </div>

      {/* Editable Company Details */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
        {/* Logo upload */}
        <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-slate-100">
          <div className="h-16 w-28 rounded-md border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
            {draft.logoDataUrl ? (
              <img
                src={draft.logoDataUrl}
                alt="Company logo"
                className="max-h-full max-w-full object-contain p-1"
              />
            ) : (
              <span className="text-[11px] text-slate-400">No Logo</span>
            )}
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-700">Company Logo</div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Logo
              </button>
              {draft.logoDataUrl && (
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-md"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              )}
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
              />
            </div>
          </div>
        </div>

        {/* Text inputs — blank by default except company name */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="block sm:col-span-2 space-y-1">
            <span className="text-xs font-semibold text-slate-700">Company Name</span>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </label>

          <label className="block sm:col-span-2 space-y-1">
            <span className="text-xs font-semibold text-slate-700">Address</span>
            <textarea
              rows={2}
              value={draft.address}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none resize-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Phone</span>
            <input
              type="text"
              value={draft.phone}
              onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Email</span>
            <input
              type="email"
              value={draft.email}
              onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </label>

          <label className="block sm:col-span-2 space-y-1">
            <span className="text-xs font-semibold text-slate-700">GST No.</span>
            <input
              type="text"
              value={draft.gstNo}
              onChange={(e) => setDraft({ ...draft, gstNo: e.target.value })}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono uppercase text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </label>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={() => onSaveProfile(draft)}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors"
          >
            <Save className="w-4 h-4" />
            Save Profile
          </button>
        </div>
      </div>

      {/* Offline Device Backup & Restore */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 font-display">
            Backup & Restore (IndexedDB Offline Data)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Abhi device par {savedCards.length} saved {savedCards.length === 1 ? 'card' : 'cards'} stored hain.
            {lastBackupAt
              ? ` Last backup: ${new Date(lastBackupAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}.`
              : ' Abhi tak koi backup download nahi hua.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              exportFullBackup(format, draft, savedCards, recent);
              onBackupExported?.();
              onNotify('Backup download ho gaya!');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-md hover:bg-slate-100 min-h-[40px]"
          >
            <Download className="w-4 h-4" />
            Backup Download
          </button>
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-md hover:bg-slate-100 min-h-[40px]"
          >
            <Upload className="w-4 h-4" />
            Restore Backup
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreFile}
            className="hidden"
          />
        </div>
      </div>
    </div>
  );
};
