import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { createClient } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load admin/.env first; optionally inherit SUPABASE_URL & CLERK_SECRET_KEY from parent ../.env.
dotenv.config({ path: path.join(__dirname, '.env') });
const parentEnvPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(parentEnvPath)) {
  const parsed = dotenv.parse(fs.readFileSync(parentEnvPath));
  if (!process.env.SUPABASE_URL && parsed.EXPO_PUBLIC_SUPABASE_URL) {
    process.env.SUPABASE_URL = parsed.EXPO_PUBLIC_SUPABASE_URL;
  }
  if (!process.env.CLERK_SECRET_KEY && parsed.CLERK_SECRET_KEY) {
    process.env.CLERK_SECRET_KEY = parsed.CLERK_SECRET_KEY;
  }
}

const PORT = Number(process.env.PORT || 4000);
const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const CLERK_SECRET_KEY = process.env.CLERK_SECRET_KEY || '';
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

if (!process.env.ADMIN_SESSION_SECRET && process.env.NODE_ENV === 'production') {
  console.warn('ADMIN_SESSION_SECRET is not set; using an ephemeral secret for this process.');
}

const COOKIE_NAME = 'baas_admin_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;
const loginAttempts = new Map(); // ip -> number[] timestamps

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function isLoginRateLimited(ip) {
  const now = Date.now();
  const recent = (loginAttempts.get(ip) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  if (recent.length > 0) {
    loginAttempts.set(ip, recent);
  } else {
    loginAttempts.delete(ip);
  }
  return recent.length >= LOGIN_MAX_ATTEMPTS;
}

function recordFailedLogin(ip) {
  const now = Date.now();
  const recent = (loginAttempts.get(ip) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  recent.push(now);
  loginAttempts.set(ip, recent);
}

// In-memory caches to keep dashboard requests fast (<300ms) and avoid repeated Clerk/Storage calls
const emailCache = new Map(); // profileId -> { email: string | null, exp: number }
const inFlightEmailBatches = new Map(); // profileId -> Promise<string | null>
const signedUrlCache = new Map(); // `${bucket}:${val}` -> { url: string | null, exp: number }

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

function isMissingMigrationColumnError(err) {
  const code = err && typeof err === 'object' ? err.code : '';
  const msg = err && typeof err === 'object' ? String(err.message || '') : '';
  return code === 'PGRST204' || code === '42703' || msg.includes('admin_review_note');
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

async function resolveMediaUrl(val, buckets = ['worker-media']) {
  if (!val || typeof val !== 'string') return null;
  if (
    /^https?:\/\//i.test(val) ||
    /^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(val)
  ) {
    return val;
  }
  const bucketList = Array.isArray(buckets) ? buckets : [buckets];
  const cacheKey = `${bucketList.join(',')}:${val}`;
  const cached = signedUrlCache.get(cacheKey);
  if (cached && cached.exp > Date.now()) return cached.url;

  for (const bucket of bucketList) {
    try {
      const { data, error } = await supabaseAdmin.storage
        .from(bucket)
        .createSignedUrl(val, 3600);
      if (!error && data?.signedUrl) {
        signedUrlCache.set(cacheKey, { url: data.signedUrl, exp: Date.now() + 30 * 60 * 1000 });
        return data.signedUrl;
      }
    } catch {
      // try next bucket
    }
  }
  signedUrlCache.set(cacheKey, { url: null, exp: Date.now() + 5 * 60 * 1000 });
  return null;
}

async function hydrateWorkerMedia(worker) {
  const tasks = [
    worker.nic_front_url
      ? resolveMediaUrl(worker.nic_front_url, ['worker-media', 'worker-nic'])
      : worker.user_id && worker.nic_number
        ? resolveMediaUrl(`${worker.user_id}/front.jpg`, ['worker-nic', 'worker-media'])
        : Promise.resolve(null),
    worker.nic_back_url
      ? resolveMediaUrl(worker.nic_back_url, ['worker-media', 'worker-nic'])
      : worker.user_id && worker.nic_number
        ? resolveMediaUrl(`${worker.user_id}/back.jpg`, ['worker-nic', 'worker-media'])
        : Promise.resolve(null),
    Promise.all(
      (Array.isArray(worker.portfolio_urls) ? worker.portfolio_urls : []).map((u) =>
        resolveMediaUrl(u, ['worker-portfolio', 'worker-media'])
      )
    ),
  ];

  const [nicFront, nicBack, portfolio] = await Promise.all(tasks);
  return {
    ...worker,
    nic_front_url: nicFront,
    nic_back_url: nicBack,
    portfolio_urls: portfolio.filter(Boolean),
  };
}

async function resolveEmailsForProfileIds(profileIds) {
  const emailByProfile = new Map();
  if (!CLERK_SECRET_KEY || !supabaseAdmin) return emailByProfile;

  const now = Date.now();
  const toFetch = [];

  for (const id of new Set(profileIds.filter(Boolean))) {
    const cached = emailCache.get(id);
    if (cached && cached.exp > now) {
      if (cached.email) emailByProfile.set(id, cached.email);
    } else if (!inFlightEmailBatches.has(id)) {
      toFetch.push(id);
    }
  }

  if (toFetch.length > 0) {
    try {
      const { data: links } = await supabaseAdmin
        .schema('baas_private')
        .from('profile_identities')
        .select('profile_id,subject')
        .in('profile_id', toFetch);

      const linkMap = new Map((links || []).map((l) => [l.profile_id, l.subject]));

      await Promise.all(
        toFetch.map(async (profileId) => {
          const subject = linkMap.get(profileId);
          if (!subject) {
            emailCache.set(profileId, { email: null, exp: now + 10 * 60 * 1000 });
            return;
          }

          const p = (async () => {
            try {
              const resp = await fetch(
                `https://api.clerk.com/v1/users/${encodeURIComponent(subject)}`,
                {
                  headers: { Authorization: `Bearer ${CLERK_SECRET_KEY}` },
                  signal: AbortSignal.timeout(2500),
                }
              );
              if (!resp.ok) {
                emailCache.set(profileId, { email: null, exp: Date.now() + 5 * 60 * 1000 });
                return null;
              }
              const clerkUser = await resp.json();
              const primaryId = clerkUser?.primary_email_address_id;
              const emailObj =
                clerkUser?.email_addresses?.find((e) => e.id === primaryId) ||
                clerkUser?.email_addresses?.[0];
              const email = emailObj?.email_address || null;
              emailCache.set(profileId, { email, exp: Date.now() + 15 * 60 * 1000 });
              if (email) {
                emailByProfile.set(profileId, email);
                void supabaseAdmin.from('profiles').update({ email }).eq('id', profileId);
              }
              return email;
            } catch {
              emailCache.set(profileId, { email: null, exp: Date.now() + 2 * 60 * 1000 });
              return null;
            } finally {
              inFlightEmailBatches.delete(profileId);
            }
          })();

          inFlightEmailBatches.set(profileId, p);
          const resolved = await p;
          if (resolved) emailByProfile.set(profileId, resolved);
        })
      );
    } catch {
      // ignore
    }
  }

  // Wait for any in-flight lookups initiated by parallel requests
  const pendingIds = profileIds.filter((id) => id && inFlightEmailBatches.has(id));
  if (pendingIds.length > 0) {
    await Promise.all(
      pendingIds.map(async (id) => {
        const email = await inFlightEmailBatches.get(id);
        if (email) emailByProfile.set(id, email);
      })
    );
  }

  return emailByProfile;
}

async function backfillMissingEmails(records) {
  if (!CLERK_SECRET_KEY || !Array.isArray(records) || !records.length) return records;
  const missingIds = records
    .filter((r) => !r.email && (r.user_id || r.id))
    .map((r) => r.user_id || r.id);
  if (!missingIds.length) return records;

  const emailByProfile = await resolveEmailsForProfileIds(missingIds);
  if (!emailByProfile.size) return records;

  return records.map((r) => {
    const pid = r.user_id || r.id;
    return !r.email && emailByProfile.has(pid) ? { ...r, email: emailByProfile.get(pid) } : r;
  });
}

async function backfillPairEmails(records) {
  if (!CLERK_SECRET_KEY || !Array.isArray(records) || !records.length) return records;
  const missingIds = [];
  for (const r of records) {
    if (!r.customer_email && r.customer_id) missingIds.push(r.customer_id);
    if (!r.worker_email && r.worker_user_id) missingIds.push(r.worker_user_id);
  }
  if (!missingIds.length) return records;

  const emailByProfile = await resolveEmailsForProfileIds(missingIds);
  if (!emailByProfile.size) return records;

  return records.map((r) => ({
    ...r,
    customer_email: r.customer_email || (r.customer_id ? emailByProfile.get(r.customer_id) || null : null),
    worker_email: r.worker_email || (r.worker_user_id ? emailByProfile.get(r.worker_user_id) || null : null),
  }));
}

async function buildChatsFallback(statusFilter = 'all') {
  const [jobsRes, profilesRes, workersRes, catsRes, msgsRes, quotesRes] = await Promise.all([
    supabaseAdmin
      .from('jobs')
      .select(
        'id,customer_id,worker_id,category_id,booking_type,is_direct_request,title,description,issue_description,area,address,hourly_rate_lkr,total_amount_lkr,payment_status,scheduled_for,status,request_worker_name,created_at,updated_at'
      )
      .order('updated_at', { ascending: false })
      .limit(250),
    supabaseAdmin.from('profiles').select('id,full_name,email,phone,avatar_url,home_address'),
    supabaseAdmin
      .from('workers')
      .select('id,user_id,full_name,phone,avatar_url,is_verified,rating,hourly_rate_lkr,category_id'),
    supabaseAdmin.from('service_categories').select('id,name'),
    supabaseAdmin
      .from('messages')
      .select('id,job_id,sender_role,message_type,body,read_at,created_at')
      .order('created_at', { ascending: false })
      .limit(3000),
    supabaseAdmin
      .from('booking_quotations')
      .select('job_id,version,total_lkr,decision')
      .order('version', { ascending: false })
      .limit(1000),
  ]);

  if (jobsRes.error) throw jobsRes.error;

  const profileMap = new Map((profilesRes.data || []).map((p) => [p.id, p]));
  const workerMap = new Map((workersRes.data || []).map((w) => [w.id, w]));
  const catMap = new Map((catsRes.data || []).map((c) => [c.id, c.name]));

  const msgStats = new Map();
  for (const m of msgsRes.data || []) {
    let stat = msgStats.get(m.job_id);
    if (!stat) {
      stat = {
        msg_count: 0,
        unread_count: 0,
        last_body: m.body,
        last_type: m.message_type,
        last_role: m.sender_role,
        last_at: m.created_at,
      };
      msgStats.set(m.job_id, stat);
    }
    stat.msg_count += 1;
    if (!m.read_at && m.sender_role !== 'system') stat.unread_count += 1;
  }

  const latestQuoteMap = new Map();
  for (const q of quotesRes.data || []) {
    if (!latestQuoteMap.has(q.job_id)) latestQuoteMap.set(q.job_id, q);
  }

  const rows = (jobsRes.data || [])
    .filter((j) => {
      const hasMsgs = (msgStats.get(j.id)?.msg_count || 0) > 0;
      const includeByType = Boolean(j.is_direct_request) || hasMsgs;
      const includeByStatus = !statusFilter || statusFilter === 'all' || j.status === statusFilter;
      return includeByType && includeByStatus;
    })
    .map((j) => {
      const cp = profileMap.get(j.customer_id) || {};
      const w = workerMap.get(j.worker_id) || {};
      const wp = w.user_id ? profileMap.get(w.user_id) || {} : {};
      const ms = msgStats.get(j.id) || {};
      const q = latestQuoteMap.get(j.id) || {};
      return {
        job_id: j.id,
        title: j.title,
        issue_description: j.issue_description || j.description,
        status: j.status,
        booking_type: j.booking_type,
        is_direct_request: j.is_direct_request,
        area: j.area,
        address: j.address,
        hourly_rate_lkr: j.hourly_rate_lkr,
        total_amount_lkr: j.total_amount_lkr,
        payment_status: j.payment_status,
        scheduled_for: j.scheduled_for,
        created_at: j.created_at,
        updated_at: j.updated_at,
        category_name: catMap.get(j.category_id) || null,
        customer_id: j.customer_id,
        customer_name: cp.full_name || null,
        customer_email: cp.email || null,
        customer_phone: cp.phone || null,
        customer_avatar_url: cp.avatar_url || null,
        customer_home_address: cp.home_address || null,
        worker_id: j.worker_id,
        worker_user_id: w.user_id || null,
        worker_name: w.full_name || j.request_worker_name || null,
        worker_email: wp.email || null,
        worker_phone: wp.phone || w.phone || null,
        worker_avatar_url: w.avatar_url || wp.avatar_url || null,
        worker_is_verified: Boolean(w.is_verified),
        worker_rating: w.rating ?? null,
        worker_hourly_rate_lkr: w.hourly_rate_lkr ?? null,
        message_count: ms.msg_count || 0,
        unread_count: ms.unread_count || 0,
        last_message_body: ms.last_body || null,
        last_message_type: ms.last_type || null,
        last_message_role: ms.last_role || null,
        last_message_at: ms.last_at || null,
        latest_quote_lkr: q.total_lkr ?? null,
        latest_quote_version: q.version ?? null,
        latest_quote_decision: q.decision ?? null,
      };
    })
    .sort((a, b) => {
      const tsA = new Date(a.last_message_at || a.updated_at || a.created_at).getTime();
      const tsB = new Date(b.last_message_at || b.updated_at || b.created_at).getTime();
      return tsB - tsA;
    });

  return backfillPairEmails(rows);
}

async function buildChatThreadFallback(jobId) {
  const { data: jobRow, error: jobErr } = await supabaseAdmin
    .from('jobs')
    .select('*')
    .eq('id', jobId)
    .single();
  if (jobErr || !jobRow) return null;

  const [catRes, cpRes, workerRes, msgsRes, quotesRes, eventsRes, paymentsRes, reviewRes] =
    await Promise.all([
      jobRow.category_id
        ? supabaseAdmin.from('service_categories').select('id,name').eq('id', jobRow.category_id).maybeSingle()
        : Promise.resolve({ data: null }),
      supabaseAdmin
        .from('profiles')
        .select('id,full_name,email,phone,home_address,avatar_url,created_at')
        .eq('id', jobRow.customer_id)
        .maybeSingle(),
      jobRow.worker_id
        ? supabaseAdmin
            .from('workers')
            .select('*, category:service_categories(name)')
            .eq('id', jobRow.worker_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabaseAdmin
        .from('messages')
        .select('*')
        .eq('job_id', jobId)
        .order('created_at', { ascending: true }),
      supabaseAdmin
        .from('booking_quotations')
        .select('*')
        .eq('job_id', jobId)
        .order('version', { ascending: false }),
      supabaseAdmin
        .from('booking_events')
        .select('*')
        .eq('job_id', jobId)
        .order('created_at', { ascending: false }),
      supabaseAdmin
        .from('simulated_payment_transactions')
        .select('*')
        .eq('job_id', jobId)
        .order('created_at', { ascending: false })
        .then((r) => (r.error ? { data: [] } : r)),
      supabaseAdmin.from('reviews').select('*').eq('job_id', jobId).maybeSingle(),
    ]);

  let wp = null;
  if (workerRes.data?.user_id) {
    const { data: wpData } = await supabaseAdmin
      .from('profiles')
      .select('id,full_name,email,phone,avatar_url')
      .eq('id', workerRes.data.user_id)
      .maybeSingle();
    wp = wpData;
  }

  const profileIds = new Set([jobRow.customer_id]);
  if (workerRes.data?.user_id) profileIds.add(workerRes.data.user_id);
  for (const m of msgsRes.data || []) if (m.sender_id) profileIds.add(m.sender_id);
  for (const e of eventsRes.data || []) if (e.actor_id) profileIds.add(e.actor_id);

  const { data: allProfiles } = await supabaseAdmin
    .from('profiles')
    .select('id,full_name,email,avatar_url')
    .in('id', Array.from(profileIds));
  const pMap = new Map((allProfiles || []).map((p) => [p.id, p]));

  return {
    job: {
      ...jobRow,
      category_name: catRes.data?.name || null,
    },
    customer: cpRes.data || null,
    worker: workerRes.data
      ? {
          id: workerRes.data.id,
          user_id: workerRes.data.user_id,
          full_name: workerRes.data.full_name || jobRow.request_worker_name,
          email: wp?.email || null,
          phone: wp?.phone || workerRes.data.phone || null,
          avatar_url: workerRes.data.avatar_url || wp?.avatar_url || null,
          location_area: workerRes.data.location_area,
          hourly_rate_lkr: workerRes.data.hourly_rate_lkr,
          rating: workerRes.data.rating,
          completed_jobs: workerRes.data.completed_jobs,
          is_verified: workerRes.data.is_verified,
          is_available: workerRes.data.is_available,
          category_name: workerRes.data.category?.name || null,
        }
      : jobRow.request_worker_name
        ? { full_name: jobRow.request_worker_name }
        : null,
    messages: (msgsRes.data || []).map((m) => {
      const sp = pMap.get(m.sender_id) || {};
      return {
        ...m,
        sender_name: sp.full_name || null,
        sender_email: sp.email || null,
        sender_avatar_url: sp.avatar_url || null,
      };
    }),
    quotations: quotesRes.data || [],
    events: (eventsRes.data || []).map((e) => {
      const ap = pMap.get(e.actor_id) || {};
      return {
        ...e,
        actor_name: ap.full_name || null,
        actor_email: ap.email || null,
      };
    }),
    payments: paymentsRes.data || [],
    review: reviewRes.data || null,
  };
}

async function hydrateThreadPayload(thread) {
  if (!thread) return null;
  const missingIds = [];
  if (thread.customer?.id && !thread.customer?.email) missingIds.push(thread.customer.id);
  if (thread.worker?.user_id && !thread.worker?.email) missingIds.push(thread.worker.user_id);
  const resolved = await resolveEmailsForProfileIds(missingIds);

  if (thread.customer && !thread.customer.email && resolved.has(thread.customer.id)) {
    thread.customer.email = resolved.get(thread.customer.id);
  }
  if (thread.worker && !thread.worker.email && thread.worker.user_id && resolved.has(thread.worker.user_id)) {
    thread.worker.email = resolved.get(thread.worker.user_id);
  }

  const [issuePhotos, legacyPhotos, hydratedMessages] = await Promise.all([
    Promise.all(
      (Array.isArray(thread.job?.shared_issue_photos) ? thread.job.shared_issue_photos : []).map((u) =>
        resolveMediaUrl(u, ['direct-request-photos', 'job-attachments'])
      )
    ),
    Promise.all(
      (Array.isArray(thread.job?.photo_urls) ? thread.job.photo_urls : []).map((u) =>
        resolveMediaUrl(u, ['job-attachments', 'direct-request-photos'])
      )
    ),
    Promise.all(
      (Array.isArray(thread.messages) ? thread.messages : []).map(async (m) => ({
        ...m,
        media_signed_url: m.media_url
          ? await resolveMediaUrl(m.media_url, ['job-attachments', 'direct-request-photos', 'worker-media'])
          : null,
      }))
    ),
  ]);

  return {
    ...thread,
    job: {
      ...thread.job,
      shared_issue_photos_signed: issuePhotos.filter(Boolean),
      photo_urls_signed: legacyPhotos.filter(Boolean),
    },
    messages: hydratedMessages,
  };
}

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.headers.origin;
      const host = req.headers.host;
      if (origin && host) {
        try {
          if (new URL(origin).host !== host) {
            res.status(403).json({ error: 'Cross-origin request blocked.' });
            return;
          }
        } catch {
          res.status(403).json({ error: 'Invalid request origin.' });
          return;
        }
      }
    }
  }
  next();
});
app.use(express.json({ limit: '2mb' }));

