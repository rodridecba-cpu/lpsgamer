import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  collection,
  doc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Bell,
  Calendar,
  Check,
  Copy,
  Download,
  Gift,
  LayoutDashboard,
  LogOut,
  Menu,
  Play,
  Shield,
  Square,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  type ClanEventDoc,
  type DownloadItemDoc,
  type EventRegistrationDoc,
  formatClanRankLabel,
  formatMinutesAsHours,
  formatRelativeTimestamp,
  type GameSessionDoc,
  IMAGES,
  L2_INTERLUDE_CLASSES,
  type MemberDoc,
  type NotificationDoc,
  REFERRAL_TIERS,
  type ReferralDoc,
  type RewardClaimDoc,
  type RewardDoc,
  WHATSAPP_REGEX,
} from '../lib/types';
import { BrandImage } from './BrandImage';

type DashboardTab =
  | 'resumen'
  | 'eventos'
  | 'referidos'
  | 'premios'
  | 'ranking'
  | 'descargas'
  | 'notificaciones'
  | 'perfil';

interface DashboardViewProps {
  onOpenAdmin: () => void;
}

interface BridgeStatus {
  connected: boolean;
  active: boolean;
  lastSeenAt: number | null;
  processName: string | null;
  windowTitle?: string;
  sessionMinutesReported?: number;
}

