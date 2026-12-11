export type UserRole = 'admin' | 'member' | 'fan' | 'user';

export type ProjectType =
  | 'animation'
  | 'videogame'
  | 'audiobook'
  | 'podcast'
  | 'fandub'
  | 'visual_novel'
  | 'short_film'
  | 'web_series'
  | 'audio_drama'
  | 'music'
  | 'other';

export type PaymentType = 'paid' | 'unpaid' | 'deferred';

export type ProjectStatus = 'open' | 'in_progress' | 'active' | 'on_hold' | 'closed' | 'completed';

export type RoleType =
  | 'voice_actor'
  | 'actor'
  | 'singer'
  | 'artist'
  | 'animator'
  | 'video_editor'
  | 'musician'
  | 'audio_engineer'
  | 'writer'
  | 'director'
  | 'producer'
  | 'other';

export type AuditionStatus = 'pending' | 'reviewed' | 'shortlisted' | 'cast' | 'rejected';

export type TrackerStatus = 'awaiting' | 'submitted' | 'need_redos' | 'mixed';

export type EpisodeStatus = 'planned' | 'casting' | 'recording' | 'editing' | 'mixing' | 'complete' | 'released';

export type NotificationType =
  | 'announcement'
  | 'cast_role'
  | 'tracker_status'
  | 'dm'
  | 'chat_mention'
  | 'audition_status'
  | 'deadline'
  | 'project_update';

export interface PublicProfile {
  id: string;
  uid: string;
  displayName: string;
  preferredCreditName?: string;
  bio?: string;
  avatarUrl?: string;
  coverImageUrl?: string;
  location?: string;
  website?: string;
  resumeWebsite?: string;
  demoReelUrl?: string;
  pricingInfo?: string;
  lookingFor?: string;
  skills?: string[];
  voiceTags?: string[];
  equipment?: string[];
  interests?: string[];
  portfolioUrls?: string[];
  isAvailable: boolean;
  role: UserRole;
  ageVerified?: boolean;
  submissionsCount?: number;
  projectsCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivate {
  id: string;
  uid: string;
  email: string;
  role: UserRole;
  ageVerified: boolean;
  banned: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  shortDescription?: string;
  coverImage?: string;
  projectType: ProjectType;
  isOriginal?: boolean;
  paymentType: PaymentType;
  budgetRange?: string;
  deadline?: string;
  status: ProjectStatus;
  isFeatured?: boolean;
  inStudio?: boolean;
  tags?: string[];
  discordLink?: string;
  googleFormUrl?: string;
  ownerUid: string;
  ownerName: string;
  rolesCount?: number;
  submissionsCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Role {
  id: string;
  projectId: string;
  name: string;
  description?: string;
  roleType: RoleType;
  genderPreference?: 'any' | 'male' | 'female' | 'non_binary';
  ageRange?: string;
  paymentType?: PaymentType;
  paymentAmount?: string;
  auditionLines?: string;
  roleImage?: string;
  status: 'open' | 'cast' | 'closed';
  castUid?: string;
  castUserName?: string;
  submissionsCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Episode {
  id: string;
  projectId: string;
  title: string;
  episodeNumber: number;
  status: EpisodeStatus;
  progress: number;
  scriptProgress?: number;
  recordingProgress?: number;
  editingProgress?: number;
  releaseDate?: string;
  youtubeUrl?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductionMaterial {
  id: string;
  projectId: string;
  fileName: string;
  fileUrl: string;
  fileType?: string;
  fileSize?: number;
  description?: string;
  uploadedByUid: string;
  uploadedByName?: string;
  createdAt?: unknown;
}

export interface CastRole {
  id: string;
  projectId: string;
  memberUid: string;
  memberName: string;
  characterName: string;
  notes?: string;
  trackerStatus: TrackerStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LineSubmission {
  id: string;
  projectId: string;
  castRoleId?: string;
  memberUid: string;
  memberName: string;
  characterName?: string;
  fileName: string;
  fileUrl: string;
  fileType?: string;
  fileSize?: number;
  notes?: string;
  createdAt?: unknown;
}

export interface Audition {
  id: string;
  projectId: string;
  projectTitle?: string;
  roleId: string;
  roleName?: string;
  projectOwnerUid: string;
  audioUrl: string;
  videoUrl?: string;
  note?: string;
  status: AuditionStatus;
  directorRating?: number;
  directorNotes?: string;
  applicantUid: string;
  applicantName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Recommendation {
  id: string;
  targetUid: string;
  authorUid: string;
  authorName: string;
  authorAvatar?: string;
  rating: number;
  content: string;
  projectName?: string;
  createdAt?: unknown;
}

export interface Announcement {
  id: string;
  title: string;
  content?: string;
  coverImageUrl?: string;
  youtubeUrl?: string;
  authorUid: string;
  authorName: string;
  published: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AnnouncementComment {
  id: string;
  announcementId: string;
  authorUid: string;
  authorName: string;
  content: string;
  edited: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudioChatMessage {
  id: string;
  content: string;
  authorUid: string;
  authorName: string;
  authorAvatar?: string;
  edited: boolean;
  replyToId?: string;
  replyToContent?: string;
  replyToAuthor?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  participants: string[];
  senderUid: string;
  senderName: string;
  recipientUid: string;
  recipientName: string;
  content: string;
  edited: boolean;
  read: boolean;
  replyToId?: string;
  replyToContent?: string;
  replyToAuthor?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppNotification {
  id: string;
  recipientUid: string;
  senderUid: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
  read: boolean;
  createdAt?: unknown;
}

export interface Premiere {
  id: string;
  title: string;
  youtubeUrl: string;
  description?: string;
  updatedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PresenceHeartbeat {
  id: string;
  uid: string;
  userName: string;
  lastSeen?: unknown;
}

export interface TypingIndicator {
  id: string;
  uid: string;
  userName: string;
  context: string;
  updatedAt?: unknown;
}

export interface StudioInvite {
  id: string;
  email: string;
  role: 'member' | 'fan' | 'admin';
  invitedByUid: string;
  invitedByName?: string;
  status: 'pending' | 'accepted';
  createdAt?: unknown;
}

export interface BannedUser {
  id: string;
  uid: string;
  userName?: string;
  reason: string;
  bannedByUid: string;
  createdAt?: unknown;
}
