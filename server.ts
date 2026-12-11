import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const UPLOAD_DIR = '/tmp/pressplay-uploads';
const VERIFIED_SESSIONS_FILE = '/tmp/pressplay-verified-sessions.json';
const CUSTOM_EMAILS_FILE = '/tmp/pressplay-user-emails.json';
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Read Firebase projectId from local config for cryptographic ID token verification
interface FirebaseAppletConfig {
  projectId?: string;
}
const firebaseConfigPath = fs.existsSync(path.resolve(__dirname, 'firebase-applet-config.json'))
  ? path.resolve(__dirname, 'firebase-applet-config.json')
  : path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfigRaw = fs.readFileSync(firebaseConfigPath, 'utf-8');
const firebaseAppletConfig = JSON.parse(firebaseConfigRaw) as FirebaseAppletConfig;
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || firebaseAppletConfig.projectId || '';

const MIME_TO_EXT: Record<string, string> = {
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/ogg': '.ogg',
  'audio/mp4': '.m4a',
  'audio/aac': '.aac',
  'audio/webm': '.weba',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
};

function sanitizeFileName(rawName: string, contentType: string): string {
  const base = path.basename(rawName || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
  const ext = path.extname(base).toLowerCase() || MIME_TO_EXT[contentType] || '';
  const stem = path.basename(base, path.extname(base)).slice(0, 60) || 'asset';
  const id = crypto.randomBytes(6).toString('hex');
  return `${Date.now()}_${id}_${stem}${ext}`;
}

// --- Firebase ID Token Verification via Google Public x509 Certificates ---
const CERT_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(CERT_URL);
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase signing certificates');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  cachedCerts = certs;
  certsExpiresAt = Date.now() + Math.max(60_000, maxAgeMs);
  return certs;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  authTime: number;
  signInProvider: string;
}

interface AuthedRequest extends Request {
  firebaseUser?: VerifiedFirebaseUser;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf-8')) as T;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid ID token format');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    email?: string;
    email_verified?: boolean;
    auth_time?: number;
    exp?: number;
    iat?: number;
    firebase?: { sign_in_provider?: string };
  }>(payloadB64);

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (!FIREBASE_PROJECT_ID || payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Invalid token audience');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Invalid token issuer');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (!payload.iat || payload.iat > nowSec + 120) {
    throw new Error('Token issued in the future');
  }
  if (!payload.sub || payload.sub.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(payload.sub)) {
    throw new Error('Invalid user subject');
  }
  const signInProvider = payload.firebase?.sign_in_provider || 'unknown';
  if (!payload.email || (payload.email_verified !== true && signInProvider !== 'password')) {
    throw new Error('Valid email address required');
  }
  if (!payload.auth_time || typeof payload.auth_time !== 'number') {
    throw new Error('Missing auth_time');
  }

  let certs = await getFirebasePublicCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    certsExpiresAt = 0;
    certs = await getFirebasePublicCerts();
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error('Unknown signing key');
  }

  const signature = Buffer.from(
    sigB64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (sigB64.length % 4)) % 4),
    'base64'
  );
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  if (!verifier.verify(certPem, signature)) {
    throw new Error('Invalid token signature');
  }

  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
    authTime: payload.auth_time,
    signInProvider,
  };
}

async function requireFirebaseUser(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Authorization bearer token' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Empty bearer token' });
    return;
  }
  try {
    req.firebaseUser = await verifyFirebaseIdToken(token);
    next();
  } catch (err) {
    res.status(401).json({ error: err instanceof Error ? err.message : 'Unauthorized' });
  }
}

// --- 6-Digit Email OTP & Persistent Verified Login Sessions ---
interface PendingOtp {
  salt: string;
  codeHashHex: string;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
}

interface PendingEmailChange extends PendingOtp {
  newEmail: string;
}

interface VerifiedSessionRecord {
  uid: string;
  authTime: number;
  email: string;
  verifiedAt: number;
}

const pendingOtps = new Map<string, PendingOtp>();
const pendingEmailChanges = new Map<string, PendingEmailChange>();
const verifiedSessions = new Map<string, VerifiedSessionRecord>();
const customUserEmails = new Map<string, string>();

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sessionKeyFor(user: VerifiedFirebaseUser): string {
  return `${user.uid}:${user.authTime}`;
}