// Health & config status
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    supabaseConfigured: Boolean(supabaseAdmin),
    passwordConfigured: Boolean(ADMIN_PASSWORD),
    clerkConfigured: Boolean(CLERK_SECRET_KEY),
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
    clerkConfigured: Boolean(CLERK_SECRET_KEY),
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
  const ip = getClientIp(req);
  if (isLoginRateLimited(ip)) {
    res.setHeader('Retry-After', String(Math.ceil(LOGIN_WINDOW_MS / 1000)));
    res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes and try again.' });
    return;
  }
  const { username, password } = req.body || {};
  if (!safeEqual(username || '', ADMIN_USERNAME) || !safeEqual(password || '', ADMIN_PASSWORD)) {
    recordFailedLogin(ip);
    res.status(401).json({ error: 'Invalid admin credentials.' });
    return;
  }
  loginAttempts.delete(ip);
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
// Helper: fetch & merge structured issue_reports + [Issue Reported] chat messages
async function loadMergedIssueReports() {
  let structured = [];
  try {
    const { data, error } = await supabaseAdmin.rpc('admin_list_issue_reports');
    if (!error && Array.isArray(data)) {
      structured = data;
    } else if (error && !isMissingRpcError(error)) {
      // Fallback to direct query if table exists without RPC
      const direct = await supabaseAdmin
        .from('issue_reports')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);
      if (!direct.error && Array.isArray(direct.data)) {
        structured = direct.data.map((ir) => ({ ...ir, source: 'issue_reports' }));
      }
    }
  } catch {
    structured = [];
  }

  const msgRes = await supabaseAdmin
    .from('messages')
    .select('id,job_id,sender_id,sender_role,body,created_at')
    .ilike('body', '[Issue Reported]%')
    .order('created_at', { ascending: false })
    .limit(200);

  const issueMessages = Array.isArray(msgRes.data) ? msgRes.data : [];

  const jobIds = [...new Set([
    ...structured.map((r) => r.job_id).filter(Boolean),
    ...issueMessages.map((m) => m.job_id).filter(Boolean),
  ])];

  const profileIds = [...new Set([
    ...structured.map((r) => r.reporter_id).filter(Boolean),
    ...issueMessages.map((m) => m.sender_id).filter(Boolean),
  ])];

  const [jobsRes, adminNoticesRes] = await Promise.all([
    jobIds.length
      ? supabaseAdmin
          .from('jobs')
          .select('id,title,status,area,customer_id,worker_id,request_worker_name')
          .in('id', jobIds)
      : Promise.resolve({ data: [] }),
    jobIds.length
      ? supabaseAdmin
          .from('messages')
          .select('job_id,created_at')
          .in('job_id', jobIds)
          .eq('sender_role', 'system')
      : Promise.resolve({ data: [] }),
  ]);

  const jobs = jobsRes.data || [];
  const jobMap = new Map(jobs.map((j) => [j.id, j]));
  const workerIds = [...new Set(jobs.map((j) => j.worker_id).filter(Boolean))];
  const workersRes = workerIds.length
    ? await supabaseAdmin.from('workers').select('id,user_id,full_name').in('id', workerIds)
    : { data: [] };
  const workerMap = new Map((workersRes.data || []).map((w) => [w.id, w]));

  for (const j of jobs) {
    if (j.customer_id) profileIds.push(j.customer_id);
    const w = workerMap.get(j.worker_id);
    if (w?.user_id) profileIds.push(w.user_id);
  }

  const uniqProfileIds = [...new Set(profileIds.filter(Boolean))];
  const profilesRes = uniqProfileIds.length
    ? await supabaseAdmin.from('profiles').select('id,full_name,email,phone').in('id', uniqProfileIds)
    : { data: [] };
  const profileMap = new Map((profilesRes.data || []).map((p) => [p.id, p]));

  const missingEmails = uniqProfileIds.filter((pid) => !profileMap.get(pid)?.email);
  const resolvedEmails = await resolveEmailsForProfileIds(missingEmails);
  const emailOf = (pid) => (pid ? profileMap.get(pid)?.email || resolvedEmails.get(pid) || null : null);

  const latestNoticeByJob = new Map();
  for (const nm of adminNoticesRes.data || []) {
    const ts = Date.parse(nm.created_at || '') || 0;
    if (ts > (latestNoticeByJob.get(nm.job_id) || 0)) {
      latestNoticeByJob.set(nm.job_id, ts);
    }
  }

  const enrichedStructured = structured.map((ir) => {
    const j = ir.job_id ? jobMap.get(ir.job_id) : null;
    const w = j?.worker_id ? workerMap.get(j.worker_id) : null;
    const rp = profileMap.get(ir.reporter_id);
    const cp = j?.customer_id ? profileMap.get(j.customer_id) : null;
    return {
      ...ir,
      source: 'issue_reports',
      job_title: ir.job_title || j?.title || 'Booking',
      job_status: ir.job_status || j?.status || null,
      job_area: ir.job_area || j?.area || null,
      reporter_name: ir.reporter_name || rp?.full_name || 'User',
      reporter_email: ir.reporter_email || emailOf(ir.reporter_id),
      reporter_phone: ir.reporter_phone || rp?.phone || null,
      customer_name: ir.customer_name || cp?.full_name || null,
      customer_email: ir.customer_email || emailOf(j?.customer_id),
      worker_name: ir.worker_name || w?.full_name || j?.request_worker_name || null,
      worker_email: ir.worker_email || emailOf(w?.user_id),
    };
  });

  // Dedupe chat [Issue Reported] messages already represented in issue_reports
  const synthesizedFromMessages = [];
  for (const m of issueMessages) {
    const stripped = String(m.body || '').replace(/^\[Issue Reported\]\s*/i, '').trim();
    const matchReason = stripped.match(/^\(([^)]+)\)\s*(.*)$/s);
    const reason = matchReason ? matchReason[1].trim() : 'Issue reported';
    const details = matchReason ? matchReason[2].trim() : stripped;
    const msgTs = Date.parse(m.created_at || '') || 0;

    const alreadyInStructured = enrichedStructured.some(
      (ir) =>
        ir.job_id === m.job_id &&
        ir.reporter_id === m.sender_id &&
        Math.abs((Date.parse(ir.created_at || '') || 0) - msgTs) < 120_000 &&
        (String(ir.details || '').trim() === details || String(ir.details || '').includes(details))
    );
    if (alreadyInStructured) continue;

    const j = m.job_id ? jobMap.get(m.job_id) : null;
    const w = j?.worker_id ? workerMap.get(j.worker_id) : null;
    const rp = profileMap.get(m.sender_id);
    const cp = j?.customer_id ? profileMap.get(j.customer_id) : null;
    const adminReplied = (latestNoticeByJob.get(m.job_id) || 0) > msgTs;

    synthesizedFromMessages.push({
      id: `msg:${m.id}`,
      source: 'message',
      job_id: m.job_id,
      job_title: j?.title || 'Booking Chat',
      job_status: j?.status || null,
      job_area: j?.area || null,
      reporter_id: m.sender_id,
      reporter_role: m.sender_role || 'customer',
      reporter_name: rp?.full_name || (m.sender_role === 'worker' ? w?.full_name : 'Customer') || 'User',
      reporter_email: emailOf(m.sender_id),
      reporter_phone: rp?.phone || null,
      customer_name: cp?.full_name || null,
      customer_email: emailOf(j?.customer_id),
      worker_name: w?.full_name || j?.request_worker_name || null,
      worker_email: emailOf(w?.user_id),
      reason,
      details,
      status: adminReplied ? 'investigating' : 'open',
      admin_note: adminReplied ? 'Admin notice sent in thread' : null,
      created_at: m.created_at,
      updated_at: m.created_at,
    });
  }

  return [...enrichedStructured, ...synthesizedFromMessages].sort(
    (a, b) => (Date.parse(b.created_at || '') || 0) - (Date.parse(a.created_at || '') || 0)
  );
}

