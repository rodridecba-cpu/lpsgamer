import { useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { ArrowRight, Download, Gift, Shield, Trophy, Users } from 'lucide-react';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import {
  type ClanEventDoc,
  type DownloadItemDoc,
  IMAGES,
  REFERRAL_TIERS,
  type RewardDoc,
} from '../lib/types';
import { BrandImage } from './BrandImage';

const FALLBACK_EVENTS = [
  {
    id: 'preview-1',
    title: 'Asedio de Giran Castle',
    category: 'Asedio',
    bonusMultiplier: 'x2 Puntos de Clan',
    pointsReward: 180,
    startAt: 'Domingos 21:00',
    description: 'Coordinación completa de parties de ataque y soporte para asegurar el castillo semanal.',
  },
  {
    id: 'preview-2',
    title: 'Incursión épica: Valakas',
    category: 'Raid Boss',
    bonusMultiplier: 'x3 Prioridad Loot',
    pointsReward: 250,
    startAt: 'Martes 22:00',
    description: 'Convocatoria por WhatsApp y notificaciones push 30 minutos antes del spawn.',
  },
  {
    id: 'preview-3',
    title: 'Bonificación de Presencia',
    category: 'Bonus',
    bonusMultiplier: 'x2 Drop / x2 Presencia',
    pointsReward: 100,
    startAt: 'Viernes a Domingo',
    description: 'Conecta el detector automático de Lineage 2 para sumar puntos por tiempo activo.',
  },
];

export function LandingPage() {
  const { signInWithGoogle, authError, clearAuthError } = useAuth();
  const [events, setEvents] = useState<ClanEventDoc[]>([]);
  const [rewards, setRewards] = useState<RewardDoc[]>([]);
  const [downloads, setDownloads] = useState<DownloadItemDoc[]>([]);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const [evtSnap, rwdSnap, dlSnap] = await Promise.all([
          getDocs(query(collection(db, 'events'), where('isPublic', '==', true), limit(4))),
          getDocs(query(collection(db, 'rewards'), where('isPublic', '==', true), limit(4))),
          getDocs(query(collection(db, 'downloads'), where('isPublic', '==', true), limit(3))),
        ]);
        setEvents(evtSnap.docs.map((d) => d.data() as ClanEventDoc));
        setRewards(rwdSnap.docs.map((d) => d.data() as RewardDoc));
        setDownloads(dlSnap.docs.map((d) => d.data() as DownloadItemDoc));
      } catch {
        // Unauthenticated showcase gracefully uses preview highlights below if rules restrict or DB is empty
      }
    })();
  }, []);

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    clearAuthError();
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0714] text-[#F7F3FF]">
      {/* Top Bar Contract: 3 zones, brand logo + wordmark, 4 links, 1 primary CTA */}
      <header className="sticky top-0 z-40 bg-[#0B0714]/92 backdrop-blur-md border-b border-purple-300/15">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#inicio"
            className="flex items-center gap-3 whitespace-nowrap shrink-0"
          >
            <BrandImage
              src={IMAGES.logo}
              alt="Logo LSP Gamer"
              className="h-10 w-auto object-contain"
            />
            <span className="font-display text-2xl font-bold tracking-tight text-[#F5C147]">
              GAMER
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-purple-100/80">
            <a href="#eventos" className="hover:text-[#F5C147] transition-colors whitespace-nowrap shrink-0">
              Eventos
            </a>
            <a href="#recompensas" className="hover:text-[#F5C147] transition-colors whitespace-nowrap shrink-0">
              Recompensas
            </a>
            <a href="#referidos" className="hover:text-[#F5C147] transition-colors whitespace-nowrap shrink-0">
              Rangos
            </a>
            <a href="#descargas" className="hover:text-[#F5C147] transition-colors whitespace-nowrap shrink-0">
              Descargas
            </a>
          </nav>

          <button
            type="button"
            onClick={() => void handleGoogleLogin()}
            disabled={signingIn}
            className="px-4 py-2 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#0B0714] text-xs font-bold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {signingIn ? 'Conectando...' : 'Entrar con Google'}
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section id="inicio" className="relative overflow-hidden border-b border-purple-300/15">
        <div className="absolute inset-0">
          <BrandImage
            src={IMAGES.hero}
            alt="Patio y entrada principal de un castillo de Lineage 2 Interlude"
            className="w-full h-full object-cover object-center opacity-75"
            fallbackTitle="LSP Gamer — Lineage 2 Interlude"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B0714] via-[#0B0714]/82 to-[#1B0D33]/30" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0714] via-transparent to-[#0B0714]/45" />
        </div>

        <div className="relative max-w-[1200px] mx-auto px-6 py-20 lg:py-28">
          <div className="max-w-2xl space-y-6">
            <p className="text-xs font-semibold text-[#C084FC] tracking-wide">
              Lineage 2 · Crónica Interlude C6 · Acceso exclusivo con Google
            </p>
            <h1 className="font-display text-5xl sm:text-6xl lg:text-[68px] font-bold leading-[0.98] tracking-tight text-white [text-wrap:balance]">
              Domina cada asedio junto a <span className="text-[#F5C147]">LSP Gamer</span>
            </h1>
            <p className="text-base sm:text-lg text-purple-100/80 leading-relaxed max-w-xl">
              Organiza parties, acumula tiempo activo detectando tu cliente de Lineage 2, participa en eventos del clan y escala desde Recluta hasta Líder.
            </p>

            {authError ? (
              <p className="text-xs text-red-300 bg-red-500/15 border border-red-500/30 rounded-md px-4 py-2.5 max-w-md">
                {authError}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => void handleGoogleLogin()}
                disabled={signingIn}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#0B0714] text-sm font-bold rounded-md transition-colors cursor-pointer"
              >
                Unirse con Google
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#descargas"
                className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-medium text-purple-100 hover:text-white border border-purple-300/25 hover:border-[#F5C147]/60 rounded-md transition-colors"
              >
                Ver descargas
              </a>
            </div>
            <p className="text-xs text-purple-200/65">
              Registro verificado únicamente con cuenta Google y contacto directo por WhatsApp.
            </p>
          </div>
        </div>
      </section>

      {/* 4-Column Quantitative Strip */}
      <section className="border-b border-purple-300/15 bg-[#110B1F]">
        <div className="max-w-[1200px] mx-auto px-6 py-10 grid grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-white tabular-nums">C6</p>
            <p className="text-xs text-purple-200/70 mt-1">Crónica Interlude oficial</p>
          </div>
          <div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#F5C147] tabular-nums">+180 pts</p>
            <p className="text-xs text-purple-200/70 mt-1">Recompensa promedio por asedio</p>
          </div>
          <div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-white tabular-nums">5 rangos</p>
            <p className="text-xs text-purple-200/70 mt-1">De Recluta a Líder de clan</p>
          </div>
          <div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-white tabular-nums">15 seg</p>
            <p className="text-xs text-purple-200/70 mt-1">Intervalo del detector L2.exe</p>
          </div>
        </div>
      </section>

      {/* Events & Raids Spotlight */}
      <section id="eventos" className="max-w-[1200px] mx-auto px-6 py-20 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#C084FC]">01. Eventos y bonificaciones</p>
              <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white [text-wrap:balance]">
                Asedios, raids épicos y alertas en tiempo real
              </h2>
              <p className="text-sm sm:text-base text-purple-200/75 leading-relaxed">
                Cada evento asigna puntos de clan acumulables y activa notificaciones push para que ningún miembro pierda un spawn o multiplicador especial dentro del juego.
              </p>
            </div>

            <div className="divide-y divide-purple-300/15 border-t border-b border-purple-300/15">
              {(events.length > 0 ? events : FALLBACK_EVENTS).slice(0, 3).map((evt) => (
                <div key={evt.id} className="py-5 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs text-purple-200/65">
                      <span>{evt.bonusMultiplier || 'Evento de clan'}</span>
                      <span className="mx-2">·</span>
                      <span>{evt.startAt}</span>
                    </div>
                    <h3 className="text-base font-semibold text-white">{evt.title}</h3>
                    <p className="text-xs text-purple-200/70 leading-relaxed max-w-md">{evt.description}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm font-semibold text-[#F5C147] tabular-nums">
                      +{evt.pointsReward} pts
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[340px] rounded-lg overflow-hidden border border-purple-300/15 bg-[#160F28]">
              <BrandImage
                src={IMAGES.raid}
                alt="Escuadrón enfrentando un dragón Raid Boss en Lineage 2 Interlude"
                className="w-full h-full object-cover"
                fallbackTitle="Raid Boss e incursiones de clan"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Rewards, Events & Referral Tiers */}
      <section id="recompensas" className="border-t border-b border-purple-300/15 bg-[#110B1F]">
        <div className="max-w-[1200px] mx-auto px-6 py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-5">
              <div className="h-full min-h-[320px] rounded-lg overflow-hidden border border-purple-300/15 bg-[#160F28]">
                <BrandImage
                  src={IMAGES.rewards}
                  alt="Pergaminos sellados, espada dorada y armadura del tesoro del clan"
                  className="w-full h-full object-cover"
                  fallbackTitle="Tesoro y recompensas del clan"
                />
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between gap-8">
              <div className="space-y-3">
                <p className="text-xs font-semibold text-[#C084FC]">02. Premios y recompensas</p>
                <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white [text-wrap:balance]">
                  Acumula puntos en eventos y canjea equipo desde el dashboard
                </h2>
                <p className="text-sm sm:text-base text-purple-200/75 leading-relaxed">
                  Tu participación en asedios, incursiones Raid Boss y tiempo activo con el detector suma puntos de clan. Canjéalos por pergaminos Blessed, consumibles o prioridad en joyas épicas.
                </p>
              </div>

              {rewards.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {rewards.slice(0, 4).map((rwd) => (
                    <div key={rwd.id} className="bg-[#160F28] border border-purple-300/15 rounded-md p-4">
                      <p className="text-xs text-purple-200/65">
                        {rwd.minReferralLevel > 0 ? `Exclusivo Nivel ${rwd.minReferralLevel}+` : 'Premio general'} · Stock {rwd.stock}
                      </p>
                      <p className="text-sm font-semibold text-white mt-1">{rwd.title}</p>
                      <p className="font-mono text-xs text-[#F5C147] mt-1 tabular-nums">{rwd.costPoints} puntos</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-[#160F28] border border-purple-300/15 rounded-md p-4">
                    <Gift className="w-4 h-4 text-[#F5C147] mb-2" />
                    <p className="text-sm font-semibold text-white">Packs de asedio y Blessed Scrolls</p>
                    <p className="text-xs text-purple-200/70 mt-1">Canjeables con puntos de asistencia y raids.</p>
                  </div>
                  <div className="bg-[#160F28] border border-purple-300/15 rounded-md p-4">
                    <Trophy className="w-4 h-4 text-[#F5C147] mb-2" />
                    <p className="text-sm font-semibold text-white">Prioridad en joyas épicas</p>
                    <p className="text-xs text-purple-200/70 mt-1">Reservado para los miembros más activos del mes.</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Lineage 2 Ranks & Referral Tiers Ladder */}
      <section id="referidos" className="max-w-[1200px] mx-auto px-6 py-20 lg:py-24">
        <div className="max-w-2xl space-y-3 mb-12">
          <p className="text-xs font-semibold text-[#C084FC]">03. Jerarquía Lineage 2 y referidos</p>
          <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white [text-wrap:balance]">
            Escala del 1 al 5 reclutando guerreros activos
          </h2>
          <p className="text-sm sm:text-base text-purple-200/75">
            Una escala clara basada en Lineage 2: cada nivel desbloquea mayores bonificaciones por referido y recompensas exclusivas dentro de LSP Gamer.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {REFERRAL_TIERS.map((tier) => (
            <div
              key={tier.level}
              className={`border rounded-md p-5 flex flex-col justify-between gap-4 ${
                tier.level === 5
                  ? 'bg-[#1D1234] border-[#F5C147]/45'
                  : 'bg-[#160F28] border-purple-300/15'
              }`}
            >
              <div>
                <p className="text-xs text-purple-200/65 font-mono tabular-nums">
                  Rango {tier.level} · {tier.minReferrals}+ ref.
                </p>
                <h3 className="font-display text-2xl font-bold text-white mt-1">{tier.rank}</h3>
                <p className="text-[11px] font-medium text-[#C084FC] mt-0.5">{tier.l2Role}</p>
                <p className="text-xs text-purple-200/70 leading-relaxed mt-2">{tier.perk}</p>
              </div>
              <p className="font-mono text-xs font-semibold text-[#F5C147] tabular-nums pt-3 border-t border-purple-300/15">
                +{tier.bonusPerRef} pts / referido
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Downloads & L2 Active Client Detector */}
      <section id="descargas" className="border-t border-purple-300/15 bg-[#110B1F]">
        <div className="max-w-[1200px] mx-auto px-6 py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 space-y-6 flex flex-col justify-between">
              <div className="space-y-3">
                <p className="text-xs font-semibold text-[#C084FC]">04. Descargas y detector automático</p>
                <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white [text-wrap:balance]">
                  Cliente Interlude, parche oficial y seguimiento en vivo
                </h2>
                <p className="text-sm sm:text-base text-purple-200/75 leading-relaxed">
                  Descarga nuestro script detector liviano para Windows. Al abrir el cliente de Lineage 2, tu dashboard registra automáticamente la sesión y acumula tu tiempo total de juego.
                </p>
              </div>

              <div className="space-y-3">
                {downloads.length > 0 ? (
                  downloads.map((dl) => (
                    <div
                      key={dl.id}
                      className="bg-[#160F28] border border-purple-300/15 rounded-md p-4 flex items-center justify-between gap-4"
                    >
                      <div>
                        <p className="text-sm font-semibold text-white">{dl.title}</p>
                        <p className="text-xs text-purple-200/65 mt-0.5">
                          {dl.version} · {dl.sizeLabel}
                        </p>
                      </div>
                      <a
                        href={dl.downloadUrl}
                        target={dl.downloadUrl.startsWith('http') ? '_blank' : undefined}
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#F5C147] border border-[#F5C147]/35 hover:bg-amber-400/10 rounded-md transition-colors whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Descargar
                      </a>
                    </div>
                  ))
                ) : (
                  <div className="bg-[#160F28] border border-purple-300/15 rounded-md p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-white">Detector Automático L2.exe (PowerShell)</p>
                      <p className="text-xs text-purple-200/65 mt-0.5">v1.2 · 4 KB · Sincroniza tu actividad en tiempo real</p>
                    </div>
                    <a
                      href="/api/downloads/detector-script"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#F5C147] border border-[#F5C147]/35 hover:bg-amber-400/10 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Descargar
                    </a>
                  </div>
                )}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => void handleGoogleLogin()}
                  disabled={signingIn}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#0B0714] text-sm font-bold rounded-md transition-colors cursor-pointer"
                >
                  Entrar al panel del clan
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[320px] rounded-lg overflow-hidden border border-purple-300/15 bg-[#160F28]">
                <BrandImage
                  src={IMAGES.downloads}
                  alt="Portal rúnico abriéndose hacia un castillo medieval al amanecer"
                  className="w-full h-full object-cover"
                  fallbackTitle="Cliente y detector de Lineage 2 Interlude"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-purple-300/15 bg-[#0B0714]">
        <div className="max-w-[1200px] mx-auto px-6 py-10 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <BrandImage
              src={IMAGES.logo}
              alt="Logo LSP Gamer"
              className="h-10 w-auto object-contain"
            />
            <span className="font-display text-lg font-bold text-white">
              LSP <span className="text-[#F5C147]">Gamer</span>
            </span>
            <span className="text-xs text-purple-300/50">· Lineage 2 Interlude</span>
          </div>

          <div className="flex items-center gap-6 text-xs text-purple-200/70">
            <span className="inline-flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" /> Auth Google
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" /> Rangos L2
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" /> Ranking
            </span>
          </div>

          <p className="text-xs text-purple-300/50">© {new Date().getFullYear()} LSP Gamer.</p>
        </div>
      </footer>
    </div>
  );
}
