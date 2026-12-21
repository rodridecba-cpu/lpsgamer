import { useState, type FormEvent } from 'react';
import { ShieldCheck, MessageCircle, Swords, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { IMAGES, L2_INTERLUDE_CLASSES } from '../lib/types';
import { BrandImage } from './BrandImage';

interface OnboardingModalProps {
  initialReferralCode?: string;
}

export function OnboardingModal({ initialReferralCode = '' }: OnboardingModalProps) {
  const { user, completeRegistration, signOut } = useAuth();
  const [characterName, setCharacterName] = useState(user?.displayName?.split(' ')[0]?.slice(0, 20) ?? '');
  const [className, setClassName] = useState(L2_INTERLUDE_CLASSES[0]);
  const [level, setLevel] = useState(78);
  const [whatsapp, setWhatsapp] = useState('');
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await completeRegistration({
        characterName,
        className,
        level,
        whatsapp,
        referralCodeInput: referralCode,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos completar tu registro.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0714] text-[#F7F3FF] flex items-center justify-center p-6">
      <div className="w-full max-w-xl bg-[#160F28] border border-purple-300/15 rounded-lg overflow-hidden">
        <div className="p-6 sm:p-8 border-b border-purple-300/15 flex items-center justify-between gap-4 bg-[#110B1F]">
          <div className="flex items-center gap-4">
            <BrandImage
              src={IMAGES.logo}
              alt="Logo LSP Gamer"
              className="h-14 w-auto object-contain shrink-0"
            />
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                Completa tu registro en LSP Gamer
              </h1>
              <p className="text-xs text-purple-200/70 mt-0.5">
                Cuenta Google verificada · {user?.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1.5 text-xs text-purple-200/70 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Salir
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 sm:p-8 space-y-5">
          <div className="bg-[#110B1F] border border-purple-400/25 rounded-md p-4 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#F5C147] shrink-0 mt-0.5" />
            <p className="text-xs text-purple-100/80 leading-relaxed">
              Solicitamos tu número de WhatsApp para verificar tu identidad y coordinar asedios, raid bosses y entrega de premios. Tus datos de contacto solo son visibles para la administración del clan.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="charName" className="block text-xs font-medium text-slate-300 mb-1.5">
                Nick en Lineage 2
              </label>
              <div className="relative">
                <Swords className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="charName"
                  type="text"
                  required
                  minLength={2}
                  maxLength={32}
                  value={characterName}
                  onChange={(e) => setCharacterName(e.target.value)}
                  placeholder="Ej: DarkSlayer"
                  className="w-full bg-[#0B0714] border border-purple-300/15 focus:border-[#F5C147] rounded-md pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-purple-300/40 outline-none transition-colors"
                />
              </div>
            </div>

            <div>
              <label htmlFor="whatsapp" className="block text-xs font-medium text-purple-100/90 mb-1.5">
                WhatsApp (obligatorio)
              </label>
              <div className="relative">
                <MessageCircle className="w-4 h-4 text-purple-300/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="whatsapp"
                  type="tel"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="+54 9 351 1234567"
                  className="w-full bg-[#0B0714] border border-purple-300/15 focus:border-[#F5C147] rounded-md pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-purple-300/40 outline-none transition-colors font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="l2Class" className="block text-xs font-medium text-purple-100/90 mb-1.5">
                Clase principal (Interlude)
              </label>
              <select
                id="l2Class"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                className="w-full bg-[#0B0714] border border-purple-300/15 focus:border-[#F5C147] rounded-md px-3 py-2.5 text-sm text-white outline-none transition-colors"
              >
                {L2_INTERLUDE_CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="charLevel" className="block text-xs font-medium text-purple-100/90 mb-1.5">
                Nivel
              </label>
              <input
                id="charLevel"
                type="number"
                min={1}
                max={80}
                value={level}
                onChange={(e) => setLevel(Number(e.target.value) || 1)}
                className="w-full bg-[#0B0714] border border-purple-300/15 focus:border-[#F5C147] rounded-md px-3 py-2.5 text-sm text-white outline-none transition-colors font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="refCode" className="block text-xs font-medium text-purple-100/90 mb-1.5">
              Código de referido (opcional)
            </label>
            <input
              id="refCode"
              type="text"
              maxLength={24}
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
              placeholder="Ej: LSP-LIDER-4F9A"
              className="w-full bg-[#0B0714] border border-purple-300/15 focus:border-[#F5C147] rounded-md px-3 py-2.5 text-sm text-white placeholder:text-purple-300/40 outline-none transition-colors font-mono uppercase"
            />
          </div>

          {error ? (
            <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/25 rounded-md px-3 py-2.5">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-6 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#0B0714] text-sm font-bold rounded-md transition-colors cursor-pointer"
          >
            {submitting ? 'Guardando perfil...' : 'Activar mi cuenta de clan'}
          </button>
        </form>
      </div>
    </div>
  );
}