export function DashboardView({ onOpenAdmin }: DashboardViewProps) {
  const {
    authReady,
    user,
    member,
    memberPrivate,
    isAdmin,
    hasPermission,
    signOut,
    pushPermission,
    requestPushPermission,
    sendLocalPush,
  } = useAuth();

  const canAccessAdmin = isAdmin || hasPermission('view_reports') || hasPermission('manage_events') || hasPermission('manage_users');

  const [tab, setTab] = useState<DashboardTab>('resumen');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Domain data state
  const [events, setEvents] = useState<ClanEventDoc[]>([]);
  const [registrations, setRegistrations] = useState<EventRegistrationDoc[]>([]);
  const [rewards, setRewards] = useState<RewardDoc[]>([]);
  const [claims, setClaims] = useState<RewardClaimDoc[]>([]);
  const [members, setMembers] = useState<MemberDoc[]>([]);
  const [downloads, setDownloads] = useState<DownloadItemDoc[]>([]);
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);
  const [sessions, setSessions] = useState<GameSessionDoc[]>([]);
  const [referrals, setReferrals] = useState<ReferralDoc[]>([]);

  // L2 Active Client Tracker state
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>({
    connected: false,
    active: false,
    lastSeenAt: null,
    processName: null,
  });
  const [elapsedSec, setElapsedSec] = useState(0);
  const [sessionBusy, setSessionBusy] = useState(false);
  const prevNotifCountRef = useRef<number | null>(null);

  // Ranking Sort
  const [rankingSort, setRankingSort] = useState<'points' | 'l2MinutesTotal' | 'eventPoints' | 'referralCount'>('points');

  // Profile Edit State
  const [editChar, setEditChar] = useState(member?.characterName ?? '');
  const [editClass, setEditClass] = useState(member?.className ?? L2_INTERLUDE_CLASSES[0]);
  const [editLevel, setEditLevel] = useState(member?.level ?? 78);
  const [editWhatsapp, setEditWhatsapp] = useState(memberPrivate?.whatsapp ?? '');
  const [profileBusy, setProfileBusy] = useState(false);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    if (member) {
      setEditChar(member.characterName);
      setEditClass(member.className);
      setEditLevel(member.level);
    }
  }, [member]);

  useEffect(() => {
    if (memberPrivate?.whatsapp) {
      setEditWhatsapp(memberPrivate.whatsapp);
    }
  }, [memberPrivate?.whatsapp]);

  const uid = user?.uid ?? null;

  // Load bounded clan collections
  useEffect(() => {
    if (!authReady || !uid) return;

    const loadShared = async () => {
      try {
        const [evtSnap, rwdSnap, dlSnap, memSnap, regSnap, claimSnap, sesSnap, refSnap] =
          await Promise.all([
            getDocs(query(collection(db, 'events'), where('isPublic', '==', true), limit(50))),
            getDocs(query(collection(db, 'rewards'), where('isPublic', '==', true), limit(50))),
            getDocs(query(collection(db, 'downloads'), where('isPublic', '==', true), limit(30))),
            getDocs(query(collection(db, 'members'), where('isPublic', '==', true), limit(100))),
            getDocs(query(collection(db, 'eventRegistrations'), where('uid', '==', uid), limit(50))),
            getDocs(query(collection(db, 'rewardClaims'), where('uid', '==', uid), limit(50))),
            getDocs(query(collection(db, 'gameSessions'), where('uid', '==', uid), limit(30))),
            getDocs(query(collection(db, 'referrals'), where('referrerUid', '==', uid), limit(50))),
          ]);

        setEvents(evtSnap.docs.map((d) => d.data() as ClanEventDoc));
        setRewards(rwdSnap.docs.map((d) => d.data() as RewardDoc));
        setDownloads(dlSnap.docs.map((d) => d.data() as DownloadItemDoc));
        setMembers(memSnap.docs.map((d) => d.data() as MemberDoc));
        setRegistrations(regSnap.docs.map((d) => d.data() as EventRegistrationDoc));
        setClaims(claimSnap.docs.map((d) => d.data() as RewardClaimDoc));
        setSessions(sesSnap.docs.map((d) => d.data() as GameSessionDoc));
        setReferrals(refSnap.docs.map((d) => d.data() as ReferralDoc));
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'dashboard-collections');
      }
    };

    void loadShared();

    // Live listener strictly for push notifications broadcast
    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('isPublic', '==', true), limit(25)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as NotificationDoc)
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        if (prevNotifCountRef.current !== null && list.length > prevNotifCountRef.current && list[0]) {
          sendLocalPush(`LSP Gamer: ${list[0].title}`, list[0].message);
          showToast('ok', `Nueva alerta: ${list[0].title}`);
        }
        prevNotifCountRef.current = list.length;
        setNotifications(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'notifications');
      }
    );

    return unsubNotifs;
  }, [authReady, sendLocalPush, showToast, uid]);

  // Real-time visual tick for active L2 session (pure client-side, zero Firestore writes per tick)
  useEffect(() => {
    if (!member?.l2Active || !member.l2SessionStartedAt) {
      setElapsedSec(0);
      return;
    }
    const startMs = new Date(member.l2SessionStartedAt).getTime();
    if (!Number.isFinite(startMs)) return;

    const updateElapsed = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    updateElapsed();
    const id = window.setInterval(updateElapsed, 1000);
    return () => window.clearInterval(id);
  }, [member?.l2Active, member?.l2SessionStartedAt]);

  // Check local Windows L2.exe detector bridge status every 15s (HTTP only, zero Firestore reads)
  useEffect(() => {
    if (!uid) return;
    const poll = async () => {
      try {
        const res = await fetch(`/api/l2-bridge/status/${uid}`);
        if (!res.ok) return;
        const data = (await res.json()) as BridgeStatus;
        setBridgeStatus(data);
      } catch {
        // Offline bridge is normal when desktop script is not running
      }
    };
    void poll();
    const id = window.setInterval(() => void poll(), 15_000);
    return () => window.clearInterval(id);
  }, [uid]);

  const handleStartL2Session = async (source: 'launcher' | 'agent' | 'manual') => {
    if (!member || !uid || sessionBusy) return;
    setSessionBusy(true);
    try {
      if (source === 'launcher') {
        // Attempt OS protocol launch for custom Lineage 2 launcher URI if installed
        const link = document.createElement('a');
        link.href = 'l2launcher://play';
        link.click();
      }
      const startedAtIso = new Date().toISOString();
      const sessionId = `ses-${uid.slice(0, 10)}-${Date.now()}`;
      const batch = writeBatch(db);
      batch.set(doc(db, 'gameSessions', sessionId), {
        id: sessionId,
        uid,
        characterName: member.characterName,
        startedAt: startedAtIso,
        endedAt: '',
        durationMinutes: 0,
        source,
        status: 'active',
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'members', uid), {
        l2Active: true,
        l2SessionStartedAt: startedAtIso,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setSessions((prev) => [
        {
          id: sessionId,
          uid,
          characterName: member.characterName,
          startedAt: startedAtIso,
          endedAt: '',
          durationMinutes: 0,
          source,
          status: 'active',
        },
        ...prev,
      ]);
      showToast('ok', 'Sesión de Lineage 2 iniciada. El tiempo se acumula en vivo.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `members/${uid}`);
    } finally {
      setSessionBusy(false);
    }
  };

  const handleStopL2Session = async () => {
    if (!member || !uid || sessionBusy) return;
    setSessionBusy(true);
    try {
      const startMs = member.l2SessionStartedAt ? new Date(member.l2SessionStartedAt).getTime() : Date.now();
      const durationMinutes = Math.max(1, Math.min(720, Math.round((Date.now() - startMs) / 60000)));
      const endedAtIso = new Date().toISOString();
      const activeSession = sessions.find((s) => s.status === 'active');

      const batch = writeBatch(db);
      batch.update(doc(db, 'members', uid), {
        l2Active: false,
        l2SessionStartedAt: '',
        l2MinutesTotal: (member.l2MinutesTotal || 0) + durationMinutes,
        updatedAt: serverTimestamp(),
      });
      if (activeSession) {
        batch.update(doc(db, 'gameSessions', activeSession.id), {
          endedAt: endedAtIso,
          durationMinutes,
          status: 'completed',
        });
      }
      await batch.commit();

      if (activeSession) {
        setSessions((prev) =>
          prev.map((s) =>
            s.id === activeSession.id ? { ...s, endedAt: endedAtIso, durationMinutes, status: 'completed' } : s
          )
        );
      }
      showToast('ok', `Sesión guardada: +${durationMinutes} min acumulados.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `members/${uid}`);
    } finally {
      setSessionBusy(false);
    }
  };

  const handleRsvp = async (event: ClanEventDoc) => {
    if (!member || !uid) return;
    if (event.status === 'completed') return;
    const regId = `${event.id}_${uid}`.slice(0, 180);
    if (registrations.some((r) => r.eventId === event.id)) {
      showToast('err', 'Ya confirmaste asistencia a este evento.');
      return;
    }

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'eventRegistrations', regId), {
        id: regId,
        eventId: event.id,
        uid,
        characterName: member.characterName,
        className: member.className,
        attended: false,
        pointsAwarded: 0,
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'events', event.id), {
        participantsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      setRegistrations((prev) => [
        {
          id: regId,
          eventId: event.id,
          uid,
          characterName: member.characterName,
          className: member.className,
          attended: false,
          pointsAwarded: 0,
        },
        ...prev,
      ]);
      setEvents((prev) =>
        prev.map((e) => (e.id === event.id ? { ...e, participantsCount: e.participantsCount + 1 } : e))
      );
      showToast('ok', `Asistencia confirmada para ${event.title}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'eventRegistrations');
    }
  };

  const handleClaimReward = async (reward: RewardDoc) => {
    if (!member || !uid) return;
    if (reward.stock <= 0) {
      showToast('err', 'Este premio no tiene stock disponible.');
      return;
    }
    if (member.referralLevel < reward.minReferralLevel) {
      showToast('err', `Necesitas nivel de referido ${reward.minReferralLevel} o superior.`);
      return;
    }
    if (member.points < reward.costPoints) {
      showToast('err', 'No tienes puntos suficientes para canjear este premio.');
      return;
    }

    try {
      const claimId = `clm-${uid.slice(0, 8)}-${Date.now()}`;
      const batch = writeBatch(db);
      batch.set(doc(db, 'rewardClaims', claimId), {
        id: claimId,
        uid,
        characterName: member.characterName,
        rewardId: reward.id,
        rewardTitle: reward.title,
        costPoints: reward.costPoints,
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'rewards', reward.id), {
        stock: reward.stock - 1,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'members', uid), {
        points: member.points - reward.costPoints,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      setRewards((prev) => prev.map((r) => (r.id === reward.id ? { ...r, stock: r.stock - 1 } : r)));
      setClaims((prev) => [
        {
          id: claimId,
          uid,
          characterName: member.characterName,
          rewardId: reward.id,
          rewardTitle: reward.title,
          costPoints: reward.costPoints,
          status: 'pending',
        },
        ...prev,
      ]);
      showToast('ok', `Premio solicitado: ${reward.title}. El oficial de tesorería lo entregará en juego.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'rewardClaims');
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!uid || !member) return;
    if (!WHATSAPP_REGEX.test(editWhatsapp.trim())) {
      showToast('err', 'Ingresa un número de WhatsApp válido.');
      return;
    }
    setProfileBusy(true);
    try {
      await updateDoc(doc(db, 'members', uid), {
        characterName: editChar.trim().slice(0, 32),
        className: editClass,
        level: Math.max(1, Math.min(80, Math.round(editLevel))),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'memberPrivate', uid), {
        whatsapp: editWhatsapp.trim(),
        pushEnabled: pushPermission === 'granted',
        updatedAt: serverTimestamp(),
      });
      showToast('ok', 'Perfil actualizado correctamente.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `members/${uid}`);
    } finally {
      setProfileBusy(false);
    }
  };

  const sortedRanking = useMemo(() => {
    return [...members].sort((a, b) => (b[rankingSort] ?? 0) - (a[rankingSort] ?? 0));
  }, [members, rankingSort]);

  const referralUrl = member
    ? `${window.location.origin}/?ref=${encodeURIComponent(member.referralCode)}`
    : '';

  const copyText = (value: string, label: string) => {
    void navigator.clipboard.writeText(value);
    showToast('ok', `${label} copiado al portapapeles.`);
  };

  const elapsedFormatted = `${String(Math.floor(elapsedSec / 3600)).padStart(2, '0')}:${String(
    Math.floor((elapsedSec % 3600) / 60)
  ).padStart(2, '0')}:${String(elapsedSec % 60).padStart(2, '0')}`;

  const totalDisplayedMinutes = (member?.l2MinutesTotal || 0) + Math.floor(elapsedSec / 60);

  const navItems: { id: DashboardTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'resumen', label: 'Resumen', icon: LayoutDashboard },
    { id: 'eventos', label: 'Eventos', icon: Calendar },
    { id: 'referidos', label: 'Referidos', icon: Users },
    { id: 'premios', label: 'Premios', icon: Gift },
    { id: 'ranking', label: 'Ranking', icon: Trophy },
    { id: 'descargas', label: 'Descargas', icon: Download },
    { id: 'notificaciones', label: 'Notificaciones', icon: Bell },
    { id: 'perfil', label: 'Mi Perfil', icon: User },
  ];

  const activeTier = REFERRAL_TIERS.find((t) => t.level === (member?.referralLevel ?? 1)) ?? REFERRAL_TIERS[0];
  const nextTier = REFERRAL_TIERS.find((t) => t.level === activeTier.level + 1);

  return (
    <div className="min-h-screen bg-[#0B0714] text-[#F1F3F7] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-[#110B1F] border-r border-purple-300/15">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-purple-300/15">
          <BrandImage
            src={IMAGES.logo}
            alt="LSP Gamer"
            className="h-9 w-auto object-contain shrink-0"
          />
          <span className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap">
            LSP <span className="text-[#F5C147]">Gamer</span>
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto lsp-scrollbar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-purple-500/20 text-[#F5C147]'
                    : 'text-purple-200/70 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-purple-300/15 space-y-1">
          {canAccessAdmin ? (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-amber-400 hover:bg-amber-500/10 rounded-md transition-colors cursor-pointer"
            >
              <Shield className="w-4 h-4 shrink-0" />
              Administración
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-purple-200/70 hover:text-white hover:bg-white/5 rounded-md transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-[#110B1F] border-r border-purple-300/15 flex flex-col">
            <div className="h-16 px-5 flex items-center justify-between border-b border-purple-300/15">
              <div className="flex items-center gap-2.5">
                <BrandImage src={IMAGES.logo} alt="LSP Gamer" className="h-8 w-auto object-contain" />
                <span className="font-display text-xl font-bold text-white">LSP <span className="text-[#F5C147]">Gamer</span></span>
              </div>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="text-purple-200/70 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md ${
                      active ? 'bg-purple-500/20 text-[#F5C147]' : 'text-purple-100/85'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-purple-300/15 space-y-1">
              {canAccessAdmin ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAdmin();
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-amber-400"
                >
                  <Shield className="w-4 h-4" />
                  Administración
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void signOut()}
                className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-purple-200/70"
              >
                <LogOut className="w-4 h-4" />
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-8 border-b border-purple-300/15 bg-[#0B0714]/95 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-purple-200/70 hover:text-white"
              aria-label="Abrir menú"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="truncate">
              <span className="text-xs text-purple-300/55">Panel de Miembro</span>
              <span className="mx-2 text-purple-300/40">/</span>
              <span className="text-sm font-semibold text-white">
                {navItems.find((n) => n.id === tab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden sm:inline text-xs text-purple-200/70 font-mono tabular-nums">
              {member?.characterName} · {formatClanRankLabel(member?.clanRank)} · {member?.points ?? 0} pts
            </span>
            {canAccessAdmin ? (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="px-3.5 py-1.5 text-xs font-medium text-amber-300 border border-amber-500/30 hover:bg-amber-500/10 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                Admin
              </button>
            ) : null}
          </div>
        </header>

        {toast ? (
          <div className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#160F28] border border-purple-300/20 rounded-md px-4 py-3 text-xs text-white shadow-xl">
            <span className={toast.type === 'ok' ? 'text-emerald-400 font-semibold mr-2' : 'text-red-400 font-semibold mr-2'}>
              {toast.type === 'ok' ? 'Listo' : 'Atención'}
            </span>
            {toast.text}
          </div>
        ) : null}

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-8">
          {/* --- TAB: RESUMEN --- */}
          {tab === 'resumen' ? (
            <div className="space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
                    Hola, {member?.characterName}
                  </h1>
                  <p className="text-sm text-purple-200/70 mt-1">
                    {member?.className} · Nivel {member?.level} · Rango {formatClanRankLabel(member?.clanRank)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('eventos')}
                  className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-[#0B0714] text-xs font-semibold rounded-md transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
                >
                  Ver eventos activos
                </button>
              </div>

              {/* 4 KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#160F28] border border-purple-300/15 rounded-md p-5">
                  <p className="text-xs text-purple-200/70">Tiempo L2 acumulado</p>
                  <p className="font-mono text-2xl font-semibold text-white mt-2 tabular-nums">
                    {formatMinutesAsHours(totalDisplayedMinutes)}
                  </p>
                  <p className="text-xs text-purple-300/55 mt-1">
                    {member?.l2Active ? 'Sesión activa ahora' : 'Cliente inactivo'}
                  </p>
                </div>
                <div className="bg-[#160F28] border border-purple-300/15 rounded-md p-5">
                  <p className="text-xs text-purple-200/70">Puntos totales</p>
                  <p className="font-mono text-2xl font-semibold text-[#F5C147] mt-2 tabular-nums">
                    {member?.points ?? 0}
                  </p>
                  <p className="text-xs text-purple-300/55 mt-1">Disponibles para canje</p>
                </div>
                <div className="bg-[#160F28] border border-purple-300/15 rounded-md p-5">
                  <p className="text-xs text-purple-200/70">Puntos por evento</p>
                  <p className="font-mono text-2xl font-semibold text-white mt-2 tabular-nums">
                    {member?.eventPoints ?? 0}
                  </p>
                  <p className="text-xs text-purple-300/55 mt-1">{registrations.length} eventos confirmados</p>
                </div>
                <div className="bg-[#160F28] border border-purple-300/15 rounded-md p-5">
                  <p className="text-xs text-purple-200/70">Nivel de referidos</p>
                  <p className="font-mono text-2xl font-semibold text-white mt-2 tabular-nums">
                    Nivel {member?.referralLevel ?? 1}
                  </p>
                  <p className="text-xs text-purple-300/55 mt-1">{member?.referralCount ?? 0} invitados activos</p>
                </div>
              </div>

              {/* Lineage 2 Active Client Detector Module */}
              <div className="bg-[#160F28] border border-purple-300/15 rounded-lg p-6 space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs font-medium">
                      {member?.l2Active || bridgeStatus.active ? (
                        <span className="text-emerald-400">Lineage 2 Activo</span>
                      ) : (
                        <span className="text-purple-200/70">Lineage 2 en espera</span>
                      )}
                      <span className="text-purple-300/40">·</span>
                      <span className="text-purple-200/70">
                        Detector local: {bridgeStatus.connected ? 'Conectado' : 'Sin conexión'}
                      </span>
                    </div>
                    <h2 className="font-display text-2xl font-bold text-white">
                      Detección de cliente Lineage 2 Interlude
                    </h2>
                    <p className="text-xs text-purple-200/70 max-w-xl leading-relaxed">
                      Inicia el cliente desde aquí o ejecuta el script detector PowerShell en Windows para capturar automáticamente cuando <span className="font-mono text-purple-100/85">L2.exe</span> esté abierto y acumular las horas en tu panel.
                    </p>
                  </div>

                  <div className="text-left md:text-right shrink-0">
                    <p className="text-xs text-purple-200/70">Sesión actual</p>
                    <p className="font-mono text-3xl font-semibold text-white tabular-nums mt-0.5">
                      {elapsedFormatted}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-purple-300/15">
                  {!member?.l2Active ? (
                    <>
                      <button
                        type="button"
                        disabled={sessionBusy}
                        onClick={() => void handleStartL2Session('launcher')}
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#0B0714] text-xs font-semibold rounded-md transition-colors cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Abrir cliente L2 y registrar
                      </button>
                      <button
                        type="button"
                        disabled={sessionBusy}
                        onClick={() =>
                          void handleStartL2Session(bridgeStatus.active ? 'agent' : 'manual')
                        }
                        className="inline-flex items-center gap-2 px-4 py-2.5 border border-purple-300/20 hover:border-purple-300/40 text-purple-100 text-xs font-medium rounded-md transition-colors cursor-pointer"
                      >
                        Iniciar seguimiento manual
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={sessionBusy}
                      onClick={() => void handleStopL2Session()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white text-xs font-semibold rounded-md transition-colors cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5" />
                      Detener y guardar horas
                    </button>
                  )}

                  <a
                    href={`/api/downloads/detector-script?uid=${encodeURIComponent(uid ?? '')}`}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-amber-300 hover:text-amber-200 border border-[#F5C147]/35 rounded-md transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Descargar detector Windows (.ps1)
                  </a>
                </div>
              </div>

              {/* Recent Alerts & Sessions Split */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#160F28] border border-purple-300/15 rounded-lg p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-white">Últimas sesiones L2</h3>
                    <span className="text-xs text-purple-300/55 font-mono tabular-nums">{sessions.length} total</span>
                  </div>
                  {sessions.length === 0 ? (
                    <p className="text-xs text-purple-200/70 py-4">Aún no registraste sesiones de juego.</p>
                  ) : (
                    <div className="divide-y divide-white/10">
                      {sessions.slice(0, 5).map((s) => (
                        <div key={s.id} className="py-3 flex items-center justify-between text-xs">
                          <div>
                            <p className="text-white font-medium">{s.source === 'agent' ? 'Detector Windows' : s.source === 'launcher' ? 'Launcher Web' : 'Seguimiento'}</p>
                            <p className="text-purple-200/70 font-mono mt-0.5">
                              {new Date(s.startedAt).toLocaleString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                            </p>
                          </div>
                          <span className={`font-mono tabular-nums ${s.status === 'active' ? 'text-emerald-400' : 'text-purple-100/85'}`}>
                            {s.status === 'active' ? 'Activa' : `${s.durationMinutes} min`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-[#160F28] border border-purple-300/15 rounded-lg p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-white">Avisos y bonificaciones</h3>
                    <button
                      type="button"
                      onClick={() => setTab('notificaciones')}
                      className="text-xs text-[#F5C147] hover:text-amber-300 cursor-pointer"
                    >
                      Ver todo
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-purple-200/70 py-4">No hay notificaciones activas en este momento.</p>
                  ) : (
                    <div className="divide-y divide-white/10">
                      {notifications.slice(0, 4).map((n) => (
                        <div key={n.id} className="py-3 space-y-1">
                          <p className="text-xs font-semibold text-white">{n.title}</p>
                          <p className="text-xs text-purple-200/70 leading-relaxed">{n.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {/* --- TAB: EVENTOS --- */}
          {tab === 'eventos' ? (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-3xl font-bold text-white">Eventos y puntos del clan</h1>
                <p className="text-sm text-purple-200/70 mt-1">Confirma tu asistencia para asedios, raid bosses y bonificaciones activas.</p>
              </div>
              {events.length === 0 ? (
                <div className="bg-[#160F28] border border-purple-300/15 rounded-lg p-8 text-sm text-purple-200/70">
                  No hay eventos publicados todavía. El administrador puede crear eventos o cargar datos iniciales desde el panel de administración.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {events.map((evt) => {
                    const registered = registrations.some((r) => r.eventId === evt.id);
                    return (
                      <div key={evt.id} className="bg-[#160F28] border border-purple-300/15 rounded-lg p-6 flex flex-col justify-between gap-5">
                        <div className="space-y-2">
                          <div className="text-xs text-purple-200/70">
                            <span className={evt.status === 'active' ? 'text-emerald-400 font-medium' : ''}>
                              {evt.status === 'active' ? 'Activo' : evt.status === 'scheduled' ? 'Programado' : 'Finalizado'}
                            </span>
                            <span className="mx-2">·</span>
                            <span>{evt.bonusMultiplier || evt.category}</span>
                            <span className="mx-2">·</span>
                            <span className="font-mono tabular-nums">{evt.startAt}</span>
                          </div>
                          <h2 className="font-display text-2xl font-bold text-white">{evt.title}</h2>
                          <p className="text-xs text-purple-200/70 leading-relaxed">{evt.description}</p>
                        </div>

                        <div className="flex items-center justify-between gap-4 pt-4 border-t border-purple-300/15">
                          <div className="text-xs font-mono tabular-nums">
                            <span className="text-[#F5C147] font-semibold">+{evt.pointsReward} pts</span>
                            <span className="text-purple-300/55 mx-2">·</span>
                            <span className="text-purple-200/70">{evt.participantsCount} inscritos</span>
                          </div>
                          {registered ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                              <Check className="w-4 h-4" /> Confirmado
                            </span>
                          ) : evt.status !== 'completed' ? (
                            <button
                              type="button"
                              onClick={() => void handleRsvp(evt)}
                              className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-[#0B0714] text-xs font-semibold rounded-md transition-colors cursor-pointer"
                            >
                              Confirmar asistencia
                            </button>
                          ) : (
                            <span className="text-xs text-purple-300/55">Cerrado</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {/* --- TAB: REFERIDOS --- */}
          {tab === 'referidos' ? (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-3xl font-bold text-white">Sistema de referidos por niveles</h1>
                <p className="text-sm text-purple-200/70 mt-1">Comparte tu enlace exclusivo y desbloquea premios de temporada para los más activos.</p>
              </div>

              <div className="bg-[#160F28] border border-purple-300/15 rounded-lg p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-purple-200/70">Tu rango actual de reclutamiento</p>
                    <h2 className="font-display text-3xl font-bold text-white mt-0.5">
                      Nivel {activeTier.level} · {activeTier.rank}
                    </h2>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="font-mono text-2xl font-semibold text-[#F5C147] tabular-nums">
                      {member?.referralCount ?? 0} referidos
                    </p>
                    {nextTier ? (
                      <p className="text-xs text-purple-200/70">
                        Faltan {Math.max(0, nextTier.minReferrals - (member?.referralCount ?? 0))} para {nextTier.rank}
                      </p>
                    ) : (
                      <p className="text-xs text-emerald-400">Nivel máximo alcanzado</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-purple-300/15">
                  <input
                    readOnly
                    value={referralUrl}
                    className="flex-1 bg-[#0B0714] border border-purple-300/15 rounded-md px-3.5 py-2.5 text-xs font-mono text-purple-100 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => copyText(referralUrl, 'Enlace de referido')}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-[#0B0714] text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copiar enlace
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(member?.referralCode ?? '', 'Código')}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-purple-300/20 hover:border-purple-300/40 text-purple-100 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap"
                  >
                    Código: {member?.referralCode}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {REFERRAL_TIERS.map((tier) => {
                  const unlocked = (member?.referralLevel ?? 1) >= tier.level;
                  return (
                    <div
                      key={tier.level}
                      className={`border rounded-md p-4 space-y-2 ${
                        unlocked ? 'bg-purple-500/15 border-[#F5C147]/45' : 'bg-[#160F28] border-purple-300/15'
                      }`}
                    >
                      <p className="text-xs font-mono tabular-nums text-purple-200/70">
                        Rango {tier.level} · {tier.minReferrals}+ ref.
                      </p>
                      <p className="font-display text-2xl font-bold text-white">{tier.rank}</p>
                      <p className="text-[11px] font-medium text-[#C084FC]">{tier.l2Role}</p>
                      <p className="text-xs text-purple-200/70 leading-relaxed">{tier.perk}</p>
                      <p className="text-xs font-mono font-semibold text-[#F5C147] pt-2">
                        +{tier.bonusPerRef} pts / ref
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="bg-[#160F28] border border-purple-300/15 rounded-lg overflow-hidden">
                <div className="px-6 py-4 border-b border-purple-300/15">
                  <h3 className="text-sm font-semibold text-white">Jugadores que invitaste</h3>
                </div>
                {referrals.length === 0 ? (
                  <p className="px-6 py-6 text-xs text-purple-200/70">Aún no hay registros con tu código de referido.</p>
                ) : (
                  <div className="divide-y divide-white/10">
                    {referrals.map((r) => (
                      <div key={r.id} className="px-6 py-3 flex items-center justify-between text-xs">
                        <span className="text-white font-medium">{r.referredName}</span>
                        <span className="text-[#F5C147] font-mono tabular-nums">+{r.rewardPoints} pts</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {/* --- TAB: PREMIOS --- */}
          {tab === 'premios' ? (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-bold text-white">Premios y recompensas exclusivas</h1>
                  <p className="text-sm text-purple-200/70 mt-1">Canjea tus puntos por ítems in-game o desbloquea cofres de referido.</p>
                </div>
                <p className="font-mono text-lg font-semibold text-[#F5C147] tabular-nums">
                  Saldo: {member?.points ?? 0} pts
                </p>
              </div>

              {rewards.length === 0 ? (
                <div className="bg-[#160F28] border border-purple-300/15 rounded-lg p-8 text-sm text-purple-200/70">
                  Aún no hay premios cargados en el catálogo.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {rewards.map((rwd) => {
                    const lockedRef = (member?.referralLevel ?? 1) < rwd.minReferralLevel;
                    const cantAfford = (member?.points ?? 0) < rwd.costPoints;
                    return (
                      <div key={rwd.id} className="bg-[#160F28] border border-purple-300/15 rounded-lg p-6 flex flex-col justify-between gap-5">
                        <div className="space-y-2">
                          <div className="text-xs text-purple-200/70">
                            <span>{rwd.category === 'referral' ? `Exclusivo Referido Nv. ${rwd.minReferralLevel}+` : rwd.category === 'event' ? 'Premio de evento' : 'Tienda de puntos'}</span>
                            <span className="mx-2">·</span>
                            <span className="font-mono tabular-nums">Stock: {rwd.stock}</span>
                          </div>
                          <h2 className="font-display text-2xl font-bold text-white">{rwd.title}</h2>
                          <p className="text-xs text-purple-200/70 leading-relaxed">{rwd.description}</p>
                        </div>
                        <div className="flex items-center justify-between pt-4 border-t border-purple-300/15">
                          <span className="font-mono text-base font-semibold text-[#F5C147] tabular-nums">
                            {rwd.costPoints} pts
                          </span>
                          <button
                            type="button"
                            disabled={rwd.stock <= 0 || lockedRef || cantAfford}
                            onClick={() => void handleClaimReward(rwd)}
                            className="px-4 py-2 bg-amber-400 hover:bg-amber-300 disabled:bg-white/10 disabled:text-purple-200/50 text-[#0B0714] text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed"
                          >
                            {rwd.stock <= 0
                              ? 'Sin stock'
                              : lockedRef
                                ? `Requiere Nv. ${rwd.minReferralLevel}`
                                : cantAfford
                                  ? 'Puntos insuficientes'
                                  : 'Canjear premio'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {claims.length > 0 ? (
                <div className="bg-[#160F28] border border-purple-300/15 rounded-lg overflow-hidden">
                  <div className="px-6 py-4 border-b border-purple-300/15">
                    <h3 className="text-sm font-semibold text-white">Tus solicitudes de premio</h3>
                  </div>
                  <div className="divide-y divide-white/10">
                    {claims.map((c) => (
                      <div key={c.id} className="px-6 py-3 flex items-center justify-between text-xs">
                        <div>
                          <p className="text-white font-medium">{c.rewardTitle}</p>
                          <p className="text-purple-300/55 font-mono tabular-nums">{c.costPoints} pts</p>
                        </div>
                        <span className={c.status === 'delivered' ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
                          {c.status === 'delivered' ? 'Entregado' : 'Pendiente'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* --- TAB: RANKING --- */}
          {tab === 'ranking' ? (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-bold text-white">Ranking del clan</h1>
                  <p className="text-sm text-purple-200/70 mt-1">Miembros ordenados por desempeño acumulado.</p>
                </div>

                <div className="flex items-center gap-1 p-1 bg-[#160F28] border border-purple-300/15 rounded-md self-start">
                  {(
                    [
                      ['points', 'Puntos'],
                      ['l2MinutesTotal', 'Horas L2'],
                      ['eventPoints', 'Eventos'],
                      ['referralCount', 'Referidos'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setRankingSort(key)}
                      className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                        rankingSort === key ? 'bg-amber-400 text-[#0B0714]' : 'text-purple-200/70 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#160F28] border border-purple-300/15 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="text-purple-200/70 border-b border-purple-300/15 bg-[#110B1F]">
                      <tr>
                        <th className="text-left px-5 py-3 font-medium">#</th>
                        <th className="text-left px-5 py-3 font-medium">Personaje</th>
                        <th className="text-left px-5 py-3 font-medium">Clase</th>
                        <th className="text-left px-5 py-3 font-medium">Rango</th>
                        <th className="text-right px-5 py-3 font-medium">Horas L2</th>
                        <th className="text-right px-5 py-3 font-medium">Referidos</th>
                        <th className="text-right px-5 py-3 font-medium">Puntos</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {sortedRanking.map((m, idx) => (
                        <tr key={m.uid} className={m.uid === uid ? 'bg-purple-500/10' : 'hover:bg-white/[0.02]'}>
                          <td className="px-5 py-3 font-mono tabular-nums text-purple-200/70">{idx + 1}</td>
                          <td className="px-5 py-3 font-semibold text-white">
                            {m.characterName}
                            {m.l2Active ? <span className="ml-2 text-emerald-400 font-normal">· En juego</span> : null}
                          </td>
                          <td className="px-5 py-3 text-purple-100/85">{m.className}</td>
                          <td className="px-5 py-3 text-purple-200/70">{formatClanRankLabel(m.clanRank)}</td>
                          <td className="px-5 py-3 text-right font-mono tabular-nums text-purple-100/85">
                            {formatMinutesAsHours(m.l2MinutesTotal)}
                          </td>
                          <td className="px-5 py-3 text-right font-mono tabular-nums text-purple-100/85">
                            {m.referralCount}
                          </td>
                          <td className="px-5 py-3 text-right font-mono tabular-nums font-semibold text-[#F5C147]">
                            {m.points}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : null}

          {/* --- TAB: DESCARGAS --- */}
          {tab === 'descargas' ? (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-3xl font-bold text-white">Descargas y detector automático</h1>
                <p className="text-sm text-purple-200/70 mt-1">Todo lo necesario para entrar a Lineage 2 Interlude y sincronizar tus horas.</p>
              </div>

              <div className="bg-[#160F28] border border-[#F5C147]/35 rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-[#F5C147] font-medium">Recomendado · Personalizado con tu UID</p>
                  <h2 className="font-display text-2xl font-bold text-white">Detector Automático Lineage 2 (.ps1)</h2>
                  <p className="text-xs text-purple-200/70 max-w-xl leading-relaxed">
                    Ejecútalo con clic derecho → Ejecutar con PowerShell. Monitorea automáticamente cuando abres <span className="font-mono text-purple-100">L2.exe</span> y actualiza tu estado activo en tiempo real.
                  </p>
                </div>
                <a
                  href={`/api/downloads/detector-script?uid=${encodeURIComponent(uid ?? '')}`}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-amber-400 hover:bg-amber-300 text-[#0B0714] text-xs font-semibold rounded-md whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" />
                  Descargar detector
                </a>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {downloads.map((dl) => (
                  <div key={dl.id} className="bg-[#160F28] border border-purple-300/15 rounded-lg p-5 flex flex-col justify-between gap-4">
                    <div>
                      <p className="text-xs text-purple-200/70">
                        {dl.version} · {dl.sizeLabel}
                      </p>
                      <h3 className="text-base font-semibold text-white mt-1">{dl.title}</h3>
                      <p className="text-xs text-purple-200/70 mt-1.5 leading-relaxed">{dl.description}</p>
                    </div>
                    <a
                      href={dl.category === 'detector' ? `/api/downloads/detector-script?uid=${encodeURIComponent(uid ?? '')}` : dl.downloadUrl}
                      target={dl.downloadUrl.startsWith('http') ? '_blank' : undefined}
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 text-xs font-semibold text-[#F5C147] hover:text-amber-300"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Descargar archivo
                    </a>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* --- TAB: NOTIFICACIONES --- */}
          {tab === 'notificaciones' ? (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-bold text-white">Notificaciones push del clan</h1>
                  <p className="text-sm text-purple-200/70 mt-1">Recibe avisos instantáneos cuando se activen eventos o bonificaciones en el juego.</p>
                </div>

                {pushPermission === 'granted' ? (
                  <button
                    type="button"
                    onClick={() => sendLocalPush('LSP Gamer', 'Las notificaciones push están activas en este dispositivo.')}
                    className="px-4 py-2 border border-emerald-500/40 text-emerald-400 text-xs font-semibold rounded-md cursor-pointer self-start"
                  >
                    Probar alerta push
                  </button>
                ) : pushPermission === 'unsupported' ? (
                  <span className="text-xs text-purple-300/55">Tu navegador no soporta alertas push.</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void requestPushPermission()}
                    className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-[#0B0714] text-xs font-semibold rounded-md cursor-pointer self-start"
                  >
                    Activar notificaciones push
                  </button>
                )}
              </div>

              <div className="bg-[#160F28] border border-purple-300/15 rounded-lg divide-y divide-white/10">
                {notifications.length === 0 ? (
                  <p className="p-6 text-xs text-purple-200/70">Aún no se han publicado notificaciones.</p>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className="p-5 space-y-1">
                      <div className="text-xs text-purple-200/70">
                        <span className="text-[#F5C147] font-medium capitalize">{n.category}</span>
                        <span className="mx-2">·</span>
                        <span className="font-mono tabular-nums">{formatRelativeTimestamp(n.createdAt)}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-white">{n.title}</h3>
                      <p className="text-xs text-purple-100/85 leading-relaxed">{n.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : null}

          {/* --- TAB: PERFIL --- */}
          {tab === 'perfil' ? (
            <div className="max-w-xl space-y-6">
              <div>
                <h1 className="font-display text-3xl font-bold text-white">Mi perfil</h1>
                <p className="text-sm text-purple-200/70 mt-1">Actualiza los datos de tu personaje y tu WhatsApp de contacto.</p>
              </div>
              <form onSubmit={(e) => void handleSaveProfile(e)} className="bg-[#160F28] border border-purple-300/15 rounded-lg p-6 space-y-4">
                <div>
                  <label className="block text-xs text-purple-200/70 mb-1">Correo Google (verificado)</label>
                  <input
                    readOnly
                    value={memberPrivate?.email ?? user?.email ?? ''}
                    className="w-full bg-[#0B0714]/60 border border-purple-300/15 rounded-md px-3 py-2 text-xs text-purple-200/70"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-purple-100/85 mb-1">Nick en Lineage 2</label>
                    <input
                      required
                      minLength={2}
                      maxLength={32}
                      value={editChar}
                      onChange={(e) => setEditChar(e.target.value)}
                      className="w-full bg-[#0B0714] border border-purple-300/15 focus:border-[#F5C147] rounded-md px-3 py-2 text-sm text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-purple-100/85 mb-1">Nivel</label>
                    <input
                      type="number"
                      min={1}
                      max={80}
                      value={editLevel}
                      onChange={(e) => setEditLevel(Number(e.target.value) || 1)}
                      className="w-full bg-[#0B0714] border border-purple-300/15 focus:border-[#F5C147] rounded-md px-3 py-2 text-sm text-white font-mono tabular-nums outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-purple-100/85 mb-1">Clase principal</label>
                  <select
                    value={editClass}
                    onChange={(e) => setEditClass(e.target.value)}
                    className="w-full bg-[#0B0714] border border-purple-300/15 focus:border-[#F5C147] rounded-md px-3 py-2 text-sm text-white outline-none"
                  >
                    {L2_INTERLUDE_CLASSES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-purple-100/85 mb-1">WhatsApp</label>
                  <input
                    required
                    value={editWhatsapp}
                    onChange={(e) => setEditWhatsapp(e.target.value)}
                    className="w-full bg-[#0B0714] border border-purple-300/15 focus:border-[#F5C147] rounded-md px-3 py-2 text-sm text-white font-mono outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={profileBusy}
                  className="px-5 py-2.5 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#0B0714] text-xs font-semibold rounded-md cursor-pointer"
                >
                  {profileBusy ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </form>
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
