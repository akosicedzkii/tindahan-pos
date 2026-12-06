import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';

type Bindings = {
  DB: D1Database;
  ASSETS: Fetcher;
};

type AuthUser = {
  id: number;
  email: string;
  store_name: string;
  is_admin: boolean;
  plan: 'trial' | 'monthly' | 'lifetime' | null;
  trial_ends_at: string | null;
  trial_days_left: number | null;
  trial_expired: boolean;
  needs_plan_selection: boolean;
  plan_payment_ref: string | null;
  plan_expires_at: string | null;
  plan_verified: boolean;
};

type Variables = {
  user: AuthUser;
};

const SESSION_COOKIE = 'tindahan_session';
const ADMIN_EMAIL = 'martinezcederic@gmail.com';

function buildAuthUser(row: {
  id: number;
  email: string;
  store_name: string;
  is_admin: number;
  plan?: string | null;
  trial_ends_at?: string | null;
  plan_payment_ref?: string | null;
  plan_expires_at?: string | null;
  plan_verified?: number | null;
}): AuthUser {
  const isAdmin = row.is_admin === 1 || row.email === ADMIN_EMAIL;
  if (isAdmin) {
    return {
      id: row.id,
      email: row.email,
      store_name: row.store_name,
      is_admin: true,
      plan: 'lifetime',
      trial_ends_at: null,
      trial_days_left: null,
      trial_expired: false,
      needs_plan_selection: false,
      plan_payment_ref: null,
      plan_expires_at: null,
      plan_verified: true,
    };
  }

  const plan = (row.plan as 'trial' | 'monthly' | 'lifetime' | null) ?? null;
  const trialEndsAt = row.trial_ends_at ?? null;
  let trialDaysLeft: number | null = null;
  let trialExpired = false;

  if (plan === 'trial' && trialEndsAt) {
    const endMs = Date.parse(trialEndsAt.replace(' ', 'T') + 'Z');
    const nowPhMs = Date.now() + 8 * 60 * 60 * 1000;
    const diffMs = endMs - nowPhMs;
    if (!Number.isNaN(endMs)) {
      trialExpired = diffMs <= 0;
      trialDaysLeft = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    }
  }

  return {
    id: row.id,
    email: row.email,
    store_name: row.store_name,
    is_admin: false,
    plan,
    trial_ends_at: trialEndsAt,
    trial_days_left: trialDaysLeft,
    trial_expired: trialExpired,
    needs_plan_selection: plan === null,
    plan_payment_ref: row.plan_payment_ref ?? null,
    plan_expires_at: row.plan_expires_at ?? null,
    plan_verified: row.plan_verified === 1,
  };
}

function generateResetCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes)
    .map((b) => chars[b % chars.length])
    .join('');
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const arr = new Uint8Array(hex.length / 2);
  for (let i = 0; i < arr.length; i++) {
    arr[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return arr;
}

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    key,
    256
  );
  return `${toHex(salt)}:${toHex(new Uint8Array(bits))}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [saltHex, hashHex] = stored.split(':');
  if (!saltHex || !hashHex) return false;
  const salt = fromHex(saltHex);
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    key,
    256
  );
  const derivedHex = toHex(new Uint8Array(bits));
  if (derivedHex.length !== hashHex.length) return false;
  let diff = 0;
  for (let i = 0; i < derivedHex.length; i++) {
    diff |= derivedHex.charCodeAt(i) ^ hashHex.charCodeAt(i);
  }
  return diff === 0;
}

function generateToken(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "worker-src 'self'",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join('; ');

function applySecurityHeaders(headers: Headers, isHttps: boolean) {
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  headers.set('Content-Security-Policy', CSP_POLICY);
  if (isHttps) {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
}

const authRateBuckets = new Map<string, { count: number; resetAt: number }>();
const resetFailCounts = new Map<string, number>();

function checkRateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = authRateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    authRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= max) return false;
  entry.count += 1;
  return true;
}

const app = new Hono<{ Bindings: Bindings; Variables: Variables }>();

app.use('*', async (c, next) => {
  await next();
  const isHttps = new URL(c.req.url).protocol === 'https:';
  applySecurityHeaders(c.res.headers, isHttps);
});

app.use('/api/auth/*', async (c, next) => {
  if (c.req.method === 'POST') {
    const ip = c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For') || 'unknown';
    const path = new URL(c.req.url).pathname;
    if (!checkRateLimit(`${ip}:${path}`, 15, 60_000)) {
      return c.json({ error: 'Too many requests. Please wait a minute and try again.' }, 429);
    }
  }
  await next();
});

app.get('/api/health', (c) => {
  return c.json({ ok: true, runtime: 'cloudflare-workers', timestamp: new Date().toISOString() });
});

// Auth endpoints
app.post('/api/auth/register', async (c) => {
  try {
    const body = await c.req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const storeName = String(body.store_name || '').trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return c.json({ error: 'Please enter a valid email address' }, 400);
    }
    if (password.length < 6) {
      return c.json({ error: 'Password must be at least 6 characters' }, 400);
    }
    if (!storeName) {
      return c.json({ error: 'Store name is required' }, 400);
    }

    const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first();
    if (existing) {
      return c.json({ error: 'An account with this email already exists' }, 409);
    }

    const isAdmin = email === ADMIN_EMAIL ? 1 : 0;
    const isActive = isAdmin ? 1 : 0;
    const passwordHash = await hashPassword(password);

    const res = await c.env.DB.prepare(
      'INSERT INTO users (email, store_name, password_hash, is_active, is_admin) VALUES (?, ?, ?, ?, ?)'
    )
      .bind(email, storeName, passwordHash, isActive, isAdmin)
      .run();

    const userId = res.meta.last_row_id;

    if (!isActive) {
      return c.json(
        {
          pending_activation: true,
          message:
            'Store account registered! Please wait for the administrator to activate your account before signing in.',
        },
        201
      );
    }

    const token = generateToken();
    await c.env.DB.prepare(
      "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+8 hours', '+30 days'))"
    )
      .bind(token, userId)
      .run();

    const isHttps = new URL(c.req.url).protocol === 'https:';
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: isHttps,
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });

    return c.json(
      { user: { id: userId, email, store_name: storeName, is_admin: true } },
      201
    );
  } catch {
    return c.json({ error: 'Registration failed' }, 500);
  }
});

app.post('/api/auth/login', async (c) => {
  try {
    const body = await c.req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!email || !password) {
      return c.json({ error: 'Email and password are required' }, 400);
    }

    const user = await c.env.DB.prepare(
      'SELECT id, email, store_name, password_hash, is_active, is_admin, plan, trial_ends_at, plan_payment_ref, plan_expires_at, plan_verified FROM users WHERE email = ?'
    )
      .bind(email)
      .first<{
        id: number;
        email: string;
        store_name: string;
        password_hash: string;
        is_active: number;
        is_admin: number;
        plan: string | null;
        trial_ends_at: string | null;
        plan_payment_ref: string | null;
        plan_expires_at: string | null;
        plan_verified: number;
      }>();

    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return c.json({ error: 'Invalid email or password' }, 401);
    }

    if (user.is_active !== 1) {
      return c.json(
        {
          error:
            'Your account is pending admin activation. Please contact the administrator (martinezcederic@gmail.com).',
        },
        403
      );
    }

    const token = generateToken();
    await c.env.DB.prepare(
      "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+8 hours', '+30 days'))"
    )
      .bind(token, user.id)
      .run();

    const isHttps = new URL(c.req.url).protocol === 'https:';
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: isHttps,
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });

    return c.json({
      user: buildAuthUser(user),
    });
  } catch {
    return c.json({ error: 'Sign in failed' }, 500);
  }
});

app.post('/api/auth/logout', async (c) => {
  const cookieToken = getCookie(c, SESSION_COOKIE);
  const authHeader = c.req.header('Authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const token = cookieToken || bearerToken;

  if (token) {
    await c.env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
  }
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

app.post('/api/auth/forgot-password', async (c) => {
  try {
    const body = await c.req.json();
    const email = String(body.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return c.json({ error: 'Please enter a valid email address' }, 400);
    }

    const user = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: number }>();

    if (user) {
      resetFailCounts.delete(email);
      const code = generateResetCode();
      await c.env.DB.prepare(
        "UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0"
      )
        .bind(user.id)
        .run();
      await c.env.DB.prepare(
        "INSERT INTO password_resets (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+8 hours', '+24 hours'))"
      )
        .bind(code, user.id)
        .run();
    }

    return c.json({
      ok: true,
      message:
        'Reset request recorded. Contact the administrator for your 6-character reset code, then enter it below.',
    });
  } catch {
    return c.json({ error: 'Request failed' }, 500);
  }
});

app.post('/api/auth/reset-password', async (c) => {
  try {
    const body = await c.req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const code = String(body.code || '').trim().toUpperCase();
    const newPassword = String(body.new_password || '');

    if (!email || !code) {
      return c.json({ error: 'Email and reset code are required' }, 400);
    }
    if (newPassword.length < 6) {
      return c.json({ error: 'New password must be at least 6 characters' }, 400);
    }

    const user = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: number }>();
    if (!user) {
      return c.json({ error: 'Invalid email or reset code' }, 400);
    }

    const resetRow = await c.env.DB.prepare(
      `SELECT token FROM password_resets
       WHERE token = ? AND user_id = ? AND used = 0 AND expires_at > datetime('now', '+8 hours')`
    )
      .bind(code, user.id)
      .first<{ token: string }>();

    if (!resetRow) {
      const fails = (resetFailCounts.get(email) || 0) + 1;
      resetFailCounts.set(email, fails);
      if (fails >= 5) {
        await c.env.DB.prepare(
          'UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0'
        )
          .bind(user.id)
          .run();
        resetFailCounts.delete(email);
        return c.json(
          { error: 'Too many invalid reset attempts. Please request a new reset code.' },
          429
        );
      }
      return c.json({ error: 'Invalid or expired reset code' }, 400);
    }

    resetFailCounts.delete(email);
    const newHash = await hashPassword(newPassword);
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(newHash, user.id),
      c.env.DB.prepare('UPDATE password_resets SET used = 1 WHERE token = ?').bind(code),
      c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
    ]);

    return c.json({ ok: true, message: 'Password updated! You can now sign in.' });
  } catch {
    return c.json({ error: 'Password reset failed' }, 500);
  }
});

app.get('/api/auth/me', async (c) => {
  const cookieToken = getCookie(c, SESSION_COOKIE);
  const authHeader = c.req.header('Authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const token = cookieToken || bearerToken;

  if (!token) return c.json({ error: 'Not authenticated' }, 401);

  const row = await c.env.DB.prepare(
    `SELECT u.id, u.email, u.store_name, u.is_active, u.is_admin, u.plan, u.trial_ends_at, u.plan_payment_ref, u.plan_expires_at, u.plan_verified
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > datetime('now', '+8 hours')`
  )
    .bind(token)
    .first<{
      id: number;
      email: string;
      store_name: string;
      is_active: number;
      is_admin: number;
      plan: string | null;
      trial_ends_at: string | null;
      plan_payment_ref: string | null;
      plan_expires_at: string | null;
      plan_verified: number;
    }>();

  if (!row || row.is_active !== 1) return c.json({ error: 'Session expired' }, 401);
  return c.json({
    user: buildAuthUser(row),
  });
});

app.post('/api/auth/select-plan', async (c) => {
  const cookieToken = getCookie(c, SESSION_COOKIE);
  const authHeader = c.req.header('Authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const token = cookieToken || bearerToken;

  if (!token) return c.json({ error: 'Authentication required' }, 401);

  const row = await c.env.DB.prepare(
    `SELECT u.id, u.email, u.store_name, u.is_active, u.is_admin, u.plan, u.trial_ends_at, u.plan_payment_ref, u.plan_expires_at, u.plan_verified
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > datetime('now', '+8 hours')`
  )
    .bind(token)
    .first<{
      id: number;
      email: string;
      store_name: string;
      is_active: number;
      is_admin: number;
      plan: string | null;
      trial_ends_at: string | null;
      plan_payment_ref: string | null;
      plan_expires_at: string | null;
      plan_verified: number;
    }>();

  if (!row || row.is_active !== 1) {
    return c.json({ error: 'Session expired or account deactivated.' }, 401);
  }

  const body = await c.req.json().catch(() => ({}));
  const plan = String(body.plan || '').trim();
  const paymentRef = body.payment_ref ? String(body.payment_ref).trim() : null;
  if (!['trial', 'monthly', 'lifetime'].includes(plan)) {
    return c.json({ error: 'Invalid plan selected' }, 400);
  }

  if (plan === 'trial') {
    if (row.trial_ends_at) {
      return c.json(
        {
          error:
            'Your 7-day free trial has already been used. Please choose Monthly (₱99/mo) or Lifetime (₱5,000).',
        },
        400
      );
    }
    await c.env.DB.prepare(
      "UPDATE users SET plan = 'trial', plan_selected_at = datetime('now', '+8 hours'), trial_ends_at = datetime('now', '+8 hours', '+7 days') WHERE id = ?"
    )
      .bind(row.id)
      .run();
  } else if (plan === 'monthly') {
    await c.env.DB.prepare(
      "UPDATE users SET plan = 'monthly', plan_selected_at = datetime('now', '+8 hours'), plan_payment_ref = ?, plan_expires_at = datetime('now', '+8 hours', '+30 days'), plan_verified = 0 WHERE id = ?"
    )
      .bind(paymentRef, row.id)
      .run();
  } else {
    await c.env.DB.prepare(
      "UPDATE users SET plan = 'lifetime', plan_selected_at = datetime('now', '+8 hours'), plan_payment_ref = ?, plan_expires_at = NULL, plan_verified = 0 WHERE id = ?"
    )
      .bind(paymentRef, row.id)
      .run();
  }

  const updated = await c.env.DB.prepare(
    'SELECT id, email, store_name, is_admin, plan, trial_ends_at, plan_payment_ref, plan_expires_at, plan_verified FROM users WHERE id = ?'
  )
    .bind(row.id)
    .first<{
      id: number;
      email: string;
      store_name: string;
      is_admin: number;
      plan: string | null;
      trial_ends_at: string | null;
      plan_payment_ref: string | null;
      plan_expires_at: string | null;
      plan_verified: number;
    }>();

  return c.json({ user: buildAuthUser(updated!) });
});

// Auth middleware for all store & admin API routes
app.use('/api/admin/*', authMiddleware);
app.use('/api/issues/*', authMiddleware);
app.use('/api/issues', authMiddleware);
app.use('/api/expenses/*', authMiddleware);
app.use('/api/expenses', authMiddleware);
app.use('/api/services/*', authMiddleware);
app.use('/api/services', authMiddleware);
app.use('/api/export/*', authMiddleware);
app.use('/api/dashboard', authMiddleware);
app.use('/api/products/*', authMiddleware);
app.use('/api/products', authMiddleware);
app.use('/api/sales/*', authMiddleware);
app.use('/api/sales', authMiddleware);
app.use('/api/utang/*', authMiddleware);
app.use('/api/utang', authMiddleware);

async function authMiddleware(
  c: {
    req: { url: string; header: (name: string) => string | undefined };
    env: Bindings;
    set: (key: 'user', val: AuthUser) => void;
    json: (data: unknown, status?: number) => Response;
  },
  next: () => Promise<void>
) {
  // @ts-expect-error Hono context typing
  const cookieToken = getCookie(c, SESSION_COOKIE);
  const authHeader = c.req.header('Authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const token = cookieToken || bearerToken;

  if (!token) {
    return c.json({ error: 'Authentication required' }, 401);
  }

  const row = await c.env.DB.prepare(
    `SELECT u.id, u.email, u.store_name, u.is_active, u.is_admin, u.plan, u.trial_ends_at, u.plan_payment_ref, u.plan_expires_at, u.plan_verified
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > datetime('now', '+8 hours')`
  )
    .bind(token)
    .first<{
      id: number;
      email: string;
      store_name: string;
      is_active: number;
      is_admin: number;
      plan: string | null;
      trial_ends_at: string | null;
      plan_payment_ref: string | null;
      plan_expires_at: string | null;
      plan_verified: number;
    }>();

  if (!row || row.is_active !== 1) {
    return c.json({ error: 'Session expired or account deactivated.' }, 401);
  }

  const authUser = buildAuthUser(row);
  const path = new URL(c.req.url).pathname;
  const isExempt = path.startsWith('/api/admin') || path.startsWith('/api/issues');

  if (!authUser.is_admin && !isExempt && (authUser.needs_plan_selection || authUser.trial_expired)) {
    return c.json(
      {
        error: authUser.trial_expired
          ? 'Your 7-day free trial has ended. Please choose Monthly (₱99/mo) or Lifetime (₱5,000).'
          : 'Please select a plan to continue.',
        plan_required: true,
      },
      402
    );
  }

  c.set('user', authUser);
  await next();
}

// Client Issue Reporting endpoints
app.get('/api/issues', async (c) => {
  const user = c.get('user');
  const res = await c.env.DB.prepare(
    'SELECT * FROM issue_reports WHERE user_id = ? ORDER BY id DESC'
  )
    .bind(user.id)
    .all();
  return c.json(res.results);
});

app.post('/api/issues', async (c) => {
  try {
    const user = c.get('user');
    const body = await c.req.json();
    const category = String(body.category || 'Bug').trim();
    const subject = String(body.subject || '').trim();
    const description = String(body.description || '').trim();

    if (!subject) return c.json({ error: 'Subject is required' }, 400);
    if (!description) return c.json({ error: 'Description is required' }, 400);

    const res = await c.env.DB.prepare(
      `INSERT INTO issue_reports (user_id, store_name, user_email, category, subject, description)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(user.id, user.store_name, user.email, category, subject, description)
      .run();

    const created = await c.env.DB.prepare('SELECT * FROM issue_reports WHERE id = ?')
      .bind(res.meta.last_row_id)
      .first();
    return c.json(created, 201);
  } catch (err: unknown) {
    return c.json({ error: err instanceof Error ? err.message : 'Failed to submit issue' }, 500);
  }
});

