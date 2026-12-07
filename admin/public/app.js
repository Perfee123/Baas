const state = {
  authenticated: false,
  username: '',
  supabaseConfigured: true,
  passwordConfigured: true,
  page: 'overview',
  overview: null,
  workers: [],
  workerFilter: 'pending',
  workerSearch: '',
  selectedWorker: null,
  previousPage: 'workers',
  editingWorker: false,
  bookings: [],
  bookingFilter: 'all',
  bookingSearch: '',
  selectedBooking: null,
  users: [],
  userFilter: 'all',
  userSearch: '',
  editingUser: null,
  categories: [],
  categorySearch: '',
  editingCategory: null, // null | {} (new) | category object
  reviews: [],
  reviewSearch: '',
  lightboxUrl: null,
  toast: null,
  loading: false,
};

const appEl = document.getElementById('app');

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatLkr(amount) {
  return `LKR ${Math.round(Number(amount) || 0).toLocaleString('en-LK')}`;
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
  try {
    const me = await api('/api/auth/me');
    state.authenticated = Boolean(me.authenticated);
    state.username = me.username || '';
    state.supabaseConfigured = Boolean(me.supabaseConfigured);
    state.passwordConfigured = Boolean(me.passwordConfigured);
    if (state.authenticated) {
      await loadAllData();
    }
  } catch {
    // ignore
  }
  render();
}

