import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  Calendar,
  Check,
  Database,
  Download,
  Gift,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { seedInitialClanData } from '../lib/seed';
import {
  ALL_PERMISSIONS,
  CLAN_RANKS,
  type ClanEventDoc,
  type ClanRank,
  computeReferralLevel,
  type DownloadCategory,
  type DownloadItemDoc,
  type EventCategory,
  type EventStatus,
  formatClanRankLabel,
  formatMinutesAsHours,
  IMAGES,
  type MemberDoc,
  type MemberPrivateDoc,
  normalizeClanRank,
  type NotificationCategory,
  type NotificationDoc,
  type PermissionKey,
  type ReferralDoc,
  type RewardCategory,
  type RewardClaimDoc,
  type RewardDoc,
  USER_ROLES,
  type UserRole,
} from '../lib/types';
import { BrandImage } from './BrandImage';

type AdminTab = 'reportes' | 'usuarios' | 'eventos' | 'premios' | 'push' | 'descargas';

interface AdminViewProps {
  onBackToDashboard: () => void;
}

const CHART_COLORS = ['#F5C147', '#A855F7', '#38BDF8', '#10B981', '#EC4899'];

export function AdminView({ onBackToDashboard }: AdminViewProps) {
  const { user, isAdmin, sendLocalPush } = useAuth();
  const [tab, setTab] = useState<AdminTab>('reportes');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [members, setMembers] = useState<MemberDoc[]>([]);
  const [privates, setPrivates] = useState<Record<string, MemberPrivateDoc>>({});
  const [events, setEvents] = useState<ClanEventDoc[]>([]);
  const [rewards, setRewards] = useState<RewardDoc[]>([]);
  const [claims, setClaims] = useState<RewardClaimDoc[]>([]);
  const [referrals, setReferrals] = useState<ReferralDoc[]>([]);
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);
  const [downloads, setDownloads] = useState<DownloadItemDoc[]>([]);

  // User Edit Modal
  const [searchQuery, setSearchQuery] = useState('');
  const [editingMember, setEditingMember] = useState<MemberDoc | null>(null);
  const [editRole, setEditRole] = useState<UserRole>('member');
  const [editRank, setEditRank] = useState<ClanRank>('Recluta');
  const [editPerms, setEditPerms] = useState<PermissionKey[]>([]);
  const [editPoints, setEditPoints] = useState(0);
  const [grantAdminFlag, setGrantAdminFlag] = useState(false);

  // Forms
  const [evtTitle, setEvtTitle] = useState('');
  const [evtDesc, setEvtDesc] = useState('');
  const [evtCat, setEvtCat] = useState<EventCategory>('raid');
  const [evtBonus, setEvtBonus] = useState('x2 Puntos de Clan');
  const [evtPoints, setEvtPoints] = useState(150);
  const [evtStart, setEvtStart] = useState('2026-12-28T21:00');
  const [evtStatus, setEvtStatus] = useState<EventStatus>('scheduled');
  const [evtNotify, setEvtNotify] = useState(true);

  const [rwdTitle, setRwdTitle] = useState('');
  const [rwdDesc, setRwdDesc] = useState('');
  const [rwdCat, setRwdCat] = useState<RewardCategory>('points');
  const [rwdCost, setRwdCost] = useState(300);
  const [rwdMinRef, setRwdMinRef] = useState(0);
  const [rwdStock, setRwdStock] = useState(10);

  const [pushTitle, setPushTitle] = useState('');
  const [pushMsg, setPushMsg] = useState('');
  const [pushCat, setPushCat] = useState<NotificationCategory>('bonus');

  const [dlTitle, setDlTitle] = useState('');
  const [dlDesc, setDlDesc] = useState('');
  const [dlVersion, setDlVersion] = useState('v1.0');
  const [dlSize, setDlSize] = useState('120 MB');
  const [dlCat, setDlCat] = useState<DownloadCategory>('patch');
  const [dlUrl, setDlUrl] = useState('https://');

  const [seeding, setSeeding] = useState(false);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const listCol = async (colName: string, maxItems: number, requirePublic = false) => {
      try {
        const q = requirePublic
          ? query(collection(db, colName), where('isPublic', '==', true), limit(maxItems))
          : query(collection(db, colName), limit(maxItems));
        return await getDocs(q);
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, colName);
      }
    };

    try {
      const publicOnly = !isAdmin;
      const [mSnap, eSnap, rSnap, nSnap, dlSnap] = await Promise.all([
        listCol('members', 200, publicOnly),
        listCol('events', 100, publicOnly),
        listCol('rewards', 100, publicOnly),
        listCol('notifications', 50, publicOnly),
        listCol('downloads', 50, publicOnly),
      ]);

      setMembers(mSnap.docs.map((d) => d.data() as MemberDoc));
      setEvents(eSnap.docs.map((d) => d.data() as ClanEventDoc));
      setRewards(rSnap.docs.map((d) => d.data() as RewardDoc));
      setNotifications(
        nSnap.docs
          .map((d) => d.data() as NotificationDoc)
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
      );
      setDownloads(dlSnap.docs.map((d) => d.data() as DownloadItemDoc));

      if (isAdmin) {
        const [pSnap, cSnap, refSnap] = await Promise.all([
          listCol('memberPrivate', 200),
          listCol('rewardClaims', 150),
          listCol('referrals', 150),
        ]);
        const map: Record<string, MemberPrivateDoc> = {};
        pSnap.docs.forEach((docSnap) => {
          const data = docSnap.data() as MemberPrivateDoc;
          map[data.uid] = data;
        });
        setPrivates(map);
        setClaims(cSnap.docs.map((d) => d.data() as RewardClaimDoc));
        setReferrals(refSnap.docs.map((d) => d.data() as ReferralDoc));
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin, user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // --- Reports Data ---
  const totalClanPoints = useMemo(
    () => members.reduce((acc, m) => acc + (m.points || 0), 0),
    [members]
  );
  const totalL2Minutes = useMemo(
    () => members.reduce((acc, m) => acc + (m.l2MinutesTotal || 0), 0),
    [members]
  );
  const activeMembersCount = useMemo(
    () => members.filter((m) => m.l2Active).length,
    [members]
  );

  const eventParticipationData = useMemo(
    () =>
      events.slice(0, 6).map((e) => ({
        name: e.title.slice(0, 14),
        inscritos: e.participantsCount || 0,
      })),
    [events]
  );

  const pointsByMemberData = useMemo(
    () =>
      [...members]
        .sort((a, b) => (b.points || 0) - (a.points || 0))
        .slice(0, 7)
        .map((m) => ({
          name: m.characterName.slice(0, 10),
          puntos: m.points || 0,
        })),
    [members]
  );

  const membersByRank = useMemo(() => {
    const counts: Record<string, number> = {};
    CLAN_RANKS.forEach((r) => (counts[r] = 0));
    members.forEach((m) => {
      const r = normalizeClanRank(m.clanRank);
      counts[r] = (counts[r] ?? 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .filter((d) => d.value > 0);
  }, [members]);

  const topActivityMembers = useMemo(
    () =>
      [...members]
        .sort((a, b) => (b.l2MinutesTotal || 0) - (a.l2MinutesTotal || 0))
        .slice(0, 7)
        .map((m) => ({
          name: m.characterName.slice(0, 10),
          horas: Number(((m.l2MinutesTotal || 0) / 60).toFixed(1)),
          puntos: m.points || 0,
        })),
    [members]
  );

  const exportCsv = () => {
    const header = ['UID', 'Personaje', 'Clase', 'Nivel', 'Rango', 'Rol', 'Puntos', 'Horas_L2', 'Referidos', 'WhatsApp', 'Email'];
    const rows = members.map((m) => {
      const p = privates[m.uid];
      return [
        m.uid,
        m.characterName,
        m.className,
        m.level,
        formatClanRankLabel(m.clanRank),
        m.role,
        m.points,
        ((m.l2MinutesTotal || 0) / 60).toFixed(1),
        m.referralCount,
        p?.whatsapp ?? '',
        p?.email ?? '',
      ]
        .map((val) => `"${String(val).replace(/"/g, '""')}"`)
        .join(',');
    });
    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lsp-gamer-reporte-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('ok', 'Reporte CSV exportado.');
  };

  // --- Admin Actions ---
  const handleSeed = async () => {
    if (!user || seeding) return;
    setSeeding(true);
    try {
      await seedInitialClanData(user.uid);
      await loadAll();
      showToast('ok', 'Eventos, premios, descargas y alerta de bienvenida cargados.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Error al cargar datos iniciales.');
    } finally {
      setSeeding(false);
    }
  };

  const openMemberEdit = (m: MemberDoc) => {
    setEditingMember(m);
    setEditRole(m.role);
    setEditRank(normalizeClanRank(m.clanRank));
    setEditPerms([...(m.permissions ?? [])]);
    setEditPoints(m.points ?? 0);
    setGrantAdminFlag(m.role === 'admin' || m.role === 'super_admin');
  };

  const handleSaveMemberEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingMember || !user) return;
    try {
      await updateDoc(doc(db, 'members', editingMember.uid), {
        role: editRole,
        clanRank: editRank,
        permissions: editPerms,
        points: Math.max(0, Math.round(editPoints)),
        updatedAt: serverTimestamp(),
      });
      if (grantAdminFlag) {
        await setDoc(doc(db, 'admins', editingMember.uid), {
          uid: editingMember.uid,
          grantedAt: serverTimestamp(),
        });
      }
      setMembers((prev) =>
        prev.map((m) =>
          m.uid === editingMember.uid
            ? { ...m, role: editRole, clanRank: editRank, permissions: editPerms, points: Math.max(0, Math.round(editPoints)) }
            : m
        )
      );
      setEditingMember(null);
      showToast('ok', `Permisos de ${editingMember.characterName} actualizados.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `members/${editingMember.uid}`);
    }
  };

  const handleCreateEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const id = `evt-${Date.now()}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'events', id), {
        id,
        title: evtTitle.trim(),
        description: evtDesc.trim(),
        category: evtCat,
        bonusMultiplier: evtBonus.trim(),
        pointsReward: Math.max(0, Math.round(evtPoints)),
        startAt: evtStart,
        status: evtStatus,
        isPublic: true,
        participantsCount: 0,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (evtNotify) {
        const nid = `notif-${Date.now()}`;
        batch.set(doc(db, 'notifications', nid), {
          id: nid,
          title: `Evento: ${evtTitle.trim()}`,
          message: `${evtBonus.trim()} · Recompensa +${Math.round(evtPoints)} puntos. Revisa la sección Eventos.`,
          category: evtCat === 'siege' ? 'siege' : evtCat === 'bonus' ? 'bonus' : 'event',
          isPublic: true,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setEvtTitle('');
      setEvtDesc('');
      await loadAll();
      if (evtNotify) sendLocalPush(`LSP Gamer: ${evtTitle}`, evtBonus);
      showToast('ok', 'Evento creado correctamente.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'events');
    }
  };

  const handleEventStatus = async (evt: ClanEventDoc, next: EventStatus) => {
    try {
      await updateDoc(doc(db, 'events', evt.id), {
        status: next,
        updatedAt: serverTimestamp(),
      });
      setEvents((prev) => prev.map((e) => (e.id === evt.id ? { ...e, status: next } : e)));
      showToast('ok', `Estado de "${evt.title}" actualizado.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `events/${evt.id}`);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'events', id));
      setEvents((prev) => prev.filter((e) => e.id !== id));
      showToast('ok', 'Evento eliminado.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `events/${id}`);
    }
  };

  const handleCreateReward = async (e: FormEvent) => {
    e.preventDefault();
    const id = `rwd-${Date.now()}`;
    try {
      await setDoc(doc(db, 'rewards', id), {
        id,
        title: rwdTitle.trim(),
        description: rwdDesc.trim(),
        category: rwdCat,
        costPoints: Math.max(0, Math.round(rwdCost)),
        minReferralLevel: Math.max(0, Math.min(5, Math.round(rwdMinRef))),
        stock: Math.max(0, Math.round(rwdStock)),
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setRwdTitle('');
      setRwdDesc('');
      await loadAll();
      showToast('ok', 'Premio publicado.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'rewards');
    }
  };

  const handleDeliverClaim = async (claim: RewardClaimDoc) => {
    try {
      await updateDoc(doc(db, 'rewardClaims', claim.id), { status: 'delivered' });
      setClaims((prev) => prev.map((c) => (c.id === claim.id ? { ...c, status: 'delivered' } : c)));
      showToast('ok', 'Premio marcado como entregado.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `rewardClaims/${claim.id}`);
    }
  };

  const handleApproveReferral = async (ref: ReferralDoc) => {
    const referrer = members.find((m) => m.uid === ref.referrerUid);
    if (!referrer) return;
    try {
      const nextCount = (referrer.referralCount || 0) + 1;
      const nextLevel = computeReferralLevel(nextCount);
      await updateDoc(doc(db, 'members', referrer.uid), {
        referralCount: nextCount,
        referralLevel: nextLevel,
        points: (referrer.points || 0) + ref.rewardPoints,
        updatedAt: serverTimestamp(),
      });
      setMembers((prev) =>
        prev.map((m) =>
          m.uid === referrer.uid
            ? { ...m, referralCount: nextCount, referralLevel: nextLevel, points: (m.points || 0) + ref.rewardPoints }
            : m
        )
      );
      showToast('ok', `Referido acreditado a ${referrer.characterName} (+${ref.rewardPoints} pts).`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `members/${ref.referrerUid}`);
    }
  };

  const handleSendPush = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const id = `notif-${Date.now()}`;
    try {
      await setDoc(doc(db, 'notifications', id), {
        id,
        title: pushTitle.trim(),
        message: pushMsg.trim(),
        category: pushCat,
        isPublic: true,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      sendLocalPush(`LSP Gamer: ${pushTitle.trim()}`, pushMsg.trim());
      setPushTitle('');
      setPushMsg('');
      await loadAll();
      showToast('ok', 'Notificación push enviada al clan.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'notifications');
    }
  };

  const handleCreateDownload = async (e: FormEvent) => {
    e.preventDefault();
    const id = `dl-${Date.now()}`;
    try {
      await setDoc(doc(db, 'downloads', id), {
        id,
        title: dlTitle.trim(),
        description: dlDesc.trim(),
        version: dlVersion.trim(),
        sizeLabel: dlSize.trim(),
        category: dlCat,
        downloadUrl: dlUrl.trim(),
        isPublic: true,
        createdAt: serverTimestamp(),
      });
      setDlTitle('');
      setDlDesc('');
      await loadAll();
      showToast('ok', 'Descarga añadida.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'downloads');
    }
  };

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.characterName.toLowerCase().includes(q) ||
        m.className.toLowerCase().includes(q) ||
        (privates[m.uid]?.email ?? '').toLowerCase().includes(q) ||
        (privates[m.uid]?.whatsapp ?? '').toLowerCase().includes(q)
    );
  }, [members, privates, searchQuery]);

  const adminNav: { id: AdminTab; label: string; icon: typeof BarChart3 }[] = [
    { id: 'reportes', label: 'Reportes', icon: BarChart3 },
    { id: 'usuarios', label: 'Usuarios y roles', icon: Users },
    { id: 'eventos', label: 'Eventos', icon: Calendar },
    { id: 'premios', label: 'Premios y ref.', icon: Gift },
    { id: 'push', label: 'Push alertas', icon: Bell },
    { id: 'descargas', label: 'Descargas', icon: Download },
  ];

  return (
    <div className="min-h-screen bg-[#0B0714] text-[#F1F3F7] flex flex-col">
      <header className="h-16 px-4 sm:px-8 border-b border-purple-300/15 bg-[#110B1F] flex items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <BrandImage src={IMAGES.logo} alt="LSP Gamer" className="h-9 w-auto object-contain" />
          <span className="font-display text-xl font-bold text-white whitespace-nowrap">LSP <span className="text-[#F5C147]">Admin</span></span>
        </div>

        <div className="flex items-center gap-3">
          {isAdmin ? (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeed()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-300 border border-amber-500/30 hover:bg-amber-500/10 rounded-md cursor-pointer whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              {seeding ? 'Cargando...' : 'Cargar datos iniciales'}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-purple-100 border border-purple-300/20 hover:border-purple-300/40 rounded-md cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Volver al dashboard
          </button>
        </div>
      </header>

      <div className="border-b border-purple-300/15 bg-[#0B0714]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 flex items-center gap-1 overflow-x-auto py-2">
          {adminNav.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-amber-400 text-[#0B0714]' : 'text-purple-200/70 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {toast ? (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#160F28] border border-purple-300/20 rounded-md px-4 py-3 text-xs text-white shadow-xl">
          <span className={toast.type === 'ok' ? 'text-emerald-400 font-semibold mr-2' : 'text-red-400 font-semibold mr-2'}>
            {toast.type === 'ok' ? 'Listo' : 'Error'}
          </span>
          {toast.text}
        </div>
      ) : null}

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-8 space-y-8">
        {loading ? (
          <div className="py-20 text-center text-sm text-purple-200/70">Cargando métricas y registros del clan...</div>
        ) : null}

        {/* --- REPORTES ESTADÍSTICOS --- */}
        {!loading && tab === 'reportes' ? (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">Reportes y estadísticas del clan</h1>
                <p className="text-sm text-purple-200/70 mt-1">Panorama completo de actividad, eventos, puntos y rangos.</p>
              </div>
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-2 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-[#0B0714] text-xs font-semibold rounded-md cursor-pointer self-start"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar CSV
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#160F28] border border-purple-300/15 rounded-md p-5">
                <p className="text-xs text-purple-200/70">Miembros registrados</p>
                <p className="font-mono text-2xl font-semibold text-white mt-2 tabular-nums">{members.length}</p>
                <p className="text-xs text-emerald-400 mt-1">{activeMembersCount} activos en L2</p>
              </div>
              <div className="bg-[#160F28] border border-purple-300/15 rounded-md p-5">
                <p className="text-xs text-purple-200/70">Horas L2 acumuladas</p>
                <p className="font-mono text-2xl font-semibold text-white mt-2 tabular-nums">
                  {formatMinutesAsHours(totalL2Minutes)}
                </p>
                <p className="text-xs text-purple-300/55 mt-1">Total histórico</p>
              </div>
              <div className="bg-[#160F28] border border-purple-300/15 rounded-md p-5">
                <p className="text-xs text-purple-200/70">Puntos totales del clan</p>
                <p className="font-mono text-2xl font-semibold text-[#F5C147] mt-2 tabular-nums">
                  {totalClanPoints}
                </p>
                <p className="text-xs text-purple-300/55 mt-1">{claims.length} canjes registrados</p>
              </div>
              <div className="bg-[#160F28] border border-purple-300/15 rounded-md p-5">
                <p className="text-xs text-purple-200/70">Eventos activos</p>
                <p className="font-mono text-2xl font-semibold text-white mt-2 tabular-nums">
                  {events.filter((e) => e.status === 'active').length}
                </p>
                <p className="text-xs text-purple-300/55 mt-1">{referrals.length} referidos totales</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[#160F28] border border-purple-300/15 rounded-lg p-6 space-y-4">
                <h2 className="text-sm font-semibold text-white">Horas L2 y actividad por miembro (Top 7)</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topActivityMembers}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(192,132,252,0.12)" />
                      <XAxis dataKey="name" stroke="#C4B5FD" fontSize={11} />
                      <YAxis stroke="#C4B5FD" fontSize={11} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#110B1F', border: '1px solid rgba(192,132,252,0.2)', borderRadius: 6, fontSize: 12 }}
                      />
                      <Bar dataKey="horas" name="Horas L2" fill="#A855F7" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-[#160F28] border border-purple-300/15 rounded-lg p-6 space-y-4">
                <h2 className="text-sm font-semibold text-white">Puntos acumulados por miembro (Top 7)</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={pointsByMemberData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(192,132,252,0.12)" />
                      <XAxis dataKey="name" stroke="#C4B5FD" fontSize={11} />
                      <YAxis stroke="#C4B5FD" fontSize={11} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#110B1F', border: '1px solid rgba(192,132,252,0.2)', borderRadius: 6, fontSize: 12 }}
                      />
                      <Bar dataKey="puntos" name="Puntos" fill="#F5C147" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-[#160F28] border border-purple-300/15 rounded-lg p-6 space-y-4">
                <h2 className="text-sm font-semibold text-white">Distribución de rangos del clan</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={membersByRank} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={88} paddingAngle={3}>
                        {membersByRank.map((entry, idx) => (
                          <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ backgroundColor: '#110B1F', border: '1px solid rgba(192,132,252,0.22)', borderRadius: 6, fontSize: 12 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-purple-100/85 justify-center">
                  {membersByRank.map((entry, idx) => (
                    <span key={entry.name} className="font-mono tabular-nums">
                      <span className="inline-block w-2.5 h-2.5 rounded-sm mr-1.5" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                      {entry.name}: {entry.value}
                    </span>
                  ))}
                </div>
              </div>

              <div className="bg-[#160F28] border border-purple-300/15 rounded-lg p-6 space-y-4">
                <h2 className="text-sm font-semibold text-white">Participación confirmada por evento</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={eventParticipationData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(192,132,252,0.12)" />
                      <XAxis dataKey="name" stroke="#C4B5FD" fontSize={11} />
                      <YAxis stroke="#C4B5FD" fontSize={11} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#110B1F', border: '1px solid rgba(192,132,252,0.22)', borderRadius: 6, fontSize: 12 }}
                      />
                      <Bar dataKey="inscritos" name="Inscritos" fill="#10B981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {/* --- USUARIOS, ROLES Y PERMISOS --- */}
        {!loading && tab === 'usuarios' ? (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-bold text-white">Usuarios, roles y permisos</h1>
                <p className="text-sm text-purple-200/70 mt-1">Control completo de acceso, WhatsApp verificado, rangos y puntos.</p>
              </div>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar nick, clase, WhatsApp..."
                className="w-full sm:w-72 bg-[#160F28] border border-purple-300/15 focus:border-[#F5C147] rounded-md px-3.5 py-2 text-xs text-white outline-none"
              />
            </div>

            <div className="bg-[#160F28] border border-purple-300/15 rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[#110B1F] text-purple-200/70 border-b border-purple-300/15">
                    <tr>
                      <th className="text-left px-5 py-3 font-medium">Personaje</th>
                      <th className="text-left px-5 py-3 font-medium">WhatsApp</th>
                      <th className="text-left px-5 py-3 font-medium">Rol</th>
                      <th className="text-left px-5 py-3 font-medium">Rango</th>
                      <th className="text-right px-5 py-3 font-medium">Horas L2</th>
                      <th className="text-right px-5 py-3 font-medium">Puntos</th>
                      <th className="text-right px-5 py-3 font-medium">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredMembers.map((m) => (
                      <tr key={m.uid} className="hover:bg-white/[0.02]">
                        <td className="px-5 py-3">
                          <p className="font-semibold text-white">{m.characterName}</p>
                          <p className="text-purple-300/55">{m.className} · Nv. {m.level}</p>
                        </td>
                        <td className="px-5 py-3 font-mono text-purple-100/85">
                          {privates[m.uid]?.whatsapp || 'Restringido'}
                        </td>
                        <td className="px-5 py-3 text-purple-100/85">{m.role}</td>
                        <td className="px-5 py-3 text-purple-100/85">{formatClanRankLabel(m.clanRank)}</td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums text-purple-100/85">
                          {formatMinutesAsHours(m.l2MinutesTotal)}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums text-[#F5C147] font-semibold">
                          {m.points}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openMemberEdit(m)}
                            className="text-[#F5C147] hover:text-amber-300 font-medium cursor-pointer"
                          >
                            Editar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : null}

        {/* --- EVENTOS --- */}
        {!loading && tab === 'eventos' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={(e) => void handleCreateEvent(e)} className="lg:col-span-5 bg-[#160F28] border border-purple-300/15 rounded-lg p-6 space-y-4 self-start">
              <h2 className="font-display text-2xl font-bold text-white">Crear evento</h2>
              <input required value={evtTitle} onChange={(e) => setEvtTitle(e.target.value)} placeholder="Título (ej: Asedio de Aden)" className="w-full bg-[#0B0714] border border-purple-300/15 rounded-md px-3 py-2 text-sm text-white outline-none" />
              <textarea required rows={3} value={evtDesc} onChange={(e) => setEvtDesc(e.target.value)} placeholder="Descripción y reglas del evento" className="w-full bg-[#0B0714] border border-purple-300/15 rounded-md px-3 py-2 text-xs text-white outline-none" />
              <div className="grid grid-cols-2 gap-3">
                <select value={evtCat} onChange={(e) => setEvtCat(e.target.value as EventCategory)} className="bg-[#0B0714] border border-purple-300/15 rounded-md px-3 py-2 text-xs text-white">
                  <option value="siege">Asedio</option>
                  <option value="raid">Raid Boss</option>
                  <option value="pvp">PvP</option>
                  <option value="bonus">Bonus</option>
                  <option value="clan">Clan</option>
                </select>
                <select value={evtStatus} onChange={(e) => setEvtStatus(e.target.value as EventStatus)} className="bg-[#0B0714] border border-purple-300/15 rounded-md px-3 py-2 text-xs text-white">
                  <option value="scheduled">Programado</option>
                  <option value="active">Activo</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input value={evtBonus} onChange={(e) => setEvtBonus(e.target.value)} placeholder="Multiplicador" className="bg-[#0B0714] border border-purple-300/15 rounded-md px-3 py-2 text-xs text-white" />
                <input type="number" min={0} value={evtPoints} onChange={(e) => setEvtPoints(Number(e.target.value))} placeholder="Puntos" className="bg-[#0B0714] border border-purple-300/15 rounded-md px-3 py-2 text-xs text-white font-mono" />
              </div>
              <input value={evtStart} onChange={(e) => setEvtStart(e.target.value)} placeholder="Fecha/Hora (YYYY-MM-DDTHH:MM)" className="w-full bg-[#0B0714] border border-purple-300/15 rounded-md px-3 py-2 text-xs text-white font-mono" />
              <label className="flex items-center gap-2 text-xs text-purple-100/85 cursor-pointer">
                <input type="checkbox" checked={evtNotify} onChange={(e) => setEvtNotify(e.target.checked)} className="accent-amber-400" />
                Enviar notificación push al crear
              </label>
              <button type="submit" className="w-full inline-flex items-center justify-center gap-2 py-2.5 bg-amber-400 hover:bg-amber-300 text-[#0B0714] text-xs font-semibold rounded-md cursor-pointer">
                <Plus className="w-4 h-4" /> Publicar evento
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              {events.map((evt) => (
                <div key={evt.id} className="bg-[#160F28] border border-purple-300/15 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-purple-200/70">
                      {evt.status === 'active' ? 'Activo' : evt.status === 'scheduled' ? 'Programado' : 'Finalizado'} · +{evt.pointsReward} pts · {evt.participantsCount} inscritos
                    </p>
                    <h3 className="text-base font-semibold text-white mt-0.5">{evt.title}</h3>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {evt.status !== 'active' ? (
                      <button type="button" onClick={() => void handleEventStatus(evt, 'active')} className="px-3 py-1.5 text-xs border border-emerald-500/40 text-emerald-400 rounded cursor-pointer">Activar</button>
                    ) : (
                      <button type="button" onClick={() => void handleEventStatus(evt, 'completed')} className="px-3 py-1.5 text-xs border border-purple-300/25 text-purple-100/85 rounded cursor-pointer">Finalizar</button>
                    )}
                    <button type="button" onClick={() => void handleDeleteEvent(evt.id)} className="p-1.5 text-red-400 hover:bg-red-500/10 rounded cursor-pointer" aria-label="Eliminar">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* --- PREMIOS, CANJES Y REFERIDOS --- */}
        {!loading && tab === 'premios' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={(e) => void handleCreateReward(e)} className="lg:col-span-4 bg-[#160F28] border border-purple-300/15 rounded-lg p-6 space-y-4 self-start">
              <h2 className="font-display text-2xl font-bold text-white">Nuevo premio</h2>
              <input required value={rwdTitle} onChange={(e) => setRwdTitle(e.target.value)} placeholder="Nombre del premio" className="w-full bg-[#0B0714] border border-purple-300/15 rounded-md px-3 py-2 text-xs text-white" />
              <textarea required rows={3} value={rwdDesc} onChange={(e) => setRwdDesc(e.target.value)} placeholder="Descripción" className="w-full bg-[#0B0714] border border-purple-300/15 rounded-md px-3 py-2 text-xs text-white" />
              <select value={rwdCat} onChange={(e) => setRwdCat(e.target.value as RewardCategory)} className="w-full bg-[#0B0714] border border-purple-300/15 rounded-md px-3 py-2 text-xs text-white">
                <option value="points">Tienda de puntos</option>
                <option value="referral">Exclusivo referidos</option>
                <option value="event">Evento</option>
              </select>
              <div className="grid grid-cols-3 gap-2">
                <input type="number" min={0} value={rwdCost} onChange={(e) => setRwdCost(Number(e.target.value))} placeholder="Costo" className="bg-[#0B0714] border border-purple-300/15 rounded-md px-2 py-2 text-xs text-white font-mono" />
                <input type="number" min={0} max={5} value={rwdMinRef} onChange={(e) => setRwdMinRef(Number(e.target.value))} placeholder="Nv.Ref" className="bg-[#0B0714] border border-purple-300/15 rounded-md px-2 py-2 text-xs text-white font-mono" />
                <input type="number" min={0} value={rwdStock} onChange={(e) => setRwdStock(Number(e.target.value))} placeholder="Stock" className="bg-[#0B0714] border border-purple-300/15 rounded-md px-2 py-2 text-xs text-white font-mono" />
              </div>
              <button type="submit" className="w-full py-2.5 bg-amber-400 hover:bg-amber-300 text-[#0B0714] text-xs font-semibold rounded-md cursor-pointer">
                Publicar premio
              </button>
            </form>

            <div className="lg:col-span-8 space-y-6">
              <div className="bg-[#160F28] border border-purple-300/15 rounded-lg p-6 space-y-3">
                <h3 className="text-sm font-semibold text-white">Solicitudes de canje ({claims.length})</h3>
                {claims.length === 0 ? (
                  <p className="text-xs text-purple-200/70">No hay canjes pendientes.</p>
                ) : (
                  <div className="divide-y divide-white/10">
                    {claims.map((c) => (
                      <div key={c.id} className="py-3 flex items-center justify-between text-xs">
                        <div>
                          <p className="text-white font-medium">{c.rewardTitle}</p>
                          <p className="text-purple-200/70">{c.characterName} · {c.costPoints} pts</p>
                        </div>
                        {c.status === 'pending' ? (
                          <button type="button" onClick={() => void handleDeliverClaim(c)} className="inline-flex items-center gap-1 px-3 py-1 bg-emerald-600 text-white rounded cursor-pointer">
                            <Check className="w-3 h-3" /> Marcar entregado
                          </button>
                        ) : (
                          <span className="text-emerald-400">Entregado</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-[#160F28] border border-purple-300/15 rounded-lg p-6 space-y-3">
                <h3 className="text-sm font-semibold text-white">Referidos registrados ({referrals.length})</h3>
                {referrals.length === 0 ? (
                  <p className="text-xs text-purple-200/70">No hay referidos registrados todavía.</p>
                ) : (
                  <div className="divide-y divide-white/10">
                    {referrals.map((r) => (
                      <div key={r.id} className="py-3 flex items-center justify-between text-xs">
                        <div>
                          <p className="text-white font-medium">Invitado: {r.referredName}</p>
                          <p className="text-purple-200/70 font-mono">Código: {r.referralCode} · +{r.rewardPoints} pts</p>
                        </div>
                        <button type="button" onClick={() => void handleApproveReferral(r)} className="px-3 py-1 border border-[#F5C147]/45 text-[#F5C147] rounded cursor-pointer">
                          Acreditar bono
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}

        {/* --- PUSH NOTIFICATIONS --- */}
        {!loading && tab === 'push' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={(e) => void handleSendPush(e)} className="lg:col-span-5 bg-[#160F28] border border-purple-300/15 rounded-lg p-6 space-y-4 self-start">
              <h2 className="font-display text-2xl font-bold text-white">Enviar notificación push</h2>
              <input required value={pushTitle} onChange={(e) => setPushTitle(e.target.value)} placeholder="Título de la alerta" className="w-full bg-[#0B0714] border border-purple-300/15 rounded-md px-3 py-2 text-sm text-white" />
              <textarea required rows={3} value={pushMsg} onChange={(e) => setPushMsg(e.target.value)} placeholder="Ej: Bonus x2 de Drop activo durante 4 horas." className="w-full bg-[#0B0714] border border-purple-300/15 rounded-md px-3 py-2 text-xs text-white" />
              <select value={pushCat} onChange={(e) => setPushCat(e.target.value as NotificationCategory)} className="w-full bg-[#0B0714] border border-purple-300/15 rounded-md px-3 py-2 text-xs text-white">
                <option value="bonus">Bonificación</option>
                <option value="event">Evento</option>
                <option value="siege">Asedio</option>
                <option value="system">Sistema</option>
              </select>
              <button type="submit" className="w-full py-2.5 bg-amber-400 hover:bg-amber-300 text-[#0B0714] text-xs font-semibold rounded-md cursor-pointer">
                Emitir alerta a todo el clan
              </button>
            </form>

            <div className="lg:col-span-7 bg-[#160F28] border border-purple-300/15 rounded-lg divide-y divide-white/10">
              {notifications.map((n) => (
                <div key={n.id} className="p-5 space-y-1">
                  <p className="text-xs text-[#F5C147] font-medium capitalize">{n.category}</p>
                  <p className="text-sm font-semibold text-white">{n.title}</p>
                  <p className="text-xs text-purple-200/70">{n.message}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* --- DESCARGAS --- */}
        {!loading && tab === 'descargas' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={(e) => void handleCreateDownload(e)} className="lg:col-span-5 bg-[#160F28] border border-purple-300/15 rounded-lg p-6 space-y-4 self-start">
              <h2 className="font-display text-2xl font-bold text-white">Agregar descarga</h2>
              <input required value={dlTitle} onChange={(e) => setDlTitle(e.target.value)} placeholder="Nombre del archivo" className="w-full bg-[#0B0714] border border-purple-300/15 rounded-md px-3 py-2 text-xs text-white" />
              <textarea required rows={2} value={dlDesc} onChange={(e) => setDlDesc(e.target.value)} placeholder="Descripción" className="w-full bg-[#0B0714] border border-purple-300/15 rounded-md px-3 py-2 text-xs text-white" />
              <div className="grid grid-cols-3 gap-2">
                <input value={dlVersion} onChange={(e) => setDlVersion(e.target.value)} placeholder="Versión" className="bg-[#0B0714] border border-purple-300/15 rounded-md px-2 py-2 text-xs text-white" />
                <input value={dlSize} onChange={(e) => setDlSize(e.target.value)} placeholder="Tamaño" className="bg-[#0B0714] border border-purple-300/15 rounded-md px-2 py-2 text-xs text-white" />
                <select value={dlCat} onChange={(e) => setDlCat(e.target.value as DownloadCategory)} className="bg-[#0B0714] border border-purple-300/15 rounded-md px-2 py-2 text-xs text-white">
                  <option value="client">Cliente</option>
                  <option value="patch">Parche</option>
                  <option value="detector">Detector</option>
                  <option value="guide">Guía</option>
                </select>
              </div>
              <input required value={dlUrl} onChange={(e) => setDlUrl(e.target.value)} placeholder="URL de descarga" className="w-full bg-[#0B0714] border border-purple-300/15 rounded-md px-3 py-2 text-xs text-white font-mono" />
              <button type="submit" className="w-full py-2.5 bg-amber-400 hover:bg-amber-300 text-[#0B0714] text-xs font-semibold rounded-md cursor-pointer">
                Guardar descarga
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              {downloads.map((dl) => (
                <div key={dl.id} className="bg-[#160F28] border border-purple-300/15 rounded-lg p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-white">{dl.title}</p>
                    <p className="text-xs text-purple-200/70">{dl.version} · {dl.sizeLabel}</p>
                  </div>
                  <a href={dl.downloadUrl} target="_blank" rel="noreferrer" className="text-xs text-[#F5C147] hover:text-amber-300">Abrir</a>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </main>

      {/* Edit User Role & Permissions Modal */}
      {editingMember ? (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={(e) => void handleSaveMemberEdit(e)} className="w-full max-w-lg bg-[#160F28] border border-purple-300/20 rounded-lg p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-white">Editar: {editingMember.characterName}</h2>
              <button type="button" onClick={() => setEditingMember(null)} className="text-purple-200/70 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-purple-200/70 mb-1">Rol</label>
                <select value={editRole} onChange={(e) => setEditRole(e.target.value as UserRole)} className="w-full bg-[#0B0714] border border-purple-300/15 rounded-md px-2.5 py-2 text-xs text-white">
                  {USER_ROLES.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-purple-200/70 mb-1">Rango</label>
                <select value={editRank} onChange={(e) => setEditRank(e.target.value as ClanRank)} className="w-full bg-[#0B0714] border border-purple-300/15 rounded-md px-2.5 py-2 text-xs text-white">
                  {CLAN_RANKS.map((rk, i) => (
                    <option key={rk} value={rk}>{`${i + 1}. ${rk}`}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-purple-200/70 mb-1">Puntos</label>
                <input type="number" min={0} value={editPoints} onChange={(e) => setEditPoints(Number(e.target.value))} className="w-full bg-[#0B0714] border border-purple-300/15 rounded-md px-2.5 py-2 text-xs text-white font-mono" />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-purple-100/85">Permisos de acceso</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ALL_PERMISSIONS.map((perm) => {
                  const checked = editPerms.includes(perm.key);
                  return (
                    <label key={perm.key} className="flex items-center gap-2 text-xs text-purple-100/85 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setEditPerms((prev) =>
                            checked ? prev.filter((k) => k !== perm.key) : [...prev, perm.key]
                          )
                        }
                        className="accent-amber-400"
                      />
                      {perm.label}
                    </label>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-amber-300 cursor-pointer pt-2 border-t border-purple-300/15">
              <input type="checkbox" checked={grantAdminFlag} onChange={(e) => setGrantAdminFlag(e.target.checked)} className="accent-amber-500" />
              Otorgar acceso completo de administrador (/admins)
            </label>

            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setEditingMember(null)} className="px-4 py-2 text-xs text-purple-100/85 border border-purple-300/20 rounded-md cursor-pointer">Cancelar</button>
              <button type="submit" className="px-4 py-2 text-xs font-bold text-[#0B0714] bg-amber-400 hover:bg-amber-300 rounded-md cursor-pointer">Guardar cambios</button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
