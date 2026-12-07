import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { createClient } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load admin/.env first; optionally inherit SUPABASE_URL from parent ../.env for local convenience.
dotenv.config({ path: path.join(__dirname, '.env') });
const parentEnvPath = path.join(__dirname, '..', '.env');
if (!process.env.SUPABASE_URL && fs.existsSync(parentEnvPath)) {
  const parsed = dotenv.parse(fs.readFileSync(parentEnvPath));
  if (parsed.EXPO_PUBLIC_SUPABASE_URL) {
    process.env.SUPABASE_URL = parsed.EXPO_PUBLIC_SUPABASE_URL;
  }
}

const PORT = Number(process.env.PORT || 4000);
const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET ||
  crypto.createHash('sha256').update(`${SUPABASE_URL}:${ADMIN_PASSWORD || 'baas-dev'}`).digest('hex');

const COOKIE_NAME = 'baas_admin_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function isNonServiceKey(key) {
  if (!key) return false;
  if (key.startsWith('sb_publishable_')) return true;
  if (key.split('.').length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8'));
      return payload?.role && payload.role !== 'service_role';
    } catch {
      return false;
    }
  }
  return false;
}

const USING_WRONG_KEY = isNonServiceKey(SUPABASE_SERVICE_ROLE_KEY);

const supabaseAdmin =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY && !USING_WRONG_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

function isMissingRpcError(err) {
  const code = err && typeof err === 'object' ? err.code : '';
  return code === 'PGRST202' || code === '42883' || code === '42P01';
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSession(username) {
  const exp = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ u: username, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySession(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  if (!safeEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed?.u || !parsed?.exp || Date.now() > parsed.exp) return null;
    return parsed.u;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      out[k] = v;
    }
  }
  return out;
}

function requireAdminAuth(req, res, next) {
  const cookies = parseCookies(req);
  const user = verifySession(cookies[COOKIE_NAME]);
  if (!user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  req.adminUser = user;
  next();
}

function requireSupabase(res) {
  if (USING_WRONG_KEY) {
    res.status(503).json({
      error:
        'admin/.env is using a public/anon key instead of the Supabase service_role (or sb_secret_) key. Update SUPABASE_SERVICE_ROLE_KEY and restart.',
    });
    return false;
  }
  if (!supabaseAdmin) {
    res.status(503).json({
      error:
        'Supabase service_role is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in admin/.env.',
    });
    return false;
  }
  return true;
}

async function resolveMediaUrl(val) {
  if (!val || typeof val !== 'string') return null;
  if (/^https?:\/\//i.test(val) || val.startsWith('data:image/')) return val;
  try {
    const { data, error } = await supabaseAdmin.storage
      .from('worker-media')
      .createSignedUrl(val, 3600);
    if (!error && data?.signedUrl) return data.signedUrl;
  } catch {
    // ignore
  }
  return null;
}

async function hydrateWorkerMedia(worker) {
  const [nicFront, nicBack, portfolio] = await Promise.all([
    resolveMediaUrl(worker.nic_front_url),
    resolveMediaUrl(worker.nic_back_url),
    Promise.all((Array.isArray(worker.portfolio_urls) ? worker.portfolio_urls : []).map(resolveMediaUrl)),
  ]);
  return {
    ...worker,
    nic_front_url: nicFront,
    nic_back_url: nicBack,
    portfolio_urls: portfolio.filter(Boolean),
  };
}

const app = express();
app.use(express.json({ limit: '2mb' }));

// Health & config status
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    supabaseConfigured: Boolean(supabaseAdmin),
    passwordConfigured: Boolean(ADMIN_PASSWORD),
  });
});

// Session check
app.get('/api/auth/me', (req, res) => {
  const cookies = parseCookies(req);
  const user = verifySession(cookies[COOKIE_NAME]);
  res.json({
    authenticated: Boolean(user),
    username: user,
    supabaseConfigured: Boolean(supabaseAdmin),
    passwordConfigured: Boolean(ADMIN_PASSWORD),
  });
});

// Login
app.post('/api/auth/login', (req, res) => {
  if (!ADMIN_PASSWORD) {
    res.status(503).json({
      error: 'ADMIN_PASSWORD is not set in admin/.env. Set it before signing in.',
    });
    return;
  }
  const { username, password } = req.body || {};
  if (!safeEqual(username || '', ADMIN_USERNAME) || !safeEqual(password || '', ADMIN_PASSWORD)) {
    res.status(401).json({ error: 'Invalid admin credentials.' });
    return;
  }
  const token = signSession(ADMIN_USERNAME);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
  res.json({ ok: true, username: ADMIN_USERNAME });
});