// Admin Portal endpoints
app.get('/api/admin/dashboard', async (c) => {
  const actor = c.get('user');
  if (!actor.is_admin) return c.json({ error: 'Admin access required' }, 403);
  const db = c.env.DB;

  const userStats = (await db
    .prepare(
      `SELECT
        COUNT(*) AS total_users,
        COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS active_users,
        COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS pending_users
       FROM users`
    )
    .first<Record<string, number>>()) || { total_users: 0, active_users: 0, pending_users: 0 };

  const resetRow = (await db
    .prepare(
      "SELECT COUNT(*) AS open_resets FROM password_resets WHERE used = 0 AND expires_at > datetime('now', '+8 hours')"
    )
    .first<{ open_resets: number }>()) || { open_resets: 0 };

  const productRow = (await db
    .prepare('SELECT COUNT(*) AS total_products FROM products')
    .first<{ total_products: number }>()) || { total_products: 0 };

  const salesStats = (await db
    .prepare(
      `SELECT
        COUNT(*) AS total_sales_count,
        COALESCE(SUM(total_amount), 0) AS total_gmv,
        COALESCE(SUM(total_amount - total_cost), 0) AS total_profit
       FROM sales WHERE status = 'completed'`
    )
    .first<Record<string, number>>()) || { total_sales_count: 0, total_gmv: 0, total_profit: 0 };

  const utangRow = (await db
    .prepare(
      "SELECT COALESCE(SUM(total_owed - paid_amount), 0) AS total_unpaid_utang FROM utang_records WHERE status != 'paid'"
    )
    .first<{ total_unpaid_utang: number }>()) || { total_unpaid_utang: 0 };

  const issueStats = (await db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END), 0) AS open_issues,
        COALESCE(SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END), 0) AS in_progress_issues,
        COALESCE(SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END), 0) AS resolved_issues
       FROM issue_reports`
    )
    .first<Record<string, number>>()) || { open_issues: 0, in_progress_issues: 0, resolved_issues: 0 };

  const topStoresRes = await db
    .prepare(
      `SELECT
        u.id,
        u.store_name,
        u.email,
        (SELECT COUNT(*) FROM products p WHERE p.user_id = u.id) AS product_count,
        (SELECT COUNT(*) FROM sales s WHERE s.user_id = u.id AND s.status = 'completed') AS sale_count,
        (SELECT COALESCE(SUM(s.total_amount), 0) FROM sales s WHERE s.user_id = u.id AND s.status = 'completed') AS total_revenue
       FROM users u
       WHERE u.is_active = 1
       ORDER BY total_revenue DESC, sale_count DESC
       LIMIT 5`
    )
    .all();

  const recentIssuesRes = await db
    .prepare(
      `SELECT * FROM issue_reports
       ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, id DESC
       LIMIT 6`
    )
    .all();

  return c.json({
    ...userStats,
    ...resetRow,
    ...productRow,
    ...salesStats,
    ...utangRow,
    ...issueStats,
    top_stores: topStoresRes.results,
    recent_issues: recentIssuesRes.results,
  });
});

app.get('/api/admin/issues', async (c) => {
  const actor = c.get('user');
  if (!actor.is_admin) return c.json({ error: 'Admin access required' }, 403);
  const status = c.req.query('status') || '';

  const where = status && status !== 'all' ? 'WHERE status = ?' : '';
  const stmt = c.env.DB.prepare(
    `SELECT * FROM issue_reports ${where}
     ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, id DESC`
  );
  const res = where ? await stmt.bind(status).all() : await stmt.all();
  return c.json(res.results);
});

app.put('/api/admin/issues/:id', async (c) => {
  const actor = c.get('user');
  if (!actor.is_admin) return c.json({ error: 'Admin access required' }, 403);
  const id = Number(c.req.param('id'));
  const body = await c.req.json();
  const status = String(body.status || 'open');
  const adminNote = body.admin_note !== undefined ? String(body.admin_note).trim() : null;

  if (!['open', 'in_progress', 'resolved'].includes(status)) {
    return c.json({ error: 'Invalid status' }, 400);
  }

  const existing = await c.env.DB.prepare('SELECT id FROM issue_reports WHERE id = ?')
    .bind(id)
    .first();
  if (!existing) return c.json({ error: 'Issue report not found' }, 404);

  await c.env.DB.prepare(
    "UPDATE issue_reports SET status = ?, admin_note = ?, updated_at = datetime('now', '+8 hours') WHERE id = ?"
  )
    .bind(status, adminNote || null, id)
    .run();

  const updated = await c.env.DB.prepare('SELECT * FROM issue_reports WHERE id = ?').bind(id).first();
  return c.json(updated);
});

app.get('/api/admin/users', async (c) => {
  const actor = c.get('user');
  if (!actor.is_admin) return c.json({ error: 'Admin access required' }, 403);

  const res = await c.env.DB.prepare(
    `SELECT
       u.id,
       u.email,
       u.store_name,
       u.is_active,
       u.is_admin,
       u.plan,
       u.trial_ends_at,
       u.plan_payment_ref,
       u.plan_expires_at,
       u.plan_verified,
       u.created_at,
       (SELECT COUNT(*) FROM products p WHERE p.user_id = u.id) AS product_count,
       (SELECT COUNT(*) FROM sales s WHERE s.user_id = u.id AND s.status = 'completed') AS sale_count,
       (SELECT pr.token FROM password_resets pr
        WHERE pr.user_id = u.id AND pr.used = 0 AND pr.expires_at > datetime('now', '+8 hours')
        ORDER BY pr.created_at DESC LIMIT 1) AS active_reset_code
     FROM users u
     ORDER BY u.is_active ASC, u.id DESC`
  ).all();

  return c.json(res.results);
});

app.post('/api/admin/users/:id/activate', async (c) => {
  const actor = c.get('user');
  if (!actor.is_admin) return c.json({ error: 'Admin access required' }, 403);
  const id = Number(c.req.param('id'));
  await c.env.DB.prepare('UPDATE users SET is_active = 1 WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
});

app.post('/api/admin/users/:id/plan', async (c) => {
  const actor = c.get('user');
  if (!actor.is_admin) return c.json({ error: 'Admin access required' }, 403);
  const id = Number(c.req.param('id'));
  const body = await c.req.json().catch(() => ({}));
  const plan = String(body.plan || '').trim();
  if (!['trial', 'monthly', 'lifetime'].includes(plan)) {
    return c.json({ error: 'Invalid plan' }, 400);
  }
  if (plan === 'trial') {
    await c.env.DB.prepare(
      "UPDATE users SET plan = 'trial', plan_selected_at = datetime('now', '+8 hours'), trial_ends_at = datetime('now', '+8 hours', '+7 days') WHERE id = ?"
    )
      .bind(id)
      .run();
  } else {
    await c.env.DB.prepare(
      "UPDATE users SET plan = ?, plan_selected_at = datetime('now', '+8 hours') WHERE id = ?"
    )
      .bind(plan, id)
      .run();
  }
  return c.json({ ok: true });
});

app.post('/api/admin/users/:id/verify-plan', async (c) => {
  const actor = c.get('user');
  if (!actor.is_admin) return c.json({ error: 'Admin access required' }, 403);
  const id = Number(c.req.param('id'));
  const target = await c.env.DB.prepare('SELECT plan FROM users WHERE id = ?')
    .bind(id)
    .first<{ plan: string | null }>();
  if (!target) return c.json({ error: 'User not found' }, 404);

  if (target.plan === 'monthly') {
    await c.env.DB.prepare(
      "UPDATE users SET plan_verified = 1, plan_expires_at = datetime('now', '+8 hours', '+30 days') WHERE id = ?"
    )
      .bind(id)
      .run();
  } else {
    await c.env.DB.prepare('UPDATE users SET plan_verified = 1 WHERE id = ?').bind(id).run();
  }
  return c.json({ ok: true });
});

app.post('/api/admin/users/:id/deactivate', async (c) => {
  const actor = c.get('user');
  if (!actor.is_admin) return c.json({ error: 'Admin access required' }, 403);
  const id = Number(c.req.param('id'));
  const target = await c.env.DB.prepare('SELECT email FROM users WHERE id = ?')
    .bind(id)
    .first<{ email: string }>();
  if (!target) return c.json({ error: 'User not found' }, 404);
  if (target.email === ADMIN_EMAIL) {
    return c.json({ error: 'Cannot deactivate the primary admin account' }, 400);
  }
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET is_active = 0 WHERE id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
  ]);
  return c.json({ ok: true });
});

app.post('/api/admin/users/:id/reset-password', async (c) => {
  const actor = c.get('user');
  if (!actor.is_admin) return c.json({ error: 'Admin access required' }, 403);
  const id = Number(c.req.param('id'));
  const body = await c.req.json().catch(() => ({}));

  const target = await c.env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(id).first();
  if (!target) return c.json({ error: 'User not found' }, 404);

  if (body.new_password) {
    const newPassword = String(body.new_password);
    if (newPassword.length < 6) {
      return c.json({ error: 'Password must be at least 6 characters' }, 400);
    }
    const newHash = await hashPassword(newPassword);
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(newHash, id),
      c.env.DB.prepare('UPDATE password_resets SET used = 1 WHERE user_id = ?').bind(id),
      c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
    ]);
    return c.json({ ok: true, mode: 'direct' });
  }

  const code = generateResetCode();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0').bind(id),
    c.env.DB.prepare(
      "INSERT INTO password_resets (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+8 hours', '+24 hours'))"
    ).bind(code, id),
  ]);
  return c.json({ ok: true, mode: 'code', reset_code: code });
});

app.delete('/api/admin/users/:id', async (c) => {
  const actor = c.get('user');
  if (!actor.is_admin) return c.json({ error: 'Admin access required' }, 403);
  const id = Number(c.req.param('id'));
  const target = await c.env.DB.prepare('SELECT email FROM users WHERE id = ?')
    .bind(id)
    .first<{ email: string }>();
  if (!target) return c.json({ error: 'User not found' }, 404);
  if (target.email === ADMIN_EMAIL) {
    return c.json({ error: 'Cannot delete the primary admin account' }, 400);
  }
  await c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
});

// Dashboard summary with Month & Year filtering
app.get('/api/dashboard', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const nowPht = new Date(Date.now() + 8 * 3600 * 1000);
  const currentYear = String(nowPht.getUTCFullYear());
  const yearParam = c.req.query('year') || currentYear;
  const monthParam = c.req.query('month') || 'all';

  const conditions: string[] = ['s.user_id = ?', "s.status = 'completed'"];
  const params: unknown[] = [user.id];

  if (yearParam !== 'all') {
    conditions.push("strftime('%Y', s.created_at) = ?");
    params.push(yearParam.padStart(4, '0'));
  }
  if (monthParam !== 'all') {
    conditions.push("strftime('%m', s.created_at) = ?");
    params.push(monthParam.padStart(2, '0'));
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const periodStats = (await db
    .prepare(
      `SELECT
        COALESCE(SUM(s.total_amount), 0) AS revenue,
        COALESCE(SUM(s.total_amount - s.total_cost), 0) AS profit,
        COALESCE(SUM(s.total_cost), 0) AS cost,
        COUNT(*) AS transaction_count,
        COALESCE(SUM(CASE WHEN s.payment_type = 'cash' THEN s.total_amount ELSE 0 END), 0) AS cash_total,
        COALESCE(SUM(CASE WHEN s.payment_type = 'utang' THEN s.total_amount ELSE 0 END), 0) AS utang_total,
        COALESCE(SUM(CASE WHEN s.payment_type = 'gcash' THEN s.total_amount ELSE 0 END), 0) AS gcash_total,
        COALESCE(SUM(CASE WHEN s.payment_type = 'maya' THEN s.total_amount ELSE 0 END), 0) AS maya_total,
        COALESCE(SUM(CASE WHEN s.payment_type = 'cash' THEN 1 ELSE 0 END), 0) AS cash_count,
        COALESCE(SUM(CASE WHEN s.payment_type = 'utang' THEN 1 ELSE 0 END), 0) AS utang_count,
        COALESCE(SUM(CASE WHEN s.payment_type = 'gcash' THEN 1 ELSE 0 END), 0) AS gcash_count,
        COALESCE(SUM(CASE WHEN s.payment_type = 'maya' THEN 1 ELSE 0 END), 0) AS maya_count
      FROM sales s ${whereClause}`
    )
    .bind(...params)
    .first<Record<string, number>>()) || {
    revenue: 0,
    profit: 0,
    cost: 0,
    transaction_count: 0,
    cash_total: 0,
    utang_total: 0,
    gcash_total: 0,
    maya_total: 0,
    cash_count: 0,
    utang_count: 0,
    gcash_count: 0,
    maya_count: 0,
  };

  // Period expenses & service fees
  const dateConds: string[] = ['user_id = ?'];
  const dateParams: unknown[] = [user.id];
  if (yearParam !== 'all') {
    dateConds.push("strftime('%Y', created_at) = ?");
    dateParams.push(yearParam.padStart(4, '0'));
  }
  if (monthParam !== 'all') {
    dateConds.push("strftime('%m', created_at) = ?");
    dateParams.push(monthParam.padStart(2, '0'));
  }
  const dateWhere = `WHERE ${dateConds.join(' AND ')}`;

  const expenseRow = (await db
    .prepare(`SELECT COALESCE(SUM(amount), 0) AS expenses_total FROM expenses ${dateWhere}`)
    .bind(...dateParams)
    .first<{ expenses_total: number }>()) || { expenses_total: 0 };

  const serviceRow = (await db
    .prepare(`SELECT COALESCE(SUM(fee), 0) AS service_fees_total FROM service_transactions ${dateWhere}`)
    .bind(...dateParams)
    .first<{ service_fees_total: number }>()) || { service_fees_total: 0 };

  const itemsSoldRow = (await db
    .prepare(
      `SELECT COALESCE(SUM(si.qty), 0) AS items_sold
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       ${whereClause}`
    )
    .bind(...params)
    .first<{ items_sold: number }>()) || { items_sold: 0 };

  const todayStats = (await db
    .prepare(
      `SELECT
        COALESCE(SUM(total_amount), 0) AS today_sales,
        COALESCE(SUM(total_amount - total_cost), 0) AS today_profit,
        COALESCE(SUM(CASE WHEN payment_type = 'cash' THEN total_amount ELSE 0 END), 0) AS today_cash_sales,
        COALESCE(SUM(CASE WHEN payment_type = 'gcash' THEN total_amount ELSE 0 END), 0) AS today_gcash_sales,
        COALESCE(SUM(CASE WHEN payment_type = 'maya' THEN total_amount ELSE 0 END), 0) AS today_maya_sales,
        COUNT(*) AS today_transactions
       FROM sales
       WHERE user_id = ? AND status = 'completed' AND date(created_at) = date('now', '+8 hours')`
    )
    .bind(user.id)
    .first<Record<string, number>>()) || {
    today_sales: 0,
    today_profit: 0,
    today_cash_sales: 0,
    today_gcash_sales: 0,
    today_maya_sales: 0,
    today_transactions: 0,
  };

  const todayExpensesRow = (await db
    .prepare(
      "SELECT COALESCE(SUM(amount), 0) AS today_expenses FROM expenses WHERE user_id = ? AND date(created_at) = date('now', '+8 hours')"
    )
    .bind(user.id)
    .first<{ today_expenses: number }>()) || { today_expenses: 0 };

  const todayServiceRow = (await db
    .prepare(
      "SELECT COALESCE(SUM(fee), 0) AS today_service_fees FROM service_transactions WHERE user_id = ? AND date(created_at) = date('now', '+8 hours')"
    )
    .bind(user.id)
    .first<{ today_service_fees: number }>()) || { today_service_fees: 0 };

  const todayUtangCollectedRow = (await db
    .prepare(
      `SELECT COALESCE(SUM(up.amount), 0) AS today_utang_collected
       FROM utang_payments up
       JOIN utang_records ur ON ur.id = up.utang_id
       WHERE ur.user_id = ? AND date(up.created_at) = date('now', '+8 hours')`
    )
    .bind(user.id)
    .first<{ today_utang_collected: number }>()) || { today_utang_collected: 0 };

  let chartMode: 'daily' | 'monthly' | 'yearly' = 'monthly';
  let chartData: unknown[] = [];
  if (yearParam !== 'all' && monthParam !== 'all') {
    chartMode = 'daily';
    const res = await db
      .prepare(
        `SELECT
          CAST(strftime('%d', s.created_at) AS INTEGER) AS label_num,
          strftime('%d', s.created_at) AS label,
          COALESCE(SUM(s.total_amount), 0) AS revenue,
          COALESCE(SUM(s.total_amount - s.total_cost), 0) AS profit,
          COUNT(*) AS count
         FROM sales s ${whereClause}
         GROUP BY label_num ORDER BY label_num ASC`
      )
      .bind(...params)
      .all();
    chartData = res.results;
  } else if (yearParam !== 'all') {
    chartMode = 'monthly';
    const res = await db
      .prepare(
        `SELECT
          CAST(strftime('%m', s.created_at) AS INTEGER) AS label_num,
          strftime('%m', s.created_at) AS label,
          COALESCE(SUM(s.total_amount), 0) AS revenue,
          COALESCE(SUM(s.total_amount - s.total_cost), 0) AS profit,
          COUNT(*) AS count
         FROM sales s ${whereClause}
         GROUP BY label_num ORDER BY label_num ASC`
      )
      .bind(...params)
      .all();
    chartData = res.results;
  } else {
    chartMode = 'yearly';
    const res = await db
      .prepare(
        `SELECT
          CAST(strftime('%Y', s.created_at) AS INTEGER) AS label_num,
          strftime('%Y', s.created_at) AS label,
          COALESCE(SUM(s.total_amount), 0) AS revenue,
          COALESCE(SUM(s.total_amount - s.total_cost), 0) AS profit,
          COUNT(*) AS count
         FROM sales s
         WHERE s.user_id = ? AND s.status = 'completed'
         GROUP BY label_num ORDER BY label_num ASC`
      )
      .bind(user.id)
      .all();
    chartData = res.results;
  }

  const topProductsRes = await db
    .prepare(
      `SELECT
        si.product_id,
        si.product_name,
        SUM(si.qty) AS units_sold,
        SUM(si.subtotal) AS revenue,
        SUM(si.subtotal - (si.unit_cost * si.qty)) AS profit
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       ${whereClause}
       GROUP BY si.product_id, si.product_name
       ORDER BY revenue DESC, units_sold DESC
       LIMIT 6`
    )
    .bind(...params)
    .all();

  const categoryRes = await db
    .prepare(
      `SELECT
        COALESCE(p.category, 'Tingi/Misc') AS category,
        SUM(si.qty) AS units_sold,
        SUM(si.subtotal) AS revenue
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       LEFT JOIN products p ON p.id = si.product_id
       ${whereClause}
       GROUP BY COALESCE(p.category, 'Tingi/Misc')
       ORDER BY revenue DESC`
    )
    .bind(...params)
    .all();

  const yearsRes = await db
    .prepare("SELECT DISTINCT strftime('%Y', created_at) AS y FROM sales WHERE user_id = ? ORDER BY y DESC")
    .bind(user.id)
    .all<{ y: string }>();
  const availableYears = Array.from(
    new Set([currentYear, ...yearsRes.results.map((r) => r.y).filter(Boolean)])
  ).sort((a, b) => Number(b) - Number(a));

  const utangSummary = (await db
    .prepare(
      `SELECT
        COALESCE(SUM(total_owed - paid_amount), 0) AS total_unpaid_utang,
        COUNT(*) AS active_utang_count
       FROM utang_records WHERE user_id = ? AND status != 'paid'`
    )
    .bind(user.id)
    .first<Record<string, number>>()) || { total_unpaid_utang: 0, active_utang_count: 0 };

  const inventoryStats = (await db
    .prepare(
      `SELECT
        COUNT(*) AS total_products,
        COALESCE(SUM(stock_qty), 0) AS total_units,
        COALESCE(SUM(stock_qty * cost_price), 0) AS total_cost_value,
        COALESCE(SUM(stock_qty * selling_price), 0) AS total_retail_value,
        COALESCE(SUM(CASE WHEN stock_qty <= 0 THEN 1 ELSE 0 END), 0) AS out_of_stock_count,
        COALESCE(SUM(CASE WHEN stock_qty > 0 AND stock_qty <= low_stock_threshold THEN 1 ELSE 0 END), 0) AS low_stock_count
       FROM products WHERE user_id = ?`
    )
    .bind(user.id)
    .first<Record<string, number>>()) || {
    total_products: 0,
    total_units: 0,
    total_cost_value: 0,
    total_retail_value: 0,
    out_of_stock_count: 0,
    low_stock_count: 0,
  };

  const lowStockRes = await db
    .prepare(
      `SELECT * FROM products
       WHERE user_id = ? AND stock_qty <= low_stock_threshold
       ORDER BY stock_qty ASC, name ASC LIMIT 15`
    )
    .bind(user.id)
    .all();

  const expiringSoonRes = await db
    .prepare(
      `SELECT * FROM products
       WHERE user_id = ? AND expiry_date IS NOT NULL AND expiry_date != ''
         AND date(expiry_date) <= date('now', '+8 hours', '+14 days')
       ORDER BY date(expiry_date) ASC, name ASC
       LIMIT 15`
    )
    .bind(user.id)
    .all();

  const recentSalesRes = await db
    .prepare(
      `SELECT s.*,
        (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) AS item_count
       FROM sales s ${whereClause}
       ORDER BY s.id DESC LIMIT 8`
    )
    .bind(...params)
    .all();

  const marginPct =
    periodStats.revenue > 0
      ? Number(((periodStats.profit / periodStats.revenue) * 100).toFixed(1))
      : 0;

  const netProfit = Number(
    (periodStats.profit + serviceRow.service_fees_total - expenseRow.expenses_total).toFixed(2)
  );

  const expectedDrawerCash = Number(
    (
      todayStats.today_cash_sales +
      todayUtangCollectedRow.today_utang_collected +
      todayServiceRow.today_service_fees -
      todayExpensesRow.today_expenses
    ).toFixed(2)
  );

  return c.json({
    filter: { year: yearParam, month: monthParam },
    availableYears,
    period: {
      ...periodStats,
      items_sold: itemsSoldRow.items_sold,
      margin_pct: marginPct,
      expenses_total: expenseRow.expenses_total,
      service_fees_total: serviceRow.service_fees_total,
      net_profit: netProfit,
    },
    today: todayStats,
    shiftSummary: {
      cash_sales: todayStats.today_cash_sales,
      gcash_sales: todayStats.today_gcash_sales,
      maya_sales: todayStats.today_maya_sales,
      utang_collected: todayUtangCollectedRow.today_utang_collected,
      service_fees: todayServiceRow.today_service_fees,
      expenses: todayExpensesRow.today_expenses,
      expected_drawer_cash: expectedDrawerCash,
    },
    chartMode,
    chartData,
    topProducts: topProductsRes.results,
    categoryBreakdown: categoryRes.results,
    ...utangSummary,
    ...inventoryStats,
    lowStockItems: lowStockRes.results,
    expiringSoonItems: expiringSoonRes.results,
    recentSales: recentSalesRes.results,
  });
});

// Products
async function attachAltBarcodes(
  db: D1Database,
  userId: number,
  products: Record<string, unknown>[]
) {
  if (products.length === 0) return products;
  const rows = await db
    .prepare('SELECT product_id, barcode FROM product_barcodes WHERE user_id = ?')
    .bind(userId)
    .all<{ product_id: number; barcode: string }>();
  const map = new Map<number, string[]>();
  for (const r of rows.results) {
    const arr = map.get(r.product_id) || [];
    arr.push(r.barcode);
    map.set(r.product_id, arr);
  }
  return products.map((p) => ({
    ...p,
    alt_barcodes: map.get(Number(p.id)) || [],
  }));
}

app.get('/api/products', async (c) => {
  const user = c.get('user');
  const search = c.req.query('search') || '';
  const category = c.req.query('category') || '';
  const lowStock = c.req.query('lowStock') || '';

  const conditions: string[] = ['user_id = ?'];
  const params: unknown[] = [user.id];

  if (search) {
    conditions.push(
      '(name LIKE ? OR barcode LIKE ? OR id IN (SELECT product_id FROM product_barcodes WHERE user_id = ? AND barcode LIKE ?))'
    );
    params.push(`%${search}%`, `%${search}%`, user.id, `%${search}%`);
  }
  if (category && category !== 'All') {
    conditions.push('category = ?');
    params.push(category);
  }
  if (lowStock === 'true') {
    conditions.push('stock_qty <= low_stock_threshold');
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const res = await c.env.DB.prepare(
    `SELECT * FROM products ${whereClause} ORDER BY is_pinned DESC, name ASC`
  )
    .bind(...params)
    .all<Record<string, unknown>>();
  const enriched = await attachAltBarcodes(c.env.DB, user.id, res.results);
  return c.json(enriched);
});

app.get('/api/products/barcode/:code', async (c) => {
  const user = c.get('user');
  const code = c.req.param('code').trim();
  let product = await c.env.DB.prepare('SELECT * FROM products WHERE user_id = ? AND barcode = ?')
    .bind(user.id, code)
    .first<Record<string, unknown>>();
  if (!product) {
    product = await c.env.DB.prepare(
      `SELECT p.* FROM products p
       JOIN product_barcodes pb ON pb.product_id = p.id
       WHERE pb.user_id = ? AND pb.barcode = ?`
    )
      .bind(user.id, code)
      .first<Record<string, unknown>>();
  }
  if (!product) {
    return c.json({ error: 'Product not found for this barcode/QR code' }, 404);
  }
  const [enriched] = await attachAltBarcodes(c.env.DB, user.id, [product]);
  return c.json(enriched);
});

app.post('/api/products', async (c) => {
  try {
    const user = c.get('user');
    const body = await c.req.json();
    const {
      name,
      barcode,
      alt_barcodes = [],
      category = 'Tingi/Misc',
      unit = 'pcs',
      cost_price = 0,
      selling_price = 0,
      stock_qty = 0,
      low_stock_threshold = 5,
      expiry_date = null,
      is_pinned = 0,
      parent_product_id = null,
      pack_size = null,
    } = body;

    if (!name || !String(name).trim()) {
      return c.json({ error: 'Product name is required' }, 400);
    }
    const cleanBarcode = barcode && String(barcode).trim() ? String(barcode).trim() : null;
    const cleanExpiry = expiry_date && String(expiry_date).trim() ? String(expiry_date).trim() : null;
    const qty = Math.max(0, Math.floor(Number(stock_qty) || 0));
    const pinnedVal = is_pinned ? 1 : 0;
    const parentIdVal = parent_product_id ? Number(parent_product_id) : null;
    const packSizeVal = pack_size && Number(pack_size) > 0 ? Math.floor(Number(pack_size)) : null;

    const res = await c.env.DB.prepare(
      `INSERT INTO products (user_id, name, barcode, category, unit, cost_price, selling_price, stock_qty, low_stock_threshold, expiry_date, is_pinned, parent_product_id, pack_size)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        user.id,
        String(name).trim(),
        cleanBarcode,
        String(category),
        String(unit),
        Number(cost_price) || 0,
        Number(selling_price) || 0,
        qty,
        Math.max(0, Math.floor(Number(low_stock_threshold) || 5)),
        cleanExpiry,
        pinnedVal,
        parentIdVal,
        packSizeVal
      )
      .run();

    const createdId = res.meta.last_row_id;
    const cleanAltBarcodes = Array.isArray(alt_barcodes)
      ? Array.from(
          new Set(
            alt_barcodes
              .map((b) => String(b || '').trim())
              .filter((b) => b && b !== cleanBarcode)
          )
        )
      : [];

    for (const alt of cleanAltBarcodes) {
      await c.env.DB.prepare(
        'INSERT INTO product_barcodes (user_id, product_id, barcode) VALUES (?, ?, ?)'
      )
        .bind(user.id, createdId, alt)
        .run();
    }

    if (qty > 0) {
      await c.env.DB.prepare(
        "INSERT INTO stock_movements (user_id, product_id, type, qty_change, note) VALUES (?, ?, 'in', ?, 'Initial stock')"
      )
        .bind(user.id, createdId, qty)
        .run();
    }

    const created = await c.env.DB.prepare('SELECT * FROM products WHERE id = ? AND user_id = ?')
      .bind(createdId, user.id)
      .first<Record<string, unknown>>();
    const [enriched] = await attachAltBarcodes(c.env.DB, user.id, created ? [created] : []);
    return c.json(enriched || created, 201);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('UNIQUE')) {
      return c.json({ error: 'A product with this barcode/QR code already exists in your store' }, 409);
    }
    return c.json({ error: msg }, 500);
  }
});

