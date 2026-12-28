import {
  LocalDB,
  PRODUCTION_STAGES,
  computeStatus,
  createEmptyStages,
  generateJobCardNo,
  makeId,
} from './database.js';
import { FirebaseService } from './firebase.js';
import { SyncEngine } from './sync.js';

const state = {
  view: 'dashboard',
  cards: [],
  queue: [],
  conflicts: [],
  lastSyncAt: null,
  user: null,
  editingCard: null,
  viewingCard: null,
  pendingDeleteId: null,
  unsubscribeRemote: null,
  deferredPrompt: null,
};

const $ = (id) => document.getElementById(id);

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 3200);
}

function statusClass(st) {
  if (st === 'Completed') return 'status-completed';
  if (st === 'In Progress') return 'status-in-progress';
  return 'status-pending';
}

function countDoneStages(card) {
  return PRODUCTION_STAGES.filter((s) => card.stages?.[s.key]?.status === 'Completed').length;
}

function getActiveCards() {
  return state.cards.filter((c) => !c.deletedAt);
}

function getFilteredCards() {
  const q = ($('searchInput').value || '').trim().toLowerCase();
  const status = $('filterStatus').value;
  const customer = $('filterCustomer').value;
  const order = ($('filterOrder').value || '').trim().toLowerCase();
  const date = $('filterDate').value;

  return getActiveCards().filter((c) => {
    if (status !== 'All' && c.status !== status) return false;
    if (customer && c.customerName !== customer) return false;
    if (date && c.date !== date) return false;
    if (order && !(c.orderNumber || '').toLowerCase().includes(order)) return false;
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
}

function setView(viewName) {
  state.view = viewName;
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  const target = $(`view-${viewName}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('.nav-link').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });

  const titles = {
    dashboard: 'Dashboard',
    cards: 'Job Cards',
    form: state.editingCard ? `Edit ${state.editingCard.jobCardNo}` : 'Create Job Card',
    sync: 'Sync Queue & Conflicts',
    users: 'Team & Roles',
  };
  $('pageTitle').textContent = titles[viewName] || 'Leak Proof Job Card';

  $('sidebar').classList.remove('open');
  $('sidebarBackdrop').classList.add('hidden');

  if (viewName === 'users') void loadUsers();
  renderAll();
}

function renderStagesForm(stages) {
  const grid = $('stagesFormGrid');
  grid.innerHTML = PRODUCTION_STAGES.map((stage) => {
    const entry = stages?.[stage.key] || { status: 'Pending', operator: '', notes: '' };
    return `
      <div class="stage-card" data-stage="${stage.key}">
        <div class="stage-card-head">
          <span>${stage.order}. ${escapeHtml(stage.label)}</span>
          <select class="input" data-field="status" aria-label="${escapeHtml(stage.label)} status" style="width:auto;padding:4px 8px;font-size:12px;">
            <option value="Pending" ${entry.status === 'Pending' ? 'selected' : ''}>Pending</option>
            <option value="In Progress" ${entry.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
            <option value="Completed" ${entry.status === 'Completed' ? 'selected' : ''}>Completed</option>
          </select>
        </div>
        <div class="stage-card-inputs">
          <input type="text" class="input" data-field="operator" value="${escapeHtml(entry.operator)}" placeholder="Operator / Vendor" style="padding:6px 8px;font-size:12px;" />
          <input type="text" class="input" data-field="notes" value="${escapeHtml(entry.notes)}" placeholder="Stage note..." style="padding:6px 8px;font-size:12px;" />
        </div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('select[data-field="status"]').forEach((sel) => {
    sel.addEventListener('change', updateFormOverallPreview);
  });
  updateFormOverallPreview();
}

function collectStagesFromForm() {
  const stages = createEmptyStages();
  document.querySelectorAll('#stagesFormGrid .stage-card').forEach((card) => {
    const key = card.dataset.stage;
    const status = card.querySelector('[data-field="status"]').value;
    const operator = card.querySelector('[data-field="operator"]').value.trim();
    const notes = card.querySelector('[data-field="notes"]').value.trim();
    stages[key] = {
      status,
      operator,
      notes,
      updatedAt: new Date().toISOString(),
    };
  });
  return stages;
}

function updateFormOverallPreview() {
  const overall = computeStatus(collectStagesFromForm());
  $('formOverallStatus').textContent = `Overall: ${overall}`;
}

function openCreateForm() {
  state.editingCard = null;
  $('formHeading').textContent = 'Create Job Card';
  $('fJobCardNo').value = generateJobCardNo(state.cards);
  $('fDate').value = new Date().toISOString().slice(0, 10);
  $('fCustomer').value = '';
  $('fPoNumber').value = '';
  $('fOrderNumber').value = '';
  $('fDrawingNumber').value = '';
  $('fMaterial').value = '';
  $('fQuantity').value = '1';
  $('fDescription').value = '';
  $('fRemarks').value = '';
  clearFormErrors();
  renderStagesForm(createEmptyStages());
  setView('form');
}

function openEditForm(card) {
  state.editingCard = card;
  $('formHeading').textContent = `Edit Job Card: ${card.jobCardNo}`;
  $('fJobCardNo').value = card.jobCardNo || '';
  $('fDate').value = card.date || new Date().toISOString().slice(0, 10);
  $('fCustomer').value = card.customerName || '';
  $('fPoNumber').value = card.poNumber || '';
  $('fOrderNumber').value = card.orderNumber || '';
  $('fDrawingNumber').value = card.drawingNumber || '';
  $('fMaterial').value = card.material || '';
  $('fQuantity').value = String(card.quantity ?? 1);
  $('fDescription').value = card.jobDescription || '';
  $('fRemarks').value = card.remarks || '';
  clearFormErrors();
  renderStagesForm(card.stages || createEmptyStages());
  setView('form');
}

function clearFormErrors() {
  document.querySelectorAll('.field-error').forEach((el) => (el.textContent = ''));
}

function setFieldError(name, msg) {
  const el = document.querySelector(`.field-error[data-err="${name}"]`);
  if (el) el.textContent = msg;
}

async function handleSaveForm(e) {
  e.preventDefault();
  clearFormErrors();

  const jobCardNo = $('fJobCardNo').value.trim();
  const date = $('fDate').value.trim();
  const customerName = $('fCustomer').value.trim();
  const quantity = Number($('fQuantity').value);
  const jobDescription = $('fDescription').value.trim();

  let valid = true;
  if (!jobCardNo) { setFieldError('jobCardNo', 'Job Card Number is required.'); valid = false; }
  if (!date) { setFieldError('date', 'Date is required.'); valid = false; }
  if (!customerName) { setFieldError('customerName', 'Customer Name is required.'); valid = false; }
  if (!Number.isFinite(quantity) || quantity <= 0) { setFieldError('quantity', 'Quantity must be greater than 0.'); valid = false; }
  if (!jobDescription) { setFieldError('jobDescription', 'Job Description is required.'); valid = false; }
  if (!valid) { showToast('Please correct the highlighted fields.'); return; }

  const stages = collectStagesFromForm();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const existing = state.editingCard;
  const actorUid = state.user?.uid || 'local-device';
  const actorName = state.user?.displayName || 'Local Operator';

  const card = {
    id: existing ? existing.id : makeId('jc'),
    jobCardNo,
    customerName,
    poNumber: $('fPoNumber').value.trim(),
    orderNumber: $('fOrderNumber').value.trim(),
    drawingNumber: $('fDrawingNumber').value.trim(),
    material: $('fMaterial').value.trim(),
    quantity,
    jobDescription,
    date,
    remarks: $('fRemarks').value.trim(),
    status: computeStatus(stages),
    stages,
    ownerUid: existing ? existing.ownerUid : actorUid,
    ownerName: existing ? existing.ownerName : actorName,
    updatedByUid: actorUid,
    updatedByName: actorName,
    createdAt: existing ? existing.createdAt : nowIso,
    updatedAt: nowIso,
    updatedAtMs: nowMs,
    version: (existing?.version || 0) + 1,
    deletedAt: '',
    deletedAtMs: 0,
    syncPending: true,
  };

  await LocalDB.saveCard(card);
  await SyncEngine.enqueue(existing ? 'update' : 'create', card, existing ? existing.updatedAtMs : nowMs);
  await refreshFromDB();
  showToast(navigator.onLine && state.user ? `${card.jobCardNo} saved & syncing.` : `${card.jobCardNo} saved offline.`);
  setView('cards');

  if (navigator.onLine && state.user) {
    void triggerSync();
  }
}

function openDetailModal(card) {
  state.viewingCard = card;
  $('detailTitle').textContent = card.jobCardNo;
  $('detailSubtitle').textContent = `${card.customerName} · ${card.status}`;
  const stagesHtml = PRODUCTION_STAGES.map((s) => {
    const st = card.stages?.[s.key] || { status: 'Pending' };
    return `
      <div class="detail-stage-item">
        <span>${s.order}. ${escapeHtml(s.label)}</span>
        <span class="${statusClass(st.status)}">${escapeHtml(st.status)}</span>
      </div>
    `;
  }).join('');

  $('detailBody').innerHTML = `
    <div class="detail-grid">
      <div><strong>Date:</strong> <span class="mono">${escapeHtml(card.date)}</span></div>
      <div><strong>Quantity:</strong> <span class="mono">${escapeHtml(card.quantity)}</span></div>
      <div><strong>PO No:</strong> <span class="mono">${escapeHtml(card.poNumber || '-')}</span></div>
      <div><strong>Order No:</strong> <span class="mono">${escapeHtml(card.orderNumber || '-')}</span></div>
      <div><strong>Drawing No:</strong> <span class="mono">${escapeHtml(card.drawingNumber || '-')}</span></div>
      <div><strong>Material:</strong> ${escapeHtml(card.material || '-')}</div>
    </div>
    <div><strong>Job Description</strong><p>${escapeHtml(card.jobDescription)}</p></div>
    ${card.remarks ? `<div><strong>Remarks</strong><p>${escapeHtml(card.remarks)}</p></div>` : ''}
    <div><strong>Production Stages</strong><div class="detail-stages">${stagesHtml}</div></div>
  `;
  $('detailModal').classList.remove('hidden');
}

function printSingleCard(card) {
  const rows = PRODUCTION_STAGES.map((s) => {
    const st = card.stages?.[s.key] || { status: 'Pending', operator: '', notes: '' };
    return `<tr><td>${s.order}</td><td>${escapeHtml(s.label)}</td><td>${escapeHtml(st.status)}</td><td>${escapeHtml(st.operator || '-')}</td><td>${escapeHtml(st.notes || '-')}</td></tr>`;
  }).join('');

  $('printArea').innerHTML = `
    <div class="print-header">
      <h1>LEAK PROOF ENGINEERING — JOB CARD</h1>
      <div>Job Card No: <strong>${escapeHtml(card.jobCardNo)}</strong> &nbsp;|&nbsp; Status: <strong>${escapeHtml(card.status)}</strong></div>
    </div>
    <table class="print-table">
      <tr><th>Customer</th><td>${escapeHtml(card.customerName)}</td><th>Date</th><td>${escapeHtml(card.date)}</td></tr>
      <tr><th>PO Number</th><td>${escapeHtml(card.poNumber || '-')}</td><th>Order No</th><td>${escapeHtml(card.orderNumber || '-')}</td></tr>
      <tr><th>Drawing No</th><td>${escapeHtml(card.drawingNumber || '-')}</td><th>Material</th><td>${escapeHtml(card.material || '-')}</td></tr>
      <tr><th>Quantity</th><td>${escapeHtml(card.quantity)}</td><th>Created By</th><td>${escapeHtml(card.ownerName || '-')}</td></tr>
      <tr><th>Job Description</th><td colspan="3">${escapeHtml(card.jobDescription)}</td></tr>
      <tr><th>Remarks</th><td colspan="3">${escapeHtml(card.remarks || '-')}</td></tr>
    </table>
    <h3 style="margin:14px 0 6px;">Production Stages Checklist</h3>
    <table class="print-table">
      <thead><tr><th>#</th><th>Stage</th><th>Status</th><th>Operator</th><th>Notes</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `;
  window.print();
}

function printSummaryReport(cards) {
  const rows = cards.map((c) => `
    <tr>
      <td>${escapeHtml(c.jobCardNo)}</td>
      <td>${escapeHtml(c.date)}</td>
      <td>${escapeHtml(c.customerName)}</td>
      <td>${escapeHtml(c.poNumber || '-')} / ${escapeHtml(c.orderNumber || '-')}</td>
      <td>${escapeHtml(c.quantity)}</td>
      <td>${escapeHtml(c.status)}</td>
      <td>${countDoneStages(c)}/8</td>
    </tr>
  `).join('');

  $('printArea').innerHTML = `
    <div class="print-header">
      <h1>LEAK PROOF ENGINEERING — JOB CARD SUMMARY REPORT</h1>
      <div>Generated: ${escapeHtml(new Date().toLocaleString())} &nbsp;|&nbsp; Total Records: ${cards.length}</div>
    </div>
    <table class="print-table">
      <thead><tr><th>Job Card No</th><th>Date</th><th>Customer</th><th>PO / Order</th><th>Qty</th><th>Status</th><th>Stages</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `;
  window.print();
}

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function exportCsv(cards) {
  const headers = [
    'Job Card No', 'Date', 'Customer Name', 'PO Number', 'Order Number',
    'Drawing Number', 'Material', 'Quantity', 'Status', 'Job Description', 'Remarks',
    ...PRODUCTION_STAGES.map((s) => s.label),
  ];
  const lines = [
    headers,
    ...cards.map((c) => [
      c.jobCardNo, c.date, c.customerName, c.poNumber, c.orderNumber,
      c.drawingNumber, c.material, c.quantity, c.status, c.jobDescription, c.remarks,
      ...PRODUCTION_STAGES.map((s) => c.stages?.[s.key]?.status || 'Pending'),
    ]),
  ].map((row) => row.map(csvCell).join(','));

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `leak-proof-job-cards-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`Exported ${cards.length} record(s) to CSV.`);
}

async function resolveConflict(cf, choice) {
  const winner = choice === 'local' ? { ...cf.localCard, syncPending: true } : { ...cf.remoteCard, syncPending: false };
  await LocalDB.saveCard(winner);
  await LocalDB.deleteConflict(cf.id);
  if (choice === 'local') {
    await SyncEngine.enqueue('update', winner, cf.remoteCard.updatedAtMs);
  }
  await refreshFromDB();
  showToast(`Conflict resolved: kept ${choice} copy of ${cf.jobCardNo}.`);
  if (choice === 'local' && navigator.onLine && state.user) {
    void triggerSync();
  }
}

async function confirmDelete(cardId) {
  const card = state.cards.find((c) => c.id === cardId);
  if (!card) return;
  if (state.user && state.user.role !== 'admin') {
    showToast('Only Admin users can delete job cards.');
    return;
  }
  await LocalDB.deleteCard(card.id);
  if (state.user) {
    await SyncEngine.enqueue('delete', card, card.updatedAtMs);
  }
  await refreshFromDB();
  showToast(`${card.jobCardNo} deleted.`);
  if (navigator.onLine && state.user) void triggerSync();
}

async function loadUsers() {
  if (!state.user || state.user.role !== 'admin' || !FirebaseService.enabled) return;
  const users = await FirebaseService.listUsers();
  const body = $('usersTableBody');
  body.innerHTML = users.map((u) => `
    <tr>
      <td>${escapeHtml(u.displayName)}</td>
      <td class="mono">${escapeHtml(u.email)}</td>
      <td>
        <select class="input" data-uid="${escapeHtml(u.uid)}" data-action="role" ${u.uid === state.user.uid ? 'disabled' : ''} style="width:auto;padding:4px 8px;font-size:12px;">
          <option value="supervisor" ${u.role === 'supervisor' ? 'selected' : ''}>Supervisor</option>
          <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option>
        </select>
      </td>
      <td class="${u.active ? 'status-completed' : 'status-pending'}">${u.active ? 'Active' : 'Disabled'}</td>
      <td class="actions-col">
        ${u.uid === state.user.uid ? '' : `<button type="button" class="btn btn-secondary btn-sm" data-uid="${escapeHtml(u.uid)}" data-action="toggle" data-active="${u.active}">${u.active ? 'Disable' : 'Enable'}</button>`}
      </td>
    </tr>
  `).join('');

  body.querySelectorAll('select[data-action="role"]').forEach((sel) => {
    sel.addEventListener('change', async () => {
      await FirebaseService.updateUser(sel.dataset.uid, { role: sel.value });
      showToast('User role updated.');
    });
  });
  body.querySelectorAll('button[data-action="toggle"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextActive = btn.dataset.active !== 'true';
      await FirebaseService.updateUser(btn.dataset.uid, { active: nextActive });
      showToast(nextActive ? 'User enabled.' : 'User disabled.');
      await loadUsers();
    });
  });
}

function renderAll() {
  const active = getActiveCards();
  const pending = active.filter((c) => c.status === 'Pending').length;
  const inProgress = active.filter((c) => c.status === 'In Progress').length;
  const completed = active.filter((c) => c.status === 'Completed').length;

  $('kpiTotal').textContent = String(active.length);
  $('kpiPending').textContent = String(pending);
  $('kpiInProgress').textContent = String(inProgress);
  $('kpiCompleted').textContent = String(completed);
  $('navCardsCount').textContent = String(active.length);
  $('navSyncCount').textContent = String(state.queue.length + state.conflicts.length);

  // Connection badge
  const online = navigator.onLine;
  const badge = $('connectionBadge');
  badge.classList.toggle('online', online);
  badge.classList.toggle('offline', !online);
  $('connectionLabel').textContent = online
    ? state.queue.length > 0 ? `Online (${state.queue.length} queued)` : 'Online'
    : 'Offline';

  // Conflict banner
  $('conflictBanner').classList.toggle('hidden', state.conflicts.length === 0);
  $('conflictBannerText').textContent = `${state.conflicts.length} sync conflict(s) require your review.`;

  // Stage bars
  const barsHtml = PRODUCTION_STAGES.map((stage) => {
    const total = Math.max(active.length, 1);
    const done = active.filter((c) => c.stages?.[stage.key]?.status === 'Completed').length;
    const prog = active.filter((c) => c.stages?.[stage.key]?.status === 'In Progress').length;
    const donePct = (done / total) * 100;
    const progPct = (prog / total) * 100;
    return `
      <div class="stage-bar-row">
        <div class="stage-bar-head">
          <span><strong>${stage.order}. ${escapeHtml(stage.label)}</strong></span>
          <span class="muted mono">${done} done · ${prog} active</span>
        </div>
        <div class="stage-track">
          <div class="seg-done" style="width:${donePct}%"></div>
          <div class="seg-prog" style="width:${progPct}%"></div>
        </div>
      </div>
    `;
  }).join('');
  $('stageBarsContainer').innerHTML = barsHtml;

  // Customer dropdown options
  const custSelect = $('filterCustomer');
  const prevCust = custSelect.value;
  const customers = [...new Set(active.map((c) => c.customerName).filter(Boolean))].sort();
  custSelect.innerHTML = `<option value="">All Customers</option>` +
    customers.map((name) => `<option value="${escapeHtml(name)}" ${name === prevCust ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('');

  // Recent table
  $('recentTableBody').innerHTML = active.slice(0, 6).map((c) => `
    <tr data-view-id="${escapeHtml(c.id)}" style="cursor:pointer;">
      <td class="mono"><strong>${escapeHtml(c.jobCardNo)}</strong>${c.syncPending ? ' <span class="muted">· Unsynced</span>' : ''}</td>
      <td>${escapeHtml(c.customerName)}</td>
      <td class="mono">${escapeHtml(c.orderNumber || '-')}</td>
      <td class="num mono">${escapeHtml(c.quantity)}</td>
      <td class="${statusClass(c.status)}">${escapeHtml(c.status)}</td>
      <td class="num mono">${countDoneStages(c)}/8</td>
    </tr>
  `).join('') || `<tr><td colspan="6" class="empty-state">No job cards yet. Click "+ New Card" to begin.</td></tr>`;

  $('recentTableBody').querySelectorAll('tr[data-view-id]').forEach((row) => {
    row.addEventListener('click', () => {
      const card = state.cards.find((x) => x.id === row.dataset.viewId);
      if (card) openDetailModal(card);
    });
  });

  // Filtered table
  const filtered = getFilteredCards();
  $('filteredCountText').textContent = `${filtered.length} of ${active.length} shown`;
  $('cardsEmptyState').classList.toggle('hidden', filtered.length > 0);
  const canDelete = !state.user || state.user.role === 'admin';
  $('cardsTableBody').innerHTML = filtered.map((c) => `
    <tr>
      <td class="mono"><strong>${escapeHtml(c.jobCardNo)}</strong>${c.syncPending ? ' <span class="muted">· Unsynced</span>' : ''}</td>
      <td class="mono">${escapeHtml(c.date)}</td>
      <td>${escapeHtml(c.customerName)}</td>
      <td class="mono">${escapeHtml(c.poNumber || '-')} / ${escapeHtml(c.orderNumber || '-')}</td>
      <td>${escapeHtml(c.material || '-')}</td>
      <td class="num mono">${escapeHtml(c.quantity)}</td>
      <td class="${statusClass(c.status)}">${escapeHtml(c.status)}</td>
      <td class="num mono">${countDoneStages(c)}/8</td>
      <td class="actions-col">
        <button type="button" class="btn btn-secondary btn-sm" data-act="view" data-id="${escapeHtml(c.id)}">View</button>
        <button type="button" class="btn btn-secondary btn-sm" data-act="edit" data-id="${escapeHtml(c.id)}">Edit</button>
        <button type="button" class="btn btn-navy btn-sm" data-act="print" data-id="${escapeHtml(c.id)}">Print</button>
        ${canDelete ? `<button type="button" class="btn btn-danger btn-sm" data-act="del" data-id="${escapeHtml(c.id)}">Del</button>` : ''}
      </td>
    </tr>
  `).join('');

  $('cardsTableBody').querySelectorAll('button[data-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const card = state.cards.find((x) => x.id === btn.dataset.id);
      if (!card) return;
      if (btn.dataset.act === 'view') openDetailModal(card);
      if (btn.dataset.act === 'edit') openEditForm(card);
      if (btn.dataset.act === 'print') printSingleCard(card);
      if (btn.dataset.act === 'del') {
        state.pendingDeleteId = card.id;
        $('confirmTitle').textContent = `Delete ${card.jobCardNo}?`;
        $('confirmMessage').textContent = `Remove the job card for ${card.customerName}? This action cannot be undone.`;
        $('confirmModal').classList.remove('hidden');
      }
    });
  });

  // Sync View
  const failed = state.queue.filter((q) => q.status === 'failed').length;
  $('syncSummaryTitle').textContent = online
    ? FirebaseService.enabled ? 'Connected to Firebase Cloud' : 'Online (Configure firebase-config.js for Cloud Sync)'
    : 'Working Offline (IndexedDB)';
  $('syncSummarySub').textContent = `${state.queue.length} queued · ${failed} failed · ${state.conflicts.length} conflicts${state.lastSyncAt ? ` · Last synced ${new Date(state.lastSyncAt).toLocaleString()}` : ''}`;

  const cfWrap = $('conflictsContainer');
  cfWrap.classList.toggle('hidden', state.conflicts.length === 0);
  cfWrap.innerHTML = state.conflicts.map((cf) => `
    <div class="conflict-card">
      <div><strong>${escapeHtml(cf.jobCardNo)}</strong> — ${escapeHtml(cf.reason)}</div>
      <div class="conflict-cols">
        <div class="conflict-box">
          <strong>Local Copy (This Device)</strong>
          <p>${escapeHtml(cf.localCard.customerName)} · ${escapeHtml(cf.localCard.status)} · Qty ${escapeHtml(cf.localCard.quantity)}</p>
          <button type="button" class="btn btn-primary btn-sm" data-cf="${escapeHtml(cf.id)}" data-choice="local">Keep Local</button>
        </div>
        <div class="conflict-box">
          <strong>Cloud Copy (${escapeHtml(cf.remoteCard.updatedByName)})</strong>
          <p>${escapeHtml(cf.remoteCard.customerName)} · ${escapeHtml(cf.remoteCard.status)} · Qty ${escapeHtml(cf.remoteCard.quantity)}</p>
          <button type="button" class="btn btn-navy btn-sm" data-cf="${escapeHtml(cf.id)}" data-choice="remote">Use Cloud</button>
        </div>
      </div>
    </div>
  `).join('');

  cfWrap.querySelectorAll('button[data-cf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cf = state.conflicts.find((x) => x.id === btn.dataset.cf);
      if (cf) void resolveConflict(cf, btn.dataset.choice);
    });
  });

  $('syncQueueList').innerHTML = state.queue.length
    ? state.queue.map((item) => `
      <div class="queue-item">
        <div>
          <strong class="mono">${escapeHtml(item.payload.jobCardNo)}</strong>
          <span class="muted"> · ${escapeHtml(item.action.toUpperCase())}</span>
          ${item.lastError ? `<div style="color:var(--danger);font-size:12px;">${escapeHtml(item.lastError)}</div>` : ''}
        </div>
        <span class="muted mono">${escapeHtml(item.status)} · Attempts: ${item.attempts}</span>
      </div>
    `).join('')
    : `<div class="empty-state">All local changes are synchronized.</div>`;
}

