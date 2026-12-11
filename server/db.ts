import { createClient } from '@libsql/client';
import type { Client } from '@libsql/client';

const tursoUrl = (process.env.TURSO_DATABASE_URL || '').trim() || 'file:/tmp/pressplay-turso.db';
const tursoToken = (process.env.TURSO_AUTH_TOKEN || '').trim() || undefined;

export const db: Client = createClient({
  url: tursoUrl,
  authToken: tursoToken,
});

export function isTursoCloudConfigured(): boolean {
  return Boolean((process.env.TURSO_DATABASE_URL || '').trim());
}

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    age_verified INTEGER NOT NULL DEFAULT 0,
    banned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)`,

  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    email TEXT NOT NULL,
    verified INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_uid ON sessions(uid)`,

  `CREATE TABLE IF NOT EXISTS otp_codes (
    id TEXT PRIMARY KEY,
    uid TEXT,
    target_email TEXT NOT NULL,
    purpose TEXT NOT NULL,
    salt TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    last_sent_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0
  )`,

  `CREATE TABLE IF NOT EXISTS public_profiles (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    preferred_credit_name TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    cover_image_url TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    website TEXT NOT NULL DEFAULT '',
    resume_website TEXT NOT NULL DEFAULT '',
    demo_reel_url TEXT NOT NULL DEFAULT '',
    pricing_info TEXT NOT NULL DEFAULT '',
    looking_for TEXT NOT NULL DEFAULT '',
    skills TEXT NOT NULL DEFAULT '[]',
    voice_tags TEXT NOT NULL DEFAULT '[]',
    equipment TEXT NOT NULL DEFAULT '[]',
    interests TEXT NOT NULL DEFAULT '[]',
    portfolio_urls TEXT NOT NULL DEFAULT '[]',
    is_available INTEGER NOT NULL DEFAULT 1,
    role TEXT NOT NULL DEFAULT 'user',
    age_verified INTEGER NOT NULL DEFAULT 0,
    submissions_count INTEGER NOT NULL DEFAULT 0,
    projects_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_public_profiles_created ON public_profiles(created_at DESC)`,

  `CREATE TABLE IF NOT EXISTS admins (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL UNIQUE,
    updated_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS banned_users (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL UNIQUE,
    user_name TEXT NOT NULL DEFAULT '',
    reason TEXT NOT NULL,
    banned_by_uid TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS invites (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    role TEXT NOT NULL,
    invited_by_uid TEXT NOT NULL,
    invited_by_name TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_invites_email ON invites(email)`,

  `CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    short_description TEXT NOT NULL DEFAULT '',
    cover_image TEXT NOT NULL DEFAULT '',
    project_type TEXT NOT NULL,
    is_original INTEGER NOT NULL DEFAULT 1,
    payment_type TEXT NOT NULL,
    budget_range TEXT NOT NULL DEFAULT '',
    deadline TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL,
    is_featured INTEGER NOT NULL DEFAULT 0,
    in_studio INTEGER NOT NULL DEFAULT 0,
    tags TEXT NOT NULL DEFAULT '[]',
    discord_link TEXT NOT NULL DEFAULT '',
    google_form_url TEXT NOT NULL DEFAULT '',
    owner_uid TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    roles_count INTEGER NOT NULL DEFAULT 0,
    submissions_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(owner_uid, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_projects_created ON projects(created_at DESC)`,

  `CREATE TABLE IF NOT EXISTS roles (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    role_type TEXT NOT NULL,
    gender_preference TEXT NOT NULL DEFAULT 'any',
    age_range TEXT NOT NULL DEFAULT '',
    payment_type TEXT NOT NULL DEFAULT 'paid',
    payment_amount TEXT NOT NULL DEFAULT '',
    audition_lines TEXT NOT NULL DEFAULT '',
    role_image TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    cast_uid TEXT NOT NULL DEFAULT '',
    cast_user_name TEXT NOT NULL DEFAULT '',
    submissions_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_roles_project ON roles(project_id)`,

  `CREATE TABLE IF NOT EXISTS episodes (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    title TEXT NOT NULL,
    episode_number INTEGER NOT NULL,
    status TEXT NOT NULL,
    progress INTEGER NOT NULL DEFAULT 0,
    script_progress INTEGER NOT NULL DEFAULT 0,
    recording_progress INTEGER NOT NULL DEFAULT 0,
    editing_progress INTEGER NOT NULL DEFAULT 0,
    release_date TEXT NOT NULL DEFAULT '',
    youtube_url TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_episodes_project ON episodes(project_id, episode_number ASC)`,

  `CREATE TABLE IF NOT EXISTS materials (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_url TEXT NOT NULL,
    file_type TEXT NOT NULL DEFAULT '',
    file_size INTEGER NOT NULL DEFAULT 0,
    description TEXT NOT NULL DEFAULT '',
    uploaded_by_uid TEXT NOT NULL,
    uploaded_by_name TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_materials_project ON materials(project_id, created_at DESC)`,

  `CREATE TABLE IF NOT EXISTS cast_roles (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    member_uid TEXT NOT NULL,
    member_name TEXT NOT NULL,
    character_name TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    tracker_status TEXT NOT NULL DEFAULT 'awaiting',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_cast_roles_project ON cast_roles(project_id, created_at ASC)`,

  `CREATE TABLE IF NOT EXISTS line_submissions (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    cast_role_id TEXT NOT NULL DEFAULT '',
    member_uid TEXT NOT NULL,
    member_name TEXT NOT NULL,
    character_name TEXT NOT NULL DEFAULT '',
    file_name TEXT NOT NULL,
    file_url TEXT NOT NULL,
    file_type TEXT NOT NULL DEFAULT '',
    file_size INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_line_submissions_project ON line_submissions(project_id, created_at DESC)`,

  `CREATE TABLE IF NOT EXISTS auditions (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    project_title TEXT NOT NULL DEFAULT '',
    role_id TEXT NOT NULL,
    role_name TEXT NOT NULL DEFAULT '',
    project_owner_uid TEXT NOT NULL,
    audio_url TEXT NOT NULL,
    video_url TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    director_rating INTEGER NOT NULL DEFAULT 0,
    director_notes TEXT NOT NULL DEFAULT '',
    applicant_uid TEXT NOT NULL,
    applicant_name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_auditions_project ON auditions(project_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_auditions_applicant ON auditions(applicant_uid, created_at DESC)`,

  `CREATE TABLE IF NOT EXISTS recommendations (
    id TEXT PRIMARY KEY,
    target_uid TEXT NOT NULL,
    author_uid TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_avatar TEXT NOT NULL DEFAULT '',
    rating INTEGER NOT NULL,
    content TEXT NOT NULL,
    project_name TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_recommendations_target ON recommendations(target_uid, created_at DESC)`,

  `CREATE TABLE IF NOT EXISTS announcements (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    cover_image_url TEXT NOT NULL DEFAULT '',
    youtube_url TEXT NOT NULL DEFAULT '',
    author_uid TEXT NOT NULL,
    author_name TEXT NOT NULL,
    published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_announcements_created ON announcements(created_at DESC)`,

  `CREATE TABLE IF NOT EXISTS announcement_comments (
    id TEXT PRIMARY KEY,
    announcement_id TEXT NOT NULL,
    author_uid TEXT NOT NULL,
    author_name TEXT NOT NULL,
    content TEXT NOT NULL,
    edited INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ann_comments_ann ON announcement_comments(announcement_id, created_at ASC)`,

  `CREATE TABLE IF NOT EXISTS studio_chat (
    id TEXT PRIMARY KEY,
    content TEXT NOT NULL,
    author_uid TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_avatar TEXT NOT NULL DEFAULT '',
    edited INTEGER NOT NULL DEFAULT 0,
    reply_to_id TEXT NOT NULL DEFAULT '',
    reply_to_content TEXT NOT NULL DEFAULT '',
    reply_to_author TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_studio_chat_created ON studio_chat(created_at ASC)`,

  `CREATE TABLE IF NOT EXISTS direct_messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    participants TEXT NOT NULL,
    sender_uid TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    recipient_uid TEXT NOT NULL,
    recipient_name TEXT NOT NULL,
    content TEXT NOT NULL,
    edited INTEGER NOT NULL DEFAULT 0,
    read INTEGER NOT NULL DEFAULT 0,
    reply_to_id TEXT NOT NULL DEFAULT '',
    reply_to_content TEXT NOT NULL DEFAULT '',
    reply_to_author TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_dm_conv ON direct_messages(conversation_id, created_at ASC)`,

  `CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    recipient_uid TEXT NOT NULL,
    sender_uid TEXT NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    link TEXT NOT NULL DEFAULT '',
    read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_uid, read, created_at DESC)`,

  `CREATE TABLE IF NOT EXISTS premieres (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    youtube_url TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    updated_by_uid TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS presence (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL UNIQUE,
    user_name TEXT NOT NULL,
    last_seen TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS typing_indicators (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    user_name TEXT NOT NULL,
    context TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_typing_context ON typing_indicators(context)`,
];

let initPromise: Promise<void> | null = null;

export async function initDatabase(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      for (const stmt of SCHEMA_STATEMENTS) {
        await db.execute(stmt);
      }
      // Clean up expired sessions & OTP codes on startup
      const now = Date.now();
      await db.execute({ sql: 'DELETE FROM sessions WHERE expires_at < ?', args: [now] });
      await db.execute({ sql: 'DELETE FROM otp_codes WHERE expires_at < ?', args: [now] });
    })();
  }
  return initPromise;
}
