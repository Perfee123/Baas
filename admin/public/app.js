const ICONS = {
  grid: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>`,
  chat: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`,
  wrench: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`,
  calendar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
  users: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  layers: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`,
  card: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>`,
  star: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
  mail: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
  refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`,
  download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
  send: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
  logout: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
  edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`,
  flag: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>`,
};

const state = {
  booting: true,
  authenticated: false,
  username: '',
  supabaseConfigured: true,
  passwordConfigured: true,
  clerkConfigured: false,
  theme: localStorage.getItem('baas_admin_theme') === 'dark' ? 'dark' : 'light',
  autoSync: localStorage.getItem('baas_admin_autosync') === '1',
  page: 'overview',
  previousPage: 'workers',
  overview: null,
  loadError: null,

  // Workers
  workers: [],
  workerFilter: 'pending',
  workerSearch: '',
  selectedWorker: null,
  editingWorker: null,
  feedbackDraft: '',

  // Chats
  chats: [],
  chatFilter: 'all',
  chatSearch: '',
  selectedChatId: null,
  activeThread: null,
  loadingThread: false,
  chatNoticeDraft: '',

  // Bookings
  bookings: [],
  bookingFilter: 'all',
  bookingSearch: '',
  selectedBooking: null,

  // Users
  users: [],
  userFilter: 'all',
  userSearch: '',
  editingUser: null,

  // Categories, Payments, Reviews, Reports
  categories: [],
  categorySearch: '',
  editingCategory: null,
  payments: [],
  paymentSearch: '',
  reviews: [],
  reviewSearch: '',
  reports: [],
  reportFilter: 'all',
  reportSearch: '',
  respondingReport: null,

  // Global UX
  cmdOpen: false,
  cmdQuery: '',
  lightboxUrl: null,
  toast: null,
  loading: false,
};

const FEEDBACK_PRESETS = [
  'Missing professional bio / description — please describe your experience and services.',
  'NIC front or back photo is blurry or unreadable — please upload clear photos.',
  'Residential address is incomplete — please enter your full street address.',
  'Please add past work photos so customers can verify your workmanship.',
];

const ADMIN_NOTICE_PRESETS = [
  {
    label: 'Under Support Review',
    text: 'Baas Support is currently reviewing this booking and is monitoring all updates here.',
  },
  {
    label: 'Keep Payment on Baas',
    text: 'Reminder: Please keep all quotations, deposits, and payments inside the Baas app for warranty & protection.',
  },
  {
    label: 'Upload Completion Photos',
    text: 'Reminder: Please share clear photos of the completed work in chat before marking the job finished.',
  },
];

const appEl = document.getElementById('app');
let syncTimer = null;
let clockTimer = null;

function applyTheme() {
  if (state.theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}
applyTheme();

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeMediaUrl(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (
    /^https?:\/\//i.test(raw) ||
    raw.startsWith('/') ||
    /^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(raw)
  ) {
    return raw;
  }
  return '';
}

function formatLkr(amount) {
  return `LKR ${Math.round(Number(amount) || 0).toLocaleString('en-LK')}`;
}

function formatMinorLkr(minor) {
  return formatLkr((Number(minor) || 0) / 100);
}

function formatDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('en-LK', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
}

function formatDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-LK', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatColomboClock() {
  try {
    return new Date().toLocaleTimeString('en-LK', {
      timeZone: 'Asia/Colombo',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return new Date().toLocaleTimeString();
  }
}

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'B';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function showToast(msg, type = 'success') {
  state.toast = { msg, type };
  render();
  setTimeout(() => {
    if (state.toast?.msg === msg) {
      state.toast = null;
      render();
    }
  }, 3500);
}

async function copyText(text, label = 'Copied') {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    showToast(`${label}: ${text}`);
  } catch {
    showToast(text);
  }
}

function exportCsv(filename, rows, columns) {
  const header = columns.map((c) => `"${String(c.label).replace(/"/g, '""')}"`).join(',');
  const lines = rows.map((row) =>
    columns
      .map((c) => {
        const val = typeof c.get === 'function' ? c.get(row) : row[c.key];
        return `"${String(val ?? '').replace(/"/g, '""')}"`;
      })
      .join(',')
  );
  const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`Exported ${rows.length} rows to ${filename}`);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && url !== '/api/auth/login') {
    state.authenticated = false;
    render();
    throw new Error('Session expired');
  }
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

async function bootstrap() {
  state.booting = true;
  render();
  try {
    const me = await api('/api/auth/me');
    state.authenticated = Boolean(me.authenticated);
    state.username = me.username || '';
    state.supabaseConfigured = Boolean(me.supabaseConfigured);
    state.passwordConfigured = Boolean(me.passwordConfigured);
    state.clerkConfigured = Boolean(me.clerkConfigured);
    if (state.authenticated) {
      await loadAllData();
      setupAutoSync();
    }
  } catch (err) {
    state.loadError = err?.message || 'Failed to connect to admin server';
  } finally {
    state.booting = false;
    render();
  }
}

function setupAutoSync() {
  if (syncTimer) clearInterval(syncTimer);
  if (state.authenticated && state.autoSync) {
    syncTimer = setInterval(() => {
      void loadAllData(true);
    }, 30000);
  }
  if (!clockTimer) {
    clockTimer = setInterval(() => {
      const el = document.getElementById('live-slst-clock');
      if (el) el.textContent = `${formatColomboClock()} SLST`;
    }, 1000);
  }
}

async function loadAllData(silent = false) {
  if (!silent) {
    state.loading = true;
    state.loadError = null;
    render();
  }
  try {
    const results = await Promise.allSettled([
      api('/api/overview'),
      api(`/api/workers?status=${encodeURIComponent(state.workerFilter)}`),
      api(`/api/bookings?status=${encodeURIComponent(state.bookingFilter)}`),
      api('/api/users'),
      api('/api/categories'),
      api('/api/reviews'),
      api(`/api/chats?status=${encodeURIComponent(state.chatFilter)}`),
      api('/api/payments'),
      api('/api/reports'),
    ]);

    const val = (idx, fallback) => (results[idx].status === 'fulfilled' ? results[idx].value : fallback);
    const firstErr = results.find((r) => r.status === 'rejected');
    if (firstErr && !silent) {
      state.loadError = firstErr.reason?.message || 'Some data failed to load';
    }

    const overview = val(0, null);
    if (overview) state.overview = overview;
    const workers = val(1, null);
    if (Array.isArray(workers)) state.workers = workers;
    const bookings = val(2, null);
    if (Array.isArray(bookings)) state.bookings = bookings;
    const users = val(3, null);
    if (Array.isArray(users)) state.users = users;
    const categories = val(4, null);
    if (Array.isArray(categories)) state.categories = categories;
    const reviews = val(5, null);
    if (Array.isArray(reviews)) state.reviews = reviews;
    const chats = val(6, null);
    if (Array.isArray(chats)) state.chats = chats;
    const payments = val(7, null);
    if (Array.isArray(payments)) state.payments = payments;
    const reports = val(8, null);
    if (Array.isArray(reports)) state.reports = reports;

    if (state.selectedWorker) {
      state.selectedWorker = state.workers.find((w) => w.id === state.selectedWorker.id) || null;
    }
    if (!state.selectedChatId && state.chats.length > 0) {
      state.selectedChatId = state.chats[0].job_id;
    }
    if (state.page === 'chats' && state.selectedChatId) {
      await loadChatThread(state.selectedChatId, true);
    }
  } catch (err) {
    if (!silent) showToast(err.message || 'Failed to load data', 'error');
  } finally {
    state.loading = false;
    render();
  }
}