app.put('/api/products/:id', async (c) => {
  try {
    const user = c.get('user');
    const id = Number(c.req.param('id'));
    const existing = await c.env.DB.prepare('SELECT * FROM products WHERE id = ? AND user_id = ?')
      .bind(id, user.id)
      .first<Record<string, unknown>>();
    if (!existing) return c.json({ error: 'Product not found' }, 404);

    const body = await c.req.json();
    const name = body.name ?? existing.name;
    const barcode = body.barcode !== undefined ? body.barcode : existing.barcode;
    const category = body.category ?? existing.category;
    const unit = body.unit ?? existing.unit;
    const cost_price = body.cost_price ?? existing.cost_price;
    const selling_price = body.selling_price ?? existing.selling_price;
    const stock_qty = body.stock_qty ?? existing.stock_qty;
    const low_stock_threshold = body.low_stock_threshold ?? existing.low_stock_threshold;
    const expiry_date = body.expiry_date !== undefined ? body.expiry_date : existing.expiry_date;
    const is_pinned = body.is_pinned !== undefined ? (body.is_pinned ? 1 : 0) : existing.is_pinned;
    const parent_product_id =
      body.parent_product_id !== undefined
        ? body.parent_product_id
          ? Number(body.parent_product_id)
          : null
        : existing.parent_product_id;
    const pack_size =
      body.pack_size !== undefined
        ? body.pack_size && Number(body.pack_size) > 0
          ? Math.floor(Number(body.pack_size))
          : null
        : existing.pack_size;

    if (!String(name).trim()) return c.json({ error: 'Product name is required' }, 400);
    const cleanBarcode = barcode && String(barcode).trim() ? String(barcode).trim() : null;
    const cleanExpiry = expiry_date && String(expiry_date).trim() ? String(expiry_date).trim() : null;
    const newStock = Math.max(0, Math.floor(Number(stock_qty)));

    await c.env.DB.prepare(
      `UPDATE products
       SET name = ?, barcode = ?, category = ?, unit = ?, cost_price = ?, selling_price = ?,
           stock_qty = ?, low_stock_threshold = ?, expiry_date = ?, is_pinned = ?,
           parent_product_id = ?, pack_size = ?, updated_at = datetime('now', '+8 hours')
       WHERE id = ? AND user_id = ?`
    )
      .bind(
        String(name).trim(),
        cleanBarcode,
        String(category),
        String(unit),
        Number(cost_price) || 0,
        Number(selling_price) || 0,
        newStock,
        Math.max(0, Math.floor(Number(low_stock_threshold) || 0)),
        cleanExpiry,
        is_pinned,
        parent_product_id,
        pack_size,
        id,
        user.id
      )
      .run();

    if (Array.isArray(body.alt_barcodes)) {
      const cleanAltBarcodes = Array.from(
        new Set(
          body.alt_barcodes
            .map((b: unknown) => String(b || '').trim())
            .filter((b: string) => b && b !== cleanBarcode)
        )
      );
      await c.env.DB.prepare('DELETE FROM product_barcodes WHERE product_id = ? AND user_id = ?')
        .bind(id, user.id)
        .run();
      for (const alt of cleanAltBarcodes) {
        await c.env.DB.prepare(
          'INSERT INTO product_barcodes (user_id, product_id, barcode) VALUES (?, ?, ?)'
        )
          .bind(user.id, id, alt)
          .run();
      }
    }

    const oldStock = Number(existing.stock_qty) || 0;
    if (newStock !== oldStock) {
      await c.env.DB.prepare(
        "INSERT INTO stock_movements (user_id, product_id, type, qty_change, note) VALUES (?, ?, 'adjustment', ?, 'Edited product stock')"
      )
        .bind(user.id, id, newStock - oldStock)
        .run();
    }

    const updated = await c.env.DB.prepare('SELECT * FROM products WHERE id = ? AND user_id = ?')
      .bind(id, user.id)
      .first<Record<string, unknown>>();
    const [enriched] = await attachAltBarcodes(c.env.DB, user.id, updated ? [updated] : []);
    return c.json(enriched || updated);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('UNIQUE')) {
      return c.json({ error: 'A product with this barcode/QR code already exists in your store' }, 409);
    }
    return c.json({ error: msg }, 500);
  }
});