// Logout
app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

// Overview KPIs
app.get('/api/overview', requireAdminAuth, async (_req, res) => {
  if (!requireSupabase(res)) return;
  try {
    const { data, error } = await supabaseAdmin.rpc('admin_dashboard_overview');
    if (!error && data) {
      res.json(data);
      return;
    }
    if (error && !isMissingRpcError(error)) {
      res.status(500).json({ error: error.message });
      return;
    }

    const [workersRes, profilesRes, jobsRes] = await Promise.all([
      supabaseAdmin.from('workers').select('id,is_verified,approved_at,rejected_at'),
      supabaseAdmin.from('profiles').select('id,role'),
      supabaseAdmin.from('jobs').select('id,status'),
    ]);

    const workers = workersRes.data || [];
    const profiles = profilesRes.data || [];
    const jobs = jobsRes.data || [];

    res.json({
      pending_workers: workers.filter((w) => !w.is_verified && !w.approved_at && !w.rejected_at).length,
      approved_workers: workers.filter((w) => w.is_verified && w.approved_at).length,
      rejected_workers: workers.filter((w) => w.rejected_at).length,
      total_customers: profiles.filter((p) => p.role === 'customer').length,
      total_workers_profiles: profiles.filter((p) => p.role === 'worker').length,
      total_bookings: jobs.length,
      active_bookings: jobs.filter((j) => !['completed', 'cancelled', 'rejected'].includes(j.status)).length,
      completed_bookings: jobs.filter((j) => j.status === 'completed').length,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load overview' });
  }
});

// List worker applications (with signed media URLs)
app.get('/api/workers', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';
  try {
    const { data, error } = await supabaseAdmin.rpc('admin_list_worker_applications', {
      status_filter: status,
    });
    if (!error && Array.isArray(data)) {
      const hydrated = await Promise.all(data.map(hydrateWorkerMedia));
      res.json(hydrated);
      return;
    }
    if (error && !isMissingRpcError(error)) {
      res.status(500).json({ error: error.message });
      return;
    }

    const { data: rows, error: rowsErr } = await supabaseAdmin
      .from('workers')
      .select('*, category:service_categories(id,slug,name)')
      .order('created_at', { ascending: false });
    if (rowsErr) {
      res.status(500).json({ error: rowsErr.message });
      return;
    }

    const mapped = (rows || [])
      .map((w) => {
        const verification = w.rejected_at
          ? 'rejected'
          : w.is_verified && w.approved_at
            ? 'approved'
            : 'pending';
        return {
          ...w,
          primary_category: w.category || null,
          additional_categories: [],
          verification,
        };
      })
      .filter((w) => status === 'all' || w.verification === status);

    const hydrated = await Promise.all(mapped.map(hydrateWorkerMedia));
    res.json(hydrated);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list workers' });
  }
});

// Approve / Reject worker application
app.post('/api/workers/:id/review', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const { id } = req.params;
  const approve = Boolean(req.body?.approve);

  try {
    const { error } = await supabaseAdmin.rpc('admin_review_worker', {
      target_worker: id,
      approve,
    });
    if (!error) {
      res.json({ ok: true, verification: approve ? 'approved' : 'rejected' });
      return;
    }
    if (!isMissingRpcError(error)) {
      res.status(400).json({ error: error.message });
      return;
    }

    const now = new Date().toISOString();
    const patch = approve
      ? { is_verified: true, approved_at: now, rejected_at: null }
      : { is_verified: false, approved_at: null, rejected_at: now };
    const { error: updateErr } = await supabaseAdmin.from('workers').update(patch).eq('id', id);
    if (updateErr) {
      res.status(400).json({ error: updateErr.message });
      return;
    }
    res.json({ ok: true, verification: approve ? 'approved' : 'rejected' });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Review failed' });
  }
});