app.get('/api/overview', requireAdminAuth, async (_req, res) => {
  if (!requireSupabase(res)) return;
  try {
    const [{ data, error }, reportsList] = await Promise.all([
      supabaseAdmin.rpc('admin_dashboard_overview'),
      loadMergedIssueReports().catch(() => []),
    ]);
    const openReportsCount = reportsList.filter((r) => r.status === 'open' || r.status === 'investigating').length;
    if (!error && data && typeof data.total_chats === 'number') {
      res.json({ ...data, open_reports: openReportsCount });
      return;
    }
    if (error && !isMissingRpcError(error)) {
      res.status(500).json({ error: error.message });
      return;
    }

    const [workersRes, profilesRes, jobsRes, msgsRes, reviewsRes, paymentsRes] = await Promise.all([
      supabaseAdmin.from('workers').select('id,is_verified,approved_at,rejected_at'),
      supabaseAdmin.from('profiles').select('id,role'),
      supabaseAdmin.from('jobs').select('id,status,is_direct_request'),
      supabaseAdmin.from('messages').select('job_id'),
      supabaseAdmin.from('reviews').select('id', { count: 'exact', head: true }),
      supabaseAdmin
        .from('simulated_payment_transactions')
        .select('amount_minor_units,outcome')
        .eq('outcome', 'succeeded')
        .then((r) => (r.error ? { data: [] } : r)),
    ]);

    const workers = workersRes.data || [];
    const profiles = profilesRes.data || [];
    const jobs = jobsRes.data || [];
    const msgs = msgsRes.data || [];
    const msgJobIds = new Set(msgs.map((m) => m.job_id));
    const totalChats = jobs.filter((j) => j.is_direct_request || msgJobIds.has(j.id)).length;
    const totalRevenueLkr = (paymentsRes.data || []).reduce(
      (sum, row) => sum + Number(row.amount_minor_units || 0) / 100,
      0
    );

    res.json({
      pending_workers: workers.filter((w) => !w.is_verified && !w.approved_at && !w.rejected_at).length,
      approved_workers: workers.filter((w) => w.is_verified && w.approved_at).length,
      rejected_workers: workers.filter((w) => w.rejected_at).length,
      total_customers: profiles.filter((p) => p.role === 'customer').length,
      total_workers_profiles: profiles.filter((p) => p.role === 'worker').length,
      total_admins: profiles.filter((p) => p.role === 'admin').length,
      total_bookings: jobs.length,
      active_bookings: jobs.filter((j) => !['completed', 'cancelled', 'rejected'].includes(j.status)).length,
      completed_bookings: jobs.filter((j) => j.status === 'completed').length,
      disputed_bookings: jobs.filter((j) => j.status === 'disputed').length,
      total_chats: totalChats,
      total_messages: msgs.length,
      total_reviews: reviewsRes.count || 0,
      total_revenue_lkr: Math.round(totalRevenueLkr * 100) / 100,
      open_reports: openReportsCount,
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
      const withEmails = await backfillMissingEmails(data);
      const hydrated = await Promise.all(withEmails.map(hydrateWorkerMedia));
      res.json(hydrated);
      return;
    }
    if (error && !isMissingRpcError(error)) {
      res.status(500).json({ error: error.message });
      return;
    }

    const { data: rows, error: rowsErr } = await supabaseAdmin
      .from('workers')
      .select('*, category:service_categories(id,slug,name), profile:profiles(email,phone,avatar_url,home_address)')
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
          email: w.profile?.email || null,
          phone: w.profile?.phone || w.phone || null,
          avatar_url: w.avatar_url || w.profile?.avatar_url || null,
          home_address: w.profile?.home_address || null,
          primary_category: w.category || null,
          additional_categories: [],
          verification,
        };
      })
      .filter((w) => status === 'all' || w.verification === status);

    const withEmails = await backfillMissingEmails(mapped);
    const hydrated = await Promise.all(withEmails.map(hydrateWorkerMedia));
    res.json(hydrated);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list workers' });
  }
});

