import crypto from 'crypto';
import type { Express, RequestHandler, Response } from 'express';
import { db } from './db.ts';
import type { SessionRequest, SessionUser } from './auth.ts';

type ColType = 'str' | 'bool' | 'num' | 'json' | 'ts';

interface FieldSpec {
  col: string;
  type: ColType;
  maxLen?: number;
}

interface TableSpec {
  table: string;
  parentCol?: string;
  fields: Record<string, FieldSpec>;
}

const TABLE_SPECS: Record<string, TableSpec> = {
  public_profiles: {
    table: 'public_profiles',
    fields: {
      uid: { col: 'uid', type: 'str', maxLen: 128 },
      displayName: { col: 'display_name', type: 'str', maxLen: 80 },
      preferredCreditName: { col: 'preferred_credit_name', type: 'str', maxLen: 80 },
      bio: { col: 'bio', type: 'str', maxLen: 2000 },
      avatarUrl: { col: 'avatar_url', type: 'str', maxLen: 500 },
      coverImageUrl: { col: 'cover_image_url', type: 'str', maxLen: 500 },
      location: { col: 'location', type: 'str', maxLen: 120 },
      website: { col: 'website', type: 'str', maxLen: 300 },
      resumeWebsite: { col: 'resume_website', type: 'str', maxLen: 300 },
      demoReelUrl: { col: 'demo_reel_url', type: 'str', maxLen: 500 },
      pricingInfo: { col: 'pricing_info', type: 'str', maxLen: 500 },
      lookingFor: { col: 'looking_for', type: 'str', maxLen: 500 },
      skills: { col: 'skills', type: 'json' },
      voiceTags: { col: 'voice_tags', type: 'json' },
      equipment: { col: 'equipment', type: 'json' },
      interests: { col: 'interests', type: 'json' },
      portfolioUrls: { col: 'portfolio_urls', type: 'json' },
      isAvailable: { col: 'is_available', type: 'bool' },
      role: { col: 'role', type: 'str', maxLen: 32 },
      ageVerified: { col: 'age_verified', type: 'bool' },
      submissionsCount: { col: 'submissions_count', type: 'num' },
      projectsCount: { col: 'projects_count', type: 'num' },
      createdAt: { col: 'created_at', type: 'ts' },
      updatedAt: { col: 'updated_at', type: 'ts' },
    },
  },
  user_private: {
    table: 'users',
    fields: {
      uid: { col: 'uid', type: 'str', maxLen: 128 },
      email: { col: 'email', type: 'str', maxLen: 200 },
      role: { col: 'role', type: 'str', maxLen: 32 },
      ageVerified: { col: 'age_verified', type: 'bool' },
      banned: { col: 'banned', type: 'bool' },
      createdAt: { col: 'created_at', type: 'ts' },
      updatedAt: { col: 'updated_at', type: 'ts' },
    },
  },
  admins: {
    table: 'admins',
    fields: {
      uid: { col: 'uid', type: 'str', maxLen: 128 },
      updatedAt: { col: 'updated_at', type: 'ts' },
    },
  },
  banned_users: {
    table: 'banned_users',
    fields: {
      uid: { col: 'uid', type: 'str', maxLen: 128 },
      userName: { col: 'user_name', type: 'str', maxLen: 100 },
      reason: { col: 'reason', type: 'str', maxLen: 500 },
      bannedByUid: { col: 'banned_by_uid', type: 'str', maxLen: 128 },
      createdAt: { col: 'created_at', type: 'ts' },
    },
  },
  invites: {
    table: 'invites',
    fields: {
      email: { col: 'email', type: 'str', maxLen: 200 },
      role: { col: 'role', type: 'str', maxLen: 32 },
      invitedByUid: { col: 'invited_by_uid', type: 'str', maxLen: 128 },
      invitedByName: { col: 'invited_by_name', type: 'str', maxLen: 100 },
      status: { col: 'status', type: 'str', maxLen: 32 },
      createdAt: { col: 'created_at', type: 'ts' },
    },
  },
  projects: {
    table: 'projects',
    fields: {
      title: { col: 'title', type: 'str', maxLen: 140 },
      description: { col: 'description', type: 'str', maxLen: 6000 },
      shortDescription: { col: 'short_description', type: 'str', maxLen: 300 },
      coverImage: { col: 'cover_image', type: 'str', maxLen: 500 },
      projectType: { col: 'project_type', type: 'str', maxLen: 64 },
      isOriginal: { col: 'is_original', type: 'bool' },
      paymentType: { col: 'payment_type', type: 'str', maxLen: 32 },
      budgetRange: { col: 'budget_range', type: 'str', maxLen: 120 },
      deadline: { col: 'deadline', type: 'str', maxLen: 64 },
      status: { col: 'status', type: 'str', maxLen: 32 },
      isFeatured: { col: 'is_featured', type: 'bool' },
      inStudio: { col: 'in_studio', type: 'bool' },
      tags: { col: 'tags', type: 'json' },
      discordLink: { col: 'discord_link', type: 'str', maxLen: 300 },
      googleFormUrl: { col: 'google_form_url', type: 'str', maxLen: 500 },
      ownerUid: { col: 'owner_uid', type: 'str', maxLen: 128 },
      ownerName: { col: 'owner_name', type: 'str', maxLen: 100 },
      rolesCount: { col: 'roles_count', type: 'num' },
      submissionsCount: { col: 'submissions_count', type: 'num' },
      createdAt: { col: 'created_at', type: 'ts' },
      updatedAt: { col: 'updated_at', type: 'ts' },
    },
  },
  'projects.roles': {
    table: 'roles',
    parentCol: 'project_id',
    fields: {
      projectId: { col: 'project_id', type: 'str', maxLen: 128 },
      name: { col: 'name', type: 'str', maxLen: 100 },
      description: { col: 'description', type: 'str', maxLen: 2000 },
      roleType: { col: 'role_type', type: 'str', maxLen: 64 },
      genderPreference: { col: 'gender_preference', type: 'str', maxLen: 32 },
      ageRange: { col: 'age_range', type: 'str', maxLen: 80 },
      paymentType: { col: 'payment_type', type: 'str', maxLen: 32 },
      paymentAmount: { col: 'payment_amount', type: 'str', maxLen: 120 },
      auditionLines: { col: 'audition_lines', type: 'str', maxLen: 4000 },
      roleImage: { col: 'role_image', type: 'str', maxLen: 500 },
      status: { col: 'status', type: 'str', maxLen: 32 },
      castUid: { col: 'cast_uid', type: 'str', maxLen: 128 },
      castUserName: { col: 'cast_user_name', type: 'str', maxLen: 100 },
      submissionsCount: { col: 'submissions_count', type: 'num' },
      createdAt: { col: 'created_at', type: 'ts' },
      updatedAt: { col: 'updated_at', type: 'ts' },
    },
  },
  'projects.episodes': {
    table: 'episodes',
    parentCol: 'project_id',
    fields: {
      projectId: { col: 'project_id', type: 'str', maxLen: 128 },
      title: { col: 'title', type: 'str', maxLen: 140 },
      episodeNumber: { col: 'episode_number', type: 'num' },
      status: { col: 'status', type: 'str', maxLen: 32 },
      progress: { col: 'progress', type: 'num' },
      scriptProgress: { col: 'script_progress', type: 'num' },
      recordingProgress: { col: 'recording_progress', type: 'num' },
      editingProgress: { col: 'editing_progress', type: 'num' },
      releaseDate: { col: 'release_date', type: 'str', maxLen: 64 },
      youtubeUrl: { col: 'youtube_url', type: 'str', maxLen: 400 },
      notes: { col: 'notes', type: 'str', maxLen: 2000 },
      createdAt: { col: 'created_at', type: 'ts' },
      updatedAt: { col: 'updated_at', type: 'ts' },
    },
  },
  'projects.materials': {
    table: 'materials',
    parentCol: 'project_id',
    fields: {
      projectId: { col: 'project_id', type: 'str', maxLen: 128 },
      fileName: { col: 'file_name', type: 'str', maxLen: 200 },
      fileUrl: { col: 'file_url', type: 'str', maxLen: 600 },
      fileType: { col: 'file_type', type: 'str', maxLen: 100 },
      fileSize: { col: 'file_size', type: 'num' },
      description: { col: 'description', type: 'str', maxLen: 500 },
      uploadedByUid: { col: 'uploaded_by_uid', type: 'str', maxLen: 128 },
      uploadedByName: { col: 'uploaded_by_name', type: 'str', maxLen: 100 },
      createdAt: { col: 'created_at', type: 'ts' },
    },
  },
  'projects.cast_roles': {
    table: 'cast_roles',
    parentCol: 'project_id',
    fields: {
      projectId: { col: 'project_id', type: 'str', maxLen: 128 },
      memberUid: { col: 'member_uid', type: 'str', maxLen: 128 },
      memberName: { col: 'member_name', type: 'str', maxLen: 100 },
      characterName: { col: 'character_name', type: 'str', maxLen: 100 },
      notes: { col: 'notes', type: 'str', maxLen: 1000 },
      trackerStatus: { col: 'tracker_status', type: 'str', maxLen: 32 },
      createdAt: { col: 'created_at', type: 'ts' },
      updatedAt: { col: 'updated_at', type: 'ts' },
    },
  },
  'projects.submissions': {
    table: 'line_submissions',
    parentCol: 'project_id',
    fields: {
      projectId: { col: 'project_id', type: 'str', maxLen: 128 },
      castRoleId: { col: 'cast_role_id', type: 'str', maxLen: 128 },
      memberUid: { col: 'member_uid', type: 'str', maxLen: 128 },
      memberName: { col: 'member_name', type: 'str', maxLen: 100 },
      characterName: { col: 'character_name', type: 'str', maxLen: 100 },
      fileName: { col: 'file_name', type: 'str', maxLen: 200 },
      fileUrl: { col: 'file_url', type: 'str', maxLen: 600 },
      fileType: { col: 'file_type', type: 'str', maxLen: 100 },
      fileSize: { col: 'file_size', type: 'num' },
      notes: { col: 'notes', type: 'str', maxLen: 1000 },
      createdAt: { col: 'created_at', type: 'ts' },
    },
  },
  auditions: {
    table: 'auditions',
    fields: {
      projectId: { col: 'project_id', type: 'str', maxLen: 128 },
      projectTitle: { col: 'project_title', type: 'str', maxLen: 140 },
      roleId: { col: 'role_id', type: 'str', maxLen: 128 },
      roleName: { col: 'role_name', type: 'str', maxLen: 100 },
      projectOwnerUid: { col: 'project_owner_uid', type: 'str', maxLen: 128 },
      audioUrl: { col: 'audio_url', type: 'str', maxLen: 600 },
      videoUrl: { col: 'video_url', type: 'str', maxLen: 600 },
      note: { col: 'note', type: 'str', maxLen: 2000 },
      status: { col: 'status', type: 'str', maxLen: 32 },
      directorRating: { col: 'director_rating', type: 'num' },
      directorNotes: { col: 'director_notes', type: 'str', maxLen: 2000 },
      applicantUid: { col: 'applicant_uid', type: 'str', maxLen: 128 },
      applicantName: { col: 'applicant_name', type: 'str', maxLen: 100 },
      createdAt: { col: 'created_at', type: 'ts' },
      updatedAt: { col: 'updated_at', type: 'ts' },
    },
  },
  recommendations: {
    table: 'recommendations',
    fields: {
      targetUid: { col: 'target_uid', type: 'str', maxLen: 128 },
      authorUid: { col: 'author_uid', type: 'str', maxLen: 128 },
      authorName: { col: 'author_name', type: 'str', maxLen: 100 },
      authorAvatar: { col: 'author_avatar', type: 'str', maxLen: 500 },
      rating: { col: 'rating', type: 'num' },
      content: { col: 'content', type: 'str', maxLen: 1500 },
      projectName: { col: 'project_name', type: 'str', maxLen: 140 },
      createdAt: { col: 'created_at', type: 'ts' },
    },
  },
  announcements: {
    table: 'announcements',
    fields: {
      title: { col: 'title', type: 'str', maxLen: 180 },
      content: { col: 'content', type: 'str', maxLen: 20000 },
      coverImageUrl: { col: 'cover_image_url', type: 'str', maxLen: 500 },
      youtubeUrl: { col: 'youtube_url', type: 'str', maxLen: 400 },
      authorUid: { col: 'author_uid', type: 'str', maxLen: 128 },
      authorName: { col: 'author_name', type: 'str', maxLen: 100 },
      published: { col: 'published', type: 'bool' },
      createdAt: { col: 'created_at', type: 'ts' },
      updatedAt: { col: 'updated_at', type: 'ts' },
    },
  },
  'announcements.comments': {
    table: 'announcement_comments',
    parentCol: 'announcement_id',
    fields: {
      announcementId: { col: 'announcement_id', type: 'str', maxLen: 128 },
      authorUid: { col: 'author_uid', type: 'str', maxLen: 128 },
      authorName: { col: 'author_name', type: 'str', maxLen: 100 },
      content: { col: 'content', type: 'str', maxLen: 2000 },
      edited: { col: 'edited', type: 'bool' },
      createdAt: { col: 'created_at', type: 'ts' },
      updatedAt: { col: 'updated_at', type: 'ts' },
    },
  },
  studio_chat: {
    table: 'studio_chat',
    fields: {
      content: { col: 'content', type: 'str', maxLen: 3000 },
      authorUid: { col: 'author_uid', type: 'str', maxLen: 128 },
      authorName: { col: 'author_name', type: 'str', maxLen: 100 },
      authorAvatar: { col: 'author_avatar', type: 'str', maxLen: 500 },
      edited: { col: 'edited', type: 'bool' },
      replyToId: { col: 'reply_to_id', type: 'str', maxLen: 128 },
      replyToContent: { col: 'reply_to_content', type: 'str', maxLen: 400 },
      replyToAuthor: { col: 'reply_to_author', type: 'str', maxLen: 100 },
      createdAt: { col: 'created_at', type: 'ts' },
      updatedAt: { col: 'updated_at', type: 'ts' },
    },
  },
  direct_messages: {
    table: 'direct_messages',
    fields: {
      conversationId: { col: 'conversation_id', type: 'str', maxLen: 260 },
      participants: { col: 'participants', type: 'json' },
      senderUid: { col: 'sender_uid', type: 'str', maxLen: 128 },
      senderName: { col: 'sender_name', type: 'str', maxLen: 100 },
      recipientUid: { col: 'recipient_uid', type: 'str', maxLen: 128 },
      recipientName: { col: 'recipient_name', type: 'str', maxLen: 100 },
      content: { col: 'content', type: 'str', maxLen: 3000 },
      edited: { col: 'edited', type: 'bool' },
      read: { col: 'read', type: 'bool' },
      replyToId: { col: 'reply_to_id', type: 'str', maxLen: 128 },
      replyToContent: { col: 'reply_to_content', type: 'str', maxLen: 400 },
      replyToAuthor: { col: 'reply_to_author', type: 'str', maxLen: 100 },
      createdAt: { col: 'created_at', type: 'ts' },
      updatedAt: { col: 'updated_at', type: 'ts' },
    },
  },
  notifications: {
    table: 'notifications',
    fields: {
      recipientUid: { col: 'recipient_uid', type: 'str', maxLen: 128 },
      senderUid: { col: 'sender_uid', type: 'str', maxLen: 128 },
      type: { col: 'type', type: 'str', maxLen: 64 },
      title: { col: 'title', type: 'str', maxLen: 160 },
      body: { col: 'body', type: 'str', maxLen: 400 },
      link: { col: 'link', type: 'str', maxLen: 200 },
      read: { col: 'read', type: 'bool' },
      createdAt: { col: 'created_at', type: 'ts' },
    },
  },
  premieres: {
    table: 'premieres',
    fields: {
      title: { col: 'title', type: 'str', maxLen: 180 },
      youtubeUrl: { col: 'youtube_url', type: 'str', maxLen: 400 },
      description: { col: 'description', type: 'str', maxLen: 1000 },
      updatedByUid: { col: 'updated_by_uid', type: 'str', maxLen: 128 },
      createdAt: { col: 'created_at', type: 'ts' },
      updatedAt: { col: 'updated_at', type: 'ts' },
    },
  },
  presence: {
    table: 'presence',
    fields: {
      uid: { col: 'uid', type: 'str', maxLen: 128 },
      userName: { col: 'user_name', type: 'str', maxLen: 100 },
      lastSeen: { col: 'last_seen', type: 'ts' },
    },
  },
  typing_indicators: {
    table: 'typing_indicators',
    fields: {
      uid: { col: 'uid', type: 'str', maxLen: 128 },
      userName: { col: 'user_name', type: 'str', maxLen: 100 },
      context: { col: 'context', type: 'str', maxLen: 140 },
      updatedAt: { col: 'updated_at', type: 'ts' },
    },
  },
};