// Edit worker details
app.patch('/api/workers/:id', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const { id } = req.params;
  const { full_name, hourly_rate_lkr, location_area, years_experience, bio, is_available } = req.body || {};
  try {
    const { error } = await supabaseAdmin.rpc('admin_update_worker', {
      target_worker: id,
      new_name: full_name ?? null,
      new_rate: hourly_rate_lkr ? Number(hourly_rate_lkr) : null,
      new_area: location_area ?? null,
      new_experience: years_experience ?? null,
      new_bio: bio ?? null,
      new_available: typeof is_available === 'boolean' ? is_available : null,
    });
    if (!error) {
      res.json({ ok: true });
      return;
    }
    if (!isMissingRpcError(error)) {
      res.status(400).json({ error: error.message });
      return;
    }
    const { error: updErr } = await supabaseAdmin
      .from('workers')
      .update({ full_name, hourly_rate_lkr, location_area, years_experience, bio, is_available })
      .eq('id', id);
    if (updErr) {
      res.status(400).json({ error: updErr.message });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update worker' });
  }
});

// Delete worker
app.delete('/api/workers/:id', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const { id } = req.params;
  try {
    const { error } = await supabaseAdmin.rpc('admin_delete_worker', { target_worker: id });
    if (!error) {
      res.json({ ok: true });
      return;
    }
    if (!isMissingRpcError(error)) {
      res.status(400).json({ error: error.message });
      return;
    }
    const { error: delErr } = await supabaseAdmin.from('workers').delete().eq('id', id);
    if (delErr) {
      res.status(400).json({ error: delErr.message });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete worker' });
  }
});

// Toggle worker availability
app.post('/api/workers/:id/availability', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const { id } = req.params;
  const available = Boolean(req.body?.available);

  try {
    const { error } = await supabaseAdmin.rpc('admin_set_worker_availability', {
      target_worker: id,
      available,
    });
    if (!error) {
      res.json({ ok: true, is_available: available });
      return;
    }
    if (!isMissingRpcError(error)) {
      res.status(400).json({ error: error.message });
      return;
    }

    const { error: updateErr } = await supabaseAdmin
      .from('workers')
      .update({ is_available: available })
      .eq('id', id);
    if (updateErr) {
      res.status(400).json({ error: updateErr.message });
      return;
    }
    res.json({ ok: true, is_available: available });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Update failed' });
  }
});

