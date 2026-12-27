import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Megaphone, RefreshCw, Send, Users } from 'lucide-react';
import {
  fetchAdminBroadcastStats,
  sendAdminPushBroadcast,
  type AdminBroadcastStats,
} from '../utils/webPushClient';

interface AdminMasterPushBroadcastCardProps {
  onToast?: (message: string) => void;
}

export const AdminMasterPushBroadcastCard: React.FC<AdminMasterPushBroadcastCardProps> = ({
  onToast,
}) => {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [isPromotion, setIsPromotion] = useState(true);
  const [stats, setStats] = useState<AdminBroadcastStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const loadStats = useCallback(async () => {
    setLoadingStats(true);
    const res = await fetchAdminBroadcastStats();
    setLoadingStats(false);
    if (res.ok && res.stats) {
      setStats(res.stats);
    } else if (res.error) {
      setFeedback({ type: 'error', text: res.error });
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const targetUsers = isPromotion ? (stats?.promoUsers ?? 0) : (stats?.totalUsers ?? 0);
  const targetDevices = isPromotion ? (stats?.promoDevices ?? 0) : (stats?.totalDevices ?? 0);

  const handleOpenConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!title.trim() || !message.trim()) {
      const msg = 'Preencha título e mensagem antes de enviar.';
      setFeedback({ type: 'error', text: msg });
      onToast?.(msg);
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmedSend = async () => {
    if (sending) return;
    setSending(true);
    setFeedback(null);
    const res = await sendAdminPushBroadcast({
      title: title.trim(),
      message: message.trim(),
      isPromotion,
      confirmed: true,
    });
    setSending(false);
    setConfirmOpen(false);
    if (res.ok) {
      const sent = res.sent ?? 0;
      const msg = `Notificação enviada para ${sent} aparelho${sent === 1 ? '' : 's'}.`;
      setFeedback({ type: 'ok', text: msg });
      onToast?.(msg);
      setTitle('');
      setMessage('');
      void loadStats();
    } else {
      const msg = res.error || 'Não foi possível enviar a notificação.';
      setFeedback({ type: 'error', text: msg });
      onToast?.(msg);
    }
  };

  return (
    <section
      aria-label="Envio para todos os usuários"
      className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#FFF0F0] text-[#C62F2B] flex items-center justify-center shrink-0">
            <Megaphone className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-[#1F1713]">
              Enviar para Todos os usuários
            </h3>
            <p className="text-xs text-[#6E5C52] leading-relaxed">
              Notificação push pelo servidor. Promoções vão apenas para quem autorizou separadamente no Perfil.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadStats()}
          disabled={loadingStats}
          aria-label="Atualizar total de destinatários"
          className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F5E9D6] text-[#1F1713] text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingStats ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Atualizar</span>
        </button>
      </div>

      {/* Público fixo: Todos os usuários (Promoção opt-in ou Aviso geral) */}
      <div className="rounded-2xl bg-[#FFF7EC] border border-[#EADFCF] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1F1713]">
            <Users className="w-3.5 h-3.5 text-[#C62F2B]" />
            Público: Todos os usuários
          </span>
          <span className="text-xs font-extrabold text-[#C62F2B] tabular-nums">
            {loadingStats
              ? 'Calculando...'
              : `${targetUsers} usuário${targetUsers === 1 ? '' : 's'} · ${targetDevices} aparelho${targetDevices === 1 ? '' : 's'}`}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setIsPromotion(true);
              setConfirmOpen(false);
            }}
            className={`px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
              isPromotion
                ? 'bg-white border-[#C62F2B] text-[#1F1713] shadow-xs'
                : 'bg-transparent border-[#EADFCF] text-[#6E5C52] hover:bg-white/60'
            }`}
          >
            <p className="text-xs font-extrabold">Promoção / Cupom</p>
            <p className="text-[11px] text-[#6E5C52] tabular-nums">
              {stats ? `${stats.promoUsers} com opt-in ativo` : 'Somente quem autorizou'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPromotion(false);
              setConfirmOpen(false);
            }}
            className={`px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
              !isPromotion
                ? 'bg-white border-[#C62F2B] text-[#1F1713] shadow-xs'
                : 'bg-transparent border-[#EADFCF] text-[#6E5C52] hover:bg-white/60'
            }`}
          >
            <p className="text-xs font-extrabold">Aviso geral</p>
            <p className="text-[11px] text-[#6E5C52] tabular-nums">
              {stats ? `${stats.totalUsers} usuários ativos` : 'Todos com push ativo'}
            </p>
          </button>
        </div>
      </div>

      <form onSubmit={handleOpenConfirm} className="space-y-3">
        <div>
          <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">
            Título (máx. 80 caracteres)
          </label>
          <input
            type="text"
            maxLength={80}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setConfirmOpen(false);
            }}
            placeholder={
              isPromotion ? 'Ex: Cupom liberado no Saborô!' : 'Ex: Aviso importante do Saborô'
            }
            className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#EADFCF] text-sm text-[#1F1713] focus:outline-none focus:ring-2 focus:ring-[#C62F2B]/30 focus:border-[#C62F2B]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">
            Mensagem (máx. 180 caracteres)
          </label>
          <textarea
            rows={3}
            maxLength={180}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              setConfirmOpen(false);
            }}
            placeholder="Escreva uma mensagem curta e sem dados pessoais."
            className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#EADFCF] text-sm text-[#1F1713] resize-none focus:outline-none focus:ring-2 focus:ring-[#C62F2B]/30 focus:border-[#C62F2B]"
          />
        </div>

        {!confirmOpen ? (
          <button
            type="submit"
            disabled={sending || !title.trim() || !message.trim()}
            className="min-h-[42px] px-5 py-2.5 rounded-full bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Revisar envio</span>
          </button>
        ) : (
          <div className="rounded-2xl bg-[#FFF0F0] border border-[#F5C5C3] p-3.5 space-y-2.5">
            <p className="text-xs font-extrabold text-[#1F1713]">
              Confirmar envio para{' '}
              <span className="text-[#C62F2B] tabular-nums">
                {targetUsers} usuário{targetUsers === 1 ? '' : 's'} ({targetDevices} aparelho
                {targetDevices === 1 ? '' : 's'})
              </span>
              ?
            </p>
            <p className="text-[11px] text-[#5A463A] leading-relaxed">
              Público:{' '}
              <strong>
                {isPromotion
                  ? 'Todos os usuários que autorizaram promoções no Perfil'
                  : 'Todos os usuários com notificações ativas'}
              </strong>
              .
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={sending}
                onClick={() => void handleConfirmedSend()}
                className="min-h-[40px] px-4 py-2 rounded-full bg-[#C62F2B] hover:bg-[#A92420] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{sending ? 'Enviando...' : 'Confirmar e enviar'}</span>
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => setConfirmOpen(false)}
                className="min-h-[40px] px-4 py-2 rounded-full bg-white border border-[#EADFCF] hover:bg-[#FFF7EC] text-[#1F1713] text-xs font-bold transition cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </form>

      {feedback && (
        <p
          role="status"
          className={`text-xs font-bold leading-snug ${
            feedback.type === 'ok' ? 'text-emerald-700' : 'text-[#C62F2B]'
          }`}
        >
          {feedback.text}
        </p>
      )}
    </section>
  );
};
