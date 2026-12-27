import React, { useEffect, useState } from 'react';
import { Bell, BellRing, CheckCircle2, Share, Smartphone } from 'lucide-react';
import { auth } from '../firebase';
import {
  detectPushDeviceSupport,
  fetchPushPreferences,
  isCurrentDevicePushSubscribed,
  sendTestPushNotification,
  subscribeCurrentDeviceForPush,
  updatePromotionsPreference,
  type PushRole,
} from '../utils/webPushClient';

interface WebPushControlCardProps {
  role: PushRole;
  storeId?: string;
  compact?: boolean;
  isSignedIn?: boolean;
  onRequestSignIn?: () => void;
  onToast?: (message: string) => void;
}

const ROLE_DESCRIPTION: Record<PushRole, string> = {
  owner: 'Receba aviso de novo pedido e pedido cancelado da sua loja, mesmo com o app fechado.',
  motoboy: 'Receba aviso quando houver entrega atribuída ou pedido pronto para retirada.',
  admin: 'Receba aviso de novo cadastro na Fila MEI e de nova loja cadastrada.',
  customer:
    'Receba avisos sobre o status dos seus pedidos (aceito, em preparo, saiu para entrega, entregue ou cancelado).',
};

export const WebPushControlCard: React.FC<WebPushControlCardProps> = ({
  role,
  storeId = '',
  compact = false,
  isSignedIn,
  onRequestSignIn,
  onToast,
}) => {
  const [support] = useState(() => detectPushDeviceSupport());
  const [isActive, setIsActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [promotionsEnabled, setPromotionsEnabled] = useState(false);
  const [savingPromo, setSavingPromo] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const effectiveSignedIn = typeof isSignedIn === 'boolean' ? isSignedIn : Boolean(auth.currentUser);

  useEffect(() => {
    let mounted = true;
    void isCurrentDevicePushSubscribed().then((subscribed) => {
      if (mounted) setIsActive(subscribed);
    });
    return () => {
      mounted = false;
    };
  }, [effectiveSignedIn]);

  useEffect(() => {
    if (role !== 'customer' || !effectiveSignedIn) {
      if (role === 'customer' && !effectiveSignedIn) {
        setPromotionsEnabled(false);
      }
      return;
    }
    let mounted = true;
    void fetchPushPreferences().then((res) => {
      if (mounted && res.ok) {
        setPromotionsEnabled(Boolean(res.promotionsEnabled));
      }
    });
    return () => {
      mounted = false;
    };
  }, [role, effectiveSignedIn]);

  const handleEnable = async () => {
    if (busy) return;
    if (!effectiveSignedIn && onRequestSignIn) {
      onRequestSignIn();
      return;
    }
    setBusy(true);
    setFeedback(null);
    const res = await subscribeCurrentDeviceForPush({
      role,
      storeId,
      ...(role === 'customer' ? { promotionsEnabled } : {}),
    });
    setBusy(false);
    if (res.ok) {
      setIsActive(true);
      const msg = 'Notificações ativadas neste aparelho!';
      setFeedback({ type: 'ok', text: msg });
      onToast?.(msg);
    } else {
      const msg = res.error || 'Não foi possível ativar notificações.';
      setFeedback({ type: 'error', text: msg });
      onToast?.(msg);
    }
  };

  const handleTest = async () => {
    if (testing) return;
    if (!effectiveSignedIn && onRequestSignIn) {
      onRequestSignIn();
      return;
    }
    setTesting(true);
    setFeedback(null);
    const res = await sendTestPushNotification(role);
    setTesting(false);
    if (res.ok) {
      const msg = 'Notificação de teste enviada!';
      setFeedback({ type: 'ok', text: msg });
      onToast?.(msg);
    } else {
      const msg = res.error || 'Não foi possível enviar o teste.';
      setFeedback({ type: 'error', text: msg });
      onToast?.(msg);
    }
  };

  const handleTogglePromotions = async () => {
    if (savingPromo) return;
    if (!effectiveSignedIn) {
      if (onRequestSignIn) {
        onRequestSignIn();
      } else {
        const msg = 'Entre com sua conta Google para salvar sua preferência.';
        setFeedback({ type: 'error', text: msg });
        onToast?.(msg);
      }
      return;
    }
    const nextValue = !promotionsEnabled;
    setPromotionsEnabled(nextValue);
    setSavingPromo(true);
    setFeedback(null);
    const res = await updatePromotionsPreference(nextValue);
    setSavingPromo(false);
    if (res.ok) {
      const msg = nextValue
        ? 'Promoções e cupons ativados.'
        : 'Promoções e cupons desativados.';
      setFeedback({ type: 'ok', text: msg });
      onToast?.(msg);
    } else {
      setPromotionsEnabled(!nextValue);
      const msg = res.error || 'Não foi possível salvar sua preferência.';
      setFeedback({ type: 'error', text: msg });
      onToast?.(msg);
    }
  };

  return (
    <section
      aria-label="Notificações do app"
      className={`bg-white border border-[#E9DCC8] ${
        compact ? 'rounded-2xl p-3.5 space-y-2.5' : 'rounded-3xl p-4 sm:p-5 space-y-3'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-[#FFF0F0] text-[#C62F2B]'
          }`}
        >
          {isActive ? <BellRing className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
        </div>
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-extrabold text-[#1F1A17]">
              Notificações no celular
            </h3>
            {isActive && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Ativas</span>
              </span>
            )}
          </div>
          <p className="text-xs text-[#6E5C52] leading-relaxed">
            {ROLE_DESCRIPTION[role]}
          </p>
        </div>
      </div>

      {!effectiveSignedIn && role === 'customer' && (
        <div className="rounded-2xl bg-[#FFF8EE] border border-[#EADFCF] p-3 text-xs text-[#5A463A] leading-relaxed">
          Entre com sua conta Google acima para receber o status dos seus pedidos neste aparelho.
        </div>
      )}

      {support.needsIosHomeScreenInstall ? (
        <div className="rounded-2xl bg-[#FFF8EE] border border-[#EADFCF] p-3 flex items-start gap-2.5">
          <Smartphone className="w-4 h-4 text-[#C62F2B] shrink-0 mt-0.5" />
          <p className="text-xs text-[#5A463A] leading-relaxed">
            No iPhone (iOS 16.4 ou mais novo), instale o app antes de ativar:{' '}
            <strong className="inline-flex items-center gap-1 text-[#1F1A17]">
              <Share className="w-3 h-3 inline shrink-0" />
              Compartilhar &gt; Adicionar à Tela de Início
            </strong>
            .
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEnable()}
            className={`min-h-[40px] px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60 ${
              isActive
                ? 'bg-[#FDF6EC] border border-[#E9DCC8] text-[#1F1A17] hover:bg-[#F5E9D6]'
                : 'bg-[#C62F2B] hover:bg-[#A92420] text-white'
            }`}
          >
            <Bell className="w-3.5 h-3.5 shrink-0" />
            <span>
              {busy
                ? 'Ativando...'
                : isActive
                  ? 'Atualizar inscrição'
                  : 'Ativar notificações'}
            </span>
          </button>

          <button
            type="button"
            disabled={testing}
            onClick={() => void handleTest()}
            className="min-h-[40px] px-4 py-2 rounded-full bg-white border border-[#E9DCC8] hover:bg-[#FDF6EC] text-[#1F1A17] text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
          >
            <BellRing className="w-3.5 h-3.5 shrink-0 text-[#C62F2B]" />
            <span>{testing ? 'Enviando...' : 'Testar notificação'}</span>
          </button>
        </div>
      )}

      {role === 'customer' && (
        <div className="pt-2.5 border-t border-[#F1E6D6] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[#1F1A17]">
              Receber promoções e cupons
            </p>
            <p className="text-[11px] text-[#6E5C52] leading-snug">
              Autorização separada. Você pode desligar aqui no Perfil quando quiser.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={promotionsEnabled}
            aria-label="Receber promoções e cupons"
            disabled={savingPromo}
            onClick={() => void handleTogglePromotions()}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer disabled:opacity-60 ${
              promotionsEnabled ? 'bg-[#C62F2B]' : 'bg-[#D6C7B4]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                promotionsEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>
      )}

      {feedback && (
        <p
          role="status"
          className={`text-[11px] font-bold leading-snug ${
            feedback.type === 'ok' ? 'text-emerald-700' : 'text-[#C62F2B]'
          }`}
        >
          {feedback.text}
        </p>
      )}
    </section>
  );
};