app.post('/api/products/:id/unpack', async (c) => {
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const child = await c.env.DB.prepare('SELECT * FROM products WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first<{ id: number; name: string; parent_product_id: number | null; pack_size: number | null }>();
  if (!child) return c.json({ error: 'Product not found' }, 404);
  if (!child.parent_product_id || !child.pack_size || child.pack_size <= 0) {
    return c.json({ error: 'No bulk pack configured for this item' }, 400);
  }

  const parent = await c.env.DB.prepare('SELECT * FROM products WHERE id = ? AND user_id = ?')
    .bind(child.parent_product_id, user.id)
    .first<{ id: number; name: string; stock_qty: number }>();
  if (!parent) return c.json({ error: 'Linked bulk pack product not found' }, 404);
  if (parent.stock_qty < 1) {
    return c.json({ error: `Out of stock on ${parent.name}` }, 400);
  }

  await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE products SET stock_qty = stock_qty - 1, updated_at = datetime('now', '+8 hours') WHERE id = ? AND user_id = ?"
    ).bind(parent.id, user.id),
    c.env.DB.prepare(
      "UPDATE products SET stock_qty = stock_qty + ?, updated_at = datetime('now', '+8 hours') WHERE id = ? AND user_id = ?"
    ).bind(child.pack_size, child.id, user.id),
    c.env.DB.prepare(
      "INSERT INTO stock_movements (user_id, product_id, type, qty_change, note) VALUES (?, ?, 'out', -1, ?)"
    ).bind(user.id, parent.id, `Unpacked into ${child.name}`),
    c.env.DB.prepare(
      "INSERT INTO stock_movements (user_id, product_id, type, qty_change, note) VALUES (?, ?, 'in', ?, ?)"
    ).bind(user.id, child.id, child.pack_size, `Opened 1 pack of ${parent.name}`),
  ]);

  const updated = await c.env.DB.prepare('SELECT * FROM products WHERE id = ? AND user_id = ?')
    .bind(child.id, user.id)
    .first<Record<string, unknown>>();
  const [enriched] = await attachAltBarcodes(c.env.DB, user.id, updated ? [updated] : []);
  return c.json(enriched || updated);
});