function resolveCollectionPath(segments: string[]): { specKey: string; spec: TableSpec; parentId?: string; docId?: string } {
  if (segments.some((s) => !s || !/^[a-zA-Z0-9_-]+$/.test(s))) {
    throw new Error('Invalid path segment');
  }
  if (segments.length === 1 || segments.length === 2) {
    const specKey = segments[0];
    const spec = TABLE_SPECS[specKey];
    if (!spec || spec.parentCol) throw new Error(`Unknown collection: ${specKey}`);
    return { specKey, spec, docId: segments[1] };
  }
  if (segments.length === 3 || segments.length === 4) {
    const specKey = `${segments[0]}.${segments[2]}`;
    const spec = TABLE_SPECS[specKey];
    if (!spec || !spec.parentCol) throw new Error(`Unknown subcollection: ${specKey}`);
    return { specKey, spec, parentId: segments[1], docId: segments[3] };
  }
  throw new Error('Unsupported collection path depth');
}

function rowToObject(specKey: string, spec: TableSpec, row: Record<string, unknown>): Record<string, unknown> {
  const docId = specKey === 'user_private' ? String(row.uid) : String(row.id);
  const out: Record<string, unknown> = { id: docId };
  for (const [jsField, fs] of Object.entries(spec.fields)) {
    const raw = row[fs.col];
    if (raw === undefined || raw === null) continue;
    if (fs.type === 'bool') {
      out[jsField] = Number(raw) === 1;
    } else if (fs.type === 'num') {
      out[jsField] = Number(raw);
    } else if (fs.type === 'json') {
      try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        out[jsField] = Array.isArray(parsed) ? parsed : [];
      } catch {
        out[jsField] = [];
      }
    } else {
      out[jsField] = String(raw);
    }
  }
  return out;
}

