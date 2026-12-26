import React from 'react';
import { Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { SyncStatus } from '../types/jobCard';

interface SyncStatusBadgeProps {
  status: SyncStatus;
  companyCode: string;
  pendingCount: number;
  onClick: () => void;
}

export const SyncStatusBadge: React.FC<SyncStatusBadgeProps> = ({
  status,
  companyCode,
  pendingCount,
  onClick,
}) => {
  let label = 'Offline';
  let classes = 'text-slate-700 bg-slate-100 border-slate-300';
  let Icon = CloudOff;

  if (!companyCode) {
    label = 'Offline';
    classes = 'text-slate-700 bg-slate-100 border-slate-300';
    Icon = CloudOff;
  } else if (status === 'syncing') {
    label = pendingCount > 0 ? `Syncing (${pendingCount})` : 'Syncing';
    classes = 'text-blue-800 bg-blue-50 border-blue-200';
    Icon = RefreshCw;
  } else if (status === 'synced') {
    label = pendingCount > 0 ? `Synced · ${pendingCount}` : 'Synced';
    classes = 'text-emerald-800 bg-emerald-50 border-emerald-200';
    Icon = Cloud;
  } else if (status === 'error') {
    label = pendingCount > 0 ? `Offline (${pendingCount})` : 'Offline';
    classes = 'text-amber-900 bg-amber-50 border-amber-300';
    Icon = CloudOff;
  } else {
    label = pendingCount > 0 ? `Offline (${pendingCount})` : 'Offline';
    classes = 'text-slate-700 bg-slate-100 border-slate-300';
    Icon = CloudOff;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title={
        companyCode
          ? `Company Code: ${companyCode} — Click to sync or change code`
          : 'Click to set Company Sync Code (e.g. LPE-01)'
      }
      className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${classes}`}
    >
      <Icon
        className={`w-3.5 h-3.5 shrink-0 ${status === 'syncing' ? 'animate-spin' : ''}`}
      />
      <span>{label}</span>
    </button>
  );
};
