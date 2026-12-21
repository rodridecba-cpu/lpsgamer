import type { Timestamp } from 'firebase/firestore';

export type ClanRank = 'Recluta' | 'Miembro' | 'Caballero' | 'Comandante' | 'Líder';
export type LegacyClanRank = ClanRank | 'Genin' | 'Chunin' | 'Jonin' | 'ANBU' | 'Hokage';
export type UserRole = 'member' | 'moderator' | 'officer' | 'admin' | 'super_admin';
export type PermissionKey =
  | 'manage_users'
  | 'manage_events'
  | 'manage_rewards'
  | 'send_push'
  | 'view_reports'
  | 'manage_downloads';

export type EventCategory = 'siege' | 'raid' | 'pvp' | 'bonus' | 'clan';
export type EventStatus = 'scheduled' | 'active' | 'completed';
export type RewardCategory = 'points' | 'referral' | 'event';
export type NotificationCategory = 'event' | 'bonus' | 'siege' | 'system';
export type DownloadCategory = 'client' | 'patch' | 'detector' | 'guide';

export interface MemberDoc {
  uid: string;
  displayName: string;
  photoURL: string;
  characterName: string;
  className: string;
  level: number;
  clanRank: ClanRank;
  role: UserRole;
  permissions: PermissionKey[];
  points: number;
  eventPoints: number;
  referralCount: number;
  referralLevel: number;
  referralCode: string;
  referredBy: string;
  l2Active: boolean;
  l2MinutesTotal: number;
  l2SessionStartedAt: string;
  isPublic: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MemberPrivateDoc {
  uid: string;
  email: string;
  whatsapp: string;
  pushEnabled: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClanEventDoc {
  id: string;
  title: string;
  description: string;
  category: EventCategory;
  bonusMultiplier: string;
  pointsReward: number;
  startAt: string;
  status: EventStatus;
  isPublic: boolean;
  participantsCount: number;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface EventRegistrationDoc {
  id: string;
  eventId: string;
  uid: string;
  characterName: string;
  className: string;
  attended: boolean;
  pointsAwarded: number;
  createdAt?: Timestamp;
}

export interface RewardDoc {
  id: string;
  title: string;
  description: string;
  category: RewardCategory;
  costPoints: number;
  minReferralLevel: number;
  stock: number;
  isPublic: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RewardClaimDoc {
  id: string;
  uid: string;
  characterName: string;
  rewardId: string;
  rewardTitle: string;
  costPoints: number;
  status: 'pending' | 'delivered';
  createdAt?: Timestamp;
}

export interface GameSessionDoc {
  id: string;
  uid: string;
  characterName: string;
  startedAt: string;
  endedAt: string;
  durationMinutes: number;
  source: 'launcher' | 'agent' | 'manual';
  status: 'active' | 'completed';
  createdAt?: Timestamp;
}

export interface NotificationDoc {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  isPublic: boolean;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface DownloadItemDoc {
  id: string;
  title: string;
  description: string;
  version: string;
  sizeLabel: string;
  category: DownloadCategory;
  downloadUrl: string;
  isPublic: boolean;
  createdAt?: Timestamp;
}

export interface ReferralDoc {
  id: string;
  referrerUid: string;
  referredUid: string;
  referredName: string;
  referralCode: string;
  rewardPoints: number;
  createdAt?: Timestamp;
}

// --- Domain Constants (synchronized with firebase-blueprint.json & firestore.rules) ---

export const WHATSAPP_REGEX = /^\+?[0-9\s\-]{7,24}$/;
export const REF_CODE_REGEX = /^[a-zA-Z0-9_\-]{4,24}$/;

export const CLAN_RANKS: ClanRank[] = ['Recluta', 'Miembro', 'Caballero', 'Comandante', 'Líder'];

export const CLAN_RANK_META: Record<ClanRank, { level: number; l2Role: string; description: string }> = {
  Recluta: { level: 1, l2Role: 'Academia', description: 'Nuevo ingreso del clan en etapa inicial.' },
  Miembro: { level: 2, l2Role: 'Clan Principal', description: 'Miembro verificado y activo en eventos.' },
  Caballero: { level: 3, l2Role: 'Guardia Real', description: 'Guerrero destacado en raids y PvP.' },
  Comandante: { level: 4, l2Role: 'Oficial', description: 'Coordina parties, asedios y reclutamiento.' },
  Líder: { level: 5, l2Role: 'Clan Leader', description: 'Máxima autoridad de LSP Gamer.' },
};

const LEGACY_RANK_MAP: Record<string, ClanRank> = {
  Genin: 'Recluta',
  Chunin: 'Miembro',
  Jonin: 'Caballero',
  ANBU: 'Comandante',
  Hokage: 'Líder',
};

export function normalizeClanRank(rank?: string): ClanRank {
  if (!rank) return 'Recluta';
  if ((CLAN_RANKS as string[]).includes(rank)) return rank as ClanRank;
  return LEGACY_RANK_MAP[rank] ?? 'Recluta';
}

export function formatClanRankLabel(rank?: string): string {
  const normalized = normalizeClanRank(rank);
  const meta = CLAN_RANK_META[normalized];
  return `${meta.level}. ${normalized}`;
}

export const USER_ROLES: { value: UserRole; label: string }[] = [
  { value: 'member', label: 'Miembro' },
  { value: 'moderator', label: 'Moderador' },
  { value: 'officer', label: 'Oficial' },
  { value: 'admin', label: 'Administrador' },
  { value: 'super_admin', label: 'Líder / Super Admin' },
];

export const ALL_PERMISSIONS: { key: PermissionKey; label: string }[] = [
  { key: 'manage_users', label: 'Gestionar usuarios y roles' },
  { key: 'manage_events', label: 'Administrar eventos' },
  { key: 'manage_rewards', label: 'Administrar premios' },
  { key: 'send_push', label: 'Enviar notificaciones push' },
  { key: 'view_reports', label: 'Ver reportes y gráficos' },
  { key: 'manage_downloads', label: 'Gestionar descargas' },
];

export const L2_INTERLUDE_CLASSES: string[] = [
  'Sagittarius',
  'Moonlight Sentinel',
  'Ghost Sentinel',
  'Soultaker',
  'Archmage',
  'Mystic Muse',
  'Storm Screamer',
  'Cardinal',
  'Eva Saint',
  'Shillien Saint',
  'Hierophant',
  'Dominator',
  'Doomcryer',
  'Adventurer',
  'Wind Rider',
  'Ghost Hunter',
  'Duelist',
  'Dreadnought',
  'Titan',
  'Grand Khavatari',
  'Phoenix Knight',
  'Hell Knight',
  'Sword Muse',
  'Spectral Dancer',
  'Maestro',
  'Fortune Seeker',
];

export const REFERRAL_TIERS: {
  level: number;
  rank: ClanRank;
  l2Role: string;
  minReferrals: number;
  bonusPerRef: number;
  perk: string;
}[] = [
  { level: 1, rank: 'Recluta', l2Role: 'Academia', minReferrals: 0, bonusPerRef: 40, perk: 'Enlace de referido activo y 40 pts por invitado.' },
  { level: 2, rank: 'Miembro', l2Role: 'Clan Principal', minReferrals: 3, bonusPerRef: 60, perk: 'Desbloquea premios exclusivos Nivel 2 y rango Miembro.' },
  { level: 3, rank: 'Caballero', l2Role: 'Guardia Real', minReferrals: 7, bonusPerRef: 90, perk: 'Prioridad en parties de asedio y pack de Scrolls.' },
  { level: 4, rank: 'Comandante', l2Role: 'Oficial', minReferrals: 15, bonusPerRef: 130, perk: 'Cofre mensual de Adena/Blessed Scrolls exclusivo.' },
  { level: 5, rank: 'Líder', l2Role: 'Clan Leader', minReferrals: 25, bonusPerRef: 200, perk: 'Premio mayor de temporada e insignia máxima del clan.' },
];

export const IMAGES = {
  logo: '/assets/aistudio/logo_lsp_final_aeaf2151.jpeg',
  hero: '/assets/aistudio/castillo1_be7a609d.jpg',
  emblem: '/assets/aistudio/logo_lsp_final_aeaf2151.jpeg',
  raid: '/src/assets/images/event_raid_boss_1797804896301.jpg',
  rewards: '/src/assets/images/rewards_treasury_1797804896404.jpg',
  downloads: '/src/assets/images/downloads_launcher_1797804898736.jpg',
};

export function generateReferralCode(name: string, uid: string): string {
  const clean = name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'GAMER';
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || '0001';
  return `LSP-${clean}-${suffix}`.slice(0, 20);
}

export function formatMinutesAsHours(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes || 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatRelativeTimestamp(ts?: Timestamp): string {
  if (!ts) return 'Reciente';
  try {
    const d = ts.toDate();
    return d.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Reciente';
  }
}

export function computeReferralLevel(count: number): number {
  let lvl = 1;
  for (const tier of REFERRAL_TIERS) {
    if (count >= tier.minReferrals) lvl = tier.level;
  }
  return lvl;
}
