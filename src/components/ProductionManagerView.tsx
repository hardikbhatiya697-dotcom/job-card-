import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  ListChecks,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Shield,
  Sun,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ConflictRecord,
  ManagedJobCard,
  ManagedSyncItem,
  PRODUCTION_STAGES,
  ProductionStageKey,
  StageStatus,
  UserProfile,
  UserRole,
} from '../types/jobCard';
import {
  createEmptyStages,
  deriveOverallStatus,
  generateNextJobCardNo,
  generateSafeId,
} from '../utils/managedDb';
import {
  exportManagedCardsCsv,
  exportManagedCardsPdf,
  exportSingleJobCardPdf,
} from '../utils/managedExport';
import { listUserProfiles, updateUserAccess } from '../utils/firebase';
import { PWAInstallButton } from './PWAInstallButton';

export type ManagerSection = 'dashboard' | 'cards' | 'form' | 'sync' | 'users';

interface ProductionManagerViewProps {
  cards: ManagedJobCard[];
  syncQueue: ManagedSyncItem[];
  conflicts: ConflictRecord[];
  lastSyncAt: string | null;
  isOnline: boolean;
  isSyncing: boolean;
  user: UserProfile | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveCard: (card: ManagedJobCard, isNew: boolean) => void;
  onDeleteCard: (card: ManagedJobCard) => void;
  onRetrySync: () => void;
  onResolveConflict: (conflict: ConflictRecord, choice: 'local' | 'remote') => void;
  onOpenLegacyA4: () => void;
  onOpenLegacyDashboard: () => void;
  onOpenLegacyFormat: () => void;
  onOpenLegacyCompany: () => void;
  onNotify: (msg: string) => void;
}

interface FormState {
  id: string;
  jobCardNo: string;
  customerName: string;
  poNumber: string;
  orderNumber: string;
  drawingNumber: string;
  material: string;
  quantity: string;
  jobDescription: string;
  date: string;
  remarks: string;
  stages: ManagedJobCard['stages'];
}

function buildBlankForm(existing: ManagedJobCard[]): FormState {
  return {
    id: generateSafeId('jc'),
    jobCardNo: generateNextJobCardNo(existing),
    customerName: '',
    poNumber: '',
    orderNumber: '',
    drawingNumber: '',
    material: '',
    quantity: '1',
    jobDescription: '',
    date: new Date().toISOString().slice(0, 10),
    remarks: '',
    stages: createEmptyStages(),
  };
}

function formFromCard(card: ManagedJobCard): FormState {
  return {
    id: card.id,
    jobCardNo: card.jobCardNo,
    customerName: card.customerName,
    poNumber: card.poNumber,
    orderNumber: card.orderNumber,
    drawingNumber: card.drawingNumber,
    material: card.material,
    quantity: String(card.quantity ?? 0),
    jobDescription: card.jobDescription,
    date: card.date || new Date().toISOString().slice(0, 10),
    remarks: card.remarks,
    stages: JSON.parse(JSON.stringify(card.stages)),
  };
}

function statusTextClass(status: string): string {
  if (status === 'Completed') return 'text-emerald-700 dark:text-emerald-400';
  if (status === 'In Progress') return 'text-orange-600 dark:text-orange-400';
  return 'text-slate-600 dark:text-slate-400';
}