async function loadAllData() {
  state.loading = true;
  render();
  try {
    const [overview, workers, bookings, users, categories, reviews] = await Promise.all([
      api('/api/overview'),
      api(`/api/workers?status=${encodeURIComponent(state.workerFilter)}`),
      api(`/api/bookings?status=${encodeURIComponent(state.bookingFilter)}`),
      api('/api/users'),
      api('/api/categories'),
      api('/api/reviews').catch(() => []),
    ]);
    state.overview = overview;
    state.workers = Array.isArray(workers) ? workers : [];
    state.bookings = Array.isArray(bookings) ? bookings : [];
    state.users = Array.isArray(users) ? users : [];
    state.categories = Array.isArray(categories) ? categories : [];
    state.reviews = Array.isArray(reviews) ? reviews : [];
  } catch (err) {
    showToast(err.message || 'Failed to load data', 'error');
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

function renderStatusPill(status) {
  const map = {
    pending: 'pill-pending',
    approved: 'pill-approved',
    rejected: 'pill-rejected',
    completed: 'pill-approved',
    cancelled: 'pill-rejected',
    in_progress: 'pill-info',
    confirmed: 'pill-info',
    discussing: 'pill-pending',
  };
  return `<span class="pill ${map[status] || 'pill-muted'}">${esc(String(status || '').replace(/_/g, ' '))}</span>`;
}

function renderSearchBox(inputId, btnId, clearId, placeholder, value) {
  return `
    <div class="search-group">
      <input id="${inputId}" class="search-input" placeholder="${esc(placeholder)}" value="${esc(value)}" />
      <button class="btn btn-primary btn-sm" id="${btnId}" type="button">Search</button>
      ${value ? `<button class="btn btn-outline btn-sm" id="${clearId}" type="button">Clear</button>` : ''}
    </div>
  `;
}

function renderLogin() {
  return `
    <div class="login-shell">
      <form id="login-form" class="login-card">
        <div class="brand-mark">
          <div class="brand-badge"><img src="/icon.png" alt="බාස්" /></div>
          <div>
            <div class="brand-name">බාස් Admin</div>
            <div class="brand-sub">Operations & Worker Verification</div>
          </div>
        </div>
        ${
          !state.passwordConfigured || !state.supabaseConfigured
            ? `<div class="banner banner-warn">
                ${!state.supabaseConfigured ? 'Set <code>SUPABASE_URL</code> & <code>SUPABASE_SERVICE_ROLE_KEY</code> in <code>admin/.env</code>.<br/>' : ''}
                ${!state.passwordConfigured ? 'Set <code>ADMIN_PASSWORD</code> in <code>admin/.env</code> before signing in.' : ''}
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
          <input id="password" name="password" type="password" autocomplete="current-password" required />
        </div>
        <button type="submit" class="btn btn-primary btn-full">Sign In to Admin Panel</button>
      </form>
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
      const places =
        Array.isArray(w.work_places) && w.work_places.length
          ? w.work_places.join(', ')
          : w.location_area || '—';
      const avatarHtml = w.avatar_url
        ? `<img src="${esc(w.avatar_url)}" alt="" />`
        : esc(initials(w.full_name));

      return `
        <tr class="clickable" data-worker-id="${esc(w.id)}">
          <td>
            <div class="worker-cell">
              <div class="avatar">${avatarHtml}</div>
              <div>
                <div style="font-weight:600">${esc(w.full_name)}</div>
                <div style="font-size:12px;color:var(--text-secondary)">${esc(w.phone || w.email || '—')}</div>
              </div>
            </div>
          </td>
          <td>${esc(catName)}</td>
          <td>${esc(places)}</td>
          <td style="font-weight:600">${esc(formatLkr(w.hourly_rate_lkr))}/hr</td>
          <td>${esc(w.nic_number || '—')}</td>
          <td>${renderStatusPill(w.verification)}</td>
          <td style="text-align:right">
            <button class="btn btn-outline btn-sm" data-open-worker="${esc(w.id)}">Inspect</button>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderOverview() {
  const ov = state.overview || {};
  const pendingWorkers = state.workers.filter((w) => w.verification === 'pending').slice(0, 6);

  return `
    <div class="kpi-grid">
      <div class="kpi-card amber">
        <div class="kpi-label">Pending Verifications</div>
        <div class="kpi-value">${esc(ov.pending_workers ?? 0)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Verified Pros</div>
        <div class="kpi-value">${esc(ov.approved_workers ?? 0)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Active Bookings</div>
        <div class="kpi-value">${esc(ov.active_bookings ?? 0)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Registered Customers</div>
        <div class="kpi-value">${esc(ov.total_customers ?? 0)}</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">Pending Worker Verification Queue</div>
        <button class="btn btn-outline btn-sm" id="go-all-workers">Manage All Workers</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Worker</th>
              <th>Primary Trade</th>
              <th>Work Cities</th>
              <th>Rate</th>
              <th>NIC</th>
              <th>Status</th>
              <th></th>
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
          ${['pending', 'approved', 'rejected', 'all']
            .map(
              (f) => `
            <button class="tab-btn ${state.workerFilter === f ? 'active' : ''}" data-worker-filter="${f}">
              ${f[0].toUpperCase() + f.slice(1)}
            </button>
          `
            )
            .join('')}
        </div>
        ${renderSearchBox('worker-search', 'worker-search-btn', 'worker-clear-btn', 'Search name, NIC, city, trade...', state.workerSearch)}
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Worker</th>
              <th>Primary Trade</th>
              <th>Work Cities</th>
              <th>Rate</th>
              <th>NIC</th>
              <th>Status</th>
              <th></th>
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
    [b.title, b.customer_name, b.worker_name, b.area, b.address, b.status, b.category_name].some((v) =>
      String(v || '').toLowerCase().includes(q)
    )
  );

  return `
    <div class="card">
      <div class="card-header">
        <div class="tabs">
          ${['all', 'discussing', 'confirmed', 'in_progress', 'completed', 'cancelled']
            .map(
              (f) => `
            <button class="tab-btn ${state.bookingFilter === f ? 'active' : ''}" data-booking-filter="${f}">
              ${f.replace(/_/g, ' ')}
            </button>
          `
            )
            .join('')}
        </div>
        ${renderSearchBox('booking-search', 'booking-search-btn', 'booking-clear-btn', 'Search job, customer, worker, area...', state.bookingSearch)}
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Job</th>
              <th>Customer</th>
              <th>Worker</th>
              <th>Area / Address</th>
              <th>Rate / Quote</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${
              list.length === 0
                ? `<tr><td colspan="7"><div class="empty-state">No bookings found for this filter.</div></td></tr>`
                : list
                    .map(
                      (b) => `
                  <tr class="clickable" data-booking-id="${esc(b.id)}">
                    <td>
                      <div style="font-weight:600">${esc(b.title)}</div>
                      <div style="font-size:12px;color:var(--text-secondary)">${esc(b.category_name || b.booking_type)}</div>
                    </td>
                    <td>
                      <div>${esc(b.customer_name || '—')}</div>
                      <div style="font-size:12px;color:var(--text-secondary)">${esc(b.customer_phone || '')}</div>
                    </td>
                    <td>${esc(b.worker_name || 'Unassigned')}</td>
                    <td>
                      <div>${esc(b.area || '—')}</div>
                      <div style="font-size:12px;color:var(--text-secondary)">${esc(b.address || '')}</div>
                    </td>
                    <td style="font-weight:600">
                      ${b.latest_quote_lkr ? esc(formatLkr(b.latest_quote_lkr)) : `${esc(formatLkr(b.hourly_rate_lkr))}/hr`}
                    </td>
                    <td>${renderStatusPill(b.status)}</td>
                    <td style="text-align:right">
                      <button class="btn btn-outline btn-sm" data-open-booking="${esc(b.id)}">Manage</button>
                    </td>
                  </tr>
                `
                    )
                    .join('')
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
      [u.full_name, u.email, u.phone, u.role].some((v) => String(v || '').toLowerCase().includes(q))
    );
  });

  return `
    <div class="card">
      <div class="card-header">
        <div class="tabs">
          ${['all', 'customer', 'worker', 'admin']
            .map(
              (f) => `
            <button class="tab-btn ${state.userFilter === f ? 'active' : ''}" data-user-filter="${f}">
              ${f[0].toUpperCase() + f.slice(1)}
            </button>
          `
            )
            .join('')}
        </div>
        ${renderSearchBox('user-search', 'user-search-btn', 'user-clear-btn', 'Search name, email, phone...', state.userSearch)}
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Role</th>
              <th>Onboarding</th>
              <th>Joined</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${
              list.length === 0
                ? `<tr><td colspan="7"><div class="empty-state">No users found.</div></td></tr>`
                : list
                    .map(
                      (u) => `
                  <tr>
                    <td style="font-weight:600">${esc(u.full_name || 'Unnamed')}</td>
                    <td>${esc(u.email || '—')}</td>
                    <td>${esc(u.phone || '—')}</td>
                    <td><span class="pill pill-info">${esc(u.role)}</span></td>
                    <td>${u.onboarding_completed ? '<span class="pill pill-approved">Complete</span>' : '<span class="pill pill-muted">Pending</span>'}</td>
                    <td>${esc(formatDate(u.created_at))}</td>
                    <td style="text-align:right;white-space:nowrap">
                      <button class="btn btn-outline btn-sm" data-edit-user="${esc(u.id)}">Edit</button>
                      <button class="btn btn-danger-outline btn-sm" data-delete-user="${esc(u.id)}">Delete</button>
                    </td>
                  </tr>
                `
                    )
                    .join('')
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
        <div class="card-title">Service Categories & Base Rates (${list.length})</div>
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
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${list
              .map(
                (c) => `
              <tr>
                <td>#${esc(c.sort_order)}</td>
                <td>
                  <div style="font-weight:600">${esc(c.name)}</div>
                  <div style="font-size:12px;color:var(--text-secondary)">${esc(c.description || '')}</div>
                </td>
                <td><code>${esc(c.slug)}</code></td>
                <td style="font-weight:600">${esc(formatLkr(c.base_hourly_rate_lkr))}/hr</td>
                <td>${c.supports_half_hour ? 'Yes' : 'No'}</td>
                <td>${c.is_active ? '<span class="pill pill-approved">Active</span>' : '<span class="pill pill-muted">Inactive</span>'}</td>
                <td style="text-align:right;white-space:nowrap">
                  <button class="btn btn-outline btn-sm" data-edit-cat="${esc(c.id)}">Edit</button>
                  <button class="btn btn-danger-outline btn-sm" data-delete-cat="${esc(c.id)}">Delete</button>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderReviewsPage() {
  const q = state.reviewSearch.trim().toLowerCase();
  const list = state.reviews.filter(
    (r) =>
      !q ||
      [r.worker_name, r.customer_name, r.comment].some((v) =>
        String(v || '').toLowerCase().includes(q)
      )
  );

  return `
    <div class="card">
      <div class="card-header">
        <div class="card-title">Customer Reviews Moderation (${list.length})</div>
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
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${
              list.length === 0
                ? `<tr><td colspan="7"><div class="empty-state">No reviews found.</div></td></tr>`
                : list
                    .map(
                      (r) => `
                  <tr>
                    <td style="font-weight:600">${esc(r.worker_name || '—')}</td>
                    <td>${esc(r.customer_name || '—')}</td>
                    <td><span class="pill pill-pending">${'★'.repeat(Number(r.rating) || 0)} (${esc(r.rating)})</span></td>
                    <td style="max-width:340px">${esc(r.comment || '—')}</td>
                    <td>${r.tip_lkr > 0 ? esc(formatLkr(r.tip_lkr)) : '—'}</td>
                    <td>${esc(formatDate(r.created_at))}</td>
                    <td style="text-align:right">
                      <button class="btn btn-danger-outline btn-sm" data-delete-review="${esc(r.id)}">Delete</button>
                    </td>
                  </tr>
                `
                    )
                    .join('')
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
  const formatDay = (d) =>
    !d ? 'Not configured' : d.enabled ? `${d.start} – ${d.end}` : 'Day off';
  const portfolio = Array.isArray(w.portfolio_urls) ? w.portfolio_urls : [];
  const allCats = [
    w.primary_category,
    ...(Array.isArray(w.additional_categories) ? w.additional_categories : []),
  ].filter(Boolean);
  const avatarHtml = w.avatar_url
    ? `<img src="${esc(w.avatar_url)}" alt="" />`
    : esc(initials(w.full_name));

  return `
    <div class="detail-topbar">
      <button class="btn btn-outline btn-sm" id="back-from-worker">← Back</button>
      <div class="detail-actions">
        <button class="btn btn-outline btn-sm" id="toggle-edit-worker">${state.editingWorker ? 'Cancel Edit' : 'Edit Profile'}</button>
        <button class="btn btn-danger-outline btn-sm" id="btn-delete-worker" data-id="${esc(w.id)}">Delete Worker</button>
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
      </div>
    </div>

    <div class="detail-hero">
      <div class="worker-cell" style="gap:16px">
        <div class="avatar" style="width:68px;height:68px;font-size:22px">${avatarHtml}</div>
        <div>
          <div class="heading" style="font-size:24px">${esc(w.full_name)}</div>
          <div style="margin-top:6px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            ${renderStatusPill(w.verification)}
            <span class="pill ${w.is_available ? 'pill-approved' : 'pill-muted'}">${w.is_available ? 'Available' : 'Paused'}</span>
            <span style="font-size:13px;color:var(--text-secondary)">Joined ${esc(formatDate(w.created_at))}</span>
          </div>
        </div>
      </div>
      <div style="text-align:right">
        <div style="font-size:12px;color:var(--text-secondary);font-weight:600">HOURLY RATE</div>
        <div class="heading" style="font-size:24px;color:var(--primary)">${esc(formatLkr(w.hourly_rate_lkr))}/hr</div>
      </div>
    </div>

    ${
      state.editingWorker
        ? `
      <form id="edit-worker-form" class="card" style="padding:24px">
        <div class="edit-grid">
          <div class="section-eyebrow">Edit Worker Details</div>
          <div><label>Full Name</label><input name="full_name" value="${esc(w.full_name)}" required /></div>
          <div><label>Hourly Rate (LKR)</label><input name="hourly_rate_lkr" type="number" step="1" value="${esc(w.hourly_rate_lkr)}" required /></div>
          <div><label>Primary Work Area</label><input name="location_area" value="${esc(w.location_area || '')}" required /></div>
          <div><label>Years of Experience</label><input name="years_experience" value="${esc(w.years_experience || '')}" /></div>
          <div><label>Bio</label><textarea name="bio">${esc(w.bio || '')}</textarea></div>
          <div>
            <label>Listing Availability</label>
            <select name="is_available">
              <option value="true" ${w.is_available ? 'selected' : ''}>Available</option>
              <option value="false" ${!w.is_available ? 'selected' : ''}>Paused</option>
            </select>
          </div>
          <button type="submit" class="btn btn-primary">Save Changes</button>
        </div>
      </form>
    `
        : `
      <div class="detail-grid">
        <div class="section-box private">
          <div class="section-eyebrow">Private Admin-Only Verification Details</div>
          <div class="kv-row"><span class="kv-key">NIC Number</span><span class="kv-val">${esc(w.nic_number || 'Not submitted')}</span></div>
          <div class="kv-row"><span class="kv-key">Residential Address</span><span class="kv-val">${esc(w.home_address || 'Not submitted')}</span></div>
          <div class="kv-row"><span class="kv-key">Phone</span><span class="kv-val">${esc(w.phone || '—')}</span></div>
          <div class="kv-row"><span class="kv-key">Email</span><span class="kv-val">${esc(w.email || '—')}</span></div>
          ${
            w.nic_front_url || w.nic_back_url
              ? `
            <div class="nic-photos-grid">
              ${w.nic_front_url ? `<div class="nic-photo-card"><span>NIC Front</span><img src="${esc(w.nic_front_url)}" data-lightbox="${esc(w.nic_front_url)}" alt="NIC Front" /></div>` : ''}
              ${w.nic_back_url ? `<div class="nic-photo-card"><span>NIC Back</span><img src="${esc(w.nic_back_url)}" data-lightbox="${esc(w.nic_back_url)}" alt="NIC Back" /></div>` : ''}
            </div>
          `
              : `<div style="font-size:12.5px;color:var(--secondary);margin-top:10px">No NIC photos uploaded yet.</div>`
          }
        </div>

        <div class="section-box">
          <div class="section-eyebrow">Trades, Rate & Work Places</div>
          <div class="chips-wrap" style="margin-bottom:12px">
            ${allCats.map((c, idx) => `<span class="pill pill-info">${esc(c.name)}${idx === 0 ? ' (Primary)' : ''}</span>`).join('')}
          </div>
          <div class="kv-row"><span class="kv-key">Years of Experience</span><span class="kv-val">${esc(w.years_experience ? `${w.years_experience} years` : 'Not specified')}</span></div>
          <div class="kv-row"><span class="kv-key">Primary Area</span><span class="kv-val">${esc(w.location_area || '—')}</span></div>
          <div class="kv-row"><span class="kv-key">Service Cities</span><span class="kv-val">${esc(places.join(', ') || '—')}</span></div>
        </div>

        <div class="section-box">
          <div class="section-eyebrow">Working Hours</div>
          <div class="kv-row"><span class="kv-key">Monday – Friday</span><span class="kv-val">${esc(formatDay(hours?.monFri))}</span></div>
          <div class="kv-row"><span class="kv-key">Saturday</span><span class="kv-val">${esc(formatDay(hours?.saturday))}</span></div>
          <div class="kv-row"><span class="kv-key">Sunday</span><span class="kv-val">${esc(formatDay(hours?.sunday))}</span></div>
        </div>

        <div class="section-box">
          <div class="section-eyebrow">Professional Bio</div>
          <p style="font-size:14px;line-height:1.6;color:var(--text-primary)">${esc(w.bio || '—')}</p>
        </div>
      </div>

      <div class="section-box" style="margin-top:20px">
        <div class="section-eyebrow">Past Work Pictures (${portfolio.length})</div>
        ${
          portfolio.length > 0
            ? `<div class="portfolio-grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${portfolio.map((url) => `<img src="${esc(url)}" data-lightbox="${esc(url)}" alt="Past work" />`).join('')}</div>`
            : `<div style="font-size:13.5px;color:var(--text-secondary)">No past work photos uploaded.</div>`
        }
      </div>
    `
    }
  `;
}

function renderBookingModal() {
  const b = state.selectedBooking;
  if (!b) return '';
  const statuses = ['open', 'discussing', 'awaiting_deposit', 'confirmed', 'in_progress', 'awaiting_customer_confirmation', 'completed', 'cancelled', 'rejected'];

  return `
    <div class="modal-backdrop" id="booking-backdrop">
      <div class="modal-card" style="max-width:560px" onclick="event.stopPropagation()">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px">
          <div>
            <div class="heading" style="font-size:20px">${esc(b.title)}</div>
            <div style="margin-top:4px">${renderStatusPill(b.status)}</div>
          </div>
          <button class="btn btn-outline btn-sm" id="close-booking-drawer">Close</button>
        </div>

        <div class="section-box" style="margin-bottom:16px">
          <div class="section-eyebrow">Booking Details</div>
          <div class="kv-row"><span class="kv-key">Category</span><span class="kv-val">${esc(b.category_name || '—')}</span></div>
          <div class="kv-row"><span class="kv-key">Customer</span><span class="kv-val">${esc(b.customer_name || '—')} (${esc(b.customer_phone || '—')})</span></div>
          <div class="kv-row"><span class="kv-key">Worker</span><span class="kv-val">${esc(b.worker_name || 'Unassigned')}</span></div>
          <div class="kv-row"><span class="kv-key">Area</span><span class="kv-val">${esc(b.area || '—')}</span></div>
          <div class="kv-row"><span class="kv-key">Exact Address</span><span class="kv-val">${esc(b.address || '—')}</span></div>
          <div class="kv-row"><span class="kv-key">Rate / Quote</span><span class="kv-val">${b.latest_quote_lkr ? esc(formatLkr(b.latest_quote_lkr)) : `${esc(formatLkr(b.hourly_rate_lkr))}/hr`}</span></div>
          <div class="kv-row"><span class="kv-key">Payment Status</span><span class="kv-val">${esc(b.payment_status || '—')}</span></div>
          <div class="kv-row"><span class="kv-key">Created</span><span class="kv-val">${esc(formatDate(b.created_at))}</span></div>
        </div>

        <form id="booking-status-form" class="edit-grid" style="margin-bottom:12px">
          <div>
            <label>Update Booking Status</label>
            <select name="status">
              ${statuses.map((s) => `<option value="${s}" ${b.status === s ? 'selected' : ''}>${s.replace(/_/g, ' ')}</option>`).join('')}
            </select>
          </div>
          <div style="display:flex;gap:10px">
            <button type="button" class="btn btn-danger-outline" style="flex:1" id="btn-delete-booking" data-id="${esc(b.id)}">Delete Booking</button>
            <button type="submit" class="btn btn-primary" style="flex:1.5">Save Status</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function renderModals() {
  let html = '';

  if (state.editingUser) {
    const u = state.editingUser;
    html += `
      <div class="modal-backdrop" id="user-modal-backdrop">
        <form id="edit-user-form" class="modal-card edit-grid" onclick="event.stopPropagation()">
          <div class="heading" style="font-size:18px;margin-bottom:4px">Edit User: ${esc(u.full_name || u.email || 'User')}</div>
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
          <div style="display:flex;gap:10px;margin-top:8px">
            <button type="button" class="btn btn-outline" style="flex:1" id="cancel-user-modal">Cancel</button>
            <button type="submit" class="btn btn-primary" style="flex:1">Save User</button>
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
          <div class="heading" style="font-size:18px;margin-bottom:4px">${c.id ? 'Edit Category' : 'Add Service Category'}</div>
          <div><label>Name</label><input name="name" value="${esc(c.name || '')}" required /></div>
          <div><label>Slug (e.g. plumber)</label><input name="slug" value="${esc(c.slug || '')}" required /></div>
          <div><label>Description</label><input name="description" value="${esc(c.description || '')}" /></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label>Base Rate (LKR/hr)</label><input name="base_hourly_rate_lkr" type="number" value="${esc(c.base_hourly_rate_lkr || 1500)}" required /></div>
            <div><label>Sort Order</label><input name="sort_order" type="number" value="${esc(c.sort_order || 10)}" /></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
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
          <div style="display:flex;gap:10px;margin-top:8px">
            <button type="button" class="btn btn-outline" style="flex:1" id="cancel-cat-modal">Cancel</button>
            <button type="submit" class="btn btn-primary" style="flex:1">Save Category</button>
          </div>
        </form>
      </div>
    `;
  }

  if (state.lightboxUrl) {
    html += `
      <div class="lightbox" id="lightbox-overlay">
        <img src="${esc(state.lightboxUrl)}" alt="Preview" onclick="event.stopPropagation()" />
        <button class="btn btn-outline" id="close-lightbox">Close Preview</button>
      </div>
    `;
  }

  return html;
}

function renderDashboard() {
  const pendingCount = state.overview?.pending_workers ?? 0;
  const pageTitles = {
    overview: 'Operations Overview',
    workers: 'Workers & Verification',
    'worker-detail': 'Worker Inspection',
    bookings: 'Bookings & Jobs',
    users: 'Users Directory',
    categories: 'Service Categories & Rates',
    reviews: 'Reviews Moderation',
  };

  let bodyHtml = '';
  if (state.page === 'worker-detail') bodyHtml = renderWorkerDetailPage();
  else if (state.page === 'overview') bodyHtml = renderOverview();
  else if (state.page === 'workers') bodyHtml = renderWorkersPage();
  else if (state.page === 'bookings') bodyHtml = renderBookingsPage();
  else if (state.page === 'users') bodyHtml = renderUsersPage();
  else if (state.page === 'categories') bodyHtml = renderCategoriesPage();
  else bodyHtml = renderReviewsPage();

  return `
    <div class="layout">
      <aside class="sidebar">
        <div>
          <div class="brand-mark">
            <div class="brand-badge"><img src="/icon.png" alt="බාස්" /></div>
            <div>
              <div class="brand-name">බාස් Admin</div>
              <div class="brand-sub">Signed in as ${esc(state.username)}</div>
            </div>
          </div>
          <nav class="nav-list">
            <button class="nav-item ${state.page === 'overview' ? 'active' : ''}" data-nav="overview"><span>Overview</span></button>
            <button class="nav-item ${state.page === 'workers' || state.page === 'worker-detail' ? 'active' : ''}" data-nav="workers">
              <span>Workers & Verification</span>
              ${pendingCount > 0 ? `<span class="nav-count">${pendingCount}</span>` : ''}
            </button>
            <button class="nav-item ${state.page === 'bookings' ? 'active' : ''}" data-nav="bookings"><span>Bookings & Jobs</span></button>
            <button class="nav-item ${state.page === 'users' ? 'active' : ''}" data-nav="users"><span>Users</span></button>
            <button class="nav-item ${state.page === 'categories' ? 'active' : ''}" data-nav="categories"><span>Categories & Rates</span></button>
            <button class="nav-item ${state.page === 'reviews' ? 'active' : ''}" data-nav="reviews"><span>Reviews</span></button>
          </nav>
        </div>
        <button class="btn btn-outline btn-full" id="btn-logout">Sign Out</button>
      </aside>

      <div class="main">
        <header class="topbar">
          <div class="topbar-title">${esc(pageTitles[state.page])}</div>
          <div class="topbar-actions">
            <button class="btn btn-outline btn-sm" id="btn-refresh" ${state.loading ? 'disabled' : ''}>
              ${state.loading ? 'Refreshing...' : 'Refresh All'}
            </button>
          </div>
        </header>
        <main class="content">
          ${state.toast ? `<div class="banner ${state.toast.type === 'error' ? 'banner-error' : 'banner-success'}">${esc(state.toast.msg)}</div>` : ''}
          ${bodyHtml}
        </main>
      </div>
    </div>
    ${renderBookingModal()}
    ${renderModals()}
  `;
}

function bindSearchControls(inputId, btnId, clearId, field) {
  const input = document.getElementById(inputId);
  const btn = document.getElementById(btnId);
  const clear = document.getElementById(clearId);
  if (input) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        state[field] = input.value;
        render();
      }
    });
  }
  btn?.addEventListener('click', () => {
    state[field] = input ? input.value : '';
    render();
  });
  clear?.addEventListener('click', () => {
    state[field] = '';
    render();
  });
}

function render() {
  appEl.innerHTML = state.authenticated ? renderDashboard() : renderLogin();

  const loginForm = document.getElementById('login-form');
  if (loginForm) {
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
      } catch (err) {
        if (errBox) errBox.innerHTML = `<div class="banner banner-error">${esc(err.message)}</div>`;
      }
    });
    return;
  }

  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.page = btn.getAttribute('data-nav');
      render();
    });
  });

  document.getElementById('go-all-workers')?.addEventListener('click', () => {
    state.page = 'workers';
    render();
  });

  document.getElementById('btn-refresh')?.addEventListener('click', () => void loadAllData());

  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' });
    state.authenticated = false;
    state.selectedWorker = null;
    state.selectedBooking = null;
    render();
  });

  bindSearchControls('worker-search', 'worker-search-btn', 'worker-clear-btn', 'workerSearch');
  bindSearchControls('booking-search', 'booking-search-btn', 'booking-clear-btn', 'bookingSearch');
  bindSearchControls('user-search', 'user-search-btn', 'user-clear-btn', 'userSearch');
  bindSearchControls('cat-search', 'cat-search-btn', 'cat-clear-btn', 'categorySearch');
  bindSearchControls('review-search', 'review-search-btn', 'review-clear-btn', 'reviewSearch');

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
        state.editingWorker = false;
      }
      render();
    });
  });

  document.getElementById('back-from-worker')?.addEventListener('click', () => {
    state.selectedWorker = null;
    state.editingWorker = false;
    state.page = state.previousPage || 'workers';
    render();
  });

  document.querySelectorAll('[data-booking-id], [data-open-booking]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = el.getAttribute('data-booking-id') || el.getAttribute('data-open-booking');
      state.selectedBooking = state.bookings.find((b) => b.id === id) || null;
      render();
    });
  });

  document.getElementById('drawer-backdrop')?.addEventListener('click', () => {
    state.selectedWorker = null;
    state.editingWorker = false;
    render();
  });
  document.getElementById('close-drawer')?.addEventListener('click', () => {
    state.selectedWorker = null;
    state.editingWorker = false;
    render();
  });
  document.getElementById('toggle-edit-worker')?.addEventListener('click', () => {
    state.editingWorker = !state.editingWorker;
    render();
  });

  document.getElementById('edit-worker-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api(`/api/workers/${encodeURIComponent(state.selectedWorker.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          full_name: fd.get('full_name'),
          hourly_rate_lkr: Number(fd.get('hourly_rate_lkr')),
          location_area: fd.get('location_area'),
          years_experience: fd.get('years_experience'),
          bio: fd.get('bio'),
          is_available: fd.get('is_available') === 'true',
        }),
      });
      state.editingWorker = false;
      showToast('Worker profile updated.');
      await refreshWorkers();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('btn-approve')?.addEventListener('click', async (e) => {
    const id = e.currentTarget.getAttribute('data-id');
    try {
      await api(`/api/workers/${encodeURIComponent(id)}/review`, {
        method: 'POST',
        body: JSON.stringify({ approve: true }),
      });
      state.selectedWorker = null;
      state.page = state.previousPage || 'workers';
      showToast('Worker approved and live in directory.');
      await refreshWorkers();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('btn-decline')?.addEventListener('click', async (e) => {
    const id = e.currentTarget.getAttribute('data-id');
    if (!window.confirm('Decline this worker application?')) return;
    try {
      await api(`/api/workers/${encodeURIComponent(id)}/review`, {
        method: 'POST',
        body: JSON.stringify({ approve: false }),
      });
      state.selectedWorker = null;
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

void bootstrap();