function selectColsFor(specKey: string, spec: TableSpec): string {
  const idCol = specKey === 'user_private' ? 'uid' : 'id';
  const cols = new Set<string>([idCol]);
  for (const fs of Object.values(spec.fields)) {
    cols.add(fs.col);
  }
  return Array.from(cols).join(', ');
}

function serializeValue(fs: FieldSpec, val: unknown, nowIso: string): string | number {
  if (val && typeof val === 'object' && (val as { __op?: string }).__op === 'serverTimestamp') {
    return nowIso;
  }
  if (fs.type === 'bool') return val ? 1 : 0;
  if (fs.type === 'num') return Number(val || 0);
  if (fs.type === 'json') {
    const arr = Array.isArray(val) ? val.slice(0, 50).map((x) => String(x).slice(0, 300)) : [];
    return JSON.stringify(arr);
  }
  if (fs.type === 'ts') return val ? String(val) : nowIso;
  const maxLen = fs.maxLen || 2000;
  return String(val ?? '').slice(0, maxLen);
}

function isPublicReadCollection(specKey: string): boolean {
  return (
    specKey === 'public_profiles' ||
    specKey === 'projects' ||
    specKey === 'projects.roles' ||
    specKey === 'projects.episodes' ||
    specKey === 'recommendations'
  );
}

