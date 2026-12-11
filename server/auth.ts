import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

export const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'coreym.ga1988@gmail.com').trim().toLowerCase();

const SESSION_COOKIE_NAME = 'pp_session';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface SessionUser {
  uid: string;
  email: string;
  role: 'admin' | 'member' | 'fan' | 'user';
  banned: boolean;
  ageVerified: boolean;
  verified: boolean;
  tokenHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface SessionRequest extends Request {
  sessionUser?: SessionUser;
}

function sha256Hex(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

function hashPassword(password: string, salt?: string): { salt: string; hashHex: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const hashHex = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hashHex };
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

function hashOtpCode(code: string, salt?: string): { salt: string; hashHex: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const hashHex = crypto.scryptSync(code, actualSalt, 32).toString('hex');
  return { salt: actualSalt, hashHex };
}

function verifyOtpCodeHash(code: string, salt: string, expectedHex: string): boolean {
  const candidate = crypto.scryptSync(code, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie || '';
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || xfProto.includes('https');
}

function setSessionCookie(req: Request, res: Response, rawToken: string) {
  const securePart = isHttpsRequest(req) ? '; Secure; SameSite=None; Partitioned' : '; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; Max-Age=${Math.floor(THIRTY_DAYS_MS / 1000)}; HttpOnly${securePart}`
  );
}

function clearSessionCookie(req: Request, res: Response) {
  const securePart = isHttpsRequest(req) ? '; Secure; SameSite=None; Partitioned' : '; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly${securePart}`
  );
}

export function enforceCsrfHeader(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  if (req.headers['x-pressplay-client'] === '1') {
    next();
    return;
  }
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === String(host).split(',')[0].trim()) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }
  res.status(403).json({ error: 'Invalid request origin' });
}

export function isBrevoConfigured(): boolean {
  return Boolean(process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL);
}

function buildVerificationEmailHtml(
  code: string,
  copy?: { title?: string; intro?: string; footer?: string }
): string {
  const title = copy?.title || 'Verify Your Login';
  const intro =
    copy?.intro ||
    'Enter this 6-digit verification code to complete your sign-in. Your session will stay saved until you log out.';
  const footer =
    copy?.footer || 'This code expires in 10 minutes. If you did not request this code, you can ignore this email.';
  return `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#0a0a0f;color:#f0eee8;border:1px solid #1f3d2b;border-radius:12px;">
        <p style="font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#2bdc70;margin:0 0 8px;">Press Play Voice Studio</p>
        <h1 style="font-size:22px;margin:0 0 12px;">${title}</h1>
        <p style="font-size:14px;color:#b8b6c2;line-height:1.5;margin:0 0 20px;">${intro}</p>
        <div style="font-size:32px;font-weight:700;letter-spacing:0.35em;text-align:center;padding:16px;background:#12131c;border:1px solid #2bdc70;border-radius:8px;color:#7fff5f;margin-bottom:20px;">
          ${code}
        </div>
        <p style="font-size:12px;color:#8e8c99;margin:0;">${footer}</p>
      </div>
    `;
}