function renderAuthPanel() {
  const panel = $('authPanel');
  const usersBtn = $('navUsersBtn');
  if (state.user) {
    usersBtn.classList.toggle('hidden', state.user.role !== 'admin');
    panel.innerHTML = `
      <div class="auth-user">
        <div>
          <div class="auth-name">${escapeHtml(state.user.displayName)}</div>
          <div class="auth-role">${escapeHtml(state.user.role)}</div>
        </div>
        <button id="signOutBtn" type="button" class="btn btn-outline-light btn-sm">Out</button>
      </div>
    `;
    $('signOutBtn').addEventListener('click', async () => {
      await FirebaseService.signOut();
      state.user = null;
      if (state.unsubscribeRemote) { state.unsubscribeRemote(); state.unsubscribeRemote = null; }
      renderAuthPanel();
      renderAll();
      showToast('Signed out. Local records remain available offline.');
    });
  } else {
    usersBtn.classList.add('hidden');
    panel.innerHTML = `<button id="signInBtn" type="button" class="btn btn-outline-light full-width">Sign In (Google)</button>`;
    $('signInBtn').addEventListener('click', async () => {
      try {
        const profile = await FirebaseService.signInWithGoogle();
        state.user = profile;
        renderAuthPanel();
        showToast(`Signed in as ${profile.displayName} (${profile.role}).`);
        void triggerSync();
      } catch (err) {
        showToast(err.message || 'Sign-in unavailable offline.');
      }
    });
  }
}