async function getProjectOwnerUid(projectId: string): Promise<string | null> {
  const r = await db.execute({ sql: 'SELECT owner_uid FROM projects WHERE id = ?', args: [projectId] });
  return r.rows[0] ? String(r.rows[0].owner_uid) : null;
}

async function assertReadAllowed(
  user: SessionUser | undefined,
  specKey: string,
  docId?: string,
  filters: Array<{ field: string; op: string; value: unknown }> = []
) {
  if (isPublicReadCollection(specKey)) return;
  if (!user || !user.verified) throw new HttpError(401, 'Verified sign-in required');
  if (user.banned && user.role !== 'admin') throw new HttpError(403, 'Account suspended');

  const isAdmin = user.role === 'admin';
  if (isAdmin) return;

  if (specKey === 'user_private' || specKey === 'admins' || specKey === 'banned_users') {
    if (docId && docId !== user.uid) throw new HttpError(403, 'Forbidden');
    if (!docId) {
      const uidFilter = filters.find((f) => f.field === 'uid' && f.op === '==');
      if (!uidFilter || uidFilter.value !== user.uid) throw new HttpError(403, 'Forbidden');
    }
    return;
  }
  if (specKey === 'invites') {
    const emailFilter = filters.find((f) => f.field === 'email' && f.op === '==');
    if (!emailFilter || String(emailFilter.value).toLowerCase() !== user.email) {
      throw new HttpError(403, 'Forbidden');
    }
    return;
  }
  if (specKey === 'notifications') {
    if (!docId) {
      const recFilter = filters.find((f) => f.field === 'recipientUid' && f.op === '==');
      if (!recFilter || recFilter.value !== user.uid) throw new HttpError(403, 'Forbidden');
    }
  }
  if (specKey === 'direct_messages') {
    if (!docId) {
      const partFilter = filters.find((f) => f.field === 'participants' && f.op === 'array-contains');
      if (!partFilter || partFilter.value !== user.uid) throw new HttpError(403, 'Forbidden');
    }
  }
}