export async function sendViaBrevoApi(
  toEmail: string,
  code: string,
  copy?: { subject?: string; title?: string; intro?: string; footer?: string }
) {
  const apiKey = process.env.BREVO_API_KEY || '';
  const senderEmail = process.env.BREVO_SENDER_EMAIL || '';
  const senderName = process.env.BREVO_SENDER_NAME || 'Press Play Voice Studio';
  const subject = copy?.subject || 'Your Press Play Voice Studio Verification Code';

  const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
    },
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      to: [{ email: toEmail }],
      subject,
      textContent: `Your 6-digit Press Play Voice Studio verification code is: ${code}\n\nThis code expires in 10 minutes.`,
      htmlContent: buildVerificationEmailHtml(code, copy),
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Brevo API error (${resp.status}): ${errText.slice(0, 200)}`);
  }
}

export async function loadSessionUser(req: Request): Promise<SessionUser | null> {
  const cookies = parseCookies(req);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken || rawToken.length < 20) return null;

  const tokenHash = sha256Hex(rawToken);
  const now = Date.now();

  const res = await db.execute({
    sql: `SELECT s.token_hash, s.uid, s.email, s.verified, s.expires_at,
                 u.role, u.banned, u.age_verified, u.created_at, u.updated_at
          FROM sessions s
          JOIN users u ON u.uid = s.uid
          WHERE s.token_hash = ? AND s.expires_at > ?`,
    args: [tokenHash, now],
  });

  if (res.rows.length === 0) return null;
  const row = res.rows[0];
  return {
    uid: String(row.uid),
    email: String(row.email),
    role: (String(row.role || 'user') as SessionUser['role']),
    banned: Number(row.banned) === 1,
    ageVerified: Number(row.age_verified) === 1,
    verified: Number(row.verified) === 1,
    tokenHash: String(row.token_hash),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export async function attachSession(req: SessionRequest, _res: Response, next: NextFunction) {
  try {
    req.sessionUser = (await loadSessionUser(req)) || undefined;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireSession(req: SessionRequest, res: Response, next: NextFunction) {
  if (!req.sessionUser) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  next();
}

export function requireVerifiedSession(req: SessionRequest, res: Response, next: NextFunction) {
  if (!req.sessionUser) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (!req.sessionUser.verified) {
    res.status(403).json({ error: '6-digit email verification required' });
    return;
  }
  next();
}

async function createSessionForUser(
  req: Request,
  res: Response,
  uid: string,
  email: string,
  verified: boolean
): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(rawToken);
  const now = Date.now();
  await db.execute({
    sql: 'INSERT INTO sessions (token_hash, uid, email, verified, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    args: [tokenHash, uid, email.toLowerCase(), verified ? 1 : 0, now + THIRTY_DAYS_MS, now],
  });
  setSessionCookie(req, res, rawToken);
  return tokenHash;
}

async function getProfileByUid(uid: string) {
  const res = await db.execute({
    sql: 'SELECT * FROM public_profiles WHERE uid = ?',
    args: [uid],
  });
  if (res.rows.length === 0) return null;
  const r = res.rows[0];
  return {
    id: String(r.id),
    uid: String(r.uid),
    displayName: String(r.display_name),
    preferredCreditName: String(r.preferred_credit_name || ''),
    bio: String(r.bio || ''),
    avatarUrl: String(r.avatar_url || ''),
    coverImageUrl: String(r.cover_image_url || ''),
    location: String(r.location || ''),
    website: String(r.website || ''),
    resumeWebsite: String(r.resume_website || ''),
    demoReelUrl: String(r.demo_reel_url || ''),
    pricingInfo: String(r.pricing_info || ''),
    lookingFor: String(r.looking_for || ''),
    skills: safeJsonList(r.skills),
    voiceTags: safeJsonList(r.voice_tags),
    equipment: safeJsonList(r.equipment),
    interests: safeJsonList(r.interests),
    portfolioUrls: safeJsonList(r.portfolio_urls),
    isAvailable: Number(r.is_available) === 1,
    role: String(r.role || 'user'),
    ageVerified: Number(r.age_verified) === 1,
    submissionsCount: Number(r.submissions_count || 0),
    projectsCount: Number(r.projects_count || 0),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function safeJsonList(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

async function promoteOnVerifiedEmail(uid: string, email: string) {
  const normalized = email.toLowerCase();
  const nowIso = new Date().toISOString();

  // Check if this is the configured admin email
  if (normalized === ADMIN_EMAIL) {
    await db.batch(
      [
        { sql: "UPDATE users SET role = 'admin', updated_at = ? WHERE uid = ?", args: [nowIso, uid] },
        { sql: "UPDATE public_profiles SET role = 'admin', updated_at = ? WHERE uid = ?", args: [nowIso, uid] },
        {
          sql: 'INSERT INTO admins (id, uid, updated_at) VALUES (?, ?, ?) ON CONFLICT(uid) DO UPDATE SET updated_at = excluded.updated_at',
          args: [uid, uid, nowIso],
        },
      ],
      'write'
    );
    return;
  }

  // Auto-accept pending invites for this verified email
  const invRes = await db.execute({
    sql: "SELECT id, role FROM invites WHERE lower(email) = ? AND status = 'pending' LIMIT 5",
    args: [normalized],
  });
  for (const inv of invRes.rows) {
    const invitedRole = String(inv.role || 'member');
    await db.execute({
      sql: "UPDATE invites SET status = 'accepted' WHERE id = ?",
      args: [String(inv.id)],
    });
    if (invitedRole === 'admin' || invitedRole === 'member' || invitedRole === 'fan') {
      const userRes = await db.execute({ sql: 'SELECT role FROM users WHERE uid = ?', args: [uid] });
      const currentRole = String(userRes.rows[0]?.role || 'user');
      if (currentRole !== 'admin') {
        await db.batch(
          [
            { sql: 'UPDATE users SET role = ?, updated_at = ? WHERE uid = ?', args: [invitedRole, nowIso, uid] },
            {
              sql: 'UPDATE public_profiles SET role = ?, updated_at = ? WHERE uid = ?',
              args: [invitedRole, nowIso, uid],
            },
          ],
          'write'
        );
        if (invitedRole === 'admin') {
          await db.execute({
            sql: 'INSERT INTO admins (id, uid, updated_at) VALUES (?, ?, ?) ON CONFLICT(uid) DO UPDATE SET updated_at = excluded.updated_at',
            args: [uid, uid, nowIso],
          });
        }
      }
    }
  }
}

export function registerAuthRoutes(app: import('express').Express, jsonParser: import('express').RequestHandler) {
  app.get('/api/auth/me', async (req: SessionRequest, res: Response) => {
    const sessionUser = req.sessionUser;
    if (!sessionUser) {
      res.json({ authenticated: false, verified: false, pendingVerification: false });
      return;
    }

    if (!sessionUser.verified) {
      res.json({
        authenticated: false,
        verified: false,
        pendingVerification: true,
        pendingEmail: sessionUser.email,
        brevoConfigured: isBrevoConfigured(),
      });
      return;
    }

    const [profile, banRes] = await Promise.all([
      getProfileByUid(sessionUser.uid),
      db.execute({ sql: 'SELECT reason FROM banned_users WHERE uid = ?', args: [sessionUser.uid] }),
    ]);

    const banned = sessionUser.banned || banRes.rows.length > 0;
    const banReason = banRes.rows[0]?.reason ? String(banRes.rows[0].reason) : null;

    res.json({
      authenticated: true,
      verified: true,
      pendingVerification: false,
      pendingEmail: sessionUser.email,
      profile,
      userPrivate: {
        id: sessionUser.uid,
        uid: sessionUser.uid,
        email: sessionUser.email,
        role: sessionUser.role,
        ageVerified: sessionUser.ageVerified,
        banned,
        createdAt: sessionUser.createdAt,
        updatedAt: sessionUser.updatedAt,
      },
      banned,
      banReason,
    });
  });

  app.post('/api/auth/register', jsonParser, async (req: Request, res: Response) => {
    const displayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 80) : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!displayName) {
      res.status(400).json({ error: 'Display name is required.' });
      return;
    }
    if (!email || email.length > 200 || !EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    const existing = await db.execute({ sql: 'SELECT uid FROM users WHERE email = ?', args: [email] });
    if (existing.rows.length > 0) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in instead.' });
      return;
    }

    const uid = `u_${crypto.randomBytes(12).toString('hex')}`;
    const { salt, hashHex } = hashPassword(password);
    const nowIso = new Date().toISOString();

    await db.batch(
      [
        {
          sql: `INSERT INTO users (uid, email, password_hash, password_salt, role, age_verified, banned, created_at, updated_at)
                VALUES (?, ?, ?, ?, 'user', 0, 0, ?, ?)`,
          args: [uid, email, hashHex, salt, nowIso, nowIso],
        },
        {
          sql: `INSERT INTO public_profiles (id, uid, display_name, preferred_credit_name, role, is_available, age_verified, created_at, updated_at)
                VALUES (?, ?, ?, ?, 'user', 1, 0, ?, ?)`,
          args: [uid, uid, displayName, displayName, nowIso, nowIso],
        },
      ],
      'write'
    );

    await createSessionForUser(req, res, uid, email, false);
    res.status(201).json({ ok: true, verified: false, email });
  });

  app.post('/api/auth/login', jsonParser, async (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const userRes = await db.execute({
      sql: 'SELECT uid, email, password_hash, password_salt FROM users WHERE email = ?',
      args: [email],
    });
    if (userRes.rows.length === 0) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const row = userRes.rows[0];
    const ok = verifyPassword(password, String(row.password_salt), String(row.password_hash));
    if (!ok) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    await createSessionForUser(req, res, String(row.uid), String(row.email), false);
    res.json({ ok: true, verified: false, email: String(row.email) });
  });

  app.post('/api/auth/logout', async (req: SessionRequest, res: Response) => {
    if (req.sessionUser) {
      await db.execute({
        sql: 'DELETE FROM sessions WHERE token_hash = ?',
        args: [req.sessionUser.tokenHash],
      });
      await db.execute({
        sql: 'DELETE FROM otp_codes WHERE id = ?',
        args: [`login:${req.sessionUser.tokenHash}`],
      });
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // 6-Digit Login OTP Verification via Brevo
  app.get('/api/auth/otp/status', requireSession, (req: SessionRequest, res: Response) => {
    const user = req.sessionUser!;
    res.json({
      verified: user.verified,
      email: user.email,
      brevoConfigured: isBrevoConfigured(),
    });
  });

  app.post('/api/auth/otp/send', requireSession, async (req: SessionRequest, res: Response) => {
    const user = req.sessionUser!;
    if (user.verified) {
      res.json({ verified: true, sent: false, email: user.email });
      return;
    }

    const otpId = `login:${user.tokenHash}`;
    const existingRes = await db.execute({ sql: 'SELECT last_sent_at FROM otp_codes WHERE id = ?', args: [otpId] });
    if (existingRes.rows.length > 0) {
      const lastSentAt = Number(existingRes.rows[0].last_sent_at || 0);
      if (Date.now() - lastSentAt < RESEND_COOLDOWN_MS) {
        const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - lastSentAt)) / 1000);
        res.status(429).json({
          error: `Please wait ${waitSeconds}s before requesting a new code.`,
          waitSeconds,
        });
        return;
      }
    }

    if (!isBrevoConfigured()) {
      res.status(503).json({
        error: 'Brevo email verification is not configured. Set BREVO_API_KEY and BREVO_SENDER_EMAIL in environment variables.',
      });
      return;
    }

    const code = crypto.randomInt(100000, 1000000).toString();
    const { salt, hashHex } = hashOtpCode(code);
    const now = Date.now();

    await db.execute({
      sql: `INSERT INTO otp_codes (id, uid, target_email, purpose, salt, code_hash, expires_at, last_sent_at, attempts)
            VALUES (?, ?, ?, 'login', ?, ?, ?, ?, 0)
            ON CONFLICT(id) DO UPDATE SET
              target_email = excluded.target_email,
              salt = excluded.salt,
              code_hash = excluded.code_hash,
              expires_at = excluded.expires_at,
              last_sent_at = excluded.last_sent_at,
              attempts = 0`,
      args: [otpId, user.uid, user.email, salt, hashHex, now + OTP_TTL_MS, now],
    });

    try {
      await sendViaBrevoApi(user.email, code);
      res.json({ sent: true, delivery: 'email', email: user.email, expiresInMinutes: 10 });
    } catch (err) {
      await db.execute({ sql: 'DELETE FROM otp_codes WHERE id = ?', args: [otpId] });
      console.error('Brevo email send failed:', err);
      res.status(500).json({ error: 'Could not send verification email. Check Brevo settings.' });
    }
  });

  app.post('/api/auth/otp/verify', requireSession, jsonParser, async (req: SessionRequest, res: Response) => {
    const user = req.sessionUser!;
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Enter a valid 6-digit numeric code.' });
      return;
    }

    const otpId = `login:${user.tokenHash}`;
    const otpRes = await db.execute({ sql: 'SELECT * FROM otp_codes WHERE id = ?', args: [otpId] });
    if (otpRes.rows.length === 0) {
      res.status(400).json({ error: 'No active verification code found. Please request a new code.' });
      return;
    }

    const pending = otpRes.rows[0];
    if (Date.now() > Number(pending.expires_at)) {
      await db.execute({ sql: 'DELETE FROM otp_codes WHERE id = ?', args: [otpId] });
      res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
      return;
    }
    const attempts = Number(pending.attempts || 0);
    if (attempts >= MAX_OTP_ATTEMPTS) {
      await db.execute({ sql: 'DELETE FROM otp_codes WHERE id = ?', args: [otpId] });
      res.status(429).json({ error: 'Too many invalid attempts. Request a new code.' });
      return;
    }

    const matched = verifyOtpCodeHash(code, String(pending.salt), String(pending.code_hash));
    if (!matched) {
      const nextAttempts = attempts + 1;
      if (nextAttempts >= MAX_OTP_ATTEMPTS) {
        await db.execute({ sql: 'DELETE FROM otp_codes WHERE id = ?', args: [otpId] });
        res.status(429).json({ error: 'Too many invalid attempts. Please request a new code.' });
        return;
      }
      await db.execute({ sql: 'UPDATE otp_codes SET attempts = ? WHERE id = ?', args: [nextAttempts, otpId] });
      res.status(400).json({ error: `Incorrect code. ${MAX_OTP_ATTEMPTS - nextAttempts} attempts remaining.` });
      return;
    }

    await db.execute({ sql: 'DELETE FROM otp_codes WHERE id = ?', args: [otpId] });
    await db.execute({
      sql: 'UPDATE sessions SET verified = 1 WHERE token_hash = ?',
      args: [user.tokenHash],
    });
    await promoteOnVerifiedEmail(user.uid, user.email);

    res.json({ verified: true, email: user.email });
  });

  app.post('/api/auth/otp/logout', async (req: SessionRequest, res: Response) => {
    if (req.sessionUser) {
      await db.execute({ sql: 'DELETE FROM sessions WHERE token_hash = ?', args: [req.sessionUser.tokenHash] });
      await db.execute({ sql: 'DELETE FROM otp_codes WHERE id = ?', args: [`login:${req.sessionUser.tokenHash}`] });
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Email Change Verification (Dashboard Account Settings)
  app.post('/api/auth/email/send-change-code', requireVerifiedSession, jsonParser, async (req: SessionRequest, res: Response) => {
    const user = req.sessionUser!;
    const rawEmail = typeof req.body?.newEmail === 'string' ? req.body.newEmail.trim().toLowerCase() : '';
    if (!rawEmail || rawEmail.length > 200 || !EMAIL_REGEX.test(rawEmail)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (rawEmail === user.email) {
      res.status(400).json({ error: 'Enter a different email address than your current one.' });
      return;
    }

    const taken = await db.execute({ sql: 'SELECT uid FROM users WHERE email = ? AND uid != ?', args: [rawEmail, user.uid] });
    if (taken.rows.length > 0) {
      res.status(409).json({ error: 'That email address is already in use by another account.' });
      return;
    }

    const otpId = `email_change:${user.uid}`;
    const existingRes = await db.execute({ sql: 'SELECT last_sent_at FROM otp_codes WHERE id = ?', args: [otpId] });
    if (existingRes.rows.length > 0) {
      const lastSentAt = Number(existingRes.rows[0].last_sent_at || 0);
      if (Date.now() - lastSentAt < RESEND_COOLDOWN_MS) {
        const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - lastSentAt)) / 1000);
        res.status(429).json({ error: `Please wait ${waitSeconds}s before requesting another code.`, waitSeconds });
        return;
      }
    }

    if (!isBrevoConfigured()) {
      res.status(503).json({ error: 'Brevo email delivery is not configured on the server.' });
      return;
    }

    const code = crypto.randomInt(100000, 1000000).toString();
    const { salt, hashHex } = hashOtpCode(code);
    const now = Date.now();

    await db.execute({
      sql: `INSERT INTO otp_codes (id, uid, target_email, purpose, salt, code_hash, expires_at, last_sent_at, attempts)
            VALUES (?, ?, ?, 'email_change', ?, ?, ?, ?, 0)
            ON CONFLICT(id) DO UPDATE SET
              target_email = excluded.target_email,
              salt = excluded.salt,
              code_hash = excluded.code_hash,
              expires_at = excluded.expires_at,
              last_sent_at = excluded.last_sent_at,
              attempts = 0`,
      args: [otpId, user.uid, rawEmail, salt, hashHex, now + OTP_TTL_MS, now],
    });

    try {
      await sendViaBrevoApi(rawEmail, code, {
        subject: 'Confirm Your New Press Play Email Address',
        title: 'Confirm Email Change',
        intro: 'Enter this 6-digit verification code in your Dashboard Account settings to update your Press Play email address.',
        footer: 'This code expires in 10 minutes. You will use this new email to sign in and receive verification codes.',
      });
      res.json({ sent: true, email: rawEmail, expiresInMinutes: 10 });
    } catch (err) {
      await db.execute({ sql: 'DELETE FROM otp_codes WHERE id = ?', args: [otpId] });
      console.error('Brevo email change send failed:', err);
      res.status(500).json({ error: 'Could not send verification email to that address.' });
    }
  });

  app.post('/api/auth/email/confirm-change', requireVerifiedSession, jsonParser, async (req: SessionRequest, res: Response) => {
    const user = req.sessionUser!;
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Enter a valid 6-digit numeric code.' });
      return;
    }

    const otpId = `email_change:${user.uid}`;
    const otpRes = await db.execute({ sql: 'SELECT * FROM otp_codes WHERE id = ?', args: [otpId] });
    if (otpRes.rows.length === 0) {
      res.status(400).json({ error: 'No pending email change found. Request a verification code first.' });
      return;
    }

    const pending = otpRes.rows[0];
    if (Date.now() > Number(pending.expires_at)) {
      await db.execute({ sql: 'DELETE FROM otp_codes WHERE id = ?', args: [otpId] });
      res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
      return;
    }
    const attempts = Number(pending.attempts || 0);
    if (attempts >= MAX_OTP_ATTEMPTS) {
      await db.execute({ sql: 'DELETE FROM otp_codes WHERE id = ?', args: [otpId] });
      res.status(429).json({ error: 'Too many invalid attempts. Request a new code.' });
      return;
    }

    const matched = verifyOtpCodeHash(code, String(pending.salt), String(pending.code_hash));
    if (!matched) {
      const nextAttempts = attempts + 1;
      if (nextAttempts >= MAX_OTP_ATTEMPTS) {
        await db.execute({ sql: 'DELETE FROM otp_codes WHERE id = ?', args: [otpId] });
        res.status(429).json({ error: 'Too many invalid attempts. Please request a new code.' });
        return;
      }
      await db.execute({ sql: 'UPDATE otp_codes SET attempts = ? WHERE id = ?', args: [nextAttempts, otpId] });
      res.status(400).json({ error: `Incorrect code. ${MAX_OTP_ATTEMPTS - nextAttempts} attempts remaining.` });
      return;
    }

    const nextEmail = String(pending.target_email).toLowerCase();
    const taken = await db.execute({ sql: 'SELECT uid FROM users WHERE email = ? AND uid != ?', args: [nextEmail, user.uid] });
    if (taken.rows.length > 0) {
      res.status(409).json({ error: 'That email address is already in use.' });
      return;
    }

    const nowIso = new Date().toISOString();
    await db.batch(
      [
        { sql: 'DELETE FROM otp_codes WHERE id = ?', args: [otpId] },
        { sql: 'UPDATE users SET email = ?, updated_at = ? WHERE uid = ?', args: [nextEmail, nowIso, user.uid] },
        { sql: 'UPDATE sessions SET email = ? WHERE uid = ?', args: [nextEmail, user.uid] },
      ],
      'write'
    );

    res.json({ ok: true, email: nextEmail });
  });

  // Password Change (Logged-in Account Settings)
  app.post('/api/auth/password/change', requireVerifiedSession, jsonParser, async (req: SessionRequest, res: Response) => {
    const user = req.sessionUser!;
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'Enter your current password and a new password (6–128 chars).' });
      return;
    }

    const uRes = await db.execute({
      sql: 'SELECT password_hash, password_salt FROM users WHERE uid = ?',
      args: [user.uid],
    });
    if (uRes.rows.length === 0) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const ok = verifyPassword(currentPassword, String(uRes.rows[0].password_salt), String(uRes.rows[0].password_hash));
    if (!ok) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const { salt, hashHex } = hashPassword(newPassword);
    await db.execute({
      sql: 'UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE uid = ?',
      args: [hashHex, salt, new Date().toISOString(), user.uid],
    });
    res.json({ ok: true });
  });

  // Password Reset via Brevo 6-digit Code
  app.post('/api/auth/password/forgot', jsonParser, async (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || email.length > 200 || !EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }

    if (!isBrevoConfigured()) {
      res.status(503).json({ error: 'Brevo email delivery is not configured on the server.' });
      return;
    }

    const otpId = `pw_reset:${email}`;
    const existingRes = await db.execute({ sql: 'SELECT last_sent_at FROM otp_codes WHERE id = ?', args: [otpId] });
    if (existingRes.rows.length > 0) {
      const lastSentAt = Number(existingRes.rows[0].last_sent_at || 0);
      if (Date.now() - lastSentAt < RESEND_COOLDOWN_MS) {
        const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - lastSentAt)) / 1000);
        res.status(429).json({ error: `Please wait ${waitSeconds}s before requesting another reset code.` });
        return;
      }
    }

    const userRes = await db.execute({ sql: 'SELECT uid FROM users WHERE email = ?', args: [email] });
    if (userRes.rows.length === 0) {
      // Do not reveal whether the email exists
      res.json({ sent: true });
      return;
    }

    const code = crypto.randomInt(100000, 1000000).toString();
    const { salt, hashHex } = hashOtpCode(code);
    const now = Date.now();

    await db.execute({
      sql: `INSERT INTO otp_codes (id, uid, target_email, purpose, salt, code_hash, expires_at, last_sent_at, attempts)
            VALUES (?, ?, ?, 'password_reset', ?, ?, ?, ?, 0)
            ON CONFLICT(id) DO UPDATE SET
              salt = excluded.salt,
              code_hash = excluded.code_hash,
              expires_at = excluded.expires_at,
              last_sent_at = excluded.last_sent_at,
              attempts = 0`,
      args: [otpId, String(userRes.rows[0].uid), email, salt, hashHex, now + OTP_TTL_MS, now],
    });

    try {
      await sendViaBrevoApi(email, code, {
        subject: 'Reset Your Press Play Voice Studio Password',
        title: 'Password Reset Code',
        intro: 'Enter this 6-digit code in Press Play Voice Studio to set a new password.',
        footer: 'This code expires in 10 minutes. If you did not request a password reset, ignore this email.',
      });
      res.json({ sent: true });
    } catch (err) {
      await db.execute({ sql: 'DELETE FROM otp_codes WHERE id = ?', args: [otpId] });
      console.error('Brevo password reset email failed:', err);
      res.status(500).json({ error: 'Could not send password reset email.' });
    }
  });

  app.post('/api/auth/password/reset', jsonParser, async (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!EMAIL_REGEX.test(email) || !/^\d{6}$/.test(code) || newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'Enter a valid email, 6-digit code, and new password (6+ chars).' });
      return;
    }

    const otpId = `pw_reset:${email}`;
    const otpRes = await db.execute({ sql: 'SELECT * FROM otp_codes WHERE id = ?', args: [otpId] });
    if (otpRes.rows.length === 0) {
      res.status(400).json({ error: 'Invalid or expired reset code.' });
      return;
    }

    const pending = otpRes.rows[0];
    if (Date.now() > Number(pending.expires_at)) {
      await db.execute({ sql: 'DELETE FROM otp_codes WHERE id = ?', args: [otpId] });
      res.status(400).json({ error: 'Reset code expired. Request a new one.' });
      return;
    }
    const attempts = Number(pending.attempts || 0);
    if (attempts >= MAX_OTP_ATTEMPTS) {
      await db.execute({ sql: 'DELETE FROM otp_codes WHERE id = ?', args: [otpId] });
      res.status(429).json({ error: 'Too many invalid attempts. Request a new reset code.' });
      return;
    }

    const matched = verifyOtpCodeHash(code, String(pending.salt), String(pending.code_hash));
    if (!matched) {
      const nextAttempts = attempts + 1;
      await db.execute({ sql: 'UPDATE otp_codes SET attempts = ? WHERE id = ?', args: [nextAttempts, otpId] });
      res.status(400).json({ error: 'Incorrect reset code.' });
      return;
    }

    const uid = String(pending.uid || '');
    const { salt, hashHex } = hashPassword(newPassword);
    await db.batch(
      [
        { sql: 'DELETE FROM otp_codes WHERE id = ?', args: [otpId] },
        { sql: 'DELETE FROM sessions WHERE uid = ?', args: [uid] },
        {
          sql: 'UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE uid = ?',
          args: [hashHex, salt, new Date().toISOString(), uid],
        },
      ],
      'write'
    );

    res.json({ ok: true });
  });

  // Delete Account Permanently
  app.delete('/api/account', requireVerifiedSession, async (req: SessionRequest, res: Response) => {
    const user = req.sessionUser!;
    await db.batch(
      [
        { sql: 'DELETE FROM presence WHERE uid = ?', args: [user.uid] },
        { sql: 'DELETE FROM typing_indicators WHERE uid = ?', args: [user.uid] },
        { sql: 'DELETE FROM sessions WHERE uid = ?', args: [user.uid] },
        { sql: 'DELETE FROM admins WHERE uid = ?', args: [user.uid] },
        { sql: 'DELETE FROM public_profiles WHERE uid = ?', args: [user.uid] },
        { sql: 'DELETE FROM users WHERE uid = ?', args: [user.uid] },
      ],
      'write'
    );
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });
}