async function refreshFromDB() {
  const [cards, queue, conflicts, lastSyncAt] = await Promise.all([
    LocalDB.getCards(),
    LocalDB.getQueue(),
    LocalDB.getConflicts(),
    LocalDB.getMeta('lastSyncAt'),
  ]);
  state.cards = cards;
  state.queue = queue;
  state.conflicts = conflicts;
  state.lastSyncAt = lastSyncAt || null;
  renderAll();
}

async function triggerSync() {
  if (!navigator.onLine) {
    showToast('You are offline. Changes are saved safely in IndexedDB.');
    return;
  }
  if (!FirebaseService.enabled) {
    showToast('Offline mode active. Copy firebase-config.example.js to firebase-config.js to enable cloud sync.');
    return;
  }
  if (!state.user) {
    showToast('Please sign in first to synchronize with Firebase.');
    return;
  }
  const res = await SyncEngine.flush(state.user, refreshFromDB);
  if (res.conflicts > 0) showToast(`${res.conflicts} conflict(s) found — please review.`);
  else if (res.failed > 0) showToast(`${res.failed} item(s) failed to sync — retry anytime.`);
  else if (res.synced > 0) showToast(`Synced ${res.synced} record(s) with Firebase.`);
}

function initTheme() {
  const saved = localStorage.getItem('lpe_theme') === 'dark';
  document.body.classList.toggle('dark', saved);
  $('themeToggleBtn').textContent = saved ? 'Light' : 'Dark';
  $('themeToggleBtn').addEventListener('click', () => {
    const isDark = document.body.classList.toggle('dark');
    localStorage.setItem('lpe_theme', isDark ? 'dark' : 'light');
    $('themeToggleBtn').textContent = isDark ? 'Light' : 'Dark';
  });
}