app.delete('/api/products/:id', async (c) => {
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const res = await c.env.DB.prepare('DELETE FROM products WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .run();
  if (res.meta.changes === 0) return c.json({ error: 'Product not found' }, 404);
  return c.json({ ok: true });
});

app.post('/api/products/:id/stock', async (c) => {
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const { type = 'in', qty, note = '' } = await c.req.json();
  const parsedQty = Math.floor(Number(qty));
  if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
    return c.json({ error: 'Quantity must be a positive integer' }, 400);
  }

  const existing = await c.env.DB.prepare('SELECT * FROM products WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first<{ stock_qty: number }>();
  if (!existing) return c.json({ error: 'Product not found' }, 404);

  let delta = parsedQty;
  let newStock = existing.stock_qty + parsedQty;
  if (type === 'out') {
    delta = -parsedQty;
    newStock = Math.max(0, existing.stock_qty - parsedQty);
  } else if (type === 'adjustment') {
    delta = parsedQty - existing.stock_qty;
    newStock = parsedQty;
  }

  await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE products SET stock_qty = ?, updated_at = datetime('now', '+8 hours') WHERE id = ? AND user_id = ?"
    ).bind(newStock, id, user.id),
    c.env.DB.prepare(
      'INSERT INTO stock_movements (user_id, product_id, type, qty_change, note) VALUES (?, ?, ?, ?, ?)'
    ).bind(user.id, id, type, delta, note || (type === 'in' ? 'Restock' : 'Stock adjustment')),
  ]);

  const updated = await c.env.DB.prepare('SELECT * FROM products WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first();
  return c.json(updated);
});