async function refreshWorkers() {
  try {
    const [overview, workers] = await Promise.all([
      api('/api/overview'),
      api(`/api/workers?status=${encodeURIComponent(state.workerFilter)}`),
    ]);
    state.overview = overview;
    state.workers = Array.isArray(workers) ? workers : [];
    if (state.selectedWorker) {
      state.selectedWorker = state.workers.find((w) => w.id === state.selectedWorker.id) || null;
    }
    render();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadChatThread(jobId, silent = false) {
  if (!jobId) return;
  state.selectedChatId = jobId;
  if (!silent) {
    state.loadingThread = true;
    render();
  }
  try {
    const thread = await api(`/api/chats/${encodeURIComponent(jobId)}`);
    state.activeThread = thread;
  } catch (err) {
    if (!silent) showToast(err.message || 'Failed to load conversation', 'error');
  } finally {
    state.loadingThread = false;
    render();
    const scrollBox = document.getElementById('chat-messages-scroll');
    if (scrollBox) scrollBox.scrollTop = scrollBox.scrollHeight;
  }
}

function renderEmailInline(email, fallback = 'No email') {
  if (!email) return `<span class="cell-secondary">${esc(fallback)}</span>`;
  return `
    <button type="button" class="email-inline" data-copy-text="${esc(email)}" title="Copy ${esc(email)}">
      <span>${esc(email)}</span>
      ${ICONS.copy}
    </button>
  `;
}

function renderStatusPill(status) {
  const map = {
    pending: 'pill-pending',
    approved: 'pill-approved',
    rejected: 'pill-rejected',
    completed: 'pill-approved',
    cancelled: 'pill-rejected',
    disputed: 'pill-danger',
    in_progress: 'pill-info',
    confirmed: 'pill-info',
    awaiting_deposit: 'pill-pending',
    awaiting_balance: 'pill-teal',
    awaiting_customer_confirmation: 'pill-teal',
    discussing: 'pill-pending',
    open: 'pill-info',
    succeeded: 'pill-approved',
    failed: 'pill-rejected',
  };
  return `<span class="pill ${map[status] || 'pill-muted'}">${esc(String(status || '').replace(/_/g, ' '))}</span>`;
}

function renderSearchBox(inputId, _btnId, clearId, placeholder, value) {
  return `
    <div class="search-group">
      <div class="search-wrap">
        <span class="search-icon">${ICONS.search}</span>
        <input id="${inputId}" class="search-input" placeholder="${esc(placeholder)}" value="${esc(value)}" />
        ${value ? `<button class="search-clear-x" id="${clearId}" type="button" title="Clear search">&times;</button>` : ''}
      </div>
    </div>
  `;
}

function renderLogin() {
  const ready = state.passwordConfigured && state.supabaseConfigured;
  return `
    <div class="login-shell">
      <form id="login-form" class="login-card">
        <div class="login-status-pill">
          <span class="live-dot" style="background:${ready ? '#10b981' : '#d97706'}"></span>
          <span>${ready ? 'Database & Auth Ready' : 'Environment Setup Required'}</span>
        </div>
        <div class="brand-mark" style="margin-bottom:22px">
          <div class="brand-badge"><img src="/icon.png" alt="බාස්" /></div>
          <div>
            <div class="brand-name">බාස් Admin</div>
            <div class="brand-sub">Operations &amp; Verification Workstation</div>
          </div>
        </div>
        ${
          !ready
            ? `<div class="banner banner-warn">
                <div>
                  ${!state.supabaseConfigured ? 'Set <code>SUPABASE_URL</code> &amp; <code>SUPABASE_SERVICE_ROLE_KEY</code> in <code>admin/.env</code>.<br/>' : ''}
                  ${!state.passwordConfigured ? 'Set <code>ADMIN_PASSWORD</code> in <code>admin/.env</code> before signing in.' : ''}
                </div>
               </div>`
            : ''
        }
        <div id="login-error"></div>
        <div class="field">
          <label for="username">Username</label>
          <input id="username" name="username" value="admin" autocomplete="username" required />
        </div>
        <div class="field">
          <label for="password">Password</label>
          <div class="pw-wrap">
            <input id="password" name="password" type="password" autocomplete="current-password" required />
            <button type="button" class="pw-toggle" id="toggle-login-pw">Show</button>
          </div>
        </div>
        <button type="submit" class="btn btn-primary btn-full" style="height:42px;margin-top:6px;font-size:13.5px">Sign In to Workstation</button>
      </form>
    </div>
  `;
}

function renderCitiesCompact(w) {
  const places =
    Array.isArray(w.work_places) && w.work_places.length
      ? w.work_places
      : w.location_area
        ? [w.location_area]
        : [];
  if (!places.length) return '—';
  const shown = places.slice(0, 2);
  const rest = places.length - shown.length;
  return `
    <div class="city-pills-compact">
      ${shown.map((city, idx) => `<span class="city-pill-sm ${idx === 0 ? 'primary' : ''}">${esc(city)}</span>`).join('')}
      ${rest > 0 ? `<span class="city-pill-more">+${rest}</span>` : ''}
    </div>
  `;
}

function renderWorkerRows(list) {
  if (!list.length) {
    return `<tr><td colspan="7"><div class="empty-state">No worker applications match this filter.</div></td></tr>`;
  }
  return list
    .map((w) => {
      const catName = w.primary_category?.name || 'Specialist';
      const avatarHtml = w.avatar_url
        ? `<img src="${esc(safeMediaUrl(w.avatar_url))}" alt="" />`
        : esc(initials(w.full_name));

      return `
        <tr class="clickable" data-worker-id="${esc(w.id)}">
          <td>
            <div class="worker-cell">
              <div class="avatar">${avatarHtml}</div>
              <div style="min-width:0">
                <div class="cell-primary">${esc(w.full_name)}</div>
                <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
                  ${renderEmailInline(w.email, 'No email')}
                  <span class="cell-secondary">· ${esc(w.phone || '—')}</span>
                </div>
              </div>
            </div>
          </td>
          <td>${esc(catName)}</td>
          <td>${renderCitiesCompact(w)}</td>
          <td><span class="cell-primary mono">${esc(formatLkr(w.hourly_rate_lkr))}</span><span class="cell-secondary">/hr</span></td>
          <td><span class="mono" style="font-size:12px">${esc(w.nic_number || '—')}</span></td>
          <td>
            ${renderStatusPill(w.verification)}
            ${w.admin_review_note ? `<div class="cell-secondary" style="color:var(--amber)">Note sent</div>` : ''}
          </td>
          <td class="col-right">
            <div class="action-cell">
              <button class="btn btn-outline btn-xs" data-open-worker="${esc(w.id)}">Inspect</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderOverview() {
  const ov = state.overview || {};
  const pendingWorkers = state.workers.filter((w) => w.verification === 'pending').slice(0, 6);
  const disputedBookings = state.bookings.filter((b) => b.status === 'disputed');
  const openReports = state.reports.filter((r) => r.status === 'open' || r.status === 'investigating');
  const recentChats = state.chats.slice(0, 6);
  const activeBookings = state.bookings.filter(
    (b) => !['completed', 'cancelled', 'rejected'].includes(b.status)
  );
  const revLkr = Number(ov.total_revenue_lkr ?? 0);
  const estLevyLkr = Math.round(revLkr * 0.05);

  const counts = { discussing: 0, deposit: 0, active: 0, completed: 0, disputed: 0, closed: 0 };
  for (const b of state.bookings) {
    if (b.status === 'discussing' || b.status === 'open') counts.discussing += 1;
    else if (b.status === 'awaiting_deposit') counts.deposit += 1;
    else if (['confirmed', 'in_progress', 'awaiting_customer_confirmation', 'awaiting_balance'].includes(b.status)) counts.active += 1;
    else if (b.status === 'completed') counts.completed += 1;
    else if (b.status === 'disputed') counts.disputed += 1;
    else counts.closed += 1;
  }
  const totalB = Math.max(state.bookings.length, 1);

  return `
    <div class="overview-header">
      <div>
        <h1>Operations Overview</h1>
        <p>${esc(ov.pending_workers ?? 0)} pending verifications · ${esc(ov.active_bookings ?? 0)} active jobs · ${esc(ov.total_chats ?? state.chats.length)} conversation threads</p>
      </div>
      <div class="toolbar">
        <button class="btn btn-outline btn-sm" data-nav="incharge">${ICONS.shield} Who's In Charge</button>
        <button class="btn btn-primary btn-sm" data-nav="chats">${ICONS.chat} Open Live Chats</button>
      </div>
    </div>

    ${
      pendingWorkers.length > 0 || disputedBookings.length > 0 || openReports.length > 0
        ? `
          <div class="triage-strip">
            <div class="triage-left">
              <span class="triage-dot"></span>
              <span>
                <strong>Action Needed:</strong>
                ${pendingWorkers.length > 0 ? `${pendingWorkers.length} KYC awaiting review` : ''}
                ${pendingWorkers.length > 0 && openReports.length > 0 ? ' · ' : ''}
                ${openReports.length > 0 ? `${openReports.length} issue report${openReports.length === 1 ? '' : 's'} sent to admins` : ''}
                ${(pendingWorkers.length > 0 || openReports.length > 0) && disputedBookings.length > 0 ? ' · ' : ''}
                ${disputedBookings.length > 0 ? `${disputedBookings.length} disputed booking${disputedBookings.length === 1 ? '' : 's'}` : ''}
              </span>
            </div>
            <div class="toolbar">
              ${openReports.length > 0 ? `<button class="btn btn-danger-outline btn-xs" data-nav="reports">Review Issue Reports →</button>` : ''}
              ${pendingWorkers.length > 0 ? `<button class="btn btn-amber btn-xs" data-jump-worker="${esc(pendingWorkers[0].id)}">Inspect Next KYC →</button>` : ''}
              ${disputedBookings.length > 0 ? `<button class="btn btn-outline btn-xs" data-jump-chat="${esc(disputedBookings[0].id)}">Open Disputed Chat →</button>` : ''}
            </div>
          </div>
        `
        : ''
    }

    <div class="kpi-grid">
      <button type="button" class="kpi-card amber" data-kpi-nav="workers" data-kpi-filter="pending">
        <div class="kpi-top"><span class="kpi-label">Pending KYC</span><span class="kpi-icon">${ICONS.wrench}</span></div>
        <div class="kpi-value">${esc(ov.pending_workers ?? 0)}</div>
        <div class="kpi-hint">${esc(ov.approved_workers ?? 0)} approved pros</div>
      </button>
      <button type="button" class="kpi-card" data-kpi-nav="chats">
        <div class="kpi-top"><span class="kpi-label">Live Conversations</span><span class="kpi-icon">${ICONS.chat}</span></div>
        <div class="kpi-value">${esc(ov.total_chats ?? state.chats.length)}</div>
        <div class="kpi-hint">${esc(ov.total_messages ?? 0)} messages exchanged</div>
      </button>
      <button type="button" class="kpi-card ${Number(ov.disputed_bookings) > 0 ? 'danger' : 'teal'}" data-kpi-nav="bookings" data-kpi-filter="all">
        <div class="kpi-top"><span class="kpi-label">Active Bookings</span><span class="kpi-icon">${ICONS.calendar}</span></div>
        <div class="kpi-value">${esc(ov.active_bookings ?? 0)}</div>
        <div class="kpi-hint">${esc(ov.completed_bookings ?? 0)} completed · ${esc(ov.disputed_bookings ?? 0)} disputed</div>
      </button>
      <button type="button" class="kpi-card" data-kpi-nav="payments">
        <div class="kpi-top"><span class="kpi-label">Processed Volume</span><span class="kpi-icon">${ICONS.card}</span></div>
        <div class="kpi-value" style="font-size:21px">${esc(formatLkr(revLkr))}</div>
        <div class="kpi-hint">${esc(formatLkr(estLevyLkr))} est. 5% levy · ${esc(ov.total_customers ?? 0)} customers</div>
      </button>
    </div>

    <div class="overview-split">
      <div class="card">
        <div class="card-header">
          <div class="card-title">${ICONS.shield} Active Dispatch — Who's In Charge (${activeBookings.length})</div>
          <button class="btn btn-ghost btn-xs" data-nav="incharge">Full Roster →</button>
        </div>
        <div class="card-body">
          <div class="pipeline-bar">
            <div class="pipeline-seg" style="width:${(counts.discussing / totalB) * 100}%;background:#d97706" title="Discussing"></div>
            <div class="pipeline-seg" style="width:${(counts.deposit / totalB) * 100}%;background:#7c3aed" title="Awaiting Deposit"></div>
            <div class="pipeline-seg" style="width:${(counts.active / totalB) * 100}%;background:#2563eb" title="In Flight"></div>
            <div class="pipeline-seg" style="width:${(counts.completed / totalB) * 100}%;background:#059669" title="Completed"></div>
            <div class="pipeline-seg" style="width:${(counts.disputed / totalB) * 100}%;background:#dc2626" title="Disputed"></div>
            <div class="pipeline-seg" style="width:${(counts.closed / totalB) * 100}%;background:#9ca3af" title="Cancelled/Rejected"></div>
          </div>
          <div class="pipeline-stats" style="margin-bottom:14px">
            <span class="pipeline-stat"><span class="legend-dot" style="background:#d97706"></span>Discussing <strong>${counts.discussing}</strong></span>
            <span class="pipeline-stat"><span class="legend-dot" style="background:#7c3aed"></span>Deposit <strong>${counts.deposit}</strong></span>
            <span class="pipeline-stat"><span class="legend-dot" style="background:#2563eb"></span>In Flight <strong>${counts.active}</strong></span>
            <span class="pipeline-stat"><span class="legend-dot" style="background:#059669"></span>Completed <strong>${counts.completed}</strong></span>
            <span class="pipeline-stat"><span class="legend-dot" style="background:#dc2626"></span>Disputed <strong>${counts.disputed}</strong></span>
          </div>

          <div style="border-top:1px solid var(--border);padding-top:10px">
            ${
              activeBookings.length === 0
                ? `<div class="cell-secondary" style="padding:12px 0">No active bookings right now.</div>`
                : activeBookings.slice(0, 4).map((b) => `
                  <div class="kv-row" style="align-items:center">
                    <div style="min-width:0">
                      <div class="cell-primary">${esc(b.title)}</div>
                      <div class="cell-secondary">
                        In Charge: <strong>${esc(b.worker_name || 'Unassigned')}</strong>
                        ${b.worker_email ? `(<span class="mono">${esc(b.worker_email)}</span>)` : ''}
                      </div>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
                      ${renderStatusPill(b.status)}
                      <button class="btn btn-outline btn-xs" data-jump-chat="${esc(b.id)}">Chat</button>
                    </div>
                  </div>
                `).join('')
            }
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">${ICONS.chat} Recent Chats</div>
          <button class="btn btn-ghost btn-xs" data-nav="chats">View All →</button>
        </div>
        <div class="feed-list">
          ${
            recentChats.length === 0
              ? `<div class="empty-state">No chat threads yet.</div>`
              : recentChats.map((c) => `
                <div class="feed-item" data-jump-chat="${esc(c.job_id)}">
                  <div style="min-width:0;flex:1">
                    <div class="cell-primary">${esc(c.title)}</div>
                    <div class="cell-secondary">
                      ${esc(c.customer_name || 'Customer')} ↔ <strong>${esc(c.worker_name || 'Worker')}</strong>
                    </div>
                    <div class="chat-snippet" style="margin-top:3px">${esc(c.last_message_body || 'No messages yet')}</div>
                  </div>
                  <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0">
                    ${renderStatusPill(c.status)}
                    <span class="cell-secondary mono" style="font-size:11px">${esc(c.message_count)} msgs</span>
                  </div>
                </div>
              `).join('')
          }
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">${ICONS.wrench} Pending Worker Verification Queue</div>
        <button class="btn btn-outline btn-xs" id="go-all-workers">Manage All Workers</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Worker &amp; Contact</th>
              <th>Trade</th>
              <th>Cities</th>
              <th>Rate</th>
              <th>NIC</th>
              <th>Status</th>
              <th class="col-right">Action</th>
            </tr>
          </thead>
          <tbody>
            ${renderWorkerRows(pendingWorkers)}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderChatsPage() {
  const q = state.chatSearch.trim().toLowerCase();
  const filteredChats = state.chats.filter((c) => {
    if (state.chatFilter === 'active' && ['completed', 'cancelled', 'rejected'].includes(c.status)) return false;
    if (state.chatFilter === 'disputed' && c.status !== 'disputed') return false;
    if (state.chatFilter === 'completed' && c.status !== 'completed') return false;
    if (!q) return true;
    return [
      c.title,
      c.customer_name,
      c.customer_email,
      c.customer_phone,
      c.worker_name,
      c.worker_email,
      c.worker_phone,
      c.area,
      c.last_message_body,
      c.category_name,
    ].some((v) => String(v || '').toLowerCase().includes(q));
  });

  const t = state.activeThread;
  const tJob = t?.job;
  const tCust = t?.customer;
  const tWork = t?.worker;
  const msgs = Array.isArray(t?.messages) ? t.messages : [];
  const quotes = Array.isArray(t?.quotations) ? t.quotations : [];
  const events = Array.isArray(t?.events) ? t.events : [];
  const payments = Array.isArray(t?.payments) ? t.payments : [];
  const issuePhotos = [
    ...(Array.isArray(tJob?.shared_issue_photos_signed) ? tJob.shared_issue_photos_signed : []),
    ...(Array.isArray(tJob?.photo_urls_signed) ? tJob.photo_urls_signed : []),
  ];

  const statuses = [
    'open',
    'discussing',
    'awaiting_deposit',
    'confirmed',
    'in_progress',
    'awaiting_customer_confirmation',
    'awaiting_balance',
    'completed',
    'disputed',
    'cancelled',
    'rejected',
  ];

  return `
    <div class="chats-workstation">
      <div class="chat-list-pane">
        <div class="chat-list-header">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <strong style="font-size:13.5px">Threads (${filteredChats.length})</strong>
            <button class="btn btn-outline btn-xs" id="export-chats-csv">${ICONS.download} CSV</button>
          </div>
          <input id="chat-search-input" class="search-input" style="width:100%" placeholder="Search Gmail, name, job, message..." value="${esc(state.chatSearch)}" />
          <div class="tabs" style="width:100%;justify-content:space-between">
            ${['all', 'active', 'disputed', 'completed'].map((f) => `
              <button class="tab-btn ${state.chatFilter === f ? 'active' : ''}" data-chat-filter="${f}" style="flex:1;justify-content:center;padding:0 6px">
                ${f}
              </button>
            `).join('')}
          </div>
        </div>
        <div class="chat-list-scroll">
          ${
            filteredChats.length === 0
              ? `<div class="empty-state" style="padding:32px 12px">No conversations found.</div>`
              : filteredChats.map((c) => `
                <button type="button" class="chat-thread-item ${state.selectedChatId === c.job_id ? 'active' : ''}" data-select-chat="${esc(c.job_id)}">
                  <div class="chat-thread-top">
                    <span class="chat-thread-title">${esc(c.title)}</span>
                    ${renderStatusPill(c.status)}
                  </div>
                  <div class="chat-participants-mini">
                    <div>Customer: <strong>${esc(c.customer_name || '—')}</strong> <span class="mono" style="font-size:10.5px">${esc(c.customer_email || '')}</span></div>
                    <div>In Charge: <strong>${esc(c.worker_name || 'Unassigned')}</strong> <span class="mono" style="font-size:10.5px">${esc(c.worker_email || '')}</span></div>
                  </div>
                  <div class="chat-snippet">${esc(c.last_message_body || c.issue_description || 'No messages yet')}</div>
                  <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted)">
                    <span>${esc(c.message_count || 0)} msgs${c.latest_quote_lkr ? ` · ${esc(formatLkr(c.latest_quote_lkr))}` : ''}</span>
                    <span>${esc(formatDateTime(c.last_message_at || c.updated_at))}</span>
                  </div>
                </button>
              `).join('')
          }
        </div>
      </div>

      <div class="chat-main-pane">
        ${
          !state.selectedChatId
            ? `<div class="empty-state" style="margin:auto">Select a thread from the left to inspect messages and participant details.</div>`
            : state.loadingThread && !tJob
              ? `<div class="empty-state" style="margin:auto">Loading conversation...</div>`
              : !tJob
                ? `<div class="empty-state" style="margin:auto">Conversation unavailable.</div>`
                : `
                  <div class="chat-main-header">
                    <div style="min-width:0">
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                        <span class="heading" style="font-size:15px;font-weight:700">${esc(tJob.title)}</span>
                        ${renderStatusPill(tJob.status)}
                        <span class="pill pill-muted">${esc(tJob.category_name || tJob.booking_type)}</span>
                      </div>
                    <div class="cell-secondary" style="margin-top:2px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                      <button type="button" class="email-inline" data-copy-text="${esc(tJob.id)}" title="Copy job UUID">${esc(tJob.id)} ${ICONS.copy}</button>
                      <span>· ${esc(tJob.area || '—')}</span>
                    </div>
                    </div>
                    <button class="btn btn-outline btn-xs" id="refresh-active-chat">${ICONS.refresh} Refresh</button>
                  </div>

                  <div class="chat-messages-scroll" id="chat-messages-scroll">
                    ${
                      tJob.issue_description || tJob.description
                        ? `
                          <div class="msg-row system">
                            <div class="msg-bubble" style="border-radius:10px;max-width:620px;text-align:left">
                              <strong>Job Brief:</strong> ${esc(tJob.issue_description || tJob.description)}
                            </div>
                          </div>
                        `
                        : ''
                    }
                    ${
                      msgs.length === 0
                        ? `<div class="empty-state" style="padding:28px">No messages in this thread yet.</div>`
                        : msgs.map((m) => {
                            const rawBody = m.body || '';
                            const isAdminNotice =
                              m.sender_role === 'system' || /^\[Admin Notice\]/i.test(rawBody);
                            const isIssueReport = !isAdminNotice && /^\[Issue Reported\]/i.test(rawBody);
                            if (isAdminNotice) {
                              const cleanBody = rawBody.replace(/^\[Admin Notice\]\s*/i, '').trim();
                              return `
                                <div class="msg-row admin-notice">
                                  <div class="admin-notice-card">
                                    <div class="admin-notice-head">
                                      <span class="admin-notice-badge">${ICONS.shield} Official Admin Notice · Baas Support Team</span>
                                      <span class="cell-secondary">${esc(formatDateTime(m.created_at))}</span>
                                    </div>
                                    ${cleanBody ? `<div class="admin-notice-body">${esc(cleanBody)}</div>` : ''}
                                    ${safeMediaUrl(m.media_signed_url) ? `<img class="msg-image" src="${esc(safeMediaUrl(m.media_signed_url))}" data-lightbox="${esc(safeMediaUrl(m.media_signed_url))}" alt="Attachment" />` : ''}
                                  </div>
                                </div>
                              `;
                            }
                            if (isIssueReport) {
                              const cleanReport = rawBody.replace(/^\[Issue Reported\]\s*/i, '').trim();
                              const reporterLabel =
                                m.sender_role === 'worker'
                                  ? `${m.sender_name || tWork?.full_name || 'Worker'} (Worker)`
                                  : `${m.sender_name || tCust?.full_name || 'Customer'} (Customer)`;
                              const reporterEmail = m.sender_email || (m.sender_role === 'worker' ? tWork?.email : tCust?.email);
                              return `
                                <div class="msg-row admin-notice">
                                  <div class="issue-report-card">
                                    <div class="admin-notice-head">
                                      <span class="issue-report-badge">${ICONS.flag} Issue Reported · Escalated to Admins</span>
                                      <span class="cell-secondary">${esc(formatDateTime(m.created_at))}</span>
                                    </div>
                                    <div class="cell-secondary" style="font-size:11.5px">
                                      From <strong>${esc(reporterLabel)}</strong>
                                      ${reporterEmail ? `(<span class="mono">${esc(reporterEmail)}</span>)` : ''}
                                    </div>
                                    ${cleanReport ? `<div class="admin-notice-body">${esc(cleanReport)}</div>` : ''}
                                  </div>
                                </div>
                              `;
                            }
                            const roleClass = m.sender_role === 'worker' ? 'worker' : 'customer';
                            const roleLabel =
                              m.sender_role === 'worker'
                                ? `${m.sender_name || tWork?.full_name || 'Worker'} (In Charge)`
                                : `${m.sender_name || tCust?.full_name || 'Customer'} (Customer)`;
                            const senderEmail = m.sender_email || (m.sender_role === 'worker' ? tWork?.email : tCust?.email);
                            return `
                              <div class="msg-row ${roleClass}">
                                <div class="msg-sender-line">
                                  <strong>${esc(roleLabel)}</strong>
                                  ${senderEmail ? `<span class="mono">(${esc(senderEmail)})</span>` : ''}
                                  <span>· ${esc(formatDateTime(m.created_at))}</span>
                                  ${m.read_at ? `<span>· Read</span>` : ''}
                                </div>
                                <div class="msg-bubble">
                                  ${rawBody ? `<div style="white-space:pre-wrap">${esc(rawBody)}</div>` : ''}
                                  ${safeMediaUrl(m.media_signed_url) ? `<img class="msg-image" src="${esc(safeMediaUrl(m.media_signed_url))}" data-lightbox="${esc(safeMediaUrl(m.media_signed_url))}" alt="Attachment" />` : ''}
                                </div>
                              </div>
                            `;
                          }).join('')
                    }
                  </div>

                  <div class="chat-presets-bar">
                    <span class="cell-secondary" style="font-size:11px;font-weight:600">Quick Notices:</span>
                    ${ADMIN_NOTICE_PRESETS.map((p, idx) => `<button type="button" class="chat-preset-chip" data-chat-preset="${idx}">${esc(p.label)}</button>`).join('')}
                  </div>
                  <form class="chat-composer" id="admin-chat-form">
                    <input
                      id="chat-notice-input"
                      placeholder="Send an official [Admin Notice] into this chat..."
                      value="${esc(state.chatNoticeDraft)}"
                    />
                    <button type="submit" class="btn btn-primary btn-sm">${ICONS.send} Send Notice</button>
                  </form>
                `
        }
      </div>

      <div class="chat-dossier-pane">
        ${
          tJob
            ? `
              <div class="dossier-card">
                <div class="section-eyebrow" style="margin-bottom:2px;color:var(--primary)">
                  <span>In Charge (Worker)</span>
                  ${tWork?.is_verified ? '<span class="pill pill-approved">Verified</span>' : ''}
                </div>
                <div class="worker-cell">
                  <div class="avatar">${safeMediaUrl(tWork?.avatar_url) ? `<img src="${esc(safeMediaUrl(tWork.avatar_url))}" alt="" />` : esc(initials(tWork?.full_name || 'U'))}</div>
                  <div style="min-width:0">
                    <div class="cell-primary">${esc(tWork?.full_name || 'Unassigned')}</div>
                    <div class="cell-secondary">${esc(tWork?.category_name || 'Specialist')} · ${tWork?.rating ? `★ ${tWork.rating}` : 'New'}</div>
                  </div>
                </div>
                ${renderEmailInline(tWork?.email, 'No worker email')}
                <div class="kv-row"><span class="kv-key">Phone</span><span class="kv-val mono">${esc(tWork?.phone || '—')}</span></div>
                <div class="kv-row"><span class="kv-key">Rate</span><span class="kv-val mono">${tWork?.hourly_rate_lkr ? esc(formatLkr(tWork.hourly_rate_lkr)) + '/hr' : '—'}</span></div>
                ${tWork?.id ? `<button class="btn btn-outline btn-xs" data-jump-worker="${esc(tWork.id)}">Inspect Worker KYC →</button>` : ''}
              </div>

              <div class="dossier-card">
                <div class="section-eyebrow" style="margin-bottom:2px;color:var(--teal)">Customer</div>
                <div class="worker-cell">
                  <div class="avatar">${safeMediaUrl(tCust?.avatar_url) ? `<img src="${esc(safeMediaUrl(tCust.avatar_url))}" alt="" />` : esc(initials(tCust?.full_name || 'C'))}</div>
                  <div style="min-width:0">
                    <div class="cell-primary">${esc(tCust?.full_name || 'Customer')}</div>
                    <div class="cell-secondary">Joined ${esc(formatDate(tCust?.created_at))}</div>
                  </div>
                </div>
                ${renderEmailInline(tCust?.email, 'No customer email')}
                <div class="kv-row"><span class="kv-key">Phone</span><span class="kv-val mono">${esc(tCust?.phone || '—')}</span></div>
                <div class="kv-row"><span class="kv-key">Address</span><span class="kv-val">${esc(tCust?.home_address || '—')}</span></div>
              </div>

              <div class="dossier-card">
                <div class="section-eyebrow" style="margin-bottom:2px">Booking &amp; Status</div>
                <div class="kv-row"><span class="kv-key">Address</span><span class="kv-val">${esc(tJob.address || '—')}</span></div>
                <div class="kv-row"><span class="kv-key">Scheduled</span><span class="kv-val">${esc(formatDateTime(tJob.scheduled_for))}</span></div>
                <div class="kv-row"><span class="kv-key">Payment</span><span class="kv-val">${esc(tJob.payment_status || 'unpaid')}</span></div>
                <div style="display:flex;gap:6px;margin-top:4px">
                  <select id="chat-job-status-select" style="flex:1;height:30px;border-radius:6px;border:1px solid var(--border-strong);background:var(--surface-alt);color:var(--text-primary);padding:0 8px;font-size:12px">
                    ${statuses.map((s) => `<option value="${s}" ${tJob.status === s ? 'selected' : ''}>${s.replace(/_/g, ' ')}</option>`).join('')}
                  </select>
                  <button class="btn btn-primary btn-sm" id="save-chat-job-status">Save</button>
                </div>
              </div>

              ${
                issuePhotos.length > 0
                  ? `
                    <div class="dossier-card">
                      <div class="section-eyebrow" style="margin-bottom:4px">Issue Photos (${issuePhotos.length})</div>
                      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">
                        ${issuePhotos.map((u) => safeMediaUrl(u)).filter(Boolean).map((u) => `<img src="${esc(u)}" data-lightbox="${esc(u)}" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:6px;cursor:pointer;border:1px solid var(--border)" alt="Issue" />`).join('')}
                      </div>
                    </div>
                  `
                  : ''
              }

              <div class="dossier-card">
                <div class="section-eyebrow" style="margin-bottom:2px">Quotations (${quotes.length})</div>
                ${
                  quotes.length === 0
                    ? `<div class="cell-secondary">No quotations submitted.</div>`
                    : quotes.map((q) => `
                      <div style="padding:6px 0;border-bottom:1px solid var(--border);font-size:12px">
                        <div style="display:flex;justify-content:space-between;align-items:center">
                          <strong>v${esc(q.version)} · ${esc(formatLkr(q.total_lkr))}</strong>
                          ${renderStatusPill(q.decision || 'pending')}
                        </div>
                        <div class="cell-secondary">${esc(q.work_description)}</div>
                      </div>
                    `).join('')
                }
              </div>

              <div class="dossier-card">
                <div class="section-eyebrow" style="margin-bottom:2px">Payments (${payments.length}) &amp; Events (${events.length})</div>
                ${payments.map((p) => `<div style="display:flex;justify-content:space-between;font-size:12px;padding:3px 0"><span>${esc(p.stage)} (v${esc(p.quotation_version)})</span><strong>${esc(formatMinorLkr(p.amount_minor_units))}</strong></div>`).join('')}
                ${events.slice(0, 6).map((ev) => `<div style="font-size:11.5px;color:var(--text-secondary);padding:4px 0;border-top:1px solid var(--border)"><strong>${esc(ev.actor_role)}</strong> · ${esc(String(ev.action || '').replace(/_/g, ' '))}<span style="float:right;color:var(--text-muted)">${esc(formatDateTime(ev.created_at))}</span></div>`).join('')}
              </div>
            `
            : `<div class="empty-state" style="padding:24px">Thread metadata appears here.</div>`
        }
      </div>
    </div>
  `;
}

function renderInChargePage() {
  const admins = state.users.filter((u) => u.role === 'admin');
  const activeBookings = state.bookings.filter(
    (b) => !['completed', 'cancelled', 'rejected'].includes(b.status)
  );
  const verifiedPros = state.workers.filter((w) => w.verification === 'approved');

  return `
    <div class="card" style="margin-bottom:16px">
      <div class="card-header">
        <div class="card-title">${ICONS.shield} Platform Admins &amp; Operators (${admins.length + 1})</div>
        <button class="btn btn-outline btn-xs" data-nav="users">Manage User Roles →</button>
      </div>
      <div class="card-body">
        <div class="incharge-grid">
          <div class="incharge-card" style="border-color:var(--accent-border);background:var(--surface-tint)">
            <div class="incharge-head">
              <div class="worker-cell">
                <div class="avatar">${esc(initials(state.username || 'Admin'))}</div>
                <div>
                  <div class="cell-primary">${esc(state.username || 'admin')} (You)</div>
                  <div class="cell-secondary">Active Console Operator</div>
                </div>
              </div>
              <span class="pill pill-approved">Online</span>
            </div>
            <div class="kv-row"><span class="kv-key">Clerk Sync</span><span class="kv-val">${state.clerkConfigured ? 'Enabled' : 'DB Only'}</span></div>
          </div>

          ${admins.map((a) => `
            <div class="incharge-card">
              <div class="incharge-head">
                <div class="worker-cell">
                  <div class="avatar">${safeMediaUrl(a.avatar_url) ? `<img src="${esc(safeMediaUrl(a.avatar_url))}" alt="" />` : esc(initials(a.full_name || a.email || 'A'))}</div>
                  <div>
                    <div class="cell-primary">${esc(a.full_name || 'Admin Account')}</div>
                    <div class="cell-secondary">Joined ${esc(formatDate(a.created_at))}</div>
                  </div>
                </div>
                <span class="pill pill-info">Admin</span>
              </div>
              ${renderEmailInline(a.email, 'No Gmail linked')}
              <div class="kv-row"><span class="kv-key">Phone</span><span class="kv-val mono">${esc(a.phone || '—')}</span></div>
              <div style="display:flex;gap:6px">
                ${a.email ? `<a class="btn btn-outline btn-xs" href="mailto:${esc(a.email)}" style="text-decoration:none">${ICONS.mail} Email</a>` : ''}
                <button class="btn btn-outline btn-xs" data-edit-user="${esc(a.id)}">Edit Role</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div class="card-header">
        <div class="card-title">${ICONS.calendar} Who's In Charge of Active Bookings (${activeBookings.length})</div>
        <button class="btn btn-outline btn-xs" data-nav="chats">${ICONS.chat} Open Chats</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Booking &amp; Area</th>
              <th>Worker In Charge &amp; Gmail</th>
              <th>Customer &amp; Gmail</th>
              <th>Status</th>
              <th>Quote / Rate</th>
              <th class="col-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              activeBookings.length === 0
                ? `<tr><td colspan="6"><div class="empty-state">No active bookings currently assigned.</div></td></tr>`
                : activeBookings.map((b) => `
                  <tr>
                    <td>
                      <div class="cell-primary">${esc(b.title)}</div>
                      <div class="cell-secondary">${esc(b.area || '—')} · ${esc(b.address || '—')}</div>
                    </td>
                    <td>
                      <div class="cell-primary">${esc(b.worker_name || 'Unassigned')}</div>
                      <div>${renderEmailInline(b.worker_email, 'No worker Gmail')}</div>
                      <div class="cell-secondary mono">${esc(b.worker_phone || '')}</div>
                    </td>
                    <td>
                      <div class="cell-primary">${esc(b.customer_name || '—')}</div>
                      <div>${renderEmailInline(b.customer_email, 'No customer Gmail')}</div>
                      <div class="cell-secondary mono">${esc(b.customer_phone || '')}</div>
                    </td>
                    <td>${renderStatusPill(b.status)}</td>
                    <td class="cell-primary mono">${b.latest_quote_lkr ? esc(formatLkr(b.latest_quote_lkr)) : `${esc(formatLkr(b.hourly_rate_lkr))}/hr`}</td>
                    <td class="col-right">
                      <div class="action-cell">
                        <button class="btn btn-primary btn-xs" data-jump-chat="${esc(b.id)}">Chat (${esc(b.message_count || 0)})</button>
                        <button class="btn btn-outline btn-xs" data-open-booking="${esc(b.id)}">Manage</button>
                      </div>
                    </td>
                  </tr>
                `).join('')
            }
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">${ICONS.wrench} Verified Specialists (${verifiedPros.length})</div>
        <button class="btn btn-outline btn-xs" data-kpi-nav="workers" data-kpi-filter="approved">View All Pros →</button>
      </div>
      <div class="card-body">
        <div class="incharge-grid">
          ${
            verifiedPros.length === 0
              ? `<div class="empty-state">Switch Workers filter to "Approved" or click "View All Pros".</div>`
              : verifiedPros.slice(0, 12).map((w) => `
                <div class="incharge-card">
                  <div class="incharge-head">
                    <div class="worker-cell">
                      <div class="avatar">${safeMediaUrl(w.avatar_url) ? `<img src="${esc(safeMediaUrl(w.avatar_url))}" alt="" />` : esc(initials(w.full_name))}</div>
                      <div>
                        <div class="cell-primary">${esc(w.full_name)}</div>
                        <div class="cell-secondary">${esc(w.primary_category?.name || 'Specialist')} · ★ ${esc(w.rating ?? 5)}</div>
                      </div>
                    </div>
                    <span class="pill ${w.is_available ? 'pill-approved' : 'pill-muted'}">${w.is_available ? 'On Duty' : 'Paused'}</span>
                  </div>
                  ${renderEmailInline(w.email, 'No Gmail synced')}
                  <div class="kv-row"><span class="kv-key">Phone</span><span class="kv-val mono">${esc(w.phone || '—')}</span></div>
                  <div class="kv-row"><span class="kv-key">City</span><span class="kv-val">${esc(w.location_area || '—')}</span></div>
                  <button class="btn btn-outline btn-xs" data-jump-worker="${esc(w.id)}">Inspect →</button>
                </div>
              `).join('')
          }
        </div>
      </div>
    </div>
  `;
}

function renderWorkersPage() {
  const q = state.workerSearch.trim().toLowerCase();
  const filtered = state.workers.filter((w) => {
    if (!q) return true;
    const places = Array.isArray(w.work_places) ? w.work_places.join(' ') : '';
    return [
      w.full_name,
      w.phone,
      w.email,
      w.nic_number,
      w.home_address,
      w.location_area,
      places,
      w.years_experience,
      w.primary_category?.name,
    ].some((v) => String(v || '').toLowerCase().includes(q));
  });

  return `
    <div class="card">
      <div class="card-header">
        <div class="tabs">
          ${['pending', 'approved', 'rejected', 'all'].map((f) => `
            <button class="tab-btn ${state.workerFilter === f ? 'active' : ''}" data-worker-filter="${f}">
              ${f}
            </button>
          `).join('')}
        </div>
        <div class="toolbar">
          ${renderSearchBox('worker-search', 'worker-search-btn', 'worker-clear-btn', 'Search name, Gmail, NIC, city...', state.workerSearch)}
          <button class="btn btn-outline btn-sm" id="export-workers-csv">${ICONS.download} CSV</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Worker &amp; Contact</th>
              <th>Primary Trade</th>
              <th>Cities</th>
              <th>Rate</th>
              <th>NIC</th>
              <th>Status</th>
              <th class="col-right">Action</th>
            </tr>
          </thead>
          <tbody>
            ${renderWorkerRows(filtered)}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderBookingsPage() {
  const q = state.bookingSearch.trim().toLowerCase();
  const list = state.bookings.filter((b) =>
    !q ||
    [
      b.title,
      b.customer_name,
      b.customer_email,
      b.worker_name,
      b.worker_email,
      b.area,
      b.address,
      b.status,
      b.category_name,
    ].some((v) => String(v || '').toLowerCase().includes(q))
  );

  return `
    <div class="card">
      <div class="card-header">
        <div class="tabs">
          ${['all', 'discussing', 'awaiting_deposit', 'confirmed', 'in_progress', 'completed', 'disputed', 'cancelled'].map((f) => `
            <button class="tab-btn ${state.bookingFilter === f ? 'active' : ''}" data-booking-filter="${f}">
              ${f.replace(/_/g, ' ')}
            </button>
          `).join('')}
        </div>
        <div class="toolbar">
          ${renderSearchBox('booking-search', 'booking-search-btn', 'booking-clear-btn', 'Search job, Gmail, worker, area...', state.bookingSearch)}
          <button class="btn btn-outline btn-sm" id="export-bookings-csv">${ICONS.download} CSV</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Job &amp; Category</th>
              <th>Customer &amp; Gmail</th>
              <th>In Charge (Worker &amp; Gmail)</th>
              <th>Area &amp; Address</th>
              <th>Rate / Quote</th>
              <th>Status</th>
              <th class="col-right">Action</th>
            </tr>
          </thead>
          <tbody>
            ${
              list.length === 0
                ? `<tr><td colspan="7"><div class="empty-state">No bookings found for this filter.</div></td></tr>`
                : list.map((b) => `
                  <tr class="clickable" data-booking-id="${esc(b.id)}">
                    <td>
                      <div class="cell-primary">${esc(b.title)}</div>
                      <div class="cell-secondary">${esc(b.category_name || b.booking_type)} · ${esc(b.message_count || 0)} msgs</div>
                    </td>
                    <td>
                      <div class="cell-primary">${esc(b.customer_name || '—')}</div>
                      <div>${renderEmailInline(b.customer_email, b.customer_phone || '—')}</div>
                    </td>
                    <td>
                      <div class="cell-primary">${esc(b.worker_name || 'Unassigned')}</div>
                      <div>${renderEmailInline(b.worker_email, b.worker_phone || '—')}</div>
                    </td>
                    <td>
                      <div class="cell-primary">${esc(b.area || '—')}</div>
                      <div class="cell-secondary">${esc(b.address || '—')}</div>
                    </td>
                    <td class="cell-primary mono">
                      ${b.latest_quote_lkr ? esc(formatLkr(b.latest_quote_lkr)) : `${esc(formatLkr(b.hourly_rate_lkr))}/hr`}
                    </td>
                    <td>${renderStatusPill(b.status)}</td>
                    <td class="col-right">
                      <div class="action-cell">
                        <button class="btn btn-primary btn-xs" data-jump-chat="${esc(b.id)}">Chat</button>
                        <button class="btn btn-outline btn-xs" data-open-booking="${esc(b.id)}">Manage</button>
                      </div>
                    </td>
                  </tr>
                `).join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderUsersPage() {
  const q = state.userSearch.trim().toLowerCase();
  const list = state.users.filter((u) => {
    if (state.userFilter !== 'all' && u.role !== state.userFilter) return false;
    return (
      !q ||
      [u.full_name, u.email, u.phone, u.role, u.home_address, u.worker_category_name].some((v) =>
        String(v || '').toLowerCase().includes(q)
      )
    );
  });

  return `
    <div class="card">
      <div class="card-header">
        <div class="tabs">
          ${['all', 'admin', 'worker', 'customer'].map((f) => `
            <button class="tab-btn ${state.userFilter === f ? 'active' : ''}" data-user-filter="${f}">
              ${f} (${f === 'all' ? state.users.length : state.users.filter((u) => u.role === f).length})
            </button>
          `).join('')}
        </div>
        <div class="toolbar">
          ${renderSearchBox('user-search', 'user-search-btn', 'user-clear-btn', 'Search name, Gmail, phone...', state.userSearch)}
          <button class="btn btn-outline btn-sm" id="export-users-csv">${ICONS.download} CSV</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>User</th>
              <th>Gmail / Email</th>
              <th>Phone</th>
              <th>Role &amp; Trade</th>
              <th>Jobs</th>
              <th>Onboarding</th>
              <th>Joined</th>
              <th class="col-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              list.length === 0
                ? `<tr><td colspan="8"><div class="empty-state">No users found.</div></td></tr>`
                : list.map((u) => `
                  <tr>
                    <td>
                      <div class="worker-cell">
                        <div class="avatar">${safeMediaUrl(u.avatar_url) ? `<img src="${esc(safeMediaUrl(u.avatar_url))}" alt="" />` : esc(initials(u.full_name || u.email || 'U'))}</div>
                        <div>
                          <div class="cell-primary">${esc(u.full_name || 'Unnamed')}</div>
                          <div class="cell-secondary">${esc(u.home_address || 'No address saved')}</div>
                        </div>
                      </div>
                    </td>
                    <td>${renderEmailInline(u.email, 'No email synced')}</td>
                    <td class="mono" style="font-size:12px">${esc(u.phone || '—')}</td>
                    <td>
                      <span class="pill ${u.role === 'admin' ? 'pill-info' : u.role === 'worker' ? 'pill-teal' : 'pill-muted'}">${esc(u.role)}</span>
                      ${u.worker_category_name ? `<div class="cell-secondary">${esc(u.worker_category_name)}</div>` : ''}
                    </td>
                    <td class="cell-secondary mono">${esc((u.jobs_as_customer || 0) + (u.jobs_as_worker || 0))}</td>
                    <td>${u.onboarding_completed ? '<span class="pill pill-approved">Complete</span>' : '<span class="pill pill-muted">Pending</span>'}</td>
                    <td class="cell-secondary">${esc(formatDate(u.created_at))}</td>
                    <td class="col-right">
                      <div class="action-cell">
                        ${u.worker_id ? `<button class="btn btn-outline btn-xs" data-jump-worker="${esc(u.worker_id)}">Worker</button>` : ''}
                        <button class="btn btn-outline btn-xs" data-edit-user="${esc(u.id)}">Edit</button>
                        <button class="btn btn-danger-outline btn-xs" data-delete-user="${esc(u.id)}">Delete</button>
                      </div>
                    </td>
                  </tr>
                `).join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderPaymentsPage() {
  const q = state.paymentSearch.trim().toLowerCase();
  const list = state.payments.filter(
    (p) =>
      !q ||
      [p.job_title, p.customer_name, p.customer_email, p.worker_name, p.worker_email, p.stage, p.outcome].some((v) =>
        String(v || '').toLowerCase().includes(q)
      )
  );
  const succeededTotal = state.payments
    .filter((p) => p.outcome === 'succeeded')
    .reduce((acc, p) => acc + Number(p.amount_minor_units || 0), 0);

  return `
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">${ICONS.card} Payments Ledger (${list.length})</div>
          <div class="cell-secondary">Total Succeeded Volume: <strong>${esc(formatMinorLkr(succeededTotal))}</strong></div>
        </div>
        ${renderSearchBox('payment-search', 'payment-search-btn', 'payment-clear-btn', 'Search job, customer/worker Gmail...', state.paymentSearch)}
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Booking</th>
              <th>Stage</th>
              <th>Customer &amp; Gmail</th>
              <th>Worker In Charge &amp; Gmail</th>
              <th>Amount</th>
              <th>Outcome</th>
              <th>Timestamp</th>
              <th class="col-right">Action</th>
            </tr>
          </thead>
          <tbody>
            ${
              list.length === 0
                ? `<tr><td colspan="8"><div class="empty-state">No payment transactions recorded yet.</div></td></tr>`
                : list.map((p) => `
                  <tr>
                    <td class="cell-primary">${esc(p.job_title || '—')}</td>
                    <td><span class="pill pill-info">${esc(p.stage)}</span> <span class="cell-secondary">v${esc(p.quotation_version)}</span></td>
                    <td>
                      <div class="cell-primary">${esc(p.customer_name || '—')}</div>
                      <div>${renderEmailInline(p.customer_email, '—')}</div>
                    </td>
                    <td>
                      <div class="cell-primary">${esc(p.worker_name || '—')}</div>
                      <div>${renderEmailInline(p.worker_email, '—')}</div>
                    </td>
                    <td class="cell-primary mono">${esc(formatMinorLkr(p.amount_minor_units))}</td>
                    <td>${renderStatusPill(p.outcome)}</td>
                    <td class="cell-secondary">${esc(formatDateTime(p.created_at))}</td>
                    <td class="col-right">
                      <button class="btn btn-outline btn-xs" data-jump-chat="${esc(p.job_id)}">Thread</button>
                    </td>
                  </tr>
                `).join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderCategoriesPage() {
  const q = state.categorySearch.trim().toLowerCase();
  const list = state.categories.filter(
    (c) => !q || [c.name, c.slug, c.description].some((v) => String(v || '').toLowerCase().includes(q))
  );

  return `
    <div class="card">
      <div class="card-header">
        <div class="card-title">${ICONS.layers} Service Categories (${list.length})</div>
        <div class="toolbar">
          ${renderSearchBox('cat-search', 'cat-search-btn', 'cat-clear-btn', 'Search category...', state.categorySearch)}
          <button class="btn btn-primary btn-sm" id="btn-new-cat">+ Add Category</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Order</th>
              <th>Category</th>
              <th>Slug</th>
              <th>Base Rate</th>
              <th>Half-Hour</th>
              <th>Status</th>
              <th class="col-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${list.map((c) => `
              <tr>
                <td class="mono">#${esc(c.sort_order)}</td>
                <td>
                  <div class="cell-primary">${esc(c.name)}</div>
                  <div class="cell-secondary">${esc(c.description || '')}</div>
                </td>
                <td><code>${esc(c.slug)}</code></td>
                <td class="cell-primary mono">${esc(formatLkr(c.base_hourly_rate_lkr))}/hr</td>
                <td>${c.supports_half_hour ? 'Yes' : 'No'}</td>
                <td>${c.is_active ? '<span class="pill pill-approved">Active</span>' : '<span class="pill pill-muted">Inactive</span>'}</td>
                <td class="col-right">
                  <div class="action-cell">
                    <button class="btn btn-outline btn-xs" data-edit-cat="${esc(c.id)}">Edit</button>
                    <button class="btn btn-danger-outline btn-xs" data-delete-cat="${esc(c.id)}">Delete</button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderReportsPage() {
  const q = state.reportSearch.trim().toLowerCase();
  const list = state.reports.filter((r) => {
    if (state.reportFilter !== 'all' && r.status !== state.reportFilter) return false;
    return (
      !q ||
      [
        r.job_title,
        r.reporter_name,
        r.reporter_email,
        r.customer_name,
        r.customer_email,
        r.worker_name,
        r.worker_email,
        r.reason,
        r.details,
      ].some((v) => String(v || '').toLowerCase().includes(q))
    );
  });

  const pillMap = {
    open: 'pill-danger',
    investigating: 'pill-pending',
    resolved: 'pill-approved',
    dismissed: 'pill-muted',
  };

  return `
    <div class="card">
      <div class="card-header">
        <div class="tabs">
          ${['all', 'open', 'investigating', 'resolved', 'dismissed']
            .map(
              (f) => `
              <button class="tab-btn ${state.reportFilter === f ? 'active' : ''}" data-report-filter="${f}">
                ${f} (${f === 'all' ? state.reports.length : state.reports.filter((r) => r.status === f).length})
              </button>
            `
            )
            .join('')}
        </div>
        <div class="toolbar">
          ${renderSearchBox('report-search', 'report-search-btn', 'report-clear-btn', 'Search issue, Gmail, job...', state.reportSearch)}
          <button class="btn btn-outline btn-sm" id="export-reports-csv">${ICONS.download} CSV</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Job &amp; Reason</th>
              <th>Reporter &amp; Gmail</th>
              <th>Other Party &amp; Gmail</th>
              <th>Issue Message</th>
              <th>Status</th>
              <th>Reported At</th>
              <th class="col-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              list.length === 0
                ? `<tr><td colspan="7"><div class="empty-state">No issue reports match this filter yet.</div></td></tr>`
                : list
                    .map((r) => {
                      const otherName =
                        r.reporter_role === 'worker' ? r.customer_name : r.worker_name;
                      const otherEmail =
                        r.reporter_role === 'worker' ? r.customer_email : r.worker_email;
                      return `
                        <tr>
                          <td>
                            <div class="cell-primary">${esc(r.job_title || 'Direct Booking')}</div>
                            <span class="pill pill-danger" style="margin-top:4px">${esc(r.reason || 'Issue reported')}</span>
                          </td>
                          <td>
                            <div class="cell-primary">
                              ${esc(r.reporter_name || 'User')}
                              <span class="pill pill-muted" style="margin-left:4px">${esc(r.reporter_role)}</span>
                            </div>
                            <div>${renderEmailInline(r.reporter_email, r.reporter_phone || 'No Gmail')}</div>
                          </td>
                          <td>
                            <div class="cell-primary">${esc(otherName || '—')}</div>
                            <div>${renderEmailInline(otherEmail, 'No Gmail')}</div>
                          </td>
                          <td style="max-width:340px">
                            <div style="white-space:pre-wrap;font-size:12.5px;line-height:1.45">${esc(r.details || '—')}</div>
                            ${r.admin_note ? `<div class="cell-secondary" style="color:var(--amber);margin-top:4px">Admin note: ${esc(r.admin_note)}</div>` : ''}
                          </td>
                          <td>
                            <span class="pill ${pillMap[r.status] || 'pill-muted'}">${esc(r.status)}</span>
                          </td>
                          <td class="cell-secondary">${esc(formatDateTime(r.created_at))}</td>
                          <td class="col-right">
                            <div class="action-cell">
                              ${r.job_id ? `<button class="btn btn-primary btn-xs" data-jump-chat="${esc(r.job_id)}">Chat</button>` : ''}
                              <button class="btn btn-outline btn-xs" data-respond-report="${esc(r.id)}">Reply / Resolve</button>
                            </div>
                          </td>
                        </tr>
                      `;
                    })
                    .join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderReviewsPage() {
  const q = state.reviewSearch.trim().toLowerCase();
  const list = state.reviews.filter(
    (r) => !q || [r.worker_name, r.customer_name, r.comment].some((v) => String(v || '').toLowerCase().includes(q))
  );

  return `
    <div class="card">
      <div class="card-header">
        <div class="card-title">${ICONS.star} Customer Reviews (${list.length})</div>
        ${renderSearchBox('review-search', 'review-search-btn', 'review-clear-btn', 'Search worker, customer, comment...', state.reviewSearch)}
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Worker</th>
              <th>Customer</th>
              <th>Rating</th>
              <th>Comment</th>
              <th>Tip</th>
              <th>Date</th>
              <th class="col-right">Action</th>
            </tr>
          </thead>
          <tbody>
            ${
              list.length === 0
                ? `<tr><td colspan="7"><div class="empty-state">No reviews found.</div></td></tr>`
                : list.map((r) => `
                  <tr>
                    <td class="cell-primary">${esc(r.worker_name || '—')}</td>
                    <td>${esc(r.customer_name || '—')}</td>
                    <td><span class="pill pill-pending">${'★'.repeat(Number(r.rating) || 0)} (${esc(r.rating)})</span></td>
                    <td style="max-width:340px">${esc(r.comment || '—')}</td>
                    <td class="mono">${r.tip_lkr > 0 ? esc(formatLkr(r.tip_lkr)) : '—'}</td>
                    <td class="cell-secondary">${esc(formatDate(r.created_at))}</td>
                    <td class="col-right">
                      <div class="action-cell">
                        ${r.job_id ? `<button class="btn btn-outline btn-xs" data-jump-chat="${esc(r.job_id)}">Thread</button>` : ''}
                        <button class="btn btn-danger-outline btn-xs" data-delete-review="${esc(r.id)}">Delete</button>
                      </div>
                    </td>
                  </tr>
                `).join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderWorkerDetailPage() {
  const w = state.selectedWorker;
  if (!w) return renderWorkersPage();

  const places =
    Array.isArray(w.work_places) && w.work_places.length
      ? w.work_places
      : w.location_area
        ? [w.location_area]
        : [];
  const hours = w.working_hours || null;
  const formatDay = (d) => (!d ? 'Not configured' : d.enabled ? `${d.start} – ${d.end}` : 'Day off');
  const portfolioItems = Array.isArray(w.portfolio_items) && w.portfolio_items.length
    ? w.portfolio_items
    : (Array.isArray(w.portfolio_urls) ? w.portfolio_urls : []).map((url) => ({ url, title: null, description: '' }));
  const allCats = [
    w.primary_category,
    ...(Array.isArray(w.additional_categories) ? w.additional_categories : []),
  ].filter(Boolean);
  const avatarHtml = safeMediaUrl(w.avatar_url) ? `<img src="${esc(safeMediaUrl(w.avatar_url))}" alt="" />` : esc(initials(w.full_name));
  const workerBookings = state.bookings.filter((b) => b.worker_id === w.id);

  const workerIdx = state.workers.findIndex((item) => item.id === w.id);
  const prevWorker = workerIdx > 0 ? state.workers[workerIdx - 1] : null;
  const nextWorker = workerIdx >= 0 && workerIdx < state.workers.length - 1 ? state.workers[workerIdx + 1] : null;
  const kycChecks = [
    { label: 'NIC Number', ok: Boolean(w.nic_number) },
    { label: 'NIC Front', ok: Boolean(w.nic_front_url) },
    { label: 'NIC Back', ok: Boolean(w.nic_back_url) },
    { label: 'Address', ok: Boolean(w.home_address) },
    { label: 'Service Cities', ok: places.length > 0 },
    { label: 'Bio', ok: Boolean(w.bio) },
    { label: 'Past Work', ok: portfolioItems.length > 0 },
  ];

  return `
    <div class="detail-topbar">
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
        <button class="btn btn-outline btn-sm" id="back-from-worker">← Back</button>
        ${
          state.workers.length > 1
            ? `
              <button class="btn btn-outline btn-sm" id="btn-prev-worker" ${!prevWorker ? 'disabled' : ''}>‹ Prev</button>
              <span class="cell-secondary mono" style="padding:0 4px">${workerIdx + 1}/${state.workers.length}</span>
              <button class="btn btn-outline btn-sm" id="btn-next-worker" ${!nextWorker ? 'disabled' : ''}>Next ›</button>
            `
            : ''
        }
      </div>
      <div class="detail-actions">
        <button class="btn btn-outline btn-sm" id="btn-edit-worker">${ICONS.edit} Edit Profile</button>
        ${
          w.verification === 'pending'
            ? `
              <button class="btn btn-danger-outline btn-sm" id="btn-decline" data-id="${esc(w.id)}">Decline</button>
              <button class="btn btn-success btn-sm" id="btn-approve" data-id="${esc(w.id)}">Approve Worker</button>
            `
            : w.verification === 'approved'
              ? `
                <button class="btn btn-primary btn-sm" id="btn-toggle-avail" data-id="${esc(w.id)}" data-next="${!w.is_available}">
                  ${w.is_available ? 'Pause Listing' : 'Resume Listing'}
                </button>
              `
              : ''
        }
        <button class="btn btn-danger-outline btn-sm" id="btn-delete-worker" data-id="${esc(w.id)}">Delete</button>
      </div>
    </div>

    <div class="detail-hero">
      <div class="worker-cell" style="gap:14px">
        <div class="avatar" style="width:56px;height:56px;font-size:18px">${avatarHtml}</div>
        <div>
          <div class="heading" style="font-size:20px">${esc(w.full_name)}</div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:4px">
            ${renderEmailInline(w.email, 'No email synced')}
            <span class="cell-secondary mono">· ${esc(w.phone || '—')}</span>
          </div>
          <div style="margin-top:8px;display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            ${renderStatusPill(w.verification)}
            <span class="pill ${w.is_available ? 'pill-approved' : 'pill-muted'}">${w.is_available ? 'Available' : 'Paused'}</span>
            <span class="pill pill-info">★ ${esc(w.rating ?? 5)} · ${esc(w.completed_jobs ?? 0)} jobs</span>
            <span style="font-size:12px;color:var(--text-muted)">Joined ${esc(formatDate(w.created_at))}</span>
          </div>
        </div>
      </div>
      <div class="detail-hero-rate">
        <div style="font-size:10.5px;color:var(--text-muted);font-weight:700;letter-spacing:0.05em">HOURLY RATE</div>
        <div class="heading mono" style="font-size:20px;color:var(--primary)">${esc(formatLkr(w.hourly_rate_lkr))}/hr</div>
      </div>
    </div>

    <div class="kyc-checklist">
      ${kycChecks
        .map(
          (chk) =>
            `<span class="pill ${chk.ok ? 'pill-approved' : 'pill-pending'}">${chk.ok ? '✓' : '!'} ${esc(chk.label)}</span>`
        )
        .join('')}
    </div>

    ${
      w.verification !== 'approved'
        ? `
      <div class="section-box feedback">
        <div class="section-eyebrow">Message Worker / Request Profile Fixes</div>
        ${
          w.admin_review_note
            ? `
          <div class="feedback-existing">
            <div class="feedback-existing-meta">Last sent message${w.admin_reviewed_at ? ` · ${esc(formatDate(w.admin_reviewed_at))}` : ''}</div>
            <div>${esc(w.admin_review_note)}</div>
          </div>
        `
            : ''
        }
        <div class="quick-chips">
          ${FEEDBACK_PRESETS.map((preset, idx) => `<button type="button" class="quick-chip" data-preset-idx="${idx}">${esc(preset.split(' — ')[0])}</button>`).join('')}
        </div>
        <form id="worker-feedback-form" class="feedback-form">
          <textarea
            id="worker-feedback-input"
            placeholder="Tell the worker what is missing or needs fixing..."
          >${esc(state.feedbackDraft || w.admin_review_note || '')}</textarea>
          <div class="feedback-actions">
            <button type="submit" class="btn btn-amber btn-sm" id="btn-send-feedback">Send Message &amp; Keep Pending</button>
          </div>
        </form>
      </div>
    `
        : ''
    }

    <div class="detail-grid">
      <div class="section-box private">
        <div class="section-eyebrow">Private KYC Verification Vault</div>
        <div class="kv-row"><span class="kv-key">Gmail / Email</span><span class="kv-val mono">${esc(w.email || '—')}</span></div>
        <div class="kv-row"><span class="kv-key">Phone</span><span class="kv-val mono">${esc(w.phone || '—')}</span></div>
        <div class="kv-row"><span class="kv-key">NIC Number</span><span class="kv-val mono">${esc(w.nic_number || 'Not submitted')}</span></div>
        <div class="kv-row"><span class="kv-key">Residential Address</span><span class="kv-val">${esc(w.home_address || 'Not submitted')}</span></div>
        ${
          w.nic_front_url || w.nic_back_url
            ? `
          <div class="nic-photos-grid">
            ${safeMediaUrl(w.nic_front_url) ? `<div class="nic-photo-card"><span>NIC Front</span><img src="${esc(safeMediaUrl(w.nic_front_url))}" data-lightbox="${esc(safeMediaUrl(w.nic_front_url))}" alt="NIC Front" /></div>` : ''}
            ${safeMediaUrl(w.nic_back_url) ? `<div class="nic-photo-card"><span>NIC Back</span><img src="${esc(safeMediaUrl(w.nic_back_url))}" data-lightbox="${esc(safeMediaUrl(w.nic_back_url))}" alt="NIC Back" /></div>` : ''}
          </div>
        `
            : `<div style="font-size:12px;color:var(--text-muted);margin-top:10px">No NIC photos uploaded yet.</div>`
        }
      </div>

      <div class="section-box">
        <div class="section-eyebrow">Trades &amp; Coverage Cities</div>
        <div class="chips-wrap" style="margin-bottom:12px">
          ${allCats.map((c, idx) => `<span class="pill pill-info">${esc(c.name)}${idx === 0 ? ' (Primary)' : ''}</span>`).join('')}
        </div>
        <div class="kv-row"><span class="kv-key">Experience</span><span class="kv-val">${esc(w.years_experience ? `${w.years_experience} years` : 'Not specified')}</span></div>
        <div class="kv-row"><span class="kv-key">Primary Area</span><span class="kv-val">${esc(w.location_area || '—')}</span></div>
        <div class="cities-section">
          <div class="cities-label">Service Cities (${places.length})</div>
          ${
            places.length
              ? `<ol class="cities-list">
                  ${places.map((city, idx) => `
                    <li class="city-list-item ${idx === 0 || city.toLowerCase() === String(w.location_area || '').toLowerCase() ? 'primary' : ''}">
                      <span class="city-index">${idx + 1}</span>
                      <span class="city-name">${esc(city)}</span>
                      ${city.toLowerCase() === String(w.location_area || '').toLowerCase() ? '<span class="city-primary-tag">Primary</span>' : ''}
                    </li>
                  `).join('')}
                </ol>`
              : '<div style="font-size:12.5px;color:var(--text-muted)">No service cities listed.</div>'
          }
        </div>
      </div>

      <div class="section-box">
        <div class="section-eyebrow">Working Hours</div>
        <div class="kv-row"><span class="kv-key">Monday – Friday</span><span class="kv-val">${esc(formatDay(hours?.monFri))}</span></div>
        <div class="kv-row"><span class="kv-key">Saturday</span><span class="kv-val">${esc(formatDay(hours?.saturday))}</span></div>
        <div class="kv-row"><span class="kv-key">Sunday</span><span class="kv-val">${esc(formatDay(hours?.sunday))}</span></div>
      </div>

      <div class="section-box">
        <div class="section-eyebrow">Professional Bio</div>
        <p style="font-size:13px;line-height:1.6;color:var(--text-primary);white-space:pre-wrap">${esc(w.bio || '—')}</p>
      </div>
    </div>

    <div class="section-box" style="margin-top:16px">
      <div class="section-eyebrow">Past Work Portfolio (${portfolioItems.length})</div>
      ${
        portfolioItems.length > 0
          ? `<div class="portfolio-grid">${portfolioItems.map((item) => `
              <div class="portfolio-card">
                <img src="${esc(safeMediaUrl(item.url))}" data-lightbox="${esc(safeMediaUrl(item.url))}" alt="${esc(item.title || 'Past work')}" />
                ${item.title || item.description ? `
                  <div class="portfolio-card-body">
                    ${item.title ? `<div class="portfolio-card-title">${esc(item.title)}</div>` : ''}
                    ${item.description ? `<div class="portfolio-card-desc">${esc(item.description)}</div>` : ''}
                  </div>
                ` : ''}
              </div>
            `).join('')}</div>`
          : `<div style="font-size:13px;color:var(--text-muted)">No past work photos uploaded.</div>`
      }
    </div>

    <div class="section-box" style="margin-top:16px">
      <div class="section-eyebrow">Assigned Bookings &amp; Chats (${workerBookings.length})</div>
      ${
        workerBookings.length === 0
          ? `<div style="font-size:13px;color:var(--text-muted)">No bookings assigned to this worker yet.</div>`
          : workerBookings.map((b) => `
            <div class="kv-row" style="align-items:center">
              <div>
                <div class="cell-primary">${esc(b.title)}</div>
                <div class="cell-secondary">Customer: ${esc(b.customer_name || '—')} (${esc(b.customer_email || '—')}) · ${esc(b.area || '—')}</div>
              </div>
              <div style="display:flex;align-items:center;gap:8px">
                ${renderStatusPill(b.status)}
                <button class="btn btn-primary btn-xs" data-jump-chat="${esc(b.id)}">Open Chat</button>
              </div>
            </div>
          `).join('')
      }
    </div>
  `;
}

function renderBookingModal() {
  const b = state.selectedBooking;
  if (!b) return '';
  const statuses = ['open', 'discussing', 'awaiting_deposit', 'confirmed', 'in_progress', 'awaiting_customer_confirmation', 'awaiting_balance', 'completed', 'disputed', 'cancelled', 'rejected'];

  return `
    <div class="modal-backdrop" id="booking-backdrop">
      <div class="modal-card wide" onclick="event.stopPropagation()">
        <div class="modal-header">
          <div>
            <div class="heading" style="font-size:18px">${esc(b.title)}</div>
            <div style="margin-top:6px;display:flex;gap:6px;align-items:center">
              ${renderStatusPill(b.status)}
              <span class="pill pill-muted">${esc(b.category_name || b.booking_type)}</span>
            </div>
          </div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-primary btn-sm" data-jump-chat="${esc(b.id)}">${ICONS.chat} Open Chat</button>
            <button class="btn btn-outline btn-sm" id="close-booking-drawer">Close</button>
          </div>
        </div>

        <div class="two-col-grid" style="margin-bottom:14px">
          <div class="dossier-card">
            <div class="section-eyebrow" style="margin-bottom:2px;color:var(--teal)">Customer</div>
            <div class="cell-primary">${esc(b.customer_name || '—')}</div>
            ${renderEmailInline(b.customer_email, 'No email')}
            <div class="cell-secondary mono">${esc(b.customer_phone || '—')}</div>
          </div>
          <div class="dossier-card">
            <div class="section-eyebrow" style="margin-bottom:2px;color:var(--primary)">In Charge (Worker)</div>
            <div class="cell-primary">${esc(b.worker_name || 'Unassigned')}</div>
            ${renderEmailInline(b.worker_email, 'No email')}
            <div class="cell-secondary mono">${esc(b.worker_phone || '—')}</div>
          </div>
        </div>

        <div class="section-box" style="margin-bottom:14px">
          <div class="section-eyebrow">Booking Details</div>
          <div class="kv-row"><span class="kv-key">Area</span><span class="kv-val">${esc(b.area || '—')}</span></div>
          <div class="kv-row"><span class="kv-key">Exact Address</span><span class="kv-val">${esc(b.address || '—')}</span></div>
          <div class="kv-row"><span class="kv-key">Rate / Quote</span><span class="kv-val mono">${b.latest_quote_lkr ? esc(formatLkr(b.latest_quote_lkr)) : `${esc(formatLkr(b.hourly_rate_lkr))}/hr`}</span></div>
          <div class="kv-row"><span class="kv-key">Payment Status</span><span class="kv-val">${esc(b.payment_status || '—')}</span></div>
          <div class="kv-row"><span class="kv-key">Messages</span><span class="kv-val">${esc(b.message_count || 0)}</span></div>
          <div class="kv-row"><span class="kv-key">Created</span><span class="kv-val">${esc(formatDateTime(b.created_at))}</span></div>
        </div>

        <form id="booking-status-form" class="edit-grid">
          <div>
            <label>Update Booking Status</label>
            <select name="status">
              ${statuses.map((s) => `<option value="${s}" ${b.status === s ? 'selected' : ''}>${s.replace(/_/g, ' ')}</option>`).join('')}
            </select>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-danger-outline" id="btn-delete-booking" data-id="${esc(b.id)}">Delete Booking</button>
            <button type="submit" class="btn btn-primary">Save Status</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function renderCommandPalette() {
  if (!state.cmdOpen) return '';
  const q = state.cmdQuery.trim().toLowerCase();

  const navActions = [
    { type: 'Page', title: 'Overview', sub: 'KPIs, dispatch pipeline, and pending queue', action: 'nav:overview' },
    { type: 'Page', title: 'Live Chats', sub: 'Inspect all customer-worker conversations', action: 'nav:chats' },
    { type: 'Page', title: 'Issue Reports', sub: 'Escalated customer & worker reports', action: 'nav:reports' },
    { type: 'Page', title: "Who's In Charge", sub: 'Admins, active job assignments, Gmails', action: 'nav:incharge' },
    { type: 'Page', title: 'Workers & KYC', sub: 'NIC verification, portfolios, approvals', action: 'nav:workers' },
    { type: 'Page', title: 'Bookings', sub: 'Manage all jobs and statuses', action: 'nav:bookings' },
    { type: 'Page', title: 'Users & Gmails', sub: 'Search accounts and emails', action: 'nav:users' },
    { type: 'Page', title: 'Payments', sub: 'Transaction ledger', action: 'nav:payments' },
    { type: 'Page', title: 'Categories', sub: 'Trades and base rates', action: 'nav:categories' },
    { type: 'Page', title: 'Reviews', sub: 'Ratings and comments', action: 'nav:reviews' },
  ];

  const chatHits = state.chats
    .filter((c) => !q || [c.title, c.customer_name, c.customer_email, c.worker_name, c.worker_email].some((v) => String(v || '').toLowerCase().includes(q)))
    .slice(0, 6)
    .map((c) => ({
      type: 'Chat',
      title: `${c.title} (${c.status})`,
      sub: `${c.customer_email || c.customer_name || 'Customer'} ↔ ${c.worker_email || c.worker_name || 'Worker'}`,
      action: `chat:${c.job_id}`,
    }));

  const workerHits = state.workers
    .filter((w) => !q || [w.full_name, w.email, w.nic_number, w.location_area].some((v) => String(v || '').toLowerCase().includes(q)))
    .slice(0, 6)
    .map((w) => ({
      type: 'Worker',
      title: w.full_name,
      sub: `${w.email || 'No email'} · ${w.primary_category?.name || 'Pro'} · ${w.verification}`,
      action: `worker:${w.id}`,
    }));

  const userHits = state.users
    .filter((u) => !q || [u.full_name, u.email, u.phone, u.role].some((v) => String(v || '').toLowerCase().includes(q)))
    .slice(0, 6)
    .map((u) => ({
      type: u.role.toUpperCase(),
      title: u.full_name || u.email || 'User',
      sub: `${u.email || 'No email'} · ${u.phone || '—'}`,
      action: `copy:${u.email || u.id}`,
    }));

  const results = q
    ? [...chatHits, ...workerHits, ...userHits, ...navActions.filter((n) => n.title.toLowerCase().includes(q))]
    : [...navActions, ...chatHits.slice(0, 3)];

  return `
    <div class="cmd-backdrop" id="cmd-backdrop">
      <div class="cmd-box" onclick="event.stopPropagation()">
        <div class="cmd-input-row">
          ${ICONS.search}
          <input id="cmd-input" placeholder="Search Gmail, worker, chat, NIC, or jump to page..." value="${esc(state.cmdQuery)}" autofocus />
          <span class="kbd">ESC</span>
        </div>
        <div class="cmd-results">
          ${
            results.length === 0
              ? `<div class="empty-state" style="padding:24px">No matching records.</div>`
              : results.map((r) => `
                <button type="button" class="cmd-item" data-cmd-action="${esc(r.action)}">
                  <div style="min-width:0">
                    <div class="cell-primary">${esc(r.title)}</div>
                    <div class="cell-secondary">${esc(r.sub)}</div>
                  </div>
                  <span class="pill pill-muted">${esc(r.type)}</span>
                </button>
              `).join('')
          }
        </div>
      </div>
    </div>
  `;
}

function renderModals() {
  let html = '';

  if (state.editingWorker) {
    const w = state.editingWorker;
    html += `
      <div class="modal-backdrop" id="worker-edit-backdrop">
        <form id="edit-worker-form" class="modal-card edit-grid" onclick="event.stopPropagation()">
          <div class="heading" style="font-size:17px;margin-bottom:4px">Edit Worker Profile</div>
          <div><label>Full Name</label><input name="full_name" value="${esc(w.full_name || '')}" required /></div>
          <div class="two-col-grid">
            <div><label>Hourly Rate (LKR)</label><input name="hourly_rate_lkr" type="number" value="${esc(w.hourly_rate_lkr || 1500)}" required /></div>
            <div><label>Primary City / Area</label><input name="location_area" value="${esc(w.location_area || '')}" required /></div>
          </div>
          <div class="two-col-grid">
            <div><label>Years Experience</label><input name="years_experience" value="${esc(w.years_experience || '')}" /></div>
            <div>
              <label>Availability</label>
              <select name="is_available">
                <option value="true" ${w.is_available ? 'selected' : ''}>Available</option>
                <option value="false" ${!w.is_available ? 'selected' : ''}>Paused</option>
              </select>
            </div>
          </div>
          <div><label>Professional Bio</label><textarea name="bio" rows="4">${esc(w.bio || '')}</textarea></div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline" id="cancel-worker-edit">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Changes</button>
          </div>
        </form>
      </div>
    `;
  }

  if (state.editingUser) {
    const u = state.editingUser;
    html += `
      <div class="modal-backdrop" id="user-modal-backdrop">
        <form id="edit-user-form" class="modal-card edit-grid" onclick="event.stopPropagation()">
          <div class="modal-header" style="margin-bottom:4px">
            <div>
              <div class="heading" style="font-size:17px">Edit User Role</div>
              <div style="font-size:12.5px;color:var(--text-secondary)">${esc(u.full_name || 'Unnamed')} · ${esc(u.email || 'No email')}</div>
            </div>
          </div>
          <div>
            <label>Account Role</label>
            <select name="role">
              ${['customer', 'worker', 'admin'].map((r) => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${r}</option>`).join('')}
            </select>
          </div>
          <div>
            <label>Onboarding Completed</label>
            <select name="onboarding_completed">
              <option value="true" ${u.onboarding_completed ? 'selected' : ''}>Complete</option>
              <option value="false" ${!u.onboarding_completed ? 'selected' : ''}>Pending</option>
            </select>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline" id="cancel-user-modal">Cancel</button>
            <button type="submit" class="btn btn-primary">Save User</button>
          </div>
        </form>
      </div>
    `;
  }

  if (state.editingCategory) {
    const c = state.editingCategory;
    html += `
      <div class="modal-backdrop" id="cat-modal-backdrop">
        <form id="edit-cat-form" class="modal-card edit-grid" onclick="event.stopPropagation()">
          <div class="heading" style="font-size:17px;margin-bottom:4px">${c.id ? 'Edit Category' : 'Add Service Category'}</div>
          <div><label>Name</label><input name="name" value="${esc(c.name || '')}" required /></div>
          <div><label>Slug (e.g. plumber)</label><input name="slug" value="${esc(c.slug || '')}" required /></div>
          <div><label>Description</label><input name="description" value="${esc(c.description || '')}" /></div>
          <div class="two-col-grid">
            <div><label>Base Rate (LKR/hr)</label><input name="base_hourly_rate_lkr" type="number" value="${esc(c.base_hourly_rate_lkr || 1500)}" required /></div>
            <div><label>Sort Order</label><input name="sort_order" type="number" value="${esc(c.sort_order || 10)}" /></div>
          </div>
          <div class="two-col-grid">
            <div>
              <label>Half-Hour Billing</label>
              <select name="supports_half_hour">
                <option value="true" ${c.supports_half_hour !== false ? 'selected' : ''}>Yes</option>
                <option value="false" ${c.supports_half_hour === false ? 'selected' : ''}>No</option>
              </select>
            </div>
            <div>
              <label>Status</label>
              <select name="is_active">
                <option value="true" ${c.is_active !== false ? 'selected' : ''}>Active</option>
                <option value="false" ${c.is_active === false ? 'selected' : ''}>Inactive</option>
              </select>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline" id="cancel-cat-modal">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Category</button>
          </div>
        </form>
      </div>
    `;
  }

  if (state.respondingReport) {
    const rep = state.respondingReport;
    html += `
      <div class="modal-backdrop" id="report-modal-backdrop">
        <form id="respond-report-form" class="modal-card edit-grid" onclick="event.stopPropagation()">
          <div class="modal-header" style="margin-bottom:4px">
            <div>
              <div class="heading" style="font-size:17px">Respond to Issue Report</div>
              <div style="font-size:12.5px;color:var(--text-secondary)">${esc(rep.job_title || 'Booking')} · From ${esc(rep.reporter_name || 'User')} (${esc(rep.reporter_email || 'No Gmail')})</div>
            </div>
          </div>
          <div style="padding:10px 12px;border-radius:10px;background:var(--danger-bg);border:1px solid var(--danger-border);font-size:13px">
            <strong style="color:var(--danger)">${esc(rep.reason || 'Issue reported')}:</strong> ${esc(rep.details)}
          </div>
          <div>
            <label>Report Status</label>
            <select name="status">
              ${['open', 'investigating', 'resolved', 'dismissed'].map((s) => `<option value="${s}" ${rep.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div>
            <label>Official Admin Notice / Note</label>
            <textarea name="admin_note" rows="3" placeholder="Enter your resolution or message to send into the job chat...">${esc(rep.admin_note || '')}</textarea>
          </div>
          ${
            rep.job_id
              ? `<label style="display:flex;align-items:center;gap:8px;font-weight:500;cursor:pointer">
                  <input type="checkbox" name="send_notice" value="1" style="width:auto;min-height:0" checked />
                  <span>Also post this note as an Official [Admin Notice] in the job chat</span>
                </label>`
              : ''
          }
          <div class="modal-footer">
            <button type="button" class="btn btn-outline" id="cancel-report-modal">Cancel</button>
            <button type="submit" class="btn btn-primary">Save &amp; Notify</button>
          </div>
        </form>
      </div>
    `;
  }

  if (state.lightboxUrl) {
    html += `
      <div class="lightbox" id="lightbox-overlay">
        <img src="${esc(safeMediaUrl(state.lightboxUrl))}" alt="Preview" onclick="event.stopPropagation()" />
        <button class="btn btn-outline" id="close-lightbox">Close Preview</button>
      </div>
    `;
  }

  return html;
}

function renderDashboard() {
  const pendingCount = state.overview?.pending_workers ?? 0;
  const chatsCount = state.chats.length || state.overview?.total_chats || 0;
  const disputedCount = state.overview?.disputed_bookings ?? 0;
  const openReportsCount =
    state.reports.filter((r) => r.status === 'open' || r.status === 'investigating').length ||
    state.overview?.open_reports ||
    0;

  const pageMeta = {
    overview: { title: 'Overview', sub: 'Marketplace health & verification queue' },
    chats: { title: 'Live Chats', sub: 'Conversations, participant Gmails, and admin notices' },
    reports: { title: 'Issue Reports', sub: 'Escalated booking issues sent directly to admins' },
    incharge: { title: "Who's In Charge", sub: 'Admins & specialists assigned to active jobs' },
    workers: { title: 'Workers & KYC', sub: 'Verify NIC documents and approve specialists' },
    'worker-detail': { title: 'Worker Dossier', sub: 'KYC documents, cities, portfolio, and assigned jobs' },
    bookings: { title: 'Bookings', sub: 'Monitor jobs, quotes, and statuses' },
    users: { title: 'Users & Gmails', sub: 'Registered customers, workers, and admins' },
    payments: { title: 'Payments', sub: 'Escrow deposits & balances' },
    categories: { title: 'Categories & Rates', sub: 'Configure trades and base pricing' },
    reviews: { title: 'Reviews', sub: 'Moderate customer ratings and comments' },
  };

  let bodyHtml = '';
  if (state.page === 'worker-detail') bodyHtml = renderWorkerDetailPage();
  else if (state.page === 'overview') bodyHtml = renderOverview();
  else if (state.page === 'chats') bodyHtml = renderChatsPage();
  else if (state.page === 'reports') bodyHtml = renderReportsPage();
  else if (state.page === 'incharge') bodyHtml = renderInChargePage();
  else if (state.page === 'workers') bodyHtml = renderWorkersPage();
  else if (state.page === 'bookings') bodyHtml = renderBookingsPage();
  else if (state.page === 'users') bodyHtml = renderUsersPage();
  else if (state.page === 'payments') bodyHtml = renderPaymentsPage();
  else if (state.page === 'categories') bodyHtml = renderCategoriesPage();
  else bodyHtml = renderReviewsPage();

  const meta = pageMeta[state.page] || pageMeta.overview;

  return `
    <div class="layout">
      <aside class="sidebar">
        <div>
          <div class="brand-mark sidebar-brand">
            <div class="brand-badge"><img src="/icon.png" alt="බාස්" /></div>
            <div>
              <div class="brand-name">බාස් Admin</div>
              <div class="brand-sub"><span class="live-dot"></span> Operations Console</div>
            </div>
          </div>

          <div class="nav-section-label">Workspace</div>
          <nav class="nav-list">
            <button class="nav-item ${state.page === 'overview' ? 'active' : ''}" data-nav="overview">
              <span class="nav-item-left">${ICONS.grid}<span>Overview</span></span>
            </button>
            <button class="nav-item ${state.page === 'chats' ? 'active' : ''}" data-nav="chats">
              <span class="nav-item-left">${ICONS.chat}<span>Live Chats</span></span>
              ${chatsCount > 0 ? `<span class="nav-count">${chatsCount}</span>` : ''}
            </button>
            <button class="nav-item ${state.page === 'reports' ? 'active' : ''}" data-nav="reports">
              <span class="nav-item-left">${ICONS.flag}<span>Issue Reports</span></span>
              ${openReportsCount > 0 ? `<span class="nav-count danger">${openReportsCount}</span>` : ''}
            </button>
            <button class="nav-item ${state.page === 'incharge' ? 'active' : ''}" data-nav="incharge">
              <span class="nav-item-left">${ICONS.shield}<span>Who's In Charge</span></span>
            </button>
          </nav>

          <div class="nav-section-label">Directory &amp; Jobs</div>
          <nav class="nav-list">
            <button class="nav-item ${state.page === 'workers' || state.page === 'worker-detail' ? 'active' : ''}" data-nav="workers">
              <span class="nav-item-left">${ICONS.wrench}<span>Workers &amp; KYC</span></span>
              ${pendingCount > 0 ? `<span class="nav-count warn">${pendingCount}</span>` : ''}
            </button>
            <button class="nav-item ${state.page === 'bookings' ? 'active' : ''}" data-nav="bookings">
              <span class="nav-item-left">${ICONS.calendar}<span>Bookings</span></span>
              ${disputedCount > 0 ? `<span class="nav-count danger">${disputedCount}</span>` : ''}
            </button>
            <button class="nav-item ${state.page === 'users' ? 'active' : ''}" data-nav="users">
              <span class="nav-item-left">${ICONS.users}<span>Users &amp; Gmails</span></span>
            </button>
          </nav>

          <div class="nav-section-label">Catalog &amp; Trust</div>
          <nav class="nav-list">
            <button class="nav-item ${state.page === 'payments' ? 'active' : ''}" data-nav="payments">
              <span class="nav-item-left">${ICONS.card}<span>Payments</span></span>
            </button>
            <button class="nav-item ${state.page === 'categories' ? 'active' : ''}" data-nav="categories">
              <span class="nav-item-left">${ICONS.layers}<span>Categories</span></span>
            </button>
            <button class="nav-item ${state.page === 'reviews' ? 'active' : ''}" data-nav="reviews">
              <span class="nav-item-left">${ICONS.star}<span>Reviews</span></span>
            </button>
          </nav>
        </div>

        <div class="sidebar-footer">
          <div class="operator-box">
            <div class="operator-top">
              <span>${esc(state.username)}</span>
              <span class="pill pill-approved" style="font-size:10px;padding:1px 6px">Admin</span>
            </div>
            <div class="operator-meta">
              <span id="live-slst-clock" class="mono">${esc(formatColomboClock())} SLST</span>
              <button type="button" id="toggle-autosync" style="background:none;border:none;color:${state.autoSync ? 'var(--success)' : 'var(--text-muted)'};font-size:11px;font-weight:600;cursor:pointer">
                ${state.autoSync ? 'Auto 30s' : 'Manual'}
              </button>
            </div>
          </div>
          <button class="btn btn-outline btn-full btn-sm" id="btn-logout">${ICONS.logout} Sign Out</button>
        </div>
      </aside>

      <div class="main">
        <header class="topbar">
          <div class="topbar-title-group">
            <div class="topbar-title">${esc(meta.title)}</div>
            <div class="topbar-sub">${esc(meta.sub)}</div>
          </div>
          <div class="topbar-actions">
            <button type="button" class="cmd-trigger" id="open-cmd-btn">
              ${ICONS.search}
              <span>Search...</span>
              <span class="kbd">Ctrl K</span>
            </button>
            <button type="button" class="btn btn-outline btn-sm" id="toggle-theme-btn">
              ${state.theme === 'dark' ? ICONS.sun : ICONS.moon}
            </button>
            <button class="btn btn-primary btn-sm ${state.loading ? 'spin-icon' : ''}" id="btn-refresh" ${state.loading ? 'disabled' : ''}>
              ${ICONS.refresh}
              <span>${state.loading ? 'Syncing...' : 'Refresh'}</span>
            </button>
          </div>
        </header>
        <main class="content">
          ${state.loadError ? `<div class="banner banner-error"><span>${esc(state.loadError)}</span><button class="btn btn-outline btn-xs" id="dismiss-err">Dismiss</button></div>` : ''}
          ${bodyHtml}
        </main>
      </div>
    </div>
    ${
      state.toast
        ? `<div class="toast-floating ${state.toast.type === 'error' ? 'error' : 'success'}">
            <span>${esc(state.toast.msg)}</span>
            <button type="button" class="search-clear-x" id="dismiss-toast" style="position:static" aria-label="Dismiss">&times;</button>
          </div>`
        : ''
    }
    ${renderBookingModal()}
    ${renderCommandPalette()}
    ${renderModals()}
  `;
}

function bindSearchControls(inputId, _btnId, clearId, field) {
  const input = document.getElementById(inputId);
  const clear = document.getElementById(clearId);
  if (input) {
    input.addEventListener('input', () => {
      state[field] = input.value;
      render(inputId);
    });
  }
  clear?.addEventListener('click', () => {
    state[field] = '';
    render(inputId);
  });
}

function render(preserveFocusId = null) {
  const activeId = preserveFocusId || document.activeElement?.id || null;
  const selStart = document.activeElement?.selectionStart ?? null;
  const selEnd = document.activeElement?.selectionEnd ?? null;

  if (state.booting) {
    appEl.innerHTML = `<div class="loading-screen"><div class="spinner"></div><div>Loading බාස් Admin...</div></div>`;
    return;
  }

  appEl.innerHTML = state.authenticated ? renderDashboard() : renderLogin();

  const focusableIds = [
    'chat-search-input',
    'cmd-input',
    'chat-notice-input',
    'worker-search',
    'booking-search',
    'user-search',
    'cat-search',
    'review-search',
    'payment-search',
    'report-search',
  ];
  if (activeId && focusableIds.includes(activeId)) {
    const el = document.getElementById(activeId);
    if (el) {
      el.focus();
      if (typeof selStart === 'number' && typeof el.setSelectionRange === 'function') {
        try { el.setSelectionRange(selStart, selEnd); } catch { /* ignore */ }
      }
    }
  }

  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    const pwInput = document.getElementById('password');
    const pwToggle = document.getElementById('toggle-login-pw');
    pwToggle?.addEventListener('click', () => {
      if (!pwInput) return;
      const show = pwInput.type === 'password';
      pwInput.type = show ? 'text' : 'password';
      pwToggle.textContent = show ? 'Hide' : 'Show';
    });
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('login-error');
      const formData = new FormData(loginForm);
      try {
        await api('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            username: formData.get('username'),
            password: formData.get('password'),
          }),
        });
        state.authenticated = true;
        state.username = String(formData.get('username') || 'admin');
        await loadAllData();
        setupAutoSync();
      } catch (err) {
        if (errBox) errBox.innerHTML = `<div class="banner banner-error">${esc(err.message)}</div>`;
      }
    });
    return;
  }

  document.getElementById('dismiss-err')?.addEventListener('click', () => {
    state.loadError = null;
    render();
  });
  document.getElementById('dismiss-toast')?.addEventListener('click', () => {
    state.toast = null;
    render();
  });

  document.querySelectorAll('[data-copy-text]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      void copyText(el.getAttribute('data-copy-text'), 'Copied');
    });
  });

  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.page = btn.getAttribute('data-nav');
      if (state.page === 'chats' && state.selectedChatId && !state.activeThread) {
        void loadChatThread(state.selectedChatId);
        return;
      }
      render();
    });
  });

  document.querySelectorAll('[data-kpi-nav]').forEach((card) => {
    card.addEventListener('click', () => {
      const target = card.getAttribute('data-kpi-nav');
      const filter = card.getAttribute('data-kpi-filter');
      state.page = target;
      if (target === 'workers' && filter) {
        state.workerFilter = filter;
        void refreshWorkers();
        return;
      }
      if (target === 'bookings' && filter) state.bookingFilter = filter;
      if (target === 'users' && filter) state.userFilter = filter;
      if (target === 'chats' && state.selectedChatId) {
        void loadChatThread(state.selectedChatId);
        return;
      }
      render();
    });
  });

  document.querySelectorAll('[data-jump-chat]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const jobId = el.getAttribute('data-jump-chat');
      state.selectedBooking = null;
      state.page = 'chats';
      void loadChatThread(jobId);
    });
  });

  document.querySelectorAll('[data-jump-worker]').forEach((el) => {
    el.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = el.getAttribute('data-jump-worker');
      let found = state.workers.find((w) => w.id === id);
      if (!found) {
        state.workerFilter = 'all';
        await refreshWorkers();
        found = state.workers.find((w) => w.id === id);
      }
      if (found) {
        state.previousPage = state.page;
        state.selectedWorker = found;
        state.page = 'worker-detail';
        state.feedbackDraft = found.admin_review_note || '';
        render();
      } else {
        showToast('Worker record not found', 'error');
      }
    });
  });

  document.getElementById('go-all-workers')?.addEventListener('click', () => {
    state.page = 'workers';
    render();
  });

  document.getElementById('btn-refresh')?.addEventListener('click', () => void loadAllData());

  document.getElementById('toggle-theme-btn')?.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('baas_admin_theme', state.theme);
    applyTheme();
    render();
  });

  document.getElementById('toggle-autosync')?.addEventListener('click', () => {
    state.autoSync = !state.autoSync;
    localStorage.setItem('baas_admin_autosync', state.autoSync ? '1' : '0');
    setupAutoSync();
    showToast(state.autoSync ? 'Auto-sync enabled (30s).' : 'Auto-sync set to manual.');
  });

  document.getElementById('open-cmd-btn')?.addEventListener('click', () => {
    state.cmdOpen = true;
    state.cmdQuery = '';
    render('cmd-input');
  });
  document.getElementById('cmd-backdrop')?.addEventListener('click', () => {
    state.cmdOpen = false;
    render();
  });
  document.getElementById('cmd-input')?.addEventListener('input', (e) => {
    state.cmdQuery = e.target.value;
    render('cmd-input');
  });
  document.querySelectorAll('[data-cmd-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.getAttribute('data-cmd-action') || '';
      state.cmdOpen = false;
      const [kind, val] = action.split(':');
      if (kind === 'nav') {
        state.page = val;
        if (val === 'chats' && state.selectedChatId) {
          void loadChatThread(state.selectedChatId);
          return;
        }
      } else if (kind === 'chat') {
        state.page = 'chats';
        void loadChatThread(val);
        return;
      } else if (kind === 'worker') {
        state.selectedWorker = state.workers.find((w) => w.id === val) || null;
        if (state.selectedWorker) {
          state.previousPage = state.page;
          state.page = 'worker-detail';
        }
      } else if (kind === 'copy') {
        void copyText(val, 'Copied');
      }
      render();
    });
  });

  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' });
    state.authenticated = false;
    state.selectedWorker = null;
    state.selectedBooking = null;
    if (syncTimer) clearInterval(syncTimer);
    render();
  });

  bindSearchControls('worker-search', 'worker-search-btn', 'worker-clear-btn', 'workerSearch');
  bindSearchControls('booking-search', 'booking-search-btn', 'booking-clear-btn', 'bookingSearch');
  bindSearchControls('user-search', 'user-search-btn', 'user-clear-btn', 'userSearch');
  bindSearchControls('cat-search', 'cat-search-btn', 'cat-clear-btn', 'categorySearch');
  bindSearchControls('review-search', 'review-search-btn', 'review-clear-btn', 'reviewSearch');
  bindSearchControls('payment-search', 'payment-search-btn', 'payment-clear-btn', 'paymentSearch');
  bindSearchControls('report-search', 'report-search-btn', 'report-clear-btn', 'reportSearch');

  document.querySelectorAll('[data-report-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.reportFilter = btn.getAttribute('data-report-filter');
      render();
    });
  });

  document.getElementById('export-reports-csv')?.addEventListener('click', () => {
    exportCsv('baas-issue-reports.csv', state.reports, [
      { label: 'Job', key: 'job_title' },
      { label: 'Reason', key: 'reason' },
      { label: 'Details', key: 'details' },
      { label: 'Reporter', key: 'reporter_name' },
      { label: 'Reporter Gmail', key: 'reporter_email' },
      { label: 'Role', key: 'reporter_role' },
      { label: 'Status', key: 'status' },
      { label: 'Reported At', key: 'created_at' },
    ]);
  });

  document.querySelectorAll('[data-respond-report]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-respond-report');
      state.respondingReport = state.reports.find((r) => r.id === id) || null;
      render();
    });
  });
  document.getElementById('report-modal-backdrop')?.addEventListener('click', () => {
    state.respondingReport = null;
    render();
  });
  document.getElementById('cancel-report-modal')?.addEventListener('click', () => {
    state.respondingReport = null;
    render();
  });
  document.getElementById('respond-report-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const rep = state.respondingReport;
    if (!rep) return;
    try {
      await api(`/api/reports/${encodeURIComponent(rep.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: fd.get('status'),
          admin_note: fd.get('admin_note'),
          job_id: rep.job_id,
          send_notice: fd.get('send_notice') === '1',
        }),
      });
      state.respondingReport = null;
      showToast('Issue report updated & notice sent.');
      await loadAllData(true);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('chat-search-input')?.addEventListener('input', (e) => {
    state.chatSearch = e.target.value;
    render('chat-search-input');
  });

  document.querySelectorAll('[data-chat-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.chatFilter = btn.getAttribute('data-chat-filter');
      render();
    });
  });

  document.querySelectorAll('[data-select-chat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      void loadChatThread(btn.getAttribute('data-select-chat'));
    });
  });

  document.getElementById('refresh-active-chat')?.addEventListener('click', () => {
    if (state.selectedChatId) void loadChatThread(state.selectedChatId);
  });

  const chatNoticeInput = document.getElementById('chat-notice-input');
  chatNoticeInput?.addEventListener('input', () => {
    state.chatNoticeDraft = chatNoticeInput.value;
  });

  document.querySelectorAll('[data-chat-preset]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const idx = Number(chip.getAttribute('data-chat-preset'));
      const preset = ADMIN_NOTICE_PRESETS[idx];
      if (!preset) return;
      state.chatNoticeDraft = preset.text;
      if (chatNoticeInput) {
        chatNoticeInput.value = preset.text;
        chatNoticeInput.focus();
      }
    });
  });

  document.getElementById('admin-chat-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = (chatNoticeInput ? chatNoticeInput.value : state.chatNoticeDraft).trim();
    if (!text || !state.selectedChatId) return;
    try {
      await api(`/api/chats/${encodeURIComponent(state.selectedChatId)}/message`, {
        method: 'POST',
        body: JSON.stringify({ body: text }),
      });
      state.chatNoticeDraft = '';
      showToast('Admin Notice sent to chat.');
      await loadChatThread(state.selectedChatId, true);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('save-chat-job-status')?.addEventListener('click', async () => {
    const sel = document.getElementById('chat-job-status-select');
    if (!sel || !state.selectedChatId) return;
    try {
      await api(`/api/bookings/${encodeURIComponent(state.selectedChatId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: sel.value }),
      });
      showToast('Booking status updated.');
      await Promise.all([loadChatThread(state.selectedChatId, true), loadAllData(true)]);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('export-workers-csv')?.addEventListener('click', () => {
    exportCsv('baas-workers.csv', state.workers, [
      { label: 'Name', key: 'full_name' },
      { label: 'Gmail', key: 'email' },
      { label: 'Phone', key: 'phone' },
      { label: 'Category', get: (r) => r.primary_category?.name || '' },
      { label: 'City', key: 'location_area' },
      { label: 'Rate LKR', key: 'hourly_rate_lkr' },
      { label: 'NIC', key: 'nic_number' },
      { label: 'Status', key: 'verification' },
    ]);
  });
  document.getElementById('export-bookings-csv')?.addEventListener('click', () => {
    exportCsv('baas-bookings.csv', state.bookings, [
      { label: 'Title', key: 'title' },
      { label: 'Status', key: 'status' },
      { label: 'Customer', key: 'customer_name' },
      { label: 'Customer Gmail', key: 'customer_email' },
      { label: 'In Charge', key: 'worker_name' },
      { label: 'In Charge Gmail', key: 'worker_email' },
      { label: 'Area', key: 'area' },
      { label: 'Rate/Quote', get: (r) => r.latest_quote_lkr || r.hourly_rate_lkr },
    ]);
  });
  document.getElementById('export-users-csv')?.addEventListener('click', () => {
    exportCsv('baas-users.csv', state.users, [
      { label: 'Name', key: 'full_name' },
      { label: 'Gmail', key: 'email' },
      { label: 'Phone', key: 'phone' },
      { label: 'Role', key: 'role' },
      { label: 'Onboarded', key: 'onboarding_completed' },
      { label: 'Joined', key: 'created_at' },
    ]);
  });
  document.getElementById('export-chats-csv')?.addEventListener('click', () => {
    exportCsv('baas-chats.csv', state.chats, [
      { label: 'Job Title', key: 'title' },
      { label: 'Status', key: 'status' },
      { label: 'Customer', key: 'customer_name' },
      { label: 'Customer Gmail', key: 'customer_email' },
      { label: 'In Charge', key: 'worker_name' },
      { label: 'In Charge Gmail', key: 'worker_email' },
      { label: 'Messages', key: 'message_count' },
      { label: 'Last Message', key: 'last_message_body' },
    ]);
  });

  document.querySelectorAll('[data-worker-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.workerFilter = btn.getAttribute('data-worker-filter');
      void refreshWorkers();
    });
  });

  document.querySelectorAll('[data-booking-filter]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      state.bookingFilter = btn.getAttribute('data-booking-filter');
      try {
        state.bookings = await api(`/api/bookings?status=${encodeURIComponent(state.bookingFilter)}`);
        render();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  document.querySelectorAll('[data-user-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.userFilter = btn.getAttribute('data-user-filter');
      render();
    });
  });

  document.querySelectorAll('[data-worker-id], [data-open-worker]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = el.getAttribute('data-worker-id') || el.getAttribute('data-open-worker');
      state.selectedWorker = state.workers.find((w) => w.id === id) || null;
      if (state.selectedWorker) {
        state.previousPage = state.page === 'worker-detail' ? state.previousPage : state.page;
        state.page = 'worker-detail';
        state.feedbackDraft = state.selectedWorker.admin_review_note || '';
      }
      render();
    });
  });

  document.getElementById('back-from-worker')?.addEventListener('click', () => {
    state.selectedWorker = null;
    state.feedbackDraft = '';
    state.page = state.previousPage || 'workers';
    render();
  });

  document.getElementById('btn-prev-worker')?.addEventListener('click', () => {
    const idx = state.workers.findIndex((item) => item.id === state.selectedWorker?.id);
    if (idx > 0) {
      state.selectedWorker = state.workers[idx - 1];
      state.feedbackDraft = state.selectedWorker.admin_review_note || '';
      render();
    }
  });
  document.getElementById('btn-next-worker')?.addEventListener('click', () => {
    const idx = state.workers.findIndex((item) => item.id === state.selectedWorker?.id);
    if (idx >= 0 && idx < state.workers.length - 1) {
      state.selectedWorker = state.workers[idx + 1];
      state.feedbackDraft = state.selectedWorker.admin_review_note || '';
      render();
    }
  });

  document.getElementById('btn-edit-worker')?.addEventListener('click', () => {
    state.editingWorker = state.selectedWorker;
    render();
  });
  document.getElementById('worker-edit-backdrop')?.addEventListener('click', () => {
    state.editingWorker = null;
    render();
  });
  document.getElementById('cancel-worker-edit')?.addEventListener('click', () => {
    state.editingWorker = null;
    render();
  });
  document.getElementById('edit-worker-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api(`/api/workers/${encodeURIComponent(state.editingWorker.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          full_name: fd.get('full_name'),
          hourly_rate_lkr: Number(fd.get('hourly_rate_lkr')),
          location_area: fd.get('location_area'),
          years_experience: fd.get('years_experience'),
          is_available: fd.get('is_available') === 'true',
          bio: fd.get('bio'),
        }),
      });
      state.editingWorker = null;
      showToast('Worker profile updated.');
      await refreshWorkers();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  const feedbackInput = document.getElementById('worker-feedback-input');
  if (feedbackInput) {
    feedbackInput.addEventListener('input', () => {
      state.feedbackDraft = feedbackInput.value;
    });
  }

  document.querySelectorAll('[data-preset-idx]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const idx = Number(chip.getAttribute('data-preset-idx'));
      const text = FEEDBACK_PRESETS[idx] || '';
      state.feedbackDraft = text;
      if (feedbackInput) {
        feedbackInput.value = text;
        feedbackInput.focus();
      }
    });
  });

  document.getElementById('worker-feedback-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const note = (feedbackInput ? feedbackInput.value : state.feedbackDraft).trim();
    if (!note) {
      showToast('Please enter a message for the worker first.', 'error');
      return;
    }
    try {
      await api(`/api/workers/${encodeURIComponent(state.selectedWorker.id)}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ review_note: note }),
      });
      state.feedbackDraft = note;
      showToast('Message sent to worker. Application remains pending.');
      await refreshWorkers();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.querySelectorAll('[data-booking-id], [data-open-booking]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = el.getAttribute('data-booking-id') || el.getAttribute('data-open-booking');
      state.selectedBooking = state.bookings.find((b) => b.id === id) || null;
      render();
    });
  });

  document.getElementById('btn-approve')?.addEventListener('click', async (e) => {
    const id = e.currentTarget.getAttribute('data-id');
    try {
      await api(`/api/workers/${encodeURIComponent(id)}/review`, {
        method: 'POST',
        body: JSON.stringify({ approve: true }),
      });
      state.selectedWorker = null;
      state.feedbackDraft = '';
      state.page = state.previousPage || 'workers';
      showToast('Worker approved and live in directory.');
      await refreshWorkers();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('btn-decline')?.addEventListener('click', async (e) => {
    const id = e.currentTarget.getAttribute('data-id');
    const note = (feedbackInput ? feedbackInput.value : state.feedbackDraft).trim();
    if (!window.confirm(note ? `Decline this worker application with note:\n"${note}"` : 'Decline this worker application?')) return;
    try {
      await api(`/api/workers/${encodeURIComponent(id)}/review`, {
        method: 'POST',
        body: JSON.stringify({ approve: false, review_note: note || null }),
      });
      state.selectedWorker = null;
      state.feedbackDraft = '';
      state.page = state.previousPage || 'workers';
      showToast('Worker application declined.');
      await refreshWorkers();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('btn-toggle-avail')?.addEventListener('click', async (e) => {
    const id = e.currentTarget.getAttribute('data-id');
    const available = e.currentTarget.getAttribute('data-next') === 'true';
    try {
      await api(`/api/workers/${encodeURIComponent(id)}/availability`, {
        method: 'POST',
        body: JSON.stringify({ available }),
      });
      showToast(available ? 'Worker listing resumed.' : 'Worker listing paused.');
      await refreshWorkers();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('btn-delete-worker')?.addEventListener('click', async (e) => {
    const id = e.currentTarget.getAttribute('data-id');
    if (!window.confirm('Permanently delete this worker record?')) return;
    try {
      await api(`/api/workers/${encodeURIComponent(id)}`, { method: 'DELETE' });
      state.selectedWorker = null;
      state.feedbackDraft = '';
      state.page = state.previousPage || 'workers';
      showToast('Worker deleted.');
      await refreshWorkers();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('booking-backdrop')?.addEventListener('click', () => {
    state.selectedBooking = null;
    render();
  });
  document.getElementById('close-booking-drawer')?.addEventListener('click', () => {
    state.selectedBooking = null;
    render();
  });
  document.getElementById('booking-status-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api(`/api/bookings/${encodeURIComponent(state.selectedBooking.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: fd.get('status') }),
      });
      state.selectedBooking = null;
      showToast('Booking status updated.');
      await loadAllData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
  document.getElementById('btn-delete-booking')?.addEventListener('click', async (e) => {
    const id = e.currentTarget.getAttribute('data-id');
    if (!window.confirm('Delete this booking permanently?')) return;
    try {
      await api(`/api/bookings/${encodeURIComponent(id)}`, { method: 'DELETE' });
      state.selectedBooking = null;
      showToast('Booking deleted.');
      await loadAllData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.querySelectorAll('[data-edit-user]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-user');
      state.editingUser = state.users.find((u) => u.id === id) || null;
      render();
    });
  });
  document.getElementById('user-modal-backdrop')?.addEventListener('click', () => {
    state.editingUser = null;
    render();
  });
  document.getElementById('cancel-user-modal')?.addEventListener('click', () => {
    state.editingUser = null;
    render();
  });
  document.getElementById('edit-user-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api(`/api/users/${encodeURIComponent(state.editingUser.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          role: fd.get('role'),
          onboarding_completed: fd.get('onboarding_completed') === 'true',
        }),
      });
      state.editingUser = null;
      showToast('User updated.');
      await loadAllData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
  document.querySelectorAll('[data-delete-user]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-delete-user');
      if (!window.confirm('Delete this user profile permanently?')) return;
      try {
        await api(`/api/users/${encodeURIComponent(id)}`, { method: 'DELETE' });
        showToast('User profile deleted.');
        await loadAllData();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  document.getElementById('btn-new-cat')?.addEventListener('click', () => {
    state.editingCategory = {};
    render();
  });
  document.querySelectorAll('[data-edit-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-cat');
      state.editingCategory = state.categories.find((c) => c.id === id) || null;
      render();
    });
  });
  document.getElementById('cat-modal-backdrop')?.addEventListener('click', () => {
    state.editingCategory = null;
    render();
  });
  document.getElementById('cancel-cat-modal')?.addEventListener('click', () => {
    state.editingCategory = null;
    render();
  });
  document.getElementById('edit-cat-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/categories', {
        method: 'POST',
        body: JSON.stringify({
          id: state.editingCategory.id || null,
          name: fd.get('name'),
          slug: fd.get('slug'),
          description: fd.get('description'),
          base_hourly_rate_lkr: Number(fd.get('base_hourly_rate_lkr')),
          sort_order: Number(fd.get('sort_order')),
          supports_half_hour: fd.get('supports_half_hour') === 'true',
          is_active: fd.get('is_active') === 'true',
        }),
      });
      state.editingCategory = null;
      showToast('Category saved.');
      await loadAllData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
  document.querySelectorAll('[data-delete-cat]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-delete-cat');
      if (!window.confirm('Delete this service category?')) return;
      try {
        await api(`/api/categories/${encodeURIComponent(id)}`, { method: 'DELETE' });
        showToast('Category deleted.');
        await loadAllData();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  document.querySelectorAll('[data-delete-review]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-delete-review');
      if (!window.confirm('Delete this review?')) return;
      try {
        await api(`/api/reviews/${encodeURIComponent(id)}`, { method: 'DELETE' });
        showToast('Review deleted.');
        await loadAllData();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  document.querySelectorAll('[data-lightbox]').forEach((img) => {
    img.addEventListener('click', () => {
      state.lightboxUrl = img.getAttribute('data-lightbox');
      render();
    });
  });
  document.getElementById('lightbox-overlay')?.addEventListener('click', () => {
    state.lightboxUrl = null;
    render();
  });
  document.getElementById('close-lightbox')?.addEventListener('click', () => {
    state.lightboxUrl = null;
    render();
  });
}

document.addEventListener('keydown', (e) => {
  if (!state.authenticated) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    state.cmdOpen = !state.cmdOpen;
    state.cmdQuery = '';
    render(state.cmdOpen ? 'cmd-input' : null);
  } else if (e.key === 'Escape') {
    if (state.respondingReport) {
    const rep = state.respondingReport;
    html += `
      <div class="modal-backdrop" id="report-modal-backdrop">
        <form id="respond-report-form" class="modal-card edit-grid" onclick="event.stopPropagation()">
          <div class="modal-header" style="margin-bottom:4px">
            <div>
              <div class="heading" style="font-size:17px">Respond to Issue Report</div>
              <div style="font-size:12.5px;color:var(--text-secondary)">${esc(rep.job_title || 'Booking')} · From ${esc(rep.reporter_name || 'User')} (${esc(rep.reporter_email || 'No Gmail')})</div>
            </div>
          </div>
          <div style="padding:10px 12px;border-radius:10px;background:var(--danger-bg);border:1px solid var(--danger-border);font-size:13px">
            <strong style="color:var(--danger)">${esc(rep.reason || 'Issue reported')}:</strong> ${esc(rep.details)}
          </div>
          <div>
            <label>Report Status</label>
            <select name="status">
              ${['open', 'investigating', 'resolved', 'dismissed'].map((s) => `<option value="${s}" ${rep.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div>
            <label>Official Admin Notice / Note</label>
            <textarea name="admin_note" rows="3" placeholder="Enter your resolution or message to send into the job chat...">${esc(rep.admin_note || '')}</textarea>
          </div>
          ${
            rep.job_id
              ? `<label style="display:flex;align-items:center;gap:8px;font-weight:500;cursor:pointer">
                  <input type="checkbox" name="send_notice" value="1" style="width:auto;min-height:0" checked />
                  <span>Also post this note as an Official [Admin Notice] in the job chat</span>
                </label>`
              : ''
          }
          <div class="modal-footer">
            <button type="button" class="btn btn-outline" id="cancel-report-modal">Cancel</button>
            <button type="submit" class="btn btn-primary">Save &amp; Notify</button>
          </div>
        </form>
      </div>
    `;
  }

  if (state.lightboxUrl) { state.lightboxUrl = null; render(); }
    else if (state.cmdOpen) { state.cmdOpen = false; render(); }
    else if (state.selectedBooking) { state.selectedBooking = null; render(); }
    else if (state.editingWorker) { state.editingWorker = null; render(); }
    else if (state.editingUser) { state.editingUser = null; render(); }
    else if (state.editingCategory) { state.editingCategory = null; render(); }
    else if (state.respondingReport) { state.respondingReport = null; render(); }
  }
});

void bootstrap();
