import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  Send,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';

interface AdminMeiQueueEntry {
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
  reviewedByEmail?: string | null;
}

interface AdminMeiNotice {
  id: string;
  title: string;
  message: string;
  audience: 'only_mei';
  recipientCount: number;
  sentByEmail?: string;
  createdAt: string;
}

interface AdminMasterMeiQueueSectionProps {
  authUser: User | null;
  onToast?: (msg: string) => void;
  onCountChanged?: (newCount: number) => void;
}

function formatDateBr(iso?: string | null): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  return new Date(ts).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildWhatsappUrl(digits: string): string {
  const clean = (digits || '').replace(/\D/g, '');
  if (!clean) return '#';
  const full = clean.startsWith('55') ? clean : `55${clean}`;
  return `https://wa.me/${full}`;
}

export const AdminMasterMeiQueueSection: React.FC<AdminMasterMeiQueueSectionProps> = ({
  authUser,
  onToast,
  onCountChanged,
}) => {
  const [subTab, setSubTab] = useState<'queue' | 'notice'>('queue');
  const [entries, setEntries] = useState<AdminMeiQueueEntry[]>([]);
  const [notices, setNotices] = useState<AdminMeiNotice[]>([]);
  const [recipientsCount, setRecipientsCount] = useState(0);
  const [newCount, setNewCount] = useState(0);
  const [approvedCount, setApprovedCount] = useState(0);
  const [rejectedCount, setRejectedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Inline approval / rejection state per entry
  const [verifiedMap, setVerifiedMap] = useState<Record<string, boolean>>({});
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  // Send notice form state
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');
  const [confirmingSend, setConfirmingSend] = useState(false);
  const [sendingNotice, setSendingNotice] = useState(false);
  const [noticeFeedback, setNoticeFeedback] = useState('');

  const loadOverview = useCallback(
    async (silent = false) => {
      if (!authUser) return;
      if (!silent) setLoading(true);
      setError('');
      try {
        const token = await authUser.getIdToken();
        const res = await fetch('/api/admin/mei-queue', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || 'Não foi possível carregar a Fila MEI.');
        }
        const list: AdminMeiQueueEntry[] = Array.isArray(data?.entries) ? data.entries : [];
        const nextNew = Number(data?.newCount) || 0;
        setEntries(list);
        setNewCount(nextNew);
        setApprovedCount(Number(data?.approvedCount) || 0);
        setRejectedCount(Number(data?.rejectedCount) || 0);
        setRecipientsCount(Number(data?.recipientsCount) || 0);
        setNotices(Array.isArray(data?.notices) ? data.notices : []);
        onCountChanged?.(nextNew);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar Fila MEI.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [authUser, onCountChanged]
  );

  useEffect(() => {
    void loadOverview(false);
  }, [loadOverview]);

  const handleApprove = async (entry: AdminMeiQueueEntry) => {
    if (!authUser) return;
    if (!verifiedMap[entry.id]) {
      setError('Marque a confirmação de que conferiu a condição de MEI antes de aprovar.');
      return;
    }
    setBusyId(entry.id);
    setError('');
    try {
      const token = await authUser.getIdToken();
      const res = await fetch(
        `/api/admin/mei-queue/${encodeURIComponent(entry.id)}/approve`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            meiVerified: true,
            note: (noteMap[entry.id] || '').trim(),
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Não foi possível aprovar o cadastro MEI.');
        return;
      }
      onToast?.(`Cadastro MEI "${entry.storeName}" aprovado.`);
      await loadOverview(true);
    } catch {
      setError('Erro de conexão ao aprovar cadastro MEI.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (entry: AdminMeiQueueEntry) => {
    if (!authUser) return;
    setBusyId(entry.id);
    setError('');
    try {
      const token = await authUser.getIdToken();
      const res = await fetch(
        `/api/admin/mei-queue/${encodeURIComponent(entry.id)}/reject`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            note: (noteMap[entry.id] || '').trim(),
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Não foi possível recusar o cadastro MEI.');
        return;
      }
      onToast?.(`Cadastro MEI "${entry.storeName}" recusado.`);
      await loadOverview(true);
    } catch {
      setError('Erro de conexão ao recusar cadastro MEI.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePrepareSend = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNoticeFeedback('');
    if (noticeTitle.trim().length < 3) {
      setError('Informe um título com pelo menos 3 caracteres.');
      return;
    }
    if (noticeMessage.trim().length < 5) {
      setError('Informe uma mensagem com pelo menos 5 caracteres.');
      return;
    }
    if (recipientsCount === 0) {
      setError('Não há lojas MEI autorizadas para receber avisos no momento.');
      return;
    }
    setConfirmingSend(true);
  };

  const handleConfirmSendNotice = async () => {
    if (!authUser) return;
    setSendingNotice(true);
    setError('');
    setNoticeFeedback('');
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/admin/mei-notices', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: noticeTitle.trim(),
          message: noticeMessage.trim(),
          confirmed: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Não foi possível enviar o aviso MEI.');
        setConfirmingSend(false);
        return;
      }
      const sentCount = Number(data?.notice?.recipientCount) || recipientsCount;
      setNoticeTitle('');
      setNoticeMessage('');
      setConfirmingSend(false);
      setNoticeFeedback(`Aviso enviado exclusivamente para ${sentCount} loja(s) MEI.`);
      onToast?.(`Aviso enviado para ${sentCount} loja(s) MEI.`);
      await loadOverview(true);
    } catch {
      setError('Erro de conexão ao enviar aviso MEI.');
      setConfirmingSend(false);
    } finally {
      setSendingNotice(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-base font-extrabold text-[#1F1A17]">
            Fila MEI & Avisos
          </h2>
          <p className="text-xs font-medium text-[#5A5048]">
            Aprovação de cadastros MEI e envio de avisos com público fixo Somente MEI.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview(false)}
          disabled={loading}
          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#E9DCC8] hover:bg-[#FFF7EC] text-xs font-bold text-[#1F1A17] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Atualizar</span>
        </button>
      </div>

      {/* Resumo rápido */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-white rounded-2xl border border-[#E9DCC8] p-3">
          <p className="text-[11px] font-bold text-[#8C7A70] uppercase">Novos</p>
          <p className="text-lg font-black text-[#C62F2B] tabular-nums">{newCount}</p>
        </div>
        <div className="bg-white rounded-2xl border border-[#E9DCC8] p-3">
          <p className="text-[11px] font-bold text-[#8C7A70] uppercase">Aprovados</p>
          <p className="text-lg font-black text-emerald-700 tabular-nums">{approvedCount}</p>
        </div>
        <div className="bg-white rounded-2xl border border-[#E9DCC8] p-3">
          <p className="text-[11px] font-bold text-[#8C7A70] uppercase">Recusados</p>
          <p className="text-lg font-black text-[#5A5048] tabular-nums">{rejectedCount}</p>
        </div>
        <div className="bg-white rounded-2xl border border-[#E9DCC8] p-3">
          <p className="text-[11px] font-bold text-[#8C7A70] uppercase">Destinatários MEI</p>
          <p className="text-lg font-black text-[#1F1A17] tabular-nums">{recipientsCount}</p>
        </div>
      </div>

      {/* Sub-abas */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setSubTab('queue')}
          className={`min-h-[42px] px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
            subTab === 'queue'
              ? 'bg-[#C62F2B] text-white'
              : 'bg-white border border-[#E9DCC8] text-[#5A5048] hover:text-[#1F1A17]'
          }`}
        >
          <span>Fila MEI</span>
          {newCount > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                subTab === 'queue' ? 'bg-white/20 text-white' : 'bg-[#FFF0F0] text-[#C62F2B]'
              }`}
            >
              {newCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab('notice')}
          className={`min-h-[42px] px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
            subTab === 'notice'
              ? 'bg-[#C62F2B] text-white'
              : 'bg-white border border-[#E9DCC8] text-[#5A5048] hover:text-[#1F1A17]'
          }`}
        >
          <Send className="w-3.5 h-3.5" />
          <span>Enviar aviso</span>
        </button>
      </div>

      {error && (
        <div className="bg-[#FFF0F0] text-[#C62F2B] text-xs font-bold p-3.5 rounded-2xl border border-[#F3C8CA]">
          {error}
        </div>
      )}
      {noticeFeedback && (
        <div className="bg-emerald-50 text-emerald-800 text-xs font-bold p-3.5 rounded-2xl border border-emerald-200">
          {noticeFeedback}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-3xl border border-[#E9DCC8] p-6 text-center text-sm font-semibold text-[#5A5048]">
          Carregando dados da Fila MEI...
        </div>
      ) : subTab === 'queue' ? (
        entries.length === 0 ? (
          <div className="bg-white rounded-3xl border border-[#E9DCC8] p-6 text-center text-sm font-semibold text-[#5A5048]">
            Nenhuma loja entrou na Fila MEI ainda.
          </div>
        ) : (
          <div className="space-y-3">
            {entries.map((entry) => {
              const isBusy = busyId === entry.id;
              return (
                <article
                  key={entry.id}
                  className="bg-white rounded-3xl border border-[#E9DCC8] p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#1F1A17]">
                        {entry.storeName}
                      </h3>
                      <p className="text-xs font-semibold text-[#5A5048] tabular-nums">
                        CNPJ: {entry.cnpjFormatted}
                      </p>
                    </div>
                    {entry.status === 'novo' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-extrabold">
                        <Clock className="w-3 h-3" />
                        Novo
                      </span>
                    )}
                    {entry.status === 'aprovado' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-extrabold">
                        <CheckCircle2 className="w-3 h-3" />
                        Aprovado
                      </span>
                    )}
                    {entry.status === 'recusado' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-red-800 text-[11px] font-extrabold">
                        <XCircle className="w-3 h-3" />
                        Recusado
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="font-bold text-[#8C7A70] uppercase text-[10px]">Cidade</p>
                      <p className="font-bold text-[#1F1A17]">{entry.city}</p>
                    </div>
                    <div>
                      <p className="font-bold text-[#8C7A70] uppercase text-[10px]">WhatsApp</p>
                      <a
                        href={buildWhatsappUrl(entry.whatsappDigits)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-[#C62F2B] hover:underline inline-flex items-center gap-1 tabular-nums"
                      >
                        <span>{entry.whatsappFormatted}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <div>
                      <p className="font-bold text-[#8C7A70] uppercase text-[10px]">Data</p>
                      <p className="font-bold text-[#1F1A17] tabular-nums">
                        {formatDateBr(entry.createdAt)}
                      </p>
                    </div>
                  </div>

                  {entry.status === 'novo' ? (
                    <div className="pt-2 border-t border-[#F2E7D5] space-y-2.5">
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(verifiedMap[entry.id])}
                          onChange={(e) =>
                            setVerifiedMap((prev) => ({
                              ...prev,
                              [entry.id]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 w-4 h-4 accent-emerald-700 shrink-0"
                        />
                        <span className="text-xs font-semibold text-[#4A3B33]">
                          Confirmo que conferi a condição de MEI (CNPJ ativo) antes de aprovar.
                        </span>
                      </label>

                      <input
                        type="text"
                        maxLength={300}
                        placeholder="Observação opcional (ex: motivo da recusa ou confirmação)"
                        value={noteMap[entry.id] || ''}
                        onChange={(e) =>
                          setNoteMap((prev) => ({ ...prev, [entry.id]: e.target.value }))
                        }
                        className="w-full px-3 py-2 bg-[#FFFDF9] border border-[#E9DCC8] rounded-xl text-xs text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                      />

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleApprove(entry)}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold transition disabled:opacity-60 cursor-pointer"
                        >
                          {isBusy ? 'Processando...' : 'Aprovar'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleReject(entry)}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-red-50 border border-red-200 text-red-700 text-xs font-extrabold transition disabled:opacity-60 cursor-pointer"
                        >
                          Recusar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-2 border-t border-[#F2E7D5] text-[11px] font-semibold text-[#5A5048] space-y-1">
                      <p>
                        Analisado em {formatDateBr(entry.reviewedAt)}
                        {entry.reviewedByEmail ? ` por ${entry.reviewedByEmail}` : ''}
                        {entry.meiVerified ? ' · Condição MEI conferida' : ''}
                      </p>
                      {entry.reviewNote && <p>Observação: {entry.reviewNote}</p>}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <form
            onSubmit={handlePrepareSend}
            className="bg-white rounded-3xl border border-[#E9DCC8] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFF7EC] border border-[#E9DCC8] text-xs font-extrabold text-[#1F1A17]">
                <ShieldCheck className="w-4 h-4 text-[#C62F2B]" />
                <span>Público fixo: Somente MEI</span>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#5A5048] tabular-nums">
                <Users className="w-4 h-4 text-[#C62F2B]" />
                <span>Total de destinatários: {recipientsCount}</span>
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-mei-notice-title"
                className="block text-xs font-bold text-[#4A3B33] mb-1.5"
              >
                Título do aviso
              </label>
              <input
                id="admin-mei-notice-title"
                type="text"
                maxLength={100}
                placeholder="Ex: Novidade sobre o lançamento MEI 2027"
                value={noticeTitle}
                onChange={(e) => {
                  setNoticeTitle(e.target.value);
                  setConfirmingSend(false);
                }}
                className="w-full px-3.5 py-2.5 bg-[#FFFDF9] border border-[#E9DCC8] rounded-xl text-sm text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-mei-notice-message"
                className="block text-xs font-bold text-[#4A3B33] mb-1.5"
              >
                Mensagem
              </label>
              <textarea
                id="admin-mei-notice-message"
                rows={4}
                maxLength={1000}
                placeholder="Escreva a mensagem que será exibida exclusivamente para lojas MEI autorizadas..."
                value={noticeMessage}
                onChange={(e) => {
                  setNoticeMessage(e.target.value);
                  setConfirmingSend(false);
                }}
                className="w-full px-3.5 py-2.5 bg-[#FFFDF9] border border-[#E9DCC8] rounded-xl text-sm text-[#1F1A17] focus:outline-none focus:border-[#C62F2B] resize-y"
              />
            </div>

            {confirmingSend ? (
              <div className="bg-[#FFF7EC] border-2 border-[#C62F2B] rounded-2xl p-4 space-y-3">
                <p className="text-xs sm:text-sm font-extrabold text-[#1F1A17]">
                  Confirmar envio deste aviso exclusivamente para {recipientsCount} loja(s) MEI?
                </p>
                <p className="text-xs font-medium text-[#5A5048]">
                  Lojas não-MEI não receberão este aviso. O servidor valida o público e bloqueia alterações externas.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={sendingNotice}
                    onClick={() => void handleConfirmSendNotice()}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#C62F2B] hover:bg-[#A62320] text-white text-xs font-extrabold transition disabled:opacity-60 cursor-pointer"
                  >
                    {sendingNotice ? 'Enviando...' : 'Confirmar envio'}
                  </button>
                  <button
                    type="button"
                    disabled={sendingNotice}
                    onClick={() => setConfirmingSend(false)}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#E9DCC8] text-xs font-bold text-[#5A5048] cursor-pointer"
                  >
                    Voltar e editar
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#C62F2B] hover:bg-[#A62320] text-white text-sm font-extrabold inline-flex items-center gap-2 transition cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Revisar e enviar aviso</span>
              </button>
            )}
          </form>

          {/* Histórico de avisos enviados */}
          <div className="bg-white rounded-3xl border border-[#E9DCC8] p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#1F1A17]">
              Histórico de avisos enviados (Somente MEI)
            </h3>
            {notices.length === 0 ? (
              <p className="text-xs font-medium text-[#5A5048]">
                Nenhum aviso MEI enviado ainda.
              </p>
            ) : (
              <div className="space-y-2.5">
                {notices.map((notice) => (
                  <article
                    key={notice.id}
                    className="bg-[#FFF7EC] border border-[#E9DCC8] rounded-2xl p-3.5 space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <h4 className="text-sm font-extrabold text-[#1F1A17]">{notice.title}</h4>
                      <span className="text-[11px] font-bold text-[#8C7A70] tabular-nums">
                        {formatDateBr(notice.createdAt)} · {notice.recipientCount} MEI(s)
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[#4A3B33] whitespace-pre-wrap">
                      {notice.message}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