// Sales
app.get('/api/sales', async (c) => {
  const user = c.get('user');
  const paymentType = c.req.query('paymentType') || '';
  const status = c.req.query('status') || '';
  const year = c.req.query('year') || '';
  const month = c.req.query('month') || '';
  const limit = Math.min(200, Number(c.req.query('limit')) || 50);

  const conditions: string[] = ['s.user_id = ?'];
  const params: unknown[] = [user.id];

  if (paymentType && paymentType !== 'all') {
    conditions.push('s.payment_type = ?');
    params.push(paymentType);
  }
  if (status && status !== 'all') {
    conditions.push('s.status = ?');
    params.push(status);
  }
  if (year && year !== 'all') {
    conditions.push("strftime('%Y', s.created_at) = ?");
    params.push(String(year).padStart(4, '0'));
  }
  if (month && month !== 'all') {
    conditions.push("strftime('%m', s.created_at) = ?");
    params.push(String(month).padStart(2, '0'));
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const salesRes = await c.env.DB.prepare(
    `SELECT s.*,
      (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) AS item_count
     FROM sales s ${whereClause}
     ORDER BY s.id DESC LIMIT ?`
  )
    .bind(...params, limit)
    .all<{ id: number }>();

  const enriched = await Promise.all(
    salesRes.results.map(async (s) => {
      const itemsRes = await c.env.DB.prepare('SELECT * FROM sale_items WHERE sale_id = ?')
        .bind(s.id)
        .all();
      return { ...s, items: itemsRes.results };
    })
  );

  return c.json(enriched);
});

app.post('/api/sales', async (c) => {
  try {
    const user = c.get('user');
    const {
      items = [],
      payment_type = 'cash',
      payment_ref = '',
      cash_received = 0,
      customer_name = '',
      customer_phone = '',
      notes = '',
      due_date = null,
    } = await c.req.json();

    if (!Array.isArray(items) || items.length === 0) {
      return c.json({ error: 'Cart cannot be empty' }, 400);
    }
    if (!['cash', 'utang', 'gcash', 'maya'].includes(payment_type)) {
      return c.json({ error: 'Invalid payment type' }, 400);
    }
    if (payment_type === 'utang' && !String(customer_name).trim()) {
      return c.json({ error: 'Customer name is required for Utang' }, 400);
    }

    let totalAmount = 0;
    let totalCost = 0;
    const preparedItems: {
      product_id: number;
      product_name: string;
      qty: number;
      unit_price: number;
      unit_cost: number;
      subtotal: number;
    }[] = [];

    for (const item of items) {
      const qty = Math.floor(Number(item.qty));
      if (!Number.isFinite(qty) || qty <= 0) {
        return c.json({ error: 'Item quantity must be at least 1' }, 400);
      }
      const product = await c.env.DB.prepare('SELECT * FROM products WHERE id = ? AND user_id = ?')
        .bind(Number(item.product_id), user.id)
        .first<{ id: number; name: string; selling_price: number; cost_price: number; stock_qty: number }>();
      if (!product) {
        return c.json({ error: `Product #${item.product_id} not found` }, 400);
      }
      if (product.stock_qty < qty) {
        return c.json(
          { error: `Insufficient stock for ${product.name} (available: ${product.stock_qty})` },
          400
        );
      }

      const subtotal = Number((product.selling_price * qty).toFixed(2));
      const itemCost = Number((product.cost_price * qty).toFixed(2));
      totalAmount += subtotal;
      totalCost += itemCost;
      preparedItems.push({
        product_id: product.id,
        product_name: product.name,
        qty,
        unit_price: product.selling_price,
        unit_cost: product.cost_price,
        subtotal,
      });
    }

    totalAmount = Number(totalAmount.toFixed(2));
    totalCost = Number(totalCost.toFixed(2));

    let cashReceivedNum = Number(cash_received) || 0;
    let changeAmount = 0;
    if (payment_type === 'cash') {
      if (cashReceivedNum < totalAmount) {
        return c.json(
          {
            error: `Cash received (₱${cashReceivedNum.toFixed(2)}) is less than total (₱${totalAmount.toFixed(2)})`,
          },
          400
        );
      }
      changeAmount = Number((cashReceivedNum - totalAmount).toFixed(2));
    } else if (payment_type === 'gcash' || payment_type === 'maya') {
      cashReceivedNum = totalAmount;
      changeAmount = 0;
    } else {
      cashReceivedNum = 0;
    }

    const saleRes = await c.env.DB.prepare(
      `INSERT INTO sales (user_id, total_amount, total_cost, payment_type, payment_ref, cash_received, change_amount, customer_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        user.id,
        totalAmount,
        totalCost,
        payment_type,
        payment_ref ? String(payment_ref).trim() : null,
        cashReceivedNum,
        changeAmount,
        customer_name ? String(customer_name).trim() : null
      )
      .run();

    const saleId = saleRes.meta.last_row_id;

    const batchStmts: D1PreparedStatement[] = [];
    for (const pi of preparedItems) {
      batchStmts.push(
        c.env.DB.prepare(
          `INSERT INTO sale_items (sale_id, product_id, product_name, qty, unit_price, unit_cost, subtotal)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).bind(saleId, pi.product_id, pi.product_name, pi.qty, pi.unit_price, pi.unit_cost, pi.subtotal),
        c.env.DB.prepare(
          "UPDATE products SET stock_qty = stock_qty - ?, updated_at = datetime('now', '+8 hours') WHERE id = ? AND user_id = ?"
        ).bind(pi.qty, pi.product_id, user.id),
        c.env.DB.prepare(
          "INSERT INTO stock_movements (user_id, product_id, type, qty_change, note) VALUES (?, ?, 'sale', ?, ?)"
        ).bind(user.id, pi.product_id, -pi.qty, `Sale #${saleId}`)
      );
    }

    if (payment_type === 'utang') {
      const cleanDue = due_date && String(due_date).trim() ? String(due_date).trim() : null;
      batchStmts.push(
        c.env.DB.prepare(
          `INSERT INTO utang_records (user_id, customer_name, phone, total_owed, paid_amount, status, sale_id, notes, due_date)
           VALUES (?, ?, ?, ?, 0, 'unpaid', ?, ?, ?)`
        ).bind(
          user.id,
          String(customer_name).trim(),
          customer_phone ? String(customer_phone).trim() : null,
          totalAmount,
          saleId,
          notes ? String(notes).trim() : preparedItems.map((i) => `${i.qty}x ${i.product_name}`).join(', '),
          cleanDue
        )
      );
    }

    await c.env.DB.batch(batchStmts);

    const sale = await c.env.DB.prepare('SELECT * FROM sales WHERE id = ? AND user_id = ?')
      .bind(saleId, user.id)
      .first();
    const saleItems = await c.env.DB.prepare('SELECT * FROM sale_items WHERE sale_id = ?')
      .bind(saleId)
      .all();
    return c.json({ ...sale, items: saleItems.results }, 201);
  } catch (err: unknown) {
    return c.json({ error: err instanceof Error ? err.message : 'Checkout failed' }, 500);
  }
});

