import React, { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Clock, Megaphone, ShieldCheck, X, XCircle } from 'lucide-react';

export interface StoreMeiProfile {
  storeId: string;
  ownerUid: string;
  userEmail?: string;
  userName?: string;
  isMei: boolean;
  cnpjDigits: string;
  cnpjFormatted: string;
  storeName: string;
  city: string;
  whatsappDigits: string;
  whatsappFormatted: string;
  noticesAuthorized: boolean;
  noticeDismissedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoreMeiQueueEntry {
  id: string;
  storeId: string;
  cnpjDigits: string;
  cnpjFormatted: string;
  storeName: string;
  city: string;
  whatsappDigits: string;
  whatsappFormatted: string;
  status: 'novo' | 'aprovado' | 'recusado';
  meiVerified: boolean;
  reviewNote?: string;
  createdAt: string;
  reviewedAt?: string | null;
}

export interface StoreMeiNotice {
  id: string;
  title: string;
  message: string;
  audience: 'only_mei';
  createdAt: string;
}

export function formatCnpjInput(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12, 14)}`;
}

export function formatWhatsappInput(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function isValidCnpjClient(rawCnpj: string): boolean {
  const cnpj = rawCnpj.replace(/\D/g, '');
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;

  const calcDigit = (base: string, weights: number[]) => {
    let sum = 0;
    for (let i = 0; i < weights.length; i += 1) {
      sum += Number(base[i]) * weights[i];
    }
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };

  const d1 = calcDigit(cnpj, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (d1 !== Number(cnpj[12])) return false;

  const d2 = calcDigit(cnpj, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d2 === Number(cnpj[13]);
}

function formatDateBr(iso?: string | null): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  return new Date(ts).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface StoreMeiOnlyNoticeModalProps {
  open: boolean;
  submitting: boolean;
  error?: string;
  onEnterQueue: () => void;
  onDismissForNow: () => void;
}

export const StoreMeiOnlyNoticeModal: React.FC<StoreMeiOnlyNoticeModalProps> = ({
  open,
  submitting,
  error,
  onEnterQueue,
  onDismissForNow,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mei-only-notice-title"
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#E9DCC8] shadow-xl overflow-hidden">
        <div className="bg-[#C62F2B] px-5 py-4 text-white flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="mei-only-notice-title"
              className="text-base font-extrabold tracking-tight leading-snug"
            >
              📢 AVISO — CADASTRO MEI
            </h2>
            <p className="text-sm font-black text-[#FFE082]">
              5 MESES GRÁTIS NO SABORÔ!
            </p>
          </div>
          <button
            type="button"
            onClick={onDismissForNow}
            aria-label="Fechar aviso"
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1.5 text-sm font-semibold text-[#1F1A17] leading-relaxed">
            <p>Sua loja pode participar do lançamento em Redenção-PA 2027.</p>
            <p>Faça seu cadastro e entre na fila de lançamento.</p>
          </div>

          {error && (
            <div className="bg-[#FFF0F0] text-[#C62F2B] text-xs font-bold p-3 rounded-xl border border-[#F3C8CA]">
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onEnterQueue}
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#C62F2B] hover:bg-[#A62320] active:scale-[0.98] text-white text-sm font-extrabold transition disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Enviando...' : 'Entrar na fila'}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={onDismissForNow}
              className="sm:w-32 min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#FFF7EC] hover:bg-[#F5E8D6] border border-[#E9DCC8] text-[#5A5048] text-sm font-bold transition disabled:opacity-60 cursor-pointer"
            >
              Agora não
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface StoreMeiSectionProps {
  profile: StoreMeiProfile | null;
  queueEntry: StoreMeiQueueEntry | null;
  notices: StoreMeiNotice[];
  defaultStoreName: string;
  defaultCity: string;
  defaultWhatsapp: string;
  loading: boolean;
  onSaveProfile: (payload: {
    isMei: boolean;
    cnpj: string;
    storeName: string;
    city: string;
    whatsapp: string;
    noticesAuthorized: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onEnterQueue: () => Promise<{ ok: boolean; error?: string }>;
}

export const StoreMeiSection: React.FC<StoreMeiSectionProps> = ({
  profile,
  queueEntry,
  notices,
  defaultStoreName,
  defaultCity,
  defaultWhatsapp,
  loading,
  onSaveProfile,
  onEnterQueue,
}) => {
  const [editing, setEditing] = useState(false);
  const [cnpj, setCnpj] = useState(profile?.cnpjFormatted || '');
  const [storeName, setStoreName] = useState(profile?.storeName || defaultStoreName || '');
  const [city, setCity] = useState(profile?.city || defaultCity || 'Redenção - PA');
  const [whatsapp, setWhatsapp] = useState(
    profile?.whatsappFormatted || formatWhatsappInput(defaultWhatsapp || '')
  );
  const [noticesAuthorized, setNoticesAuthorized] = useState(Boolean(profile?.noticesAuthorized));
  const [saving, setSaving] = useState(false);
  const [enteringQueue, setEnteringQueue] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  useEffect(() => {
    setCnpj(profile?.cnpjFormatted || '');
    setStoreName(profile?.storeName || defaultStoreName || '');
    setCity(profile?.city || defaultCity || 'Redenção - PA');
    setWhatsapp(profile?.whatsappFormatted || formatWhatsappInput(defaultWhatsapp || ''));
    setNoticesAuthorized(Boolean(profile?.noticesAuthorized));
  }, [profile, defaultStoreName, defaultCity, defaultWhatsapp]);

  const handleSubmitMei = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!isValidCnpjClient(cnpj)) {
      setFormError('Informe um CNPJ válido com 14 dígitos.');
      return;
    }
    if (storeName.trim().length < 2) {
      setFormError('Informe o nome da sua loja.');
      return;
    }
    if (city.trim().length < 2) {
      setFormError('Informe a cidade da sua loja.');
      return;
    }
    const waDigits = whatsapp.replace(/\D/g, '');
    if (waDigits.length < 10 || waDigits.length > 11) {
      setFormError('Informe um WhatsApp válido com DDD (10 ou 11 dígitos).');
      return;
    }
    if (!noticesAuthorized) {
      setFormError('Autorize o recebimento de avisos para cadastrar sua loja como MEI.');
      return;
    }

    setSaving(true);
    try {
      const result = await onSaveProfile({
        isMei: true,
        cnpj,
        storeName: storeName.trim(),
        city: city.trim(),
        whatsapp,
        noticesAuthorized: true,
      });
      if (!result.ok) {
        setFormError(result.error || 'Não foi possível salvar os dados MEI.');
        return;
      }
      setEditing(false);
      setFormSuccess('Dados MEI salvos com sucesso.');
    } finally {
      setSaving(false);
    }
  };

  const handleJoinQueue = async () => {
    setFormError('');
    setFormSuccess('');
    setEnteringQueue(true);
    try {
      const result = await onEnterQueue();
      if (!result.ok) {
        setFormError(result.error || 'Não foi possível entrar na Fila MEI.');
        return;
      }
      setFormSuccess('Sua loja entrou na Fila MEI para o lançamento em Redenção-PA 2027.');
    } finally {
      setEnteringQueue(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-3xl border border-[#E9DCC8] p-6 text-center text-sm font-semibold text-[#5A5048]">
        Carregando dados MEI da sua loja...
      </div>
    );
  }

  const isMei = profile?.isMei === true;
  const showForm = !isMei || editing;

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3 px-0.5">
        <div>
          <h2 className="text-base font-extrabold text-[#1F1A17]">Cadastro MEI</h2>
          <p className="text-xs font-medium text-[#5A5048]">
            Programa exclusivo para lojas MEI no lançamento Redenção-PA 2027
          </p>
        </div>
        {isMei && !editing && queueEntry?.status !== 'aprovado' && (
          <button
            type="button"
            onClick={() => {
              setEditing(true);
              setFormError('');
              setFormSuccess('');
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF7EC] hover:bg-[#F5E8D6] border border-[#E9DCC8] text-xs font-bold text-[#1F1A17] cursor-pointer"
          >
            Editar dados
          </button>
        )}
      </div>

      {formError && (
        <div className="bg-[#FFF0F0] text-[#C62F2B] text-xs font-bold p-3.5 rounded-2xl border border-[#F3C8CA]">
          {formError}
        </div>
      )}
      {formSuccess && (
        <div className="bg-emerald-50 text-emerald-800 text-xs font-bold p-3.5 rounded-2xl border border-emerald-200">
          {formSuccess}
        </div>
      )}

      {/* Aviso exclusivo para MEI quando ainda não entrou na fila */}
      {isMei && !queueEntry && !editing && (
        <div className="bg-white rounded-3xl border-2 border-[#C62F2B] p-5 shadow-xs space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#FFF0F0] text-[#C62F2B] flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-[#1F1A17]">
                📢 AVISO — CADASTRO MEI
              </h3>
              <p className="text-sm font-black text-[#C62F2B]">
                5 MESES GRÁTIS NO SABORÔ!
              </p>
              <p className="text-xs sm:text-sm font-semibold text-[#5A5048] leading-relaxed">
                Sua loja pode participar do lançamento em Redenção-PA 2027. Faça seu cadastro e entre na fila de lançamento.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={enteringQueue}
            onClick={() => void handleJoinQueue()}
            className="w-full sm:w-auto min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#C62F2B] hover:bg-[#A62320] active:scale-[0.98] text-white text-sm font-extrabold transition disabled:opacity-60 cursor-pointer"
          >
            {enteringQueue ? 'Enviando...' : 'Entrar na fila'}
          </button>
        </div>
      )}

      {/* Status na Fila MEI */}
      {isMei && queueEntry && (
        <div className="bg-white rounded-3xl border border-[#E9DCC8] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-sm font-extrabold text-[#1F1A17]">Status na Fila MEI</span>
            {queueEntry.status === 'novo' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-extrabold">
                <Clock className="w-3.5 h-3.5" />
                Na fila · Em análise
              </span>
            )}
            {queueEntry.status === 'aprovado' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Aprovado
              </span>
            )}
            {queueEntry.status === 'recusado' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 border border-red-200 text-red-800 text-xs font-extrabold">
                <XCircle className="w-3.5 h-3.5" />
                Recusado
              </span>
            )}
          </div>
          <p className="text-xs font-semibold text-[#5A5048]">
            Enviado em {formatDateBr(queueEntry.createdAt)}
            {queueEntry.reviewedAt ? ` · Analisado em ${formatDateBr(queueEntry.reviewedAt)}` : ''}
          </p>
          {queueEntry.reviewNote && (
            <div className="bg-[#FFF7EC] border border-[#E9DCC8] rounded-2xl p-3 text-xs font-semibold text-[#4A3B33]">
              Observação da equipe: {queueEntry.reviewNote}
            </div>
          )}
        </div>
      )}

      {/* Formulário "Sua loja é MEI?" ou resumo salvo */}
      {showForm ? (
        <form
          onSubmit={handleSubmitMei}
          className="bg-white rounded-3xl border border-[#E9DCC8] p-5 space-y-4"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-extrabold text-[#1F1A17] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#C62F2B]" />
              Sua loja é MEI?
            </h3>
            <p className="text-xs font-medium text-[#5A5048]">
              Se sua loja é MEI, informe os dados abaixo e autorize o recebimento de avisos para acessar a fila de lançamento.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="mei-cnpj-input"
                className="block text-xs font-bold text-[#4A3B33] mb-1.5"
              >
                CNPJ (MEI)
              </label>
              <input
                id="mei-cnpj-input"
                type="text"
                inputMode="numeric"
                maxLength={18}
                placeholder="00.000.000/0000-00"
                value={cnpj}
                onChange={(e) => setCnpj(formatCnpjInput(e.target.value))}
                className="w-full px-3.5 py-2.5 bg-[#FFFDF9] border border-[#E9DCC8] rounded-xl text-sm text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
              />
            </div>

            <div>
              <label
                htmlFor="mei-store-name-input"
                className="block text-xs font-bold text-[#4A3B33] mb-1.5"
              >
                Nome da loja
              </label>
              <input
                id="mei-store-name-input"
                type="text"
                maxLength={120}
                placeholder="Ex: Açaí da Praça"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#FFFDF9] border border-[#E9DCC8] rounded-xl text-sm text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
              />
            </div>

            <div>
              <label
                htmlFor="mei-city-input"
                className="block text-xs font-bold text-[#4A3B33] mb-1.5"
              >
                Cidade
              </label>
              <input
                id="mei-city-input"
                type="text"
                maxLength={100}
                placeholder="Redenção - PA"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#FFFDF9] border border-[#E9DCC8] rounded-xl text-sm text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
              />
            </div>

            <div>
              <label
                htmlFor="mei-whatsapp-input"
                className="block text-xs font-bold text-[#4A3B33] mb-1.5"
              >
                WhatsApp
              </label>
              <input
                id="mei-whatsapp-input"
                type="tel"
                inputMode="tel"
                maxLength={15}
                placeholder="(94) 99999-9999"
                value={whatsapp}
                onChange={(e) => setWhatsapp(formatWhatsappInput(e.target.value))}
                className="w-full px-3.5 py-2.5 bg-[#FFFDF9] border border-[#E9DCC8] rounded-xl text-sm text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#FFF7EC] border border-[#E9DCC8] cursor-pointer">
            <input
              type="checkbox"
              checked={noticesAuthorized}
              onChange={(e) => setNoticesAuthorized(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#C62F2B]"
            />
            <span className="text-xs font-semibold text-[#4A3B33] leading-snug">
              Autorizo o Saborô a enviar avisos exclusivos para lojas MEI sobre o lançamento em Redenção-PA 2027.
            </span>
          </label>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#C62F2B] hover:bg-[#A62320] text-white text-sm font-extrabold transition disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Salvando...' : isMei ? 'Salvar dados MEI' : 'Marcar loja como MEI'}
            </button>
            {editing && (
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#FFF7EC] border border-[#E9DCC8] text-xs font-bold text-[#5A5048] cursor-pointer"
              >
                Cancelar
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="bg-white rounded-3xl border border-[#E9DCC8] p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <p className="font-bold text-[#8C7A70] uppercase tracking-wide">CNPJ</p>
            <p className="font-extrabold text-[#1F1A17] mt-0.5 tabular-nums">
              {profile?.cnpjFormatted}
            </p>
          </div>
          <div>
            <p className="font-bold text-[#8C7A70] uppercase tracking-wide">Nome da loja</p>
            <p className="font-extrabold text-[#1F1A17] mt-0.5">{profile?.storeName}</p>
          </div>
          <div>
            <p className="font-bold text-[#8C7A70] uppercase tracking-wide">Cidade</p>
            <p className="font-extrabold text-[#1F1A17] mt-0.5">{profile?.city}</p>
          </div>
          <div>
            <p className="font-bold text-[#8C7A70] uppercase tracking-wide">WhatsApp</p>
            <p className="font-extrabold text-[#1F1A17] mt-0.5 tabular-nums">
              {profile?.whatsappFormatted}
            </p>
          </div>
          <div className="sm:col-span-2 pt-2 border-t border-[#F2E7D5] flex items-center gap-2 text-emerald-800 font-bold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Recebimento de avisos MEI autorizado</span>
          </div>
        </div>
      )}

      {/* Avisos recebidos (exclusivo MEI) */}
      {isMei && (
        <div className="bg-white rounded-3xl border border-[#E9DCC8] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[#1F1A17] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#C62F2B]" />
              Avisos recebidos (Somente MEI)
            </h3>
            <span className="text-xs font-bold text-[#8C7A70] tabular-nums">
              {notices.length}
            </span>
          </div>

          {notices.length === 0 ? (
            <p className="text-xs font-medium text-[#5A5048] bg-[#FFF7EC] border border-[#E9DCC8] rounded-2xl p-3.5">
              Nenhum aviso enviado para lojas MEI ainda.
            </p>
          ) : (
            <div className="space-y-2.5">
              {notices.map((notice) => (
                <article
                  key={notice.id}
                  className="bg-[#FFF7EC] border border-[#E9DCC8] rounded-2xl p-3.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <h4 className="text-sm font-extrabold text-[#1F1A17]">{notice.title}</h4>
                    <span className="text-[11px] font-semibold text-[#8C7A70] tabular-nums">
                      {formatDateBr(notice.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-[#4A3B33] whitespace-pre-wrap leading-relaxed">
                    {notice.message}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