function registerPWA() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js', { scope: './' }).catch((err) => {
      console.warn('Service Worker registration failed:', err);
    });
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredPrompt = e;
    $('installPwaBtn').classList.remove('hidden');
  });
  $('installPwaBtn').addEventListener('click', async () => {
    if (!state.deferredPrompt) return;
    state.deferredPrompt.prompt();
    await state.deferredPrompt.userChoice;
    state.deferredPrompt = null;
    $('installPwaBtn').classList.add('hidden');
  });
}

function bindEvents() {
  document.querySelectorAll('.nav-link').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.view === 'form') openCreateForm();
      else setView(btn.dataset.view);
    });
  });

  $('openSidebarBtn').addEventListener('click', () => {
    $('sidebar').classList.add('open');
    $('sidebarBackdrop').classList.remove('hidden');
  });
  $('closeSidebarBtn').addEventListener('click', () => {
    $('sidebar').classList.remove('open');
    $('sidebarBackdrop').classList.add('hidden');
  });
  $('sidebarBackdrop').addEventListener('click', () => {
    $('sidebar').classList.remove('open');
    $('sidebarBackdrop').classList.add('hidden');
  });

  $('quickNewBtn').addEventListener('click', openCreateForm);
  $('emptyCreateBtn').addEventListener('click', openCreateForm);
  $('cancelFormBtn').addEventListener('click', () => setView('cards'));
  $('viewAllCardsBtn').addEventListener('click', () => setView('cards'));
  $('connectionBadge').addEventListener('click', () => setView('sync'));
  $('resolveBannerBtn').addEventListener('click', () => setView('sync'));
  $('retrySyncBtn').addEventListener('click', () => void triggerSync());
  $('refreshUsersBtn').addEventListener('click', () => void loadUsers());

  $('jobCardForm').addEventListener('submit', (e) => void handleSaveForm(e));
  ['searchInput', 'filterStatus', 'filterCustomer', 'filterOrder', 'filterDate'].forEach((id) => {
    $(id).addEventListener('input', renderAll);
    $(id).addEventListener('change', renderAll);
  });
  $('clearFiltersBtn').addEventListener('click', () => {
    $('searchInput').value = '';
    $('filterStatus').value = 'All';
    $('filterCustomer').value = '';
    $('filterOrder').value = '';
    $('filterDate').value = '';
    renderAll();
  });

  $('exportCsvBtn').addEventListener('click', () => exportCsv(getFilteredCards()));
  $('dashCsvBtn').addEventListener('click', () => exportCsv(getActiveCards()));
  $('exportPdfBtn').addEventListener('click', () => printSummaryReport(getFilteredCards()));
  $('dashPrintBtn').addEventListener('click', () => printSummaryReport(getActiveCards()));

  $('closeDetailModal').addEventListener('click', () => $('detailModal').classList.add('hidden'));
  $('detailEditBtn').addEventListener('click', () => {
    $('detailModal').classList.add('hidden');
    if (state.viewingCard) openEditForm(state.viewingCard);
  });
  $('detailPrintBtn').addEventListener('click', () => {
    if (state.viewingCard) printSingleCard(state.viewingCard);
  });

  $('confirmCancelBtn').addEventListener('click', () => {
    state.pendingDeleteId = null;
    $('confirmModal').classList.add('hidden');
  });
  $('confirmOkBtn').addEventListener('click', async () => {
    const id = state.pendingDeleteId;
    state.pendingDeleteId = null;
    $('confirmModal').classList.add('hidden');
    if (id) await confirmDelete(id);
  });

  window.addEventListener('online', () => {
    renderAll();
    showToast('Back online — checking sync queue.');
    void triggerSync();
  });
  window.addEventListener('offline', () => {
    renderAll();
    showToast('Offline mode — changes will be saved locally.');
  });
}

async function boot() {
  initTheme();
  registerPWA();
  bindEvents();
  renderStagesForm(createEmptyStages());
  await refreshFromDB();

  await FirebaseService.init();
  FirebaseService.onAuthChange((profile) => {
    state.user = profile;
    renderAuthPanel();
    renderAll();
    if (state.unsubscribeRemote) {
      state.unsubscribeRemote();
      state.unsubscribeRemote = null;
    }
    if (profile && FirebaseService.enabled) {
      state.unsubscribeRemote = SyncEngine.subscribeRemote(refreshFromDB);
      if (navigator.onLine) void triggerSync();
    }
  });
}

void boot();