app.post('/api/sales/:id/cancel', async (c) => {
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const body = await c.req.json().catch(() => ({}));
  const reason = body?.reason ? String(body.reason).trim() : 'Cancelled by user';

  const sale = await c.env.DB.prepare('SELECT * FROM sales WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first<{ status: string; payment_type: string }>();
  if (!sale) return c.json({ error: 'Transaction not found' }, 404);
  if (sale.status === 'cancelled') return c.json({ error: 'Transaction is already cancelled' }, 400);

  const itemsRes = await c.env.DB.prepare('SELECT * FROM sale_items WHERE sale_id = ?')
    .bind(id)
    .all<{ product_id: number | null; qty: number }>();

  const stmts: D1PreparedStatement[] = [];
  for (const item of itemsRes.results) {
    if (item.product_id) {
      stmts.push(
        c.env.DB.prepare(
          "UPDATE products SET stock_qty = stock_qty + ?, updated_at = datetime('now', '+8 hours') WHERE id = ? AND user_id = ?"
        ).bind(item.qty, item.product_id, user.id),
        c.env.DB.prepare(
          "INSERT INTO stock_movements (user_id, product_id, type, qty_change, note) VALUES (?, ?, 'in', ?, ?)"
        ).bind(user.id, item.product_id, item.qty, `Cancelled Sale #${id}: ${reason}`)
      );
    }
  }

  if (sale.payment_type === 'utang') {
    stmts.push(
      c.env.DB.prepare('DELETE FROM utang_records WHERE sale_id = ? AND user_id = ?').bind(id, user.id)
    );
  }

  stmts.push(
    c.env.DB.prepare(
      "UPDATE sales SET status = 'cancelled', cancel_reason = ?, cancelled_at = datetime('now', '+8 hours') WHERE id = ? AND user_id = ?"
    ).bind(reason, id, user.id)
  );

  await c.env.DB.batch(stmts);

  const updated = await c.env.DB.prepare('SELECT * FROM sales WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first();
  return c.json({ ...updated, items: itemsRes.results });
});

// Utang
app.get('/api/utang', async (c) => {
  const user = c.get('user');
  const status = c.req.query('status') || '';
  const search = c.req.query('search') || '';
  const conditions: string[] = ['user_id = ?'];
  const params: unknown[] = [user.id];

  if (status && status !== 'all') {
    conditions.push('status = ?');
    params.push(status);
  }
  if (search) {
    conditions.push('(customer_name LIKE ? OR notes LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const res = await c.env.DB.prepare(
    `SELECT * FROM utang_records ${whereClause}
     ORDER BY CASE status WHEN 'unpaid' THEN 0 WHEN 'partial' THEN 1 ELSE 2 END, id DESC`
  )
    .bind(...params)
    .all<{ id: number; total_owed: number; paid_amount: number }>();

  const enriched = await Promise.all(
    res.results.map(async (r) => {
      const payments = await c.env.DB.prepare(
        'SELECT * FROM utang_payments WHERE utang_id = ? ORDER BY id DESC'
      )
        .bind(r.id)
        .all();
      return {
        ...r,
        balance: Number((r.total_owed - r.paid_amount).toFixed(2)),
        payments: payments.results,
      };
    })
  );

  return c.json(enriched);
});

app.post('/api/utang', async (c) => {
  const user = c.get('user');
  const { customer_name, phone = '', total_owed, notes = '', due_date = null } = await c.req.json();
  const amount = Number(total_owed);

  if (!customer_name || !String(customer_name).trim()) {
    return c.json({ error: 'Customer name is required' }, 400);
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return c.json({ error: 'Amount owed must be greater than 0' }, 400);
  }

  const cleanDue = due_date && String(due_date).trim() ? String(due_date).trim() : null;
  const res = await c.env.DB.prepare(
    `INSERT INTO utang_records (user_id, customer_name, phone, total_owed, paid_amount, status, notes, due_date)
     VALUES (?, ?, ?, ?, 0, 'unpaid', ?, ?)`
  )
    .bind(
      user.id,
      String(customer_name).trim(),
      phone ? String(phone).trim() : null,
      Number(amount.toFixed(2)),
      notes ? String(notes).trim() : null,
      cleanDue
    )
    .run();

  const created = await c.env.DB.prepare('SELECT * FROM utang_records WHERE id = ? AND user_id = ?')
    .bind(res.meta.last_row_id, user.id)
    .first<{ total_owed: number }>();
  return c.json({ ...created, balance: created?.total_owed ?? amount, payments: [] }, 201);
});

app.post('/api/utang/:id/payments', async (c) => {
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const { amount: rawAmount } = await c.req.json();
  const amount = Number(rawAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return c.json({ error: 'Payment amount must be greater than 0' }, 400);
  }

  const record = await c.env.DB.prepare('SELECT * FROM utang_records WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first<{ total_owed: number; paid_amount: number }>();
  if (!record) return c.json({ error: 'Utang record not found' }, 404);

  const remaining = Number((record.total_owed - record.paid_amount).toFixed(2));
  if (remaining <= 0) return c.json({ error: 'This utang is already fully paid' }, 400);

  const applied = Math.min(amount, remaining);
  const newPaid = Number((record.paid_amount + applied).toFixed(2));
  const newStatus = newPaid >= record.total_owed ? 'paid' : 'partial';

  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO utang_payments (utang_id, amount) VALUES (?, ?)').bind(id, applied),
    c.env.DB.prepare(
      "UPDATE utang_records SET paid_amount = ?, status = ?, updated_at = datetime('now', '+8 hours') WHERE id = ? AND user_id = ?"
    ).bind(newPaid, newStatus, id, user.id),
  ]);

  const updated = await c.env.DB.prepare('SELECT * FROM utang_records WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first<{ total_owed: number; paid_amount: number }>();
  const payments = await c.env.DB.prepare(
    'SELECT * FROM utang_payments WHERE utang_id = ? ORDER BY id DESC'
  )
    .bind(id)
    .all();

  return c.json({
    ...updated,
    balance: Number(((updated?.total_owed ?? 0) - (updated?.paid_amount ?? 0)).toFixed(2)),
    payments: payments.results,
  });
});

app.delete('/api/utang/:id', async (c) => {
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const res = await c.env.DB.prepare('DELETE FROM utang_records WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .run();
  if (res.meta.changes === 0) return c.json({ error: 'Utang record not found' }, 404);
  return c.json({ ok: true });
});

// Store Expenses (Gastos)
app.get('/api/expenses', async (c) => {
  const user = c.get('user');
  const year = c.req.query('year') || '';
  const month = c.req.query('month') || '';
  const conds: string[] = ['user_id = ?'];
  const params: unknown[] = [user.id];
  if (year && year !== 'all') {
    conds.push("strftime('%Y', created_at) = ?");
    params.push(String(year).padStart(4, '0'));
  }
  if (month && month !== 'all') {
    conds.push("strftime('%m', created_at) = ?");
    params.push(String(month).padStart(2, '0'));
  }
  const res = await c.env.DB.prepare(
    `SELECT * FROM expenses WHERE ${conds.join(' AND ')} ORDER BY id DESC LIMIT 200`
  )
    .bind(...params)
    .all();
  return c.json(res.results);
});

app.post('/api/expenses', async (c) => {
  const user = c.get('user');
  const { category = 'Restock/Bodega', description = '', amount } = await c.req.json();
  const amt = Number(amount);
  if (!String(description).trim()) return c.json({ error: 'Description is required' }, 400);
  if (!Number.isFinite(amt) || amt <= 0) {
    return c.json({ error: 'Amount must be greater than 0' }, 400);
  }
  const res = await c.env.DB.prepare(
    'INSERT INTO expenses (user_id, category, description, amount) VALUES (?, ?, ?, ?)'
  )
    .bind(user.id, String(category).trim(), String(description).trim(), Number(amt.toFixed(2)))
    .run();
  const created = await c.env.DB.prepare('SELECT * FROM expenses WHERE id = ?')
    .bind(res.meta.last_row_id)
    .first();
  return c.json(created, 201);
});

app.delete('/api/expenses/:id', async (c) => {
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const res = await c.env.DB.prepare('DELETE FROM expenses WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .run();
  if (res.meta.changes === 0) return c.json({ error: 'Expense not found' }, 404);
  return c.json({ ok: true });
});

// E-Load & GCash Cash-In / Cash-Out Services
app.get('/api/services', async (c) => {
  const user = c.get('user');
  const year = c.req.query('year') || '';
  const month = c.req.query('month') || '';
  const serviceType = c.req.query('type') || '';
  const conds: string[] = ['user_id = ?'];
  const params: unknown[] = [user.id];
  if (serviceType && serviceType !== 'all') {
    conds.push('service_type = ?');
    params.push(serviceType);
  }
  if (year && year !== 'all') {
    conds.push("strftime('%Y', created_at) = ?");
    params.push(String(year).padStart(4, '0'));
  }
  if (month && month !== 'all') {
    conds.push("strftime('%m', created_at) = ?");
    params.push(String(month).padStart(2, '0'));
  }
  const res = await c.env.DB.prepare(
    `SELECT * FROM service_transactions WHERE ${conds.join(' AND ')} ORDER BY id DESC LIMIT 200`
  )
    .bind(...params)
    .all();
  return c.json(res.results);
});

app.post('/api/services', async (c) => {
  const user = c.get('user');
  const {
    service_type = 'eload',
    provider_or_customer = '',
    amount,
    fee = 0,
    reference_no = '',
  } = await c.req.json();
  if (!['eload', 'gcash_in', 'gcash_out'].includes(service_type)) {
    return c.json({ error: 'Invalid service type' }, 400);
  }
  const amt = Number(amount);
  const feeAmt = Number(fee) || 0;
  if (!String(provider_or_customer).trim()) {
    return c.json({ error: 'Provider, number, or customer is required' }, 400);
  }
  if (!Number.isFinite(amt) || amt <= 0) {
    return c.json({ error: 'Amount must be greater than 0' }, 400);
  }
  const res = await c.env.DB.prepare(
    `INSERT INTO service_transactions (user_id, service_type, provider_or_customer, amount, fee, reference_no)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(
      user.id,
      service_type,
      String(provider_or_customer).trim(),
      Number(amt.toFixed(2)),
      Number(Math.max(0, feeAmt).toFixed(2)),
      reference_no ? String(reference_no).trim() : null
    )
    .run();
  const created = await c.env.DB.prepare('SELECT * FROM service_transactions WHERE id = ?')
    .bind(res.meta.last_row_id)
    .first();
  return c.json(created, 201);
});

app.delete('/api/services/:id', async (c) => {
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const res = await c.env.DB.prepare('DELETE FROM service_transactions WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .run();
  if (res.meta.changes === 0) return c.json({ error: 'Service transaction not found' }, 404);
  return c.json({ ok: true });
});

// CSV Export
function toCsv(headers: string[], rows: Record<string, unknown>[]): string {
  const esc = (v: unknown) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
}

app.get('/api/export/:type', async (c) => {
  const user = c.get('user');
  const type = c.req.param('type');

  let csv = '';
  let filename = `tindahan-${type}.csv`;

  if (type === 'products') {
    const res = await c.env.DB.prepare(
      'SELECT id, name, barcode, category, unit, cost_price, selling_price, stock_qty, low_stock_threshold, expiry_date, updated_at FROM products WHERE user_id = ? ORDER BY name ASC'
    )
      .bind(user.id)
      .all<Record<string, unknown>>();
    csv = toCsv(
      ['id', 'name', 'barcode', 'category', 'unit', 'cost_price', 'selling_price', 'stock_qty', 'low_stock_threshold', 'expiry_date', 'updated_at'],
      res.results
    );
  } else if (type === 'sales') {
    const res = await c.env.DB.prepare(
      'SELECT id, total_amount, total_cost, payment_type, payment_ref, cash_received, change_amount, customer_name, status, cancel_reason, created_at FROM sales WHERE user_id = ? ORDER BY id DESC'
    )
      .bind(user.id)
      .all<Record<string, unknown>>();
    csv = toCsv(
      ['id', 'total_amount', 'total_cost', 'payment_type', 'payment_ref', 'cash_received', 'change_amount', 'customer_name', 'status', 'cancel_reason', 'created_at'],
      res.results
    );
  } else if (type === 'utang') {
    const res = await c.env.DB.prepare(
      'SELECT id, customer_name, phone, total_owed, paid_amount, status, notes, created_at, updated_at FROM utang_records WHERE user_id = ? ORDER BY id DESC'
    )
      .bind(user.id)
      .all<Record<string, unknown>>();
    csv = toCsv(
      ['id', 'customer_name', 'phone', 'total_owed', 'paid_amount', 'status', 'notes', 'created_at', 'updated_at'],
      res.results
    );
  } else if (type === 'expenses') {
    const res = await c.env.DB.prepare(
      'SELECT id, category, description, amount, created_at FROM expenses WHERE user_id = ? ORDER BY id DESC'
    )
      .bind(user.id)
      .all<Record<string, unknown>>();
    csv = toCsv(['id', 'category', 'description', 'amount', 'created_at'], res.results);
  } else if (type === 'services') {
    const res = await c.env.DB.prepare(
      'SELECT id, service_type, provider_or_customer, amount, fee, reference_no, created_at FROM service_transactions WHERE user_id = ? ORDER BY id DESC'
    )
      .bind(user.id)
      .all<Record<string, unknown>>();
    csv = toCsv(
      ['id', 'service_type', 'provider_or_customer', 'amount', 'fee', 'reference_no', 'created_at'],
      res.results
    );
  } else {
    return c.json({ error: 'Unknown export type' }, 400);
  }

  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
});

// Serve static SPA assets for all non-API routes with security headers
app.all('*', async (c) => {
  const assetRes = await c.env.ASSETS.fetch(c.req.raw);
  const headers = new Headers(assetRes.headers);
  const isHttps = new URL(c.req.url).protocol === 'https:';
  applySecurityHeaders(headers, isHttps);
  return new Response(assetRes.body, {
    status: assetRes.status,
    statusText: assetRes.statusText,
    headers,
  });
});

export default app;