export const ProductionManagerView: React.FC<ProductionManagerViewProps> = ({
  cards,
  syncQueue,
  conflicts,
  lastSyncAt,
  isOnline,
  isSyncing,
  user,
  theme,
  onToggleTheme,
  onSignIn,
  onSignOut,
  onSaveCard,
  onDeleteCard,
  onRetrySync,
  onResolveConflict,
  onOpenLegacyA4,
  onOpenLegacyDashboard,
  onOpenLegacyFormat,
  onOpenLegacyCompany,
  onNotify,
}) => {
  const [section, setSection] = useState<ManagerSection>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'In Progress' | 'Completed'>('All');
  const [customerFilter, setCustomerFilter] = useState('');
  const [orderFilter, setOrderFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  // Active form & modals
  const [editingCard, setEditingCard] = useState<ManagedJobCard | null>(null);
  const [form, setForm] = useState<FormState>(() => buildBlankForm(cards));
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [viewingCard, setViewingCard] = useState<ManagedJobCard | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedJobCard | null>(null);

  // Admin Users
  const [teamUsers, setTeamUsers] = useState<UserProfile[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);

  // Effectively treat signed-out offline user as local supervisor (can create/edit locally; Admin required to delete cloud records)
  const isAdmin = user ? user.role === 'admin' : true;
  const isCloudAdmin = user?.role === 'admin';
  const activeCards = useMemo(() => cards.filter((c) => !c.deletedAt), [cards]);

  const stats = useMemo(() => {
    const total = activeCards.length;
    const pending = activeCards.filter((c) => c.status === 'Pending').length;
    const inProgress = activeCards.filter((c) => c.status === 'In Progress').length;
    const completed = activeCards.filter((c) => c.status === 'Completed').length;
    return { total, pending, inProgress, completed };
  }, [activeCards]);

  const stageChartData = useMemo(
    () =>
      PRODUCTION_STAGES.map((s) => ({
        stage: s.shortLabel,
        Completed: activeCards.filter((c) => c.stages[s.key]?.status === 'Completed').length,
        InProgress: activeCards.filter((c) => c.stages[s.key]?.status === 'In Progress').length,
        Pending: activeCards.filter((c) => (c.stages[s.key]?.status ?? 'Pending') === 'Pending').length,
      })),
    [activeCards]
  );

  const uniqueCustomers = useMemo(() => {
    const set = new Set<string>();
    for (const c of activeCards) {
      if (c.customerName) set.add(c.customerName);
    }
    return Array.from(set).sort();
  }, [activeCards]);

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const ord = orderFilter.trim().toLowerCase();
    return activeCards.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (customerFilter && c.customerName !== customerFilter) return false;
      if (dateFilter && c.date !== dateFilter) return false;
      if (ord && !(c.orderNumber || '').toLowerCase().includes(ord)) return false;
      if (!q) return true;
      return [
        c.jobCardNo,
        c.customerName,
        c.poNumber,
        c.orderNumber,
        c.drawingNumber,
        c.material,
        c.jobDescription,
        c.remarks,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [activeCards, customerFilter, dateFilter, orderFilter, searchQuery, statusFilter]);

  const loadTeamUsers = useCallback(async () => {
    if (!isCloudAdmin || !isOnline) return;
    setUsersLoading(true);
    setUsersError(null);
    try {
      const list = await listUserProfiles();
      setTeamUsers(list);
    } catch {
      setUsersError('Could not load user directory. Check Admin permissions and connection.');
    } finally {
      setUsersLoading(false);
    }
  }, [isCloudAdmin, isOnline]);

  useEffect(() => {
    if (section === 'users' && isCloudAdmin && isOnline) {
      void loadTeamUsers();
    }
  }, [isCloudAdmin, isOnline, loadTeamUsers, section]);

  const openNewForm = () => {
    setEditingCard(null);
    setForm(buildBlankForm(cards));
    setFormErrors({});
    setSection('form');
    setSidebarOpen(false);
  };

  const openEditForm = (card: ManagedJobCard) => {
    setEditingCard(card);
    setForm(formFromCard(card));
    setFormErrors({});
    setSection('form');
    setViewingCard(null);
    setSidebarOpen(false);
  };

  const updateStage = (
    key: ProductionStageKey,
    patch: Partial<{ status: StageStatus; operator: string; notes: string }>
  ) => {
    setForm((prev) => ({
      ...prev,
      stages: {
        ...prev.stages,
        [key]: {
          ...prev.stages[key],
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      },
    }));
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.jobCardNo.trim()) errs.jobCardNo = 'Job Card Number is required.';
    if (!form.customerName.trim()) errs.customerName = 'Customer Name is required.';
    if (!form.date.trim()) errs.date = 'Date is required.';
    const qtyNum = Number(form.quantity);
    if (!form.quantity.trim() || !Number.isFinite(qtyNum) || qtyNum <= 0) {
      errs.quantity = 'Enter a valid quantity greater than 0.';
    }
    if (!form.jobDescription.trim()) {
      errs.jobDescription = 'Job Description is required.';
    }
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      onNotify('Please fix the highlighted form fields.');
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const actorUid = user?.uid || 'local-device';
    const actorName = user?.displayName || 'Local Operator';
    const overallStatus = deriveOverallStatus(form.stages);

    const record: ManagedJobCard = {
      id: editingCard ? editingCard.id : form.id,
      jobCardNo: form.jobCardNo.trim(),
      customerName: form.customerName.trim(),
      poNumber: form.poNumber.trim(),
      orderNumber: form.orderNumber.trim(),
      drawingNumber: form.drawingNumber.trim(),
      material: form.material.trim(),
      quantity: qtyNum,
      jobDescription: form.jobDescription.trim(),
      date: form.date,
      remarks: form.remarks.trim(),
      status: overallStatus,
      stages: form.stages,
      ownerUid: editingCard ? editingCard.ownerUid : actorUid,
      ownerName: editingCard ? editingCard.ownerName : actorName,
      updatedByUid: actorUid,
      updatedByName: actorName,
      createdAt: editingCard ? editingCard.createdAt : nowIso,
      updatedAt: nowIso,
      updatedAtMs: nowMs,
      version: (editingCard?.version || 0) + 1,
      deletedAt: '',
      deletedAtMs: 0,
      syncPending: true,
    };

    onSaveCard(record, !editingCard);
    setEditingCard(null);
    setSection('cards');
  };

  const handleToggleUserRole = async (target: UserProfile, nextRole: UserRole) => {
    try {
      await updateUserAccess(target.uid, { role: nextRole });
      setTeamUsers((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, role: nextRole } : u))
      );
      onNotify(`${target.displayName} updated to ${nextRole}.`);
    } catch {
      onNotify('Failed to update role. Ensure you are signed in as Admin.');
    }
  };

  const handleToggleUserActive = async (target: UserProfile) => {
    try {
      const nextActive = !target.active;
      await updateUserAccess(target.uid, { active: nextActive });
      setTeamUsers((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, active: nextActive } : u))
      );
      onNotify(`${target.displayName} ${nextActive ? 'activated' : 'disabled'}.`);
    } catch {
      onNotify('Failed to update user status.');
    }
  };

  const failedCount = syncQueue.filter((q) => q.status === 'failed').length;
  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('All');
    setCustomerFilter('');
    setOrderFilter('');
    setDateFilter('');
  };

  const navItems: { id: ManagerSection; label: string; Icon: React.FC<{ className?: string }>; badge?: number }[] = [
    { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { id: 'cards', label: 'Job Cards', Icon: ListChecks, badge: activeCards.length || undefined },
    { id: 'form', label: 'New Job Card', Icon: Plus },
    {
      id: 'sync',
      label: 'Sync & Conflicts',
      Icon: RefreshCw,
      badge: syncQueue.length + conflicts.length || undefined,
    },
    ...(isCloudAdmin ? [{ id: 'users' as const, label: 'Team & Roles', Icon: Users }] : []),
  ];

  const sectionTitleMap: Record<ManagerSection, string> = {
    dashboard: 'Dashboard',
    cards: 'Job Cards',
    form: editingCard ? `Edit ${editingCard.jobCardNo}` : 'Create Job Card',
    sync: 'Sync Queue & Conflicts',
    users: 'Team & Roles',
  };

  return (
    <div className="no-print min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Navy Industrial Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[250px] shrink-0 bg-[#0f2442] text-slate-100 flex flex-col border-r border-slate-800 transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-[58px] px-4 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-md bg-orange-600 flex items-center justify-center font-display font-bold text-white text-sm shrink-0">
              LP
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm font-bold tracking-tight text-white truncate">
                Leak Proof Job Card
              </div>
              <div className="text-[11px] text-slate-300 truncate">Engineering Operations</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 text-slate-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="Primary Sidebar" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map(({ id, label, Icon, badge }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (id === 'form') openNewForm();
                  else {
                    setSection(id);
                    setSidebarOpen(false);
                  }
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-orange-600 text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                {typeof badge === 'number' && (
                  <span className={`font-mono tabular-nums text-xs ${active ? 'text-white/90' : 'text-slate-400'}`}>
                    {badge}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-5 mt-4 border-t border-white/10">
            <div className="px-3 pb-2 text-[11px] font-semibold tracking-wider text-slate-400">
              A4 Print Studio & Tools
            </div>
            <button
              type="button"
              onClick={onOpenLegacyA4}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm text-slate-200 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>A4 P/PR/02 Sheet & QR</span>
            </button>
            <button
              type="button"
              onClick={onOpenLegacyDashboard}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm text-slate-200 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
            >
              <BarChart3 className="w-4 h-4 shrink-0" />
              <span>P/PR/02 Reports</span>
            </button>
            <button
              type="button"
              onClick={onOpenLegacyFormat}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm text-slate-200 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>Edit Card Format</span>
            </button>
            <button
              type="button"
              onClick={onOpenLegacyCompany}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm text-slate-200 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Company & Backup</span>
            </button>
          </div>
        </nav>

        {/* Bottom Auth & Footer Zone */}
        <div className="p-3 border-t border-white/10 space-y-2.5">
          {user ? (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md bg-white/5">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">{user.displayName}</div>
                <div className="text-[11px] text-orange-300 capitalize flex items-center gap-1">
                  <Shield className="w-3 h-3 shrink-0" />
                  <span>{user.role}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onSignOut()}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In to Sync</span>
            </button>
          )}
          <div className="text-[11px] text-slate-400 text-center">
            Developer by Hardik Bhatiya
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Single-Row Top Bar */}
        <header className="sticky top-0 z-30 h-[58px] bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 -ml-1 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-[#0f2442] dark:text-white truncate whitespace-nowrap">
              {sectionTitleMap[section]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSection('sync')}
              title={isOnline ? 'Online — click to view sync queue' : 'Offline — saved in IndexedDB'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              {isOnline ? (
                <Wifi className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              )}
              <span className="hidden sm:inline">{isOnline ? (isSyncing ? 'Syncing' : 'Online') : 'Offline'}</span>
              {syncQueue.length > 0 && (
                <span className="font-mono tabular-nums text-orange-600 dark:text-orange-400">
                  ({syncQueue.length})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle light or dark theme"
              className="p-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="hidden md:block">
              <PWAInstallButton />
            </div>

            <button
              type="button"
              onClick={openNewForm}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">New Card</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1360px] w-full mx-auto space-y-6">
          {/* ---------------- DASHBOARD ---------------- */}
          {section === 'dashboard' && (
            <>
              {/* Alert strips only when real conflicts or failed sync items exist */}
              {conflicts.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 text-sm">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      <strong className="tabular-nums">{conflicts.length}</strong> sync conflict
                      {conflicts.length === 1 ? '' : 's'} need review before overwriting.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('sync')}
                    className="px-3 py-1.5 text-xs font-semibold bg-amber-700 hover:bg-amber-800 text-white rounded-md whitespace-nowrap"
                  >
                    Resolve Now
                  </button>
                </div>
              )}

              {/* KPI Strip (4 flat single-elevation cards) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Job Cards', value: stats.total, sub: 'Active records', accent: 'text-[#0f2442] dark:text-white' },
                  { label: 'Pending', value: stats.pending, sub: 'Awaiting start', accent: 'text-slate-700 dark:text-slate-200' },
                  { label: 'In Progress', value: stats.inProgress, sub: 'On shop floor', accent: 'text-orange-600 dark:text-orange-400' },
                  { label: 'Completed', value: stats.completed, sub: 'All 8 stages done', accent: 'text-emerald-700 dark:text-emerald-400' },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4"
                  >
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {kpi.label}
                    </div>
                    <div className={`mt-1.5 font-mono tabular-nums text-3xl font-bold ${kpi.accent}`}>
                      {kpi.value}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{kpi.sub}</div>
                  </div>
                ))}
              </div>

              {/* 8-Stage Production Progress Chart */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#0f2442] dark:text-white">
                      Production Stage Overview
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Welding · Hydro Testing · Blasting · Pickling · Buffing · Painting · Assembly · Dispatch
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        exportManagedCardsCsv(activeCards);
                        onNotify('CSV exported for Excel.');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md whitespace-nowrap"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportManagedCardsPdf(activeCards, 'All Active Job Cards');
                        onNotify('PDF report downloaded.');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0f2442] hover:bg-[#173663] text-white rounded-md whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      PDF Report
                    </button>
                  </div>
                </div>

                {activeCards.length === 0 ? (
                  <div className="py-12 text-center space-y-3 border border-dashed border-slate-300 dark:border-slate-700 rounded-md">
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      No production job cards yet. Create your first card to track all 8 manufacturing stages.
                    </p>
                    <button
                      type="button"
                      onClick={openNewForm}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-orange-600 hover:bg-orange-700 text-white rounded-md"
                    >
                      <Plus className="w-4 h-4" />
                      Create First Job Card
                    </button>
                  </div>
                ) : (
                  <div className="h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stageChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#334155' : '#e2e8f0'} />
                        <XAxis dataKey="stage" tick={{ fontSize: 12, fill: theme === 'dark' ? '#cbd5e1' : '#475569' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: theme === 'dark' ? '#cbd5e1' : '#475569' }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
                            borderColor: theme === 'dark' ? '#334155' : '#cbd5e1',
                            color: theme === 'dark' ? '#f8fafc' : '#0f172a',
                            fontSize: 12,
                          }}
                        />
                        <Bar dataKey="Completed" stackId="a" fill="#15803d" />
                        <Bar dataKey="InProgress" name="In Progress" stackId="a" fill="#ea580c" />
                        <Bar dataKey="Pending" stackId="a" fill={theme === 'dark' ? '#475569' : '#cbd5e1'} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>

              {/* Recent Job Cards Table */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-bold text-[#0f2442] dark:text-white">
                    Recent Job Cards
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSection('cards')}
                    className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap"
                  >
                    View All ({activeCards.length})
                  </button>
                </div>
                {activeCards.length === 0 ? (
                  <div className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    Created job cards appear here and work offline automatically.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="px-4 py-2.5">Job Card No</th>
                          <th className="px-4 py-2.5">Customer</th>
                          <th className="px-4 py-2.5">Order No</th>
                          <th className="px-4 py-2.5 text-right">Qty</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5 text-right">Stages</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {activeCards.slice(0, 6).map((card) => {
                          const done = PRODUCTION_STAGES.filter(
                            (s) => card.stages[s.key]?.status === 'Completed'
                          ).length;
                          return (
                            <tr
                              key={card.id}
                              onClick={() => setViewingCard(card)}
                              className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                            >
                              <td className="px-4 py-2.5 font-mono tabular-nums font-medium text-[#0f2442] dark:text-white whitespace-nowrap">
                                {card.jobCardNo}
                                {card.syncPending && (
                                  <span className="ml-2 text-[11px] font-sans text-amber-600 dark:text-amber-400">
                                    · Pending sync
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-2.5 truncate max-w-[200px]">{card.customerName}</td>
                              <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {card.orderNumber || '-'}
                              </td>
                              <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                                {card.quantity}
                              </td>
                              <td className={`px-4 py-2.5 font-medium whitespace-nowrap ${statusTextClass(card.status)}`}>
                                {card.status}
                              </td>
                              <td className="px-4 py-2.5 font-mono tabular-nums text-right text-slate-600 dark:text-slate-300">
                                {done}/8
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {/* ---------------- JOB CARDS LIST ---------------- */}
          {section === 'cards' && (
            <div className="space-y-4">
              {/* Search & Filter Toolbar */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div className="relative lg:col-span-2">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search JC No, customer, PO, drawing, material..."
                      aria-label="Search job cards"
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:border-orange-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                    aria-label="Filter by status"
                    className="px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:border-orange-500 focus:outline-none"
                  >
                    <option value="All">All Statuses</option>
                    <option value="Pending">Pending</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                  </select>
                  <select
                    value={customerFilter}
                    onChange={(e) => setCustomerFilter(e.target.value)}
                    aria-label="Filter by customer"
                    className="px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:border-orange-500 focus:outline-none"
                  >
                    <option value="">All Customers</option>
                    {uniqueCustomers.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    aria-label="Filter by date"
                    className="px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:border-orange-500 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2 flex-wrap">
                    <input
                      type="text"
                      value={orderFilter}
                      onChange={(e) => setOrderFilter(e.target.value)}
                      placeholder="Order No filter..."
                      aria-label="Filter by order number"
                      className="px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:border-orange-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline"
                    >
                      Clear Filters
                    </button>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {filteredCards.length} of {activeCards.length} shown
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        exportManagedCardsCsv(filteredCards);
                        onNotify(`Exported ${filteredCards.length} record(s) to CSV.`);
                      }}
                      disabled={filteredCards.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md disabled:opacity-50 whitespace-nowrap"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportManagedCardsPdf(filteredCards, `Filtered Report (${filteredCards.length} cards)`);
                        onNotify('PDF report downloaded.');
                      }}
                      disabled={filteredCards.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0f2442] hover:bg-[#173663] text-white rounded-md disabled:opacity-50 whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Export PDF
                    </button>
                  </div>
                </div>
              </div>

              {/* Job Cards Data Table */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                {filteredCards.length === 0 ? (
                  <div className="px-6 py-14 text-center space-y-3">
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      No job cards match your current search or filter settings.
                    </p>
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="px-3 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Reset Filters
                      </button>
                      <button
                        type="button"
                        onClick={openNewForm}
                        className="px-3 py-2 text-xs font-semibold bg-orange-600 hover:bg-orange-700 text-white rounded-md"
                      >
                        Create Job Card
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="px-4 py-3">Job Card No</th>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">PO / Order</th>
                          <th className="px-4 py-3">Material</th>
                          <th className="px-4 py-3 text-right">Qty</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Stages</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {filteredCards.map((card) => {
                          const done = PRODUCTION_STAGES.filter(
                            (s) => card.stages[s.key]?.status === 'Completed'
                          ).length;
                          return (
                            <tr
                              key={card.id}
                              className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                            >
                              <td className="px-4 py-3 font-mono tabular-nums font-semibold text-[#0f2442] dark:text-white whitespace-nowrap">
                                {card.jobCardNo}
                                {card.syncPending && (
                                  <span className="ml-1.5 text-[11px] font-sans font-normal text-amber-600 dark:text-amber-400">
                                    · Unsynced
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                {card.date}
                              </td>
                              <td className="px-4 py-3 max-w-[190px] truncate">{card.customerName}</td>
                              <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                {card.poNumber || '-'} / {card.orderNumber || '-'}
                              </td>
                              <td className="px-4 py-3 max-w-[140px] truncate text-slate-600 dark:text-slate-300">
                                {card.material || '-'}
                              </td>
                              <td className="px-4 py-3 font-mono tabular-nums text-right">
                                {card.quantity}
                              </td>
                              <td className={`px-4 py-3 font-semibold whitespace-nowrap ${statusTextClass(card.status)}`}>
                                {card.status}
                              </td>
                              <td className="px-4 py-3 font-mono tabular-nums text-right text-slate-600 dark:text-slate-300">
                                {done}/8
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-right">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setViewingCard(card)}
                                    title="View details"
                                    aria-label={`View ${card.jobCardNo}`}
                                    className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 rounded"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditForm(card)}
                                    title="Edit card"
                                    aria-label={`Edit ${card.jobCardNo}`}
                                    className="p-1.5 text-[#0f2442] dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      exportSingleJobCardPdf(card);
                                      onNotify(`PDF generated for ${card.jobCardNo}.`);
                                    }}
                                    title="Download printable PDF"
                                    aria-label={`PDF for ${card.jobCardNo}`}
                                    className="p-1.5 text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/40 rounded"
                                  >
                                    <Printer className="w-4 h-4" />
                                  </button>
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => setDeleteTarget(card)}
                                      title="Delete card (Admin)"
                                      aria-label={`Delete ${card.jobCardNo}`}
                                      className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ---------------- CREATE / EDIT FORM ---------------- */}
          {section === 'form' && (
            <form
              onSubmit={handleSubmitForm}
              noValidate
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 sm:p-6 space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h2 className="font-display text-base font-bold text-[#0f2442] dark:text-white">
                    {editingCard ? `Edit Job Card: ${editingCard.jobCardNo}` : 'New Production Job Card'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Saves immediately to IndexedDB offline storage and queues for Firestore sync.
                  </p>
                </div>
                <span className="font-mono tabular-nums text-xs font-semibold text-orange-600 dark:text-orange-400">
                  Overall: {deriveOverallStatus(form.stages)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Job Card Number *
                  </label>
                  <input
                    type="text"
                    value={form.jobCardNo}
                    onChange={(e) => setForm((p) => ({ ...p, jobCardNo: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:border-orange-500 focus:outline-none"
                  />
                  {formErrors.jobCardNo && <p className="mt-1 text-xs text-red-600">{formErrors.jobCardNo}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Date *
                  </label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:border-orange-500 focus:outline-none"
                  />
                  {formErrors.date && <p className="mt-1 text-xs text-red-600">{formErrors.date}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Customer Name *
                  </label>
                  <input
                    type="text"
                    value={form.customerName}
                    onChange={(e) => setForm((p) => ({ ...p, customerName: e.target.value }))}
                    placeholder="e.g. Bharat Heavy Electricals"
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:border-orange-500 focus:outline-none"
                  />
                  {formErrors.customerName && <p className="mt-1 text-xs text-red-600">{formErrors.customerName}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    PO Number
                  </label>
                  <input
                    type="text"
                    value={form.poNumber}
                    onChange={(e) => setForm((p) => ({ ...p, poNumber: e.target.value }))}
                    placeholder="Purchase Order No."
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:border-orange-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Order Number
                  </label>
                  <input
                    type="text"
                    value={form.orderNumber}
                    onChange={(e) => setForm((p) => ({ ...p, orderNumber: e.target.value }))}
                    placeholder="Work / OA Order No."
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:border-orange-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Drawing Number
                  </label>
                  <input
                    type="text"
                    value={form.drawingNumber}
                    onChange={(e) => setForm((p) => ({ ...p, drawingNumber: e.target.value }))}
                    placeholder="DRG-XXXX"
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:border-orange-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Material
                  </label>
                  <input
                    type="text"
                    value={form.material}
                    onChange={(e) => setForm((p) => ({ ...p, material: e.target.value }))}
                    placeholder="e.g. SS 316L / Carbon Steel"
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:border-orange-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Quantity *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={form.quantity}
                    onChange={(e) => setForm((p) => ({ ...p, quantity: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:border-orange-500 focus:outline-none"
                  />
                  {formErrors.quantity && <p className="mt-1 text-xs text-red-600">{formErrors.quantity}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Job Description *
                  </label>
                  <textarea
                    rows={3}
                    value={form.jobDescription}
                    onChange={(e) => setForm((p) => ({ ...p, jobDescription: e.target.value }))}
                    placeholder="Scope of fabrication, dimensions, test pressure, surface finish..."
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:border-orange-500 focus:outline-none"
                  />
                  {formErrors.jobDescription && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.jobDescription}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Remarks
                  </label>
                  <textarea
                    rows={3}
                    value={form.remarks}
                    onChange={(e) => setForm((p) => ({ ...p, remarks: e.target.value }))}
                    placeholder="Inspection notes, delivery priority, special instructions..."
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:border-orange-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* 8 Production Stages Grid */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <h3 className="font-display text-sm font-bold text-[#0f2442] dark:text-white">
                  Production Stages (8 Stages)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {PRODUCTION_STAGES.map((stage) => {
                    const entry = form.stages[stage.key];
                    return (
                      <div
                        key={stage.key}
                        className="border border-slate-200 dark:border-slate-700 rounded-md p-3 bg-slate-50 dark:bg-slate-800/50 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#0f2442] dark:text-white">
                            {stage.order}. {stage.label}
                          </span>
                          <select
                            value={entry?.status ?? 'Pending'}
                            onChange={(e) =>
                              updateStage(stage.key, { status: e.target.value as StageStatus })
                            }
                            aria-label={`${stage.label} status`}
                            className="px-2 py-1 text-xs font-semibold rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          >
                            <option value="Pending">Pending</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Completed">Completed</option>
                          </select>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={entry?.operator ?? ''}
                            onChange={(e) => updateStage(stage.key, { operator: e.target.value })}
                            placeholder="Operator / Vendor"
                            className="px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 focus:border-orange-500 focus:outline-none"
                          />
                          <input
                            type="text"
                            value={entry?.notes ?? ''}
                            onChange={(e) => updateStage(stage.key, { notes: e.target.value })}
                            placeholder="Stage note..."
                            className="px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 focus:border-orange-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setEditingCard(null);
                    setSection('cards');
                  }}
                  className="px-4 py-2 text-sm font-semibold border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold bg-orange-600 hover:bg-orange-700 text-white rounded-md transition-colors"
                >
                  {editingCard ? 'Save Changes' : 'Save Job Card'}
                </button>
              </div>
            </form>
          )}

          {/* ---------------- SYNC QUEUE & CONFLICTS ---------------- */}
          {section === 'sync' && (
            <div className="space-y-5">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-display text-base font-bold text-[#0f2442] dark:text-white">
                    {isOnline ? <Cloud className="w-5 h-5 text-emerald-600" /> : <CloudOff className="w-5 h-5 text-amber-600" />}
                    <span>{isOnline ? 'Connected to Network' : 'Working Offline (IndexedDB)'}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {syncQueue.length} queued · {failedCount} failed · {conflicts.length} conflicts ·{' '}
                    {lastSyncAt ? `Last synced ${new Date(lastSyncAt).toLocaleString()}` : 'Not synced yet'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onRetrySync}
                  disabled={!isOnline || !user || isSyncing}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white rounded-md"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                  {user ? 'Retry Sync Now' : 'Sign In to Sync'}
                </button>
              </div>

              {/* Conflict Resolution Cards */}
              {conflicts.length > 0 && (
                <section className="space-y-3">
                  <h2 className="font-display text-sm font-bold text-amber-800 dark:text-amber-300">
                    Synchronization Conflicts (Review Required)
                  </h2>
                  {conflicts.map((conflict) => (
                    <div
                      key={conflict.id}
                      className="bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-lg p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-mono text-sm font-bold text-[#0f2442] dark:text-white">
                            {conflict.jobCardNo}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-300">
                            {conflict.reason}
                          </div>
                        </div>
                        <span className="text-xs font-mono tabular-nums text-slate-500">
                          {new Date(conflict.detectedAt).toLocaleString()}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                          <div className="font-semibold text-[#0f2442] dark:text-white">Local Copy (Your Device)</div>
                          <div>Customer: {conflict.localCard.customerName}</div>
                          <div>Status: {conflict.localCard.status} · Qty: {conflict.localCard.quantity}</div>
                          <div className="text-slate-500">Updated: {new Date(conflict.localCard.updatedAtMs).toLocaleString()}</div>
                          <button
                            type="button"
                            onClick={() => onResolveConflict(conflict, 'local')}
                            className="mt-2 px-3 py-1.5 font-semibold bg-orange-600 hover:bg-orange-700 text-white rounded"
                          >
                            Keep Local Version
                          </button>
                        </div>

                        <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                          <div className="font-semibold text-[#0f2442] dark:text-white">
                            Cloud Copy ({conflict.remoteCard.updatedByName})
                          </div>
                          <div>Customer: {conflict.remoteCard.customerName}</div>
                          <div>Status: {conflict.remoteCard.status} · Qty: {conflict.remoteCard.quantity}</div>
                          <div className="text-slate-500">Updated: {new Date(conflict.remoteCard.updatedAtMs).toLocaleString()}</div>
                          <button
                            type="button"
                            onClick={() => onResolveConflict(conflict, 'remote')}
                            className="mt-2 px-3 py-1.5 font-semibold bg-[#0f2442] hover:bg-[#173663] text-white rounded"
                          >
                            Use Cloud Version
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {/* Pending Queue Table */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-bold text-[#0f2442] dark:text-white">
                  Pending Synchronization Queue
                </div>
                {syncQueue.length === 0 ? (
                  <div className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400 flex flex-col items-center gap-2">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                    <span>All local changes are synchronized.</span>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {syncQueue.map((item) => (
                      <div key={item.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                        <div>
                          <span className="font-mono font-semibold text-[#0f2442] dark:text-white">
                            {item.payload.jobCardNo}
                          </span>
                          <span className="ml-2 text-xs text-slate-500 uppercase">{item.action}</span>
                          {item.lastError && (
                            <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">{item.lastError}</p>
                          )}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          {item.status === 'failed' ? 'Failed' : 'Pending'} · Attempts: {item.attempts}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ---------------- ADMIN USERS & ROLES ---------------- */}
          {section === 'users' && isCloudAdmin && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-[#0f2442] dark:text-white">
                    Authorized Users & Role Control
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Admins manage records and users. Supervisors can create, view, and update active job cards.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadTeamUsers()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${usersLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {usersError && (
                <div className="px-5 py-3 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs">
                  {usersError}
                </div>
              )}

              {usersLoading ? (
                <div className="p-6 text-sm text-slate-500">Loading authorized users...</div>
              ) : teamUsers.length === 0 ? (
                <div className="p-6 text-sm text-slate-500">No users registered yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="px-4 py-3">User</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {teamUsers.map((u) => {
                        const isSelf = u.uid === user?.uid;
                        return (
                          <tr key={u.uid}>
                            <td className="px-4 py-3 font-medium">{u.displayName}</td>
                            <td className="px-4 py-3 text-xs font-mono text-slate-600 dark:text-slate-300">{u.email}</td>
                            <td className="px-4 py-3">
                              <select
                                value={u.role}
                                disabled={isSelf}
                                onChange={(e) => void handleToggleUserRole(u, e.target.value as UserRole)}
                                className="px-2 py-1 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-60"
                              >
                                <option value="supervisor">Supervisor</option>
                                <option value="admin">Admin</option>
                              </select>
                            </td>
                            <td className={`px-4 py-3 text-xs font-semibold ${u.active ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                              {u.active ? 'Active' : 'Disabled'}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => void handleToggleUserActive(u)}
                                  className="px-2.5 py-1 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  {u.active ? 'Disable' : 'Enable'}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </main>

        {/* View Details Modal */}
        {viewingCard && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Details for ${viewingCard.jobCardNo}`}
          >
            <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl">
              <div className="px-5 py-4 bg-[#0f2442] text-white flex items-center justify-between gap-3">
                <div>
                  <div className="font-mono text-sm font-bold">{viewingCard.jobCardNo}</div>
                  <div className="text-xs text-slate-300">{viewingCard.customerName} · {viewingCard.status}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingCard(null)}
                  aria-label="Close modal"
                  className="p-1.5 text-slate-300 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-5 space-y-4 text-sm">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div><span className="text-slate-500">Date:</span> <span className="font-mono">{viewingCard.date}</span></div>
                  <div><span className="text-slate-500">PO No:</span> <span className="font-mono">{viewingCard.poNumber || '-'}</span></div>
                  <div><span className="text-slate-500">Order No:</span> <span className="font-mono">{viewingCard.orderNumber || '-'}</span></div>
                  <div><span className="text-slate-500">Drawing:</span> <span className="font-mono">{viewingCard.drawingNumber || '-'}</span></div>
                  <div><span className="text-slate-500">Material:</span> {viewingCard.material || '-'}</div>
                  <div><span className="text-slate-500">Qty:</span> <span className="font-mono tabular-nums">{viewingCard.quantity}</span></div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-500 mb-1">Job Description</div>
                  <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                    {viewingCard.jobDescription}
                  </p>
                </div>
                {viewingCard.remarks && (
                  <div>
                    <div className="text-xs font-semibold text-slate-500 mb-1">Remarks</div>
                    <p className="text-sm text-slate-700 dark:text-slate-300">{viewingCard.remarks}</p>
                  </div>
                )}
                <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
                  <div className="text-xs font-semibold text-slate-500 mb-2">Production Stages</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {PRODUCTION_STAGES.map((s) => {
                      const st = viewingCard.stages[s.key];
                      return (
                        <div key={s.key} className="flex items-center justify-between px-3 py-2 rounded bg-slate-50 dark:bg-slate-800">
                          <span className="font-medium">{s.order}. {s.label}</span>
                          <span className={`font-semibold ${statusTextClass(st?.status ?? 'Pending')}`}>
                            {st?.status ?? 'Pending'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      exportSingleJobCardPdf(viewingCard);
                      onNotify(`PDF downloaded for ${viewingCard.jobCardNo}.`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#0f2442] text-white rounded-md hover:bg-[#173663]"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditForm(viewingCard)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-orange-600 text-white rounded-md hover:bg-orange-700"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Dialog */}
        {deleteTarget && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm delete job card"
          >
            <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-5 space-y-4 shadow-xl">
              <h3 className="font-display text-base font-bold text-[#0f2442] dark:text-white">
                Delete {deleteTarget.jobCardNo}?
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                This will remove the job card for <strong>{deleteTarget.customerName}</strong> from your device and queue cloud deletion.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-3.5 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteCard(deleteTarget);
                    setDeleteTarget(null);
                  }}
                  className="px-3.5 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-md"
                >
                  Delete Permanently
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