function assertDocReadAllowed(user: SessionUser | undefined, specKey: string, docObj: Record<string, unknown>) {
  if (isPublicReadCollection(specKey)) return;
  if (!user || !user.verified) throw new HttpError(401, 'Verified sign-in required');
  if (user.role === 'admin') return;

  if (specKey === 'auditions') {
    if (docObj.applicantUid !== user.uid && docObj.projectOwnerUid !== user.uid) {
      throw new HttpError(403, 'Forbidden');
    }
  } else if (specKey === 'direct_messages') {
    const parts = Array.isArray(docObj.participants) ? docObj.participants : [];
    if (!parts.includes(user.uid)) throw new HttpError(403, 'Forbidden');
  } else if (specKey === 'notifications') {
    if (docObj.recipientUid !== user.uid) throw new HttpError(403, 'Forbidden');
  } else if (specKey === 'projects.submissions') {
    // Allow memberUid; project owner verified below when queried
    // Handled after query filter/project check
  }
}

async function assertWriteAllowed(
  user: SessionUser,
  specKey: string,
  op: 'set' | 'add' | 'update' | 'delete',
  docId: string | undefined,
  parentId: string | undefined,
  existing: Record<string, unknown> | null,
  data: Record<string, unknown>
) {
  if (!user.verified) throw new HttpError(401, 'Verified sign-in required');
  const isAdmin = user.role === 'admin';
  if (user.banned && !isAdmin) throw new HttpError(403, 'Account suspended');
  if (isAdmin) return;

  switch (specKey) {
    case 'public_profiles': {
      if (docId !== user.uid) throw new HttpError(403, 'Forbidden');
      if ('role' in data && (!existing || data.role !== existing.role)) {
        throw new HttpError(403, 'Only admins can change roles');
      }
      return;
    }
    case 'user_private': {
      if (docId !== user.uid) throw new HttpError(403, 'Forbidden');
      const keys = Object.keys(data);
      if (keys.some((k) => !['email', 'ageVerified', 'updatedAt'].includes(k))) {
        throw new HttpError(403, 'Restricted profile fields');
      }
      return;
    }
    case 'admins':
    case 'banned_users':
    case 'announcements':
    case 'premieres': {
      throw new HttpError(403, 'Admin privileges required');
    }
    case 'invites': {
      if (op === 'update' && existing && String(existing.email).toLowerCase() === user.email && data.status === 'accepted') {
        return;
      }
      throw new HttpError(403, 'Admin privileges required');
    }
    case 'projects': {
      if (op === 'add' || (op === 'set' && !existing)) {
        if (data.ownerUid !== user.uid) throw new HttpError(403, 'Owner mismatch');
        return;
      }
      if (!existing) throw new HttpError(404, 'Project not found');
      if (existing.ownerUid === user.uid) return;
      if (
        op === 'update' &&
        Object.keys(data).every((k) => k === 'submissionsCount' || k === 'updatedAt')
      ) {
        return;
      }
      throw new HttpError(403, 'Only project owner can modify this production');
    }
    case 'projects.roles': {
      const ownerUid = parentId ? await getProjectOwnerUid(parentId) : null;
      if (ownerUid === user.uid) return;
      if (
        op === 'update' &&
        Object.keys(data).every((k) => k === 'submissionsCount' || k === 'updatedAt')
      ) {
        return;
      }
      throw new HttpError(403, 'Forbidden');
    }
    case 'projects.episodes':
    case 'projects.materials': {
      const ownerUid = parentId ? await getProjectOwnerUid(parentId) : null;
      if (ownerUid !== user.uid) throw new HttpError(403, 'Only project owner can manage these items');
      return;
    }
    case 'projects.cast_roles': {
      const ownerUid = parentId ? await getProjectOwnerUid(parentId) : null;
      if (ownerUid === user.uid) return;
      if (
        op === 'update' &&
        existing?.memberUid === user.uid &&
        data.trackerStatus === 'submitted' &&
        Object.keys(data).every((k) => k === 'trackerStatus' || k === 'updatedAt')
      ) {
        return;
      }
      throw new HttpError(403, 'Forbidden');
    }
    case 'projects.submissions': {
      const ownerUid = parentId ? await getProjectOwnerUid(parentId) : null;
      if (op === 'add' || (op === 'set' && !existing)) {
        if (data.memberUid !== user.uid) throw new HttpError(403, 'Member mismatch');
        return;
      }
      if (existing?.memberUid === user.uid || ownerUid === user.uid) return;
      throw new HttpError(403, 'Forbidden');
    }
    case 'auditions': {
      if (op === 'add' || (op === 'set' && !existing)) {
        if (data.applicantUid !== user.uid) throw new HttpError(403, 'Applicant mismatch');
        const pid = String(data.projectId || '');
        const rid = String(data.roleId || '');
        if (!pid || !rid) throw new HttpError(400, 'Project and role are required');
        const projRow = await db.execute({ sql: 'SELECT owner_uid FROM projects WHERE id = ?', args: [pid] });
        if (projRow.rows.length === 0) throw new HttpError(404, 'Project not found');
        data.projectOwnerUid = String(projRow.rows[0].owner_uid);
        const roleRow = await db.execute({
          sql: 'SELECT status FROM roles WHERE id = ? AND project_id = ?',
          args: [rid, pid],
        });
        if (roleRow.rows.length === 0) throw new HttpError(404, 'Casting role not found');
        if (String(roleRow.rows[0].status) !== 'open') {
          throw new HttpError(400, 'This casting role is no longer open for auditions');
        }
        return;
      }
      if (!existing) throw new HttpError(404, 'Audition not found');
      if (op === 'update' && existing.projectOwnerUid === user.uid) return;
      if (op === 'delete' && (existing.applicantUid === user.uid || existing.projectOwnerUid === user.uid)) return;
      throw new HttpError(403, 'Forbidden');
    }
    case 'recommendations': {
      if (op === 'add' && data.authorUid === user.uid && data.targetUid !== user.uid) return;
      if (op === 'delete' && existing?.authorUid === user.uid) return;
      throw new HttpError(403, 'Forbidden');
    }
    case 'announcements.comments':
    case 'studio_chat': {
      if (op === 'add' && data.authorUid === user.uid) return;
      if (existing?.authorUid === user.uid) return;
      throw new HttpError(403, 'Forbidden');
    }
    case 'direct_messages': {
      if (op === 'add' && data.senderUid === user.uid) return;
      if (op === 'update' && (existing?.senderUid === user.uid || existing?.recipientUid === user.uid)) return;
      if (op === 'delete' && Array.isArray(existing?.participants) && existing!.participants.includes(user.uid)) return;
      throw new HttpError(403, 'Forbidden');
    }
    case 'notifications': {
      if (op === 'add' && data.senderUid === user.uid) return;
      if ((op === 'update' || op === 'delete') && existing?.recipientUid === user.uid) return;
      throw new HttpError(403, 'Forbidden');
    }
    case 'presence':
    case 'typing_indicators': {
      if (op === 'delete') {
        if (existing?.uid === user.uid || docId === user.uid) return;
        throw new HttpError(403, 'Forbidden');
      }
      if (data.uid === user.uid) return;
      throw new HttpError(403, 'Forbidden');
    }
    default:
      throw new HttpError(403, 'Forbidden');
  }
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

interface FilterInput {
  field: string;
  op: '==' | 'in' | 'array-contains';
  value: unknown;
}

interface OrderInput {
  field: string;
  direction: 'asc' | 'desc';
}

interface MutateItem {
  op: 'set' | 'add' | 'update' | 'delete';
  segments: string[];
  data?: Record<string, unknown>;
}

async function fetchDocRaw(specKey: string, spec: TableSpec, docId: string, parentId?: string): Promise<Record<string, unknown> | null> {
  const idCol = specKey === 'user_private' ? 'uid' : 'id';
  const sqlCols = selectColsFor(specKey, spec);
  const args: (string | number)[] = [docId];
  let whereSql = `${idCol} = ?`;
  if (spec.parentCol && parentId) {
    whereSql += ` AND ${spec.parentCol} = ?`;
    args.push(parentId);
  }
  const res = await db.execute({ sql: `SELECT ${sqlCols} FROM ${spec.table} WHERE ${whereSql} LIMIT 1`, args });
  if (res.rows.length === 0) return null;
  return rowToObject(specKey, spec, res.rows[0] as unknown as Record<string, unknown>);
}

async function executeMutation(user: SessionUser, item: MutateItem, nowIso: string): Promise<{ id?: string }> {
  const { specKey, spec, parentId, docId } = resolveCollectionPath(item.segments);
  const data = item.data && typeof item.data === 'object' ? { ...item.data } : {};

  if (item.op === 'add' || item.op === 'set') {
    if (parentId && specKey.startsWith('projects.') && !data.projectId) {
      data.projectId = parentId;
    }
    if (parentId && specKey === 'announcements.comments' && !data.announcementId) {
      data.announcementId = parentId;
    }
  }

  let existing: Record<string, unknown> | null = null;
  if (docId) {
    existing = await fetchDocRaw(specKey, spec, docId, parentId);
  }

  await assertWriteAllowed(user, specKey, item.op, docId, parentId, existing, data);

  const idCol = specKey === 'user_private' ? 'uid' : 'id';

  if (item.op === 'delete') {
    if (!docId) throw new HttpError(400, 'Document ID required for delete');
    if (specKey === 'banned_users') {
      await db.execute({ sql: 'UPDATE users SET banned = 0 WHERE uid = ?', args: [docId] });
    }
    if (specKey === 'admins') {
      await db.execute({ sql: "UPDATE users SET role = 'member' WHERE uid = ? AND role = 'admin'", args: [docId] });
      await db.execute({ sql: "UPDATE public_profiles SET role = 'member' WHERE uid = ? AND role = 'admin'", args: [docId] });
    }
    if (specKey === 'projects') {
      if (!existing) throw new HttpError(404, 'Project not found');
      const ownerUid = typeof existing.ownerUid === 'string' ? existing.ownerUid : '';
      const batchStmts = [
        { sql: 'DELETE FROM roles WHERE project_id = ?', args: [docId] },
        { sql: 'DELETE FROM episodes WHERE project_id = ?', args: [docId] },
        { sql: 'DELETE FROM materials WHERE project_id = ?', args: [docId] },
        { sql: 'DELETE FROM cast_roles WHERE project_id = ?', args: [docId] },
        { sql: 'DELETE FROM line_submissions WHERE project_id = ?', args: [docId] },
        { sql: 'DELETE FROM auditions WHERE project_id = ?', args: [docId] },
        { sql: 'DELETE FROM projects WHERE id = ?', args: [docId] },
      ];
      if (ownerUid) {
        batchStmts.push({
          sql: 'UPDATE public_profiles SET projects_count = MAX(0, COALESCE(projects_count, 0) - 1), updated_at = ? WHERE uid = ?',
          args: [nowIso, ownerUid],
        });
      }
      await db.batch(batchStmts, 'write');
      return { id: docId };
    }
    const args: (string | number)[] = [docId];
    let sql = `DELETE FROM ${spec.table} WHERE ${idCol} = ?`;
    if (spec.parentCol && parentId) {
      sql += ` AND ${spec.parentCol} = ?`;
      args.push(parentId);
    }
    await db.execute({ sql, args });
    return { id: docId };
  }

  if (item.op === 'update') {
    if (!docId) throw new HttpError(400, 'Document ID required for update');
    if (!existing) throw new HttpError(404, 'Document not found');

    const sets: string[] = [];
    const args: (string | number)[] = [];

    for (const [jsField, rawVal] of Object.entries(data)) {
      const fs = spec.fields[jsField];
      if (!fs) continue;
      if (rawVal && typeof rawVal === 'object' && (rawVal as { __op?: string }).__op === 'increment') {
        const delta = Number((rawVal as { value?: number }).value || 0);
        sets.push(`${fs.col} = COALESCE(${fs.col}, 0) + ?`);
        args.push(delta);
      } else {
        sets.push(`${fs.col} = ?`);
        args.push(serializeValue(fs, rawVal, nowIso));
      }
    }

    if (sets.length === 0) return { id: docId };
    args.push(docId);
    let sql = `UPDATE ${spec.table} SET ${sets.join(', ')} WHERE ${idCol} = ?`;
    if (spec.parentCol && parentId) {
      sql += ` AND ${spec.parentCol} = ?`;
      args.push(parentId);
    }
    await db.execute({ sql, args });

    // Sync cross-table role/ban changes made by admin
    if ((specKey === 'public_profiles' || specKey === 'user_private') && typeof data.role === 'string' && user.role === 'admin') {
      await db.execute({ sql: 'UPDATE users SET role = ?, updated_at = ? WHERE uid = ?', args: [data.role, nowIso, docId] });
      await db.execute({ sql: 'UPDATE public_profiles SET role = ?, updated_at = ? WHERE uid = ?', args: [data.role, nowIso, docId] });
    }
    if (specKey === 'user_private' && typeof data.banned === 'boolean' && user.role === 'admin') {
      await db.execute({ sql: 'UPDATE users SET banned = ? WHERE uid = ?', args: [data.banned ? 1 : 0, docId] });
    }

    return { id: docId };
  }

  // 'set' or 'add'
  const newId = item.op === 'add' ? `d_${crypto.randomBytes(10).toString('hex')}` : docId!;
  if (!newId) throw new HttpError(400, 'Document ID required');

  const cols: string[] = [idCol];
  const placeholders: string[] = ['?'];
  const args: (string | number)[] = [newId];
  const upsertUpdates: string[] = [];

  for (const [jsField, rawVal] of Object.entries(data)) {
    const fs = spec.fields[jsField];
    if (!fs || fs.col === idCol) continue;
    cols.push(fs.col);
    placeholders.push('?');
    args.push(serializeValue(fs, rawVal, nowIso));
    upsertUpdates.push(`${fs.col} = excluded.${fs.col}`);
  }

  if (spec.parentCol && parentId && !cols.includes(spec.parentCol)) {
    cols.push(spec.parentCol);
    placeholders.push('?');
    args.push(parentId);
  }

  if (spec.fields.createdAt && !cols.includes('created_at')) {
    cols.push('created_at');
    placeholders.push('?');
    args.push(nowIso);
  }
  if (spec.fields.updatedAt && !cols.includes('updated_at')) {
    cols.push('updated_at');
    placeholders.push('?');
    args.push(nowIso);
    upsertUpdates.push('updated_at = excluded.updated_at');
  }

  if (upsertUpdates.length === 0) {
    upsertUpdates.push(`${idCol} = excluded.${idCol}`);
  }

  const sql = `INSERT INTO ${spec.table} (${cols.join(', ')}) VALUES (${placeholders.join(', ')})
               ON CONFLICT(${idCol}) DO UPDATE SET ${upsertUpdates.join(', ')}`;
  await db.execute({ sql, args });

  if (specKey === 'banned_users') {
    await db.execute({ sql: 'UPDATE users SET banned = 1 WHERE uid = ?', args: [newId] });
  }
  if (specKey === 'admins') {
    await db.execute({ sql: "UPDATE users SET role = 'admin' WHERE uid = ?", args: [newId] });
    await db.execute({ sql: "UPDATE public_profiles SET role = 'admin' WHERE uid = ?", args: [newId] });
  }

  return { id: newId };
}

export function registerDbRoutes(app: Express, jsonParser: RequestHandler) {
  app.get('/api/db/doc', async (req: SessionRequest, res: Response) => {
    try {
      const pathRaw = String(req.query.path || '');
      const segments = pathRaw.split('/').filter(Boolean);
      const { specKey, spec, parentId, docId } = resolveCollectionPath(segments);
      if (!docId) {
        res.status(400).json({ error: 'Document path required' });
        return;
      }

      await assertReadAllowed(req.sessionUser, specKey, docId);
      const docObj = await fetchDocRaw(specKey, spec, docId, parentId);
      if (!docObj) {
        res.json({ exists: false, data: null });
        return;
      }
      assertDocReadAllowed(req.sessionUser, specKey, docObj);
      res.json({ exists: true, id: docObj.id, data: docObj });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
      } else {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Query failed' });
      }
    }
  });

  app.post('/api/db/query', jsonParser, async (req: SessionRequest, res: Response) => {
    try {
      const segments: string[] = Array.isArray(req.body?.segments) ? req.body.segments.map(String) : [];
      const filters: FilterInput[] = Array.isArray(req.body?.filters) ? req.body.filters : [];
      const orders: OrderInput[] = Array.isArray(req.body?.orders) ? req.body.orders : [];
      const limitCount = Math.min(Math.max(Number(req.body?.limit || 100), 1), 250);

      const { specKey, spec, parentId } = resolveCollectionPath(segments);
      await assertReadAllowed(req.sessionUser, specKey, undefined, filters);

      const whereParts: string[] = [];
      const args: (string | number)[] = [];

      if (spec.parentCol && parentId) {
        whereParts.push(`${spec.parentCol} = ?`);
        args.push(parentId);
      }

      for (const f of filters) {
        const fs = spec.fields[f.field];
        if (!fs) throw new HttpError(400, `Unknown filter field: ${f.field}`);
        if (f.op === '==') {
          const val = fs.type === 'bool' ? (f.value ? 1 : 0) : fs.type === 'num' ? Number(f.value) : String(f.value ?? '');
          whereParts.push(`${fs.col} = ?`);
          args.push(val);
        } else if (f.op === 'in') {
          const arr = Array.isArray(f.value) ? f.value.slice(0, 20) : [];
          if (arr.length === 0) {
            res.json({ docs: [] });
            return;
          }
          whereParts.push(`${fs.col} IN (${arr.map(() => '?').join(', ')})`);
          for (const v of arr) args.push(String(v ?? ''));
        } else if (f.op === 'array-contains') {
          whereParts.push(`EXISTS (SELECT 1 FROM json_each(${fs.col}) WHERE json_each.value = ?)`);
          args.push(String(f.value ?? ''));
        } else {
          throw new HttpError(400, `Unsupported operator: ${f.op}`);
        }
      }

      const orderParts: string[] = [];
      for (const o of orders) {
        const fs = spec.fields[o.field];
        if (!fs) throw new HttpError(400, `Unknown order field: ${o.field}`);
        const dir = o.direction === 'desc' ? 'DESC' : 'ASC';
        orderParts.push(`${fs.col} ${dir}`);
      }

      const sqlCols = selectColsFor(specKey, spec);
      const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';
      const orderSql = orderParts.length > 0 ? `ORDER BY ${orderParts.join(', ')}` : '';

      const sql = `SELECT ${sqlCols} FROM ${spec.table} ${whereSql} ${orderSql} LIMIT ?`;
      args.push(limitCount);

      const queryRes = await db.execute({ sql, args });
      let docs = queryRes.rows.map((r) => rowToObject(specKey, spec, r as unknown as Record<string, unknown>));

      // Row-level permission filtering for subcollections/mixed queries
      if (specKey === 'projects.submissions' && req.sessionUser && req.sessionUser.role !== 'admin') {
        const ownerUid = parentId ? await getProjectOwnerUid(parentId) : null;
        if (ownerUid !== req.sessionUser.uid) {
          docs = docs.filter((d) => d.memberUid === req.sessionUser!.uid);
        }
      } else if (specKey === 'auditions' && req.sessionUser && req.sessionUser.role !== 'admin') {
        docs = docs.filter(
          (d) => d.applicantUid === req.sessionUser!.uid || d.projectOwnerUid === req.sessionUser!.uid
        );
      }

      res.json({ docs });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
      } else {
        console.error('DB query error:', err);
        res.status(400).json({ error: err instanceof Error ? err.message : 'Query failed' });
      }
    }
  });

  app.post('/api/db/mutate', jsonParser, async (req: SessionRequest, res: Response) => {
    try {
      if (!req.sessionUser) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const user = req.sessionUser;
      const nowIso = new Date().toISOString();

      if (Array.isArray(req.body?.batch)) {
        const items: MutateItem[] = req.body.batch;
        const results: Array<{ id?: string }> = [];
        for (const item of items) {
          results.push(await executeMutation(user, item, nowIso));
        }
        res.json({ ok: true, results });
        return;
      }

      const item = req.body as MutateItem;
      const result = await executeMutation(user, item, nowIso);
      res.json({ ok: true, id: result.id });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
      } else {
        console.error('DB mutate error:', err);
        res.status(400).json({ error: err instanceof Error ? err.message : 'Mutation failed' });
      }
    }
  });
}