function getTargetEmailForUser(user: VerifiedFirebaseUser): string {
  return customUserEmails.get(user.uid) || user.email;
}

function loadVerifiedSessions() {
  try {
    if (!fs.existsSync(VERIFIED_SESSIONS_FILE)) return;
    const raw = fs.readFileSync(VERIFIED_SESSIONS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, VerifiedSessionRecord>;
    const cutoff = Date.now() - THIRTY_DAYS_MS;
    for (const [key, rec] of Object.entries(parsed)) {
      if (rec && rec.verifiedAt > cutoff) {
        verifiedSessions.set(key, rec);
      }
    }
  } catch {
    // Start fresh if unreadable
  }
}

function persistVerifiedSessions() {
  try {
    const cutoff = Date.now() - THIRTY_DAYS_MS;
    const obj: Record<string, VerifiedSessionRecord> = {};
    for (const [key, rec] of verifiedSessions.entries()) {
      if (rec.verifiedAt > cutoff) {
        obj[key] = rec;
      } else {
        verifiedSessions.delete(key);
      }
    }
    fs.writeFileSync(VERIFIED_SESSIONS_FILE, JSON.stringify(obj), { mode: 0o600 });
  } catch (err) {
    console.error('Failed to persist verified sessions:', err);
  }
}

function loadCustomUserEmails() {
  try {
    if (!fs.existsSync(CUSTOM_EMAILS_FILE)) return;
    const raw = fs.readFileSync(CUSTOM_EMAILS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, string>;
    for (const [uid, email] of Object.entries(parsed)) {
      if (typeof email === 'string' && EMAIL_REGEX.test(email)) {
        customUserEmails.set(uid, email.toLowerCase());
      }
    }
  } catch {
    // Start fresh if unreadable
  }
}

function persistCustomUserEmails() {
  try {
    const obj: Record<string, string> = {};
    for (const [uid, email] of customUserEmails.entries()) {
      obj[uid] = email;
    }
    fs.writeFileSync(CUSTOM_EMAILS_FILE, JSON.stringify(obj), { mode: 0o600 });
  } catch (err) {
    console.error('Failed to persist custom user emails:', err);
  }
}

loadVerifiedSessions();
loadCustomUserEmails();

function isBrevoConfigured(): boolean {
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

async function sendViaBrevoApi(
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

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  const jsonParser = express.json({ limit: '16kb' });

  // OTP Verification Endpoints
  app.get('/api/auth/otp/status', requireFirebaseUser, (req: AuthedRequest, res: Response) => {
    const user = req.firebaseUser!;
    const key = sessionKeyFor(user);
    const targetEmail = getTargetEmailForUser(user);
    const saved = verifiedSessions.get(key);
    const verified = Boolean(saved && (saved.email === targetEmail || saved.email === user.email));
    res.json({
      verified,
      email: targetEmail,
      brevoConfigured: isBrevoConfigured(),
    });
  });

  app.post('/api/auth/otp/send', requireFirebaseUser, async (req: AuthedRequest, res: Response) => {
    const user = req.firebaseUser!;
    const key = sessionKeyFor(user);
    const targetEmail = getTargetEmailForUser(user);
    const saved = verifiedSessions.get(key);
    if (saved && (saved.email === targetEmail || saved.email === user.email)) {
      res.json({ verified: true, sent: false, email: targetEmail });
      return;
    }

    const existing = pendingOtps.get(key);
    if (existing && Date.now() - existing.lastSentAt < RESEND_COOLDOWN_MS) {
      const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - existing.lastSentAt)) / 1000);
      res.status(429).json({
        error: `Please wait ${waitSeconds}s before requesting a new code.`,
        waitSeconds,
      });
      return;
    }

    if (!isBrevoConfigured()) {
      res.status(503).json({
        error: 'Brevo email verification is not configured. Set BREVO_API_KEY and BREVO_SENDER_EMAIL in your environment variables.',
      });
      return;
    }

    const code = crypto.randomInt(100000, 1000000).toString();
    const salt = crypto.randomBytes(16).toString('hex');
    const codeHashHex = crypto.scryptSync(code, salt, 32).toString('hex');

    pendingOtps.set(key, {
      salt,
      codeHashHex,
      expiresAt: Date.now() + OTP_TTL_MS,
      lastSentAt: Date.now(),
      attempts: 0,
    });

    try {
      await sendViaBrevoApi(targetEmail, code);
      res.json({ sent: true, delivery: 'email', email: targetEmail, expiresInMinutes: 10 });
    } catch (err) {
      pendingOtps.delete(key);
      console.error('Brevo email send failed:', err);
      res.status(500).json({ error: 'Could not send verification email. Check Brevo settings.' });
    }
  });

  app.post('/api/auth/otp/verify', requireFirebaseUser, jsonParser, (req: AuthedRequest, res: Response) => {
    const user = req.firebaseUser!;
    const key = sessionKeyFor(user);
    const targetEmail = getTargetEmailForUser(user);
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Enter a valid 6-digit numeric code.' });
      return;
    }

    const pending = pendingOtps.get(key);
    if (!pending) {
      res.status(400).json({ error: 'No active verification code found. Please request a new code.' });
      return;
    }
    if (Date.now() > pending.expiresAt) {
      pendingOtps.delete(key);
      res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
      return;
    }
    if (pending.attempts >= MAX_OTP_ATTEMPTS) {
      pendingOtps.delete(key);
      res.status(429).json({ error: 'Too many invalid attempts. Request a new code.' });
      return;
    }

    const candidateHash = crypto.scryptSync(code, pending.salt, 32);
    const expectedHash = Buffer.from(pending.codeHashHex, 'hex');
    const matched =
      candidateHash.length === expectedHash.length && crypto.timingSafeEqual(candidateHash, expectedHash);

    if (!matched) {
      pending.attempts += 1;
      if (pending.attempts >= MAX_OTP_ATTEMPTS) {
        pendingOtps.delete(key);
        res.status(429).json({ error: 'Too many invalid attempts. Please request a new code.' });
        return;
      }
      res.status(400).json({
        error: `Incorrect code. ${MAX_OTP_ATTEMPTS - pending.attempts} attempts remaining.`,
      });
      return;
    }

    pendingOtps.delete(key);
    verifiedSessions.set(key, {
      uid: user.uid,
      authTime: user.authTime,
      email: targetEmail,
      verifiedAt: Date.now(),
    });
    persistVerifiedSessions();

    res.json({ verified: true, email: targetEmail });
  });

  app.post('/api/auth/otp/logout', requireFirebaseUser, (req: AuthedRequest, res: Response) => {
    const user = req.firebaseUser!;
    const key = sessionKeyFor(user);
    pendingOtps.delete(key);
    verifiedSessions.delete(key);
    persistVerifiedSessions();
    res.json({ ok: true });
  });

  // Account Email Address Change Verification Endpoints
  app.post('/api/auth/email/send-change-code', requireFirebaseUser, jsonParser, async (req: AuthedRequest, res: Response) => {
    const user = req.firebaseUser!;
    const rawEmail = typeof req.body?.newEmail === 'string' ? req.body.newEmail.trim().toLowerCase() : '';
    if (!rawEmail || rawEmail.length > 200 || !EMAIL_REGEX.test(rawEmail)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }

    const existing = pendingEmailChanges.get(user.uid);
    if (existing && Date.now() - existing.lastSentAt < RESEND_COOLDOWN_MS) {
      const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - existing.lastSentAt)) / 1000);
      res.status(429).json({
        error: `Please wait ${waitSeconds}s before requesting another code.`,
        waitSeconds,
      });
      return;
    }

    if (!isBrevoConfigured()) {
      res.status(503).json({
        error: 'Brevo email delivery is not configured on the server.',
      });
      return;
    }

    const code = crypto.randomInt(100000, 1000000).toString();
    const salt = crypto.randomBytes(16).toString('hex');
    const codeHashHex = crypto.scryptSync(code, salt, 32).toString('hex');

    pendingEmailChanges.set(user.uid, {
      newEmail: rawEmail,
      salt,
      codeHashHex,
      expiresAt: Date.now() + OTP_TTL_MS,
      lastSentAt: Date.now(),
      attempts: 0,
    });

    try {
      await sendViaBrevoApi(rawEmail, code, {
        subject: 'Confirm Your New Press Play Email Address',
        title: 'Confirm Email Change',
        intro: 'Enter this 6-digit verification code in your Dashboard Account settings to update your Press Play email address.',
        footer: 'This code expires in 10 minutes. Future login codes will be sent to this verified address.',
      });
      res.json({ sent: true, email: rawEmail, expiresInMinutes: 10 });
    } catch (err) {
      pendingEmailChanges.delete(user.uid);
      console.error('Brevo email change send failed:', err);
      res.status(500).json({ error: 'Could not send verification email to that address.' });
    }
  });

  app.post('/api/auth/email/confirm-change', requireFirebaseUser, jsonParser, (req: AuthedRequest, res: Response) => {
    const user = req.firebaseUser!;
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Enter a valid 6-digit numeric code.' });
      return;
    }

    const pending = pendingEmailChanges.get(user.uid);
    if (!pending) {
      res.status(400).json({ error: 'No pending email change found. Request a verification code first.' });
      return;
    }
    if (Date.now() > pending.expiresAt) {
      pendingEmailChanges.delete(user.uid);
      res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
      return;
    }
    if (pending.attempts >= MAX_OTP_ATTEMPTS) {
      pendingEmailChanges.delete(user.uid);
      res.status(429).json({ error: 'Too many invalid attempts. Request a new code.' });
      return;
    }

    const candidateHash = crypto.scryptSync(code, pending.salt, 32);
    const expectedHash = Buffer.from(pending.codeHashHex, 'hex');
    const matched =
      candidateHash.length === expectedHash.length && crypto.timingSafeEqual(candidateHash, expectedHash);

    if (!matched) {
      pending.attempts += 1;
      if (pending.attempts >= MAX_OTP_ATTEMPTS) {
        pendingEmailChanges.delete(user.uid);
        res.status(429).json({ error: 'Too many invalid attempts. Please request a new code.' });
        return;
      }
      res.status(400).json({
        error: `Incorrect code. ${MAX_OTP_ATTEMPTS - pending.attempts} attempts remaining.`,
      });
      return;
    }

    pendingEmailChanges.delete(user.uid);
    customUserEmails.set(user.uid, pending.newEmail);
    persistCustomUserEmails();

    const key = sessionKeyFor(user);
    const activeSession = verifiedSessions.get(key);
    if (activeSession) {
      activeSession.email = pending.newEmail;
      persistVerifiedSessions();
    }

    res.json({ ok: true, email: pending.newEmail });
  });

  // Upload endpoint
  app.post('/api/upload', express.raw({ type: '*/*', limit: '50mb' }), (req, res) => {
    try {
      const body = req.body as Buffer;
      if (!body || !Buffer.isBuffer(body) || body.length === 0) {
        res.status(400).json({ error: 'Empty upload payload' });
        return;
      }
      const rawName = String(req.headers['x-file-name'] || 'upload.bin');
      const contentType = String(req.headers['content-type'] || 'application/octet-stream').split(';')[0].trim();
      const safeName = sanitizeFileName(rawName, contentType);
      const destPath = path.join(UPLOAD_DIR, safeName);
      fs.writeFileSync(destPath, body);
      res.json({
        file_url: `/api/uploads/${encodeURIComponent(safeName)}`,
        file_name: path.basename(rawName).slice(0, 200),
        file_size: body.length,
        file_type: contentType.slice(0, 100),
      });
    } catch (err) {
      console.error('Upload error:', err);
      res.status(500).json({ error: 'Failed to store uploaded file' });
    }
  });

  app.get('/api/uploads/:filename', (req, res) => {
    const safe = path.basename(req.params.filename || '');
    const filePath = path.join(UPLOAD_DIR, safe);
    if (!safe || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'File not found' });
      return;
    }
    res.sendFile(filePath);
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