// Approve / Reject worker application (with optional review note)
app.post('/api/workers/:id/review', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const { id } = req.params;
  const approve = Boolean(req.body?.approve);
  const reviewNote = typeof req.body?.review_note === 'string' ? req.body.review_note.trim() : '';

  try {
    let { error } = await supabaseAdmin.rpc('admin_review_worker', {
      target_worker: id,
      approve,
      review_note: reviewNote || null,
    });
    if (error && isMissingRpcError(error)) {
      const legacy = await supabaseAdmin.rpc('admin_review_worker', {
        target_worker: id,
        approve,
      });
      error = legacy.error;
      if (!error && reviewNote) {
        await supabaseAdmin
          .from('workers')
          .update({ admin_review_note: reviewNote, admin_reviewed_at: new Date().toISOString() })
          .eq('id', id);
      }
    }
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
      ? { is_verified: true, approved_at: now, rejected_at: null, admin_review_note: reviewNote || null, admin_reviewed_at: now }
      : { is_verified: false, approved_at: null, rejected_at: now, admin_review_note: reviewNote || null, admin_reviewed_at: now };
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

// Send feedback message to a worker requesting profile fixes (keeps application pending)
app.post('/api/workers/:id/feedback', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const { id } = req.params;
  const reviewNote = typeof req.body?.review_note === 'string' ? req.body.review_note.trim() : '';
  if (!reviewNote) {
    res.status(400).json({ error: 'Please enter a message for the worker.' });
    return;
  }

  try {
    const { error } = await supabaseAdmin.rpc('admin_send_worker_feedback', {
      target_worker: id,
      review_note: reviewNote,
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
      .update({
        admin_review_note: reviewNote,
        admin_reviewed_at: new Date().toISOString(),
        rejected_at: null,
      })
      .eq('id', id);
    if (updErr) {
      if (isMissingMigrationColumnError(updErr)) {
        res.status(503).json({
          error:
            'Database migration required: run supabase/migrations/20261207130000_worker_admin_review_notes.sql in your Supabase SQL Editor first.',
        });
        return;
      }
      res.status(400).json({ error: updErr.message });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to send feedback' });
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

// List bookings (enriched with customer/worker emails, avatars, quotes, message counts)
app.get('/api/bookings', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';
  try {
    const { data, error } = await supabaseAdmin.rpc('admin_list_bookings', {
      status_filter: status,
    });
    if (!error && Array.isArray(data) && (data.length === 0 || 'customer_email' in data[0])) {
      const enriched = await backfillPairEmails(data);
      res.json(enriched);
      return;
    }
    if (error && !isMissingRpcError(error)) {
      res.status(500).json({ error: error.message });
      return;
    }

    let query = supabaseAdmin
      .from('jobs')
      .select(
        'id,customer_id,worker_id,category_id,title,description,issue_description,status,booking_type,is_direct_request,area,address,hourly_rate_lkr,total_amount_lkr,payment_method,payment_status,scheduled_for,worker_accepted_at,rejection_reason,created_at,updated_at,request_worker_name'
      )
      .order('updated_at', { ascending: false })
      .limit(250);
    if (status !== 'all') query = query.eq('status', status);

    const [jobsRes, profilesRes, workersRes, catsRes, msgsRes, quotesRes] = await Promise.all([
      query,
      supabaseAdmin.from('profiles').select('id,full_name,email,phone,avatar_url'),
      supabaseAdmin.from('workers').select('id,user_id,full_name,phone,avatar_url,is_verified'),
      supabaseAdmin.from('service_categories').select('id,name'),
      supabaseAdmin.from('messages').select('job_id,created_at').order('created_at', { ascending: false }).limit(3000),
      supabaseAdmin.from('booking_quotations').select('job_id,total_lkr,decision,version').order('version', { ascending: false }).limit(1000),
    ]);

    if (jobsRes.error) {
      res.status(500).json({ error: jobsRes.error.message });
      return;
    }

    const pMap = new Map((profilesRes.data || []).map((p) => [p.id, p]));
    const wMap = new Map((workersRes.data || []).map((w) => [w.id, w]));
    const cMap = new Map((catsRes.data || []).map((c) => [c.id, c.name]));
    const msgCountMap = new Map();
    const lastMsgAtMap = new Map();
    for (const m of msgsRes.data || []) {
      msgCountMap.set(m.job_id, (msgCountMap.get(m.job_id) || 0) + 1);
      if (!lastMsgAtMap.has(m.job_id)) lastMsgAtMap.set(m.job_id, m.created_at);
    }
    const quoteMap = new Map();
    for (const q of quotesRes.data || []) {
      if (!quoteMap.has(q.job_id)) quoteMap.set(q.job_id, q);
    }

    const mapped = (jobsRes.data || []).map((j) => {
      const cp = pMap.get(j.customer_id) || {};
      const w = wMap.get(j.worker_id) || {};
      const wp = w.user_id ? pMap.get(w.user_id) || {} : {};
      const q = quoteMap.get(j.id) || {};
      return {
        ...j,
        customer_name: cp.full_name || null,
        customer_email: cp.email || null,
        customer_phone: cp.phone || null,
        customer_avatar_url: cp.avatar_url || null,
        worker_user_id: w.user_id || null,
        worker_name: w.full_name || j.request_worker_name || 'Unassigned',
        worker_email: wp.email || null,
        worker_phone: wp.phone || w.phone || null,
        worker_avatar_url: w.avatar_url || wp.avatar_url || null,
        worker_is_verified: Boolean(w.is_verified),
        category_name: cMap.get(j.category_id) || null,
        latest_quote_lkr: q.total_lkr ?? null,
        latest_quote_decision: q.decision ?? null,
        message_count: msgCountMap.get(j.id) || 0,
        last_message_at: lastMsgAtMap.get(j.id) || null,
      };
    });

    const enriched = await backfillPairEmails(mapped);
    res.json(enriched);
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

// List chats (conversations with participant emails, unread/message counts, latest quote)
app.get('/api/chats', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';
  try {
    const { data, error } = await supabaseAdmin.rpc('admin_list_chats', {
      status_filter: status,
    });
    if (!error && Array.isArray(data)) {
      const enriched = await backfillPairEmails(data);
      res.json(enriched);
      return;
    }
    if (error && !isMissingRpcError(error)) {
      res.status(500).json({ error: error.message });
      return;
    }
    const fallbackRows = await buildChatsFallback(status);
    res.json(fallbackRows);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list chats' });
  }
});

// Get full chat thread dossier (job + customer + worker + messages + quotations + events + payments)
app.get('/api/chats/:jobId', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const { jobId } = req.params;
  try {
    const { data, error } = await supabaseAdmin.rpc('admin_get_chat_thread', {
      target_job: jobId,
    });
    if (!error && data && data.job) {
      const hydrated = await hydrateThreadPayload(data);
      res.json(hydrated);
      return;
    }
    if (error && !isMissingRpcError(error)) {
      res.status(500).json({ error: error.message });
      return;
    }

    const fallback = await buildChatThreadFallback(jobId);
    if (!fallback) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    const hydrated = await hydrateThreadPayload(fallback);
    res.json(hydrated);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load chat thread' });
  }
});

// Send official admin system message into a chat thread
app.post('/api/chats/:jobId/message', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const { jobId } = req.params;
  const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  if (!body) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }

  try {
    const { data, error } = await supabaseAdmin.rpc('admin_send_system_message', {
      target_job: jobId,
      message_body: body,
    });
    if (!error) {
      res.json({ ok: true, id: data });
      return;
    }
    if (!isMissingRpcError(error)) {
      res.status(400).json({ error: error.message });
      return;
    }

    const [{ data: jobRow }, { data: adminProfile }] = await Promise.all([
      supabaseAdmin.from('jobs').select('id,customer_id').eq('id', jobId).maybeSingle(),
      supabaseAdmin.from('profiles').select('id').eq('role', 'admin').limit(1).maybeSingle(),
    ]);
    if (!jobRow) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const senderId = adminProfile?.id || jobRow.customer_id;
    const { data: inserted, error: insErr } = await supabaseAdmin
      .from('messages')
      .insert({
        job_id: jobId,
        sender_id: senderId,
        sender_role: 'system',
        message_type: 'status_update',
        body: `[Admin Notice] ${body}`,
        pre_acceptance_visible: true,
      })
      .select('id')
      .single();

    if (insErr) {
      res.status(400).json({ error: insErr.message });
      return;
    }
    await supabaseAdmin.from('jobs').update({ updated_at: new Date().toISOString() }).eq('id', jobId);
    res.json({ ok: true, id: inserted?.id });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to send admin notice' });
  }
});

// List payments
app.get('/api/payments', requireAdminAuth, async (_req, res) => {
  if (!requireSupabase(res)) return;
  try {
    const { data, error } = await supabaseAdmin.rpc('admin_list_payments');
    if (!error && Array.isArray(data)) {
      const enriched = await backfillPairEmails(data);
      res.json(enriched);
      return;
    }
    if (error && !isMissingRpcError(error)) {
      res.status(500).json({ error: error.message });
      return;
    }

    const { data: rows, error: rowsErr } = await supabaseAdmin
      .from('simulated_payment_transactions')
      .select('id,job_id,quotation_version,customer_id,stage,amount_minor_units,outcome,is_simulated,created_at')
      .order('created_at', { ascending: false })
      .limit(200);

    if (rowsErr) {
      res.json([]);
      return;
    }

    const [jobsRes, profilesRes, workersRes] = await Promise.all([
      supabaseAdmin.from('jobs').select('id,title,status,customer_id,worker_id,request_worker_name'),
      supabaseAdmin.from('profiles').select('id,full_name,email'),
      supabaseAdmin.from('workers').select('id,user_id,full_name'),
    ]);

    const jMap = new Map((jobsRes.data || []).map((j) => [j.id, j]));
    const pMap = new Map((profilesRes.data || []).map((p) => [p.id, p]));
    const wMap = new Map((workersRes.data || []).map((w) => [w.id, w]));

    const mapped = (rows || []).map((r) => {
      const j = jMap.get(r.job_id) || {};
      const cp = pMap.get(j.customer_id || r.customer_id) || {};
      const w = wMap.get(j.worker_id) || {};
      const wp = w.user_id ? pMap.get(w.user_id) || {} : {};
      return {
        ...r,
        job_title: j.title || '—',
        job_status: j.status || null,
        customer_id: j.customer_id || r.customer_id,
        customer_name: cp.full_name || null,
        customer_email: cp.email || null,
        worker_id: j.worker_id || null,
        worker_user_id: w.user_id || null,
        worker_name: w.full_name || j.request_worker_name || null,
        worker_email: wp.email || null,
      };
    });

    const enriched = await backfillPairEmails(mapped);
    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list payments' });
  }
});

// List users (profiles enriched with worker stats & job counts)
app.get('/api/users', requireAdminAuth, async (_req, res) => {
  if (!requireSupabase(res)) return;
  try {
    const { data: rpcData, error: rpcErr } = await supabaseAdmin.rpc('admin_list_users');
    if (!rpcErr && Array.isArray(rpcData) && (rpcData.length === 0 || 'jobs_as_customer' in rpcData[0])) {
      const withEmails = await backfillMissingEmails(rpcData);
      res.json(withEmails);
      return;
    }
    if (rpcErr && !isMissingRpcError(rpcErr)) {
      res.status(500).json({ error: rpcErr.message });
      return;
    }

    const [profilesRes, workersRes, catsRes, jobsRes] = await Promise.all([
      supabaseAdmin
        .from('profiles')
        .select('id,full_name,email,phone,home_address,avatar_url,role,role_selected,onboarding_completed,created_at,updated_at')
        .order('created_at', { ascending: false })
        .limit(300),
      supabaseAdmin
        .from('workers')
        .select('id,user_id,category_id,is_verified,is_available,rating,approved_at,created_at')
        .order('created_at', { ascending: false }),
      supabaseAdmin.from('service_categories').select('id,name'),
      supabaseAdmin.from('jobs').select('customer_id,worker_id'),
    ]);

    if (profilesRes.error) {
      res.status(500).json({ error: profilesRes.error.message });
      return;
    }

    const catMap = new Map((catsRes.data || []).map((c) => [c.id, c.name]));
    const workerByUser = new Map();
    for (const w of workersRes.data || []) {
      if (!w.user_id) continue;
      const existing = workerByUser.get(w.user_id);
      if (!existing || (w.is_verified && w.approved_at && !(existing.is_verified && existing.approved_at))) {
        workerByUser.set(w.user_id, w);
      }
    }

    const custJobCount = new Map();
    const workerJobCount = new Map();
    for (const j of jobsRes.data || []) {
      if (j.customer_id) custJobCount.set(j.customer_id, (custJobCount.get(j.customer_id) || 0) + 1);
      if (j.worker_id) workerJobCount.set(j.worker_id, (workerJobCount.get(j.worker_id) || 0) + 1);
    }

    const mapped = (profilesRes.data || []).map((p) => {
      const w = workerByUser.get(p.id);
      return {
        ...p,
        worker_id: w?.id || null,
        worker_verified: w ? Boolean(w.is_verified) : null,
        worker_available: w ? Boolean(w.is_available) : null,
        worker_rating: w?.rating ?? null,
        worker_category_name: w ? catMap.get(w.category_id) || null : null,
        jobs_as_customer: custJobCount.get(p.id) || 0,
        jobs_as_worker: w ? workerJobCount.get(w.id) || 0 : 0,
      };
    });

    const withEmails = await backfillMissingEmails(mapped);
    res.json(withEmails);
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

// List issue reports (merged structured reports + [Issue Reported] chat escalations)
app.get('/api/reports', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';
  try {
    const reports = await loadMergedIssueReports();
    const filtered =
      !statusFilter || statusFilter === 'all'
        ? reports
        : reports.filter((r) => r.status === statusFilter);
    res.json(filtered);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load issue reports' });
  }
});

// Update an issue report status and optionally send an official [Admin Notice] to the chat
app.patch('/api/reports/:id', requireAdminAuth, async (req, res) => {
  if (!requireSupabase(res)) return;
  const { id } = req.params;
  const { status, admin_note, job_id, send_notice } = req.body || {};

  try {
    if (!String(id).startsWith('msg:')) {
      const { error } = await supabaseAdmin.rpc('admin_update_issue_report', {
        target_report: id,
        new_status: status || 'investigating',
        note: admin_note || null,
      });
      if (error && !isMissingRpcError(error)) {
        res.status(400).json({ error: error.message });
        return;
      }
      if (error && isMissingRpcError(error)) {
        const patch = {
          status: status || 'investigating',
          updated_at: new Date().toISOString(),
          ...(admin_note ? { admin_note: String(admin_note).trim() } : {}),
          ...(status === 'resolved' || status === 'dismissed'
            ? { resolved_at: new Date().toISOString() }
            : {}),
        };
        const { error: updErr } = await supabaseAdmin.from('issue_reports').update(patch).eq('id', id);
        if (updErr) {
          res.status(400).json({ error: updErr.message });
          return;
        }
      }
    }

    if (send_notice && job_id && typeof admin_note === 'string' && admin_note.trim()) {
      const cleanNotice = admin_note.trim();
      const { error: rpcErr } = await supabaseAdmin.rpc('admin_send_system_message', {
        target_job: job_id,
        message_body: cleanNotice,
      });
      if (rpcErr) {
        const [{ data: jobRow }, { data: adminProfile }] = await Promise.all([
          supabaseAdmin.from('jobs').select('id,customer_id').eq('id', job_id).maybeSingle(),
          supabaseAdmin.from('profiles').select('id').eq('role', 'admin').limit(1).maybeSingle(),
        ]);
        if (jobRow) {
          await supabaseAdmin.from('messages').insert({
            job_id,
            sender_id: adminProfile?.id || jobRow.customer_id,
            sender_role: 'system',
            message_type: 'status_update',
            body: `[Admin Notice] ${cleanNotice}`,
            pre_acceptance_visible: true,
          });
          await supabaseAdmin.from('jobs').update({ updated_at: new Date().toISOString() }).eq('id', job_id);
        }
      }
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update issue report' });
  }
});

// Serve static Admin SPA
app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

async function isBaasAdminListening(port) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 900);
    const res = await fetch(`http://127.0.0.1:${port}/api/auth/me`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    return Boolean(data && typeof data.authenticated === 'boolean');
  } catch {
    return false;
  }
}

function startServer(port, attemptsLeft = 5) {
  const server = app.listen(port, () => {
    console.log(`Baas Admin Panel running at http://localhost:${port}`);
  });

  server.on('error', async (err) => {
    if (err && err.code === 'EADDRINUSE') {
      const alreadyBaas = await isBaasAdminListening(port);
      if (alreadyBaas) {
        console.log(`Baas Admin Panel is already running at http://localhost:${port}`);
        return;
      }
      if (attemptsLeft > 0) {
        const nextPort = port + 1;
        console.warn(`Port ${port} is busy — trying http://localhost:${nextPort}...`);
        startServer(nextPort, attemptsLeft - 1);
        return;
      }
      console.error(`Ports ${PORT}-${port} are all in use. Free a port or set PORT=<num> in admin/.env.`);
      process.exit(1);
    }
    console.error('Admin server failed to start:', err);
    process.exit(1);
  });
}

if (!process.env.VERCEL) {
  startServer(PORT);
}

export default app;