// List bookings
app.get('/api/bookings', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';
  try {
    const { data, error } = await supabaseAdmin.rpc('admin_list_bookings', {
      status_filter: status,
    });
    if (!error && data) {
      res.json(data);
      return;
    }
    if (error && !isMissingRpcError(error)) {
      res.status(500).json({ error: error.message });
      return;
    }

    let query = supabaseAdmin
      .from('jobs')
      .select('id,title,status,booking_type,area,address,hourly_rate_lkr,total_amount_lkr,payment_status,scheduled_for,created_at,request_worker_name')
      .order('created_at', { ascending: false })
      .limit(200);
    if (status !== 'all') query = query.eq('status', status);
    const { data: rows, error: rowsErr } = await query;
    if (rowsErr) {
      res.status(500).json({ error: rowsErr.message });
      return;
    }
    res.json(
      (rows || []).map((j) => ({
        ...j,
        worker_name: j.request_worker_name || '—',
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list bookings' });
  }
});

// Update booking status
app.patch('/api/bookings/:id', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const { id } = req.params;
  const { status } = req.body || {};
  try {
    const { error } = await supabaseAdmin.rpc('admin_update_booking_status', {
      target_job: id,
      new_status: status,
    });
    if (!error) {
      res.json({ ok: true });
      return;
    }
    if (!isMissingRpcError(error)) {
      res.status(400).json({ error: error.message });
      return;
    }
    const { error: updErr } = await supabaseAdmin.from('jobs').update({ status }).eq('id', id);
    if (updErr) {
      res.status(400).json({ error: updErr.message });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update booking' });
  }
});

// Delete booking
app.delete('/api/bookings/:id', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const { id } = req.params;
  try {
    const { error } = await supabaseAdmin.rpc('admin_delete_booking', { target_job: id });
    if (!error) {
      res.json({ ok: true });
      return;
    }
    if (!isMissingRpcError(error)) {
      res.status(400).json({ error: error.message });
      return;
    }
    const { error: delErr } = await supabaseAdmin.from('jobs').delete().eq('id', id);
    if (delErr) {
      res.status(400).json({ error: delErr.message });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete booking' });
  }
});

// List users (profiles)
app.get('/api/users', requireAdminAuth, async (_req, res) => {
  if (!requireSupabase(res)) return;
  try {
    const { data: rpcData, error: rpcErr } = await supabaseAdmin.rpc('admin_list_users');
    if (!rpcErr && rpcData) {
      res.json(rpcData);
      return;
    }
    if (rpcErr && !isMissingRpcError(rpcErr)) {
      res.status(500).json({ error: rpcErr.message });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('id,full_name,email,phone,role,onboarding_completed,created_at')
      .order('created_at', { ascending: false })
      .limit(250);
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list users' });
  }
});

// Update user role / onboarding
app.patch('/api/users/:id', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const { id } = req.params;
  const { role, onboarding_completed } = req.body || {};
  try {
    const { error } = await supabaseAdmin.rpc('admin_update_user_role', {
      target_profile: id,
      new_role: role ?? null,
      new_onboarded: typeof onboarding_completed === 'boolean' ? onboarding_completed : null,
    });
    if (!error) {
      res.json({ ok: true });
      return;
    }
    if (!isMissingRpcError(error)) {
      res.status(400).json({ error: error.message });
      return;
    }
    const { error: updErr } = await supabaseAdmin
      .from('profiles')
      .update({ role, onboarding_completed })
      .eq('id', id);
    if (updErr) {
      res.status(400).json({ error: updErr.message });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update user' });
  }
});

// Delete user profile
app.delete('/api/users/:id', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const { id } = req.params;
  try {
    const { error } = await supabaseAdmin.rpc('admin_delete_user', { target_profile: id });
    if (!error) {
      res.json({ ok: true });
      return;
    }
    if (!isMissingRpcError(error)) {
      res.status(400).json({ error: error.message });
      return;
    }
    const { error: delErr } = await supabaseAdmin.from('profiles').delete().eq('id', id);
    if (delErr) {
      res.status(400).json({ error: delErr.message });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete user' });
  }
});

// List service categories
app.get('/api/categories', requireAdminAuth, async (_req, res) => {
  if (!requireSupabase(res)) return;
  try {
    const { data, error } = await supabaseAdmin
      .from('service_categories')
      .select('*')
      .order('sort_order', { ascending: true });
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list categories' });
  }
});

// Create / Update category
app.post('/api/categories', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const { id, slug, name, description, base_hourly_rate_lkr, supports_half_hour, sort_order, is_active } =
    req.body || {};
  try {
    const { data, error } = await supabaseAdmin.rpc('admin_upsert_category', {
      cat_id: id || null,
      cat_slug: slug,
      cat_name: name,
      cat_desc: description || null,
      cat_rate: Number(base_hourly_rate_lkr),
      cat_half_hour: Boolean(supports_half_hour),
      cat_order: Number(sort_order || 10),
      cat_active: typeof is_active === 'boolean' ? is_active : true,
    });
    if (!error) {
      res.json({ ok: true, id: data });
      return;
    }
    res.status(400).json({ error: error.message });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save category' });
  }
});

// Delete category
app.delete('/api/categories/:id', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const { id } = req.params;
  try {
    const { error } = await supabaseAdmin.rpc('admin_delete_category', { cat_id: id });
    if (!error) {
      res.json({ ok: true });
      return;
    }
    res.status(400).json({ error: error.message });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete category' });
  }
});

// List reviews
app.get('/api/reviews', requireAdminAuth, async (_req, res) => {
  if (!requireSupabase(res)) return;
  try {
    const { data, error } = await supabaseAdmin.rpc('admin_list_reviews');
    if (!error && data) {
      res.json(data);
      return;
    }
    if (error && !isMissingRpcError(error)) {
      res.status(500).json({ error: error.message });
      return;
    }
    const { data: rows, error: rowsErr } = await supabaseAdmin
      .from('reviews')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    if (rowsErr) {
      res.status(500).json({ error: rowsErr.message });
      return;
    }
    res.json(rows || []);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list reviews' });
  }
});

// Delete review
app.delete('/api/reviews/:id', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const { id } = req.params;
  try {
    const { error } = await supabaseAdmin.rpc('admin_delete_review', { target_review: id });
    if (!error) {
      res.json({ ok: true });
      return;
    }
    if (!isMissingRpcError(error)) {
      res.status(400).json({ error: error.message });
      return;
    }
    const { error: delErr } = await supabaseAdmin.from('reviews').delete().eq('id', id);
    if (delErr) {
      res.status(400).json({ error: delErr.message });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete review' });
  }
});

// Serve static Admin SPA
app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Baas Admin Panel running at http://localhost:${PORT}`);
  });
}

export default app;
