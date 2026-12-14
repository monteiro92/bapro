import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  Check,
  Clock,
  MessageCircle,
  PackageCheck,
  Star,
} from 'lucide-react';
import { formatBRL } from '../data/saboroData';
import {
  FirestoreTrackingDoc,
  subscribePublicOrderTracking,
} from '../firebase';
import { AdminOrderLifecycleStatus } from '../types/saboro';
import type { StoreReview } from '../types/reputation';
import { formatarTelefoneDDI } from '../utils/whatsappOrder';
import { isDemoStoreId } from '../utils/demoMode';
import { CustomerReviewModal } from './reputation/CustomerReviewModal';

export interface TrackOrderViewData {
  id: string;
  codigo: string;
  lojaNome: string;
  lojaWhatsapp?: string;
  clienteNome?: string;
  resumoItens: string;
  endereco?: string;
  total?: number;
  status: AdminOrderLifecycleStatus;
}

interface TrackOrderPageProps {
  orderId: string;
  storeId?: string;
  customerName?: string;
  existingReview?: StoreReview;
  localFallback?: TrackOrderViewData | null;
  onReviewSubmitted?: (review: StoreReview) => void;
  onToast?: (msg: string) => void;
  onBackToApp: () => void;
}

export const TrackOrderPage: React.FC<TrackOrderPageProps> = ({
  orderId,
  storeId,
  customerName,
  existingReview,
  localFallback = null,
  onReviewSubmitted,
  onToast,
  onBackToApp,
}) => {
  const [remoteTracking, setRemoteTracking] =
    useState<FirestoreTrackingDoc | null>(null);
  const [carregando, setCarregando] = useState(!localFallback);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [submittedReview, setSubmittedReview] = useState<StoreReview | null>(null);

  useEffect(() => {
    if (!orderId || isDemoStoreId(storeId) || /^DM-/i.test(orderId.replace(/^#/, ''))) {
      setCarregando(false);
      return;
    }

    let active = true;
    let unsub: (() => void) | undefined;
    try {
      unsub = subscribePublicOrderTracking(orderId, (tracking) => {
        if (!active) return;
        setRemoteTracking(tracking);
        setCarregando(false);
      });
    } catch {
      if (active) setCarregando(false);
    }

    return () => {
      active = false;
      if (unsub) unsub();
    };
  }, [orderId, storeId]);

  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const metaTheme = document.getElementById('saboro-theme-color');
    const prevMeta = metaTheme?.getAttribute('content') || '#FAF7F2';

    const resolvedBg = getComputedStyle(document.documentElement)
      .getPropertyValue('--saboro-bg')
      .trim() || '#FAF7F2';
    const resolvedSurface = getComputedStyle(document.documentElement)
      .getPropertyValue('--saboro-surface')
      .trim() || '#FFFFFF';
    document.documentElement.style.backgroundColor = resolvedBg;
    document.body.style.backgroundColor = resolvedBg;
    if (metaTheme) {
      metaTheme.setAttribute('content', resolvedSurface);
    }

    return () => {
      document.documentElement.style.backgroundColor = prevHtmlBg;
      document.body.style.backgroundColor = prevBodyBg;
      if (metaTheme) {
        metaTheme.setAttribute('content', prevMeta);
      }
    };
  }, []);

  const pedido: TrackOrderViewData | null = remoteTracking
    ? {
        id: remoteTracking.id,
        codigo: remoteTracking.codigo,
        lojaNome: remoteTracking.lojaNome,
        lojaWhatsapp: remoteTracking.lojaWhatsapp || localFallback?.lojaWhatsapp,
        clienteNome: localFallback?.clienteNome,
        resumoItens: remoteTracking.resumoItens,
        endereco: localFallback?.endereco,
        total: remoteTracking.total,
        status: remoteTracking.status,
      }
    : localFallback;

  if (carregando) {
    return (
      <div className="min-h-dvh bg-[var(--saboro-bg)] text-[var(--saboro-text)] flex items-center justify-center px-6 pt-[calc(env(safe-area-inset-top,0px)+24px)] pb-[calc(env(safe-area-inset-bottom,0px)+24px)]">
        <p className="text-[var(--saboro-muted)] font-medium animate-pulse">
          Carregando status do pedido...
        </p>
      </div>
    );
  }

  if (!pedido) {
    return (
      <div className="min-h-dvh bg-[var(--saboro-bg)] text-[var(--saboro-text)] flex items-center justify-center px-6 pt-[calc(env(safe-area-inset-top,0px)+24px)] pb-[calc(env(safe-area-inset-bottom,0px)+24px)] text-center">
        <div className="bg-[var(--saboro-surface)] border border-[var(--saboro-border)] p-6 rounded-2xl shadow-sm max-w-sm w-full space-y-4">
          <div>
            <h2 className="font-bold text-lg text-[var(--saboro-text)]">
              Pedido não encontrado
            </h2>
            <p className="text-sm text-[var(--saboro-muted)] mt-1">
              Verifique o link enviado pelo restaurante.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToApp}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[var(--saboro-red)] text-white text-sm font-bold transition active:scale-95"
          >
            Voltar ao Saborô.
          </button>
        </div>
      </div>
    );
  }

  const etapas: {
    chave: Exclude<AdminOrderLifecycleStatus, 'recusado'>;
    titulo: string;
    descricao: string;
    icone: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      chave: 'aguardando_pix',
      titulo: 'Pedido Recebido',
      descricao: 'Aguardando confirmação do pagamento PIX.',
      icone: Clock,
    },
    {
      chave: 'pix_recebido',
      titulo: 'PIX Recebido • Em Preparo',
      descricao: 'Pagamento confirmado! Sua comida está sendo preparada.',
      icone: Check,
    },
    {
      chave: 'em_rota',
      titulo: 'Saiu para Entrega',
      descricao: 'O entregador está a caminho do seu endereço.',
      icone: Bike,
    },
    {
      chave: 'concluido',
      titulo: 'Pedido Entregue',
      descricao: 'Bom apetite! Obrigado por pedir no Saborô.',
      icone: PackageCheck,
    },
  ];

  const ordemStatus = ['aguardando_pix', 'pix_recebido', 'em_rota', 'concluido'];
  const indiceAtual = ordemStatus.indexOf(pedido.status);
  const cleanCodigo = pedido.codigo.replace(/^#/, '');

  const ddiLoja = pedido.lojaWhatsapp
    ? formatarTelefoneDDI(pedido.lojaWhatsapp)
    : '';
  const textoLoja = `Olá! Gostaria de falar sobre o meu pedido *#${cleanCodigo}*.`;
  const waLojaUrl = ddiLoja
    ? `https://wa.me/${ddiLoja}?text=${encodeURIComponent(textoLoja)}`
    : '';

  return (
    <div className="h-dvh w-full bg-[var(--saboro-bg)] text-[var(--saboro-text)] flex flex-col overflow-hidden">
      {/* Topo Saborô */}
      <header className="shrink-0 bg-[var(--saboro-surface)] border-b border-[var(--saboro-border)] px-4 pt-[calc(env(safe-area-inset-top,0px)+14px)] pb-3.5 z-10">
        <div className="max-w-md mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBackToApp}
              aria-label="Voltar ao Saborô"
              className="w-9 h-9 rounded-full bg-[var(--saboro-surface-alt)] hover:brightness-95 text-[var(--saboro-text)] flex items-center justify-center shrink-0 transition active:scale-95"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--saboro-red)]">
                Saborô<span className="text-[#FFB52E]">.</span>
              </span>
              <h1 className="font-bold text-[var(--saboro-text)] text-lg leading-tight truncate">
                {pedido.lojaNome || 'Acompanhar Pedido'}
              </h1>
            </div>
          </div>
          <span className="bg-orange-50 dark:bg-orange-950/45 text-[#EA580C] dark:text-orange-300 font-bold text-sm px-3 py-1 rounded-full shrink-0 tabular-nums">
            #{cleanCodigo}
          </span>
        </div>
      </header>

      <main className="flex-1 w-full overflow-y-auto overscroll-contain">
        <div className="max-w-md mx-auto px-4 pt-5 pb-[calc(env(safe-area-inset-bottom,0px)+32px)] space-y-4">
        {/* Card de Status em Tempo Real */}
        <div className="bg-[var(--saboro-surface)] rounded-2xl p-5 shadow-sm border border-[var(--saboro-border)]">
          <h2 className="font-bold text-[var(--saboro-text)] text-base mb-4">
            Status do seu pedido
          </h2>

          {pedido.status === 'recusado' ? (
            <div className="bg-red-50 dark:bg-red-950/45 text-red-700 dark:text-red-300 p-4 rounded-xl text-sm font-medium">
              Este pedido foi cancelado ou recusado pelo estabelecimento. Entre em
              contato pelo WhatsApp para mais detalhes.
            </div>
          ) : (
            <div className="space-y-5 relative">
              {etapas.map((etapa, idx) => {
                const Icone = etapa.icone;
                const concluida = idx <= indiceAtual;
                const ativa = idx === indiceAtual;

                return (
                  <div key={etapa.chave} className="flex items-start gap-3.5 relative">
                    {/* Linha conectora */}
                    {idx < etapas.length - 1 && (
                      <div
                        className={`absolute left-4 top-8 w-0.5 h-8 ${
                          idx < indiceAtual ? 'bg-[#15803D]' : 'bg-[var(--saboro-border)]'
                        }`}
                      />
                    )}

                    {/* Ícone da Etapa */}
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition ${
                        ativa
                          ? 'bg-[#EA580C] text-white ring-4 ring-orange-100 dark:ring-orange-950/70'
                          : concluida
                            ? 'bg-[#15803D] text-white'
                            : 'bg-[var(--saboro-surface-alt)] text-[var(--saboro-muted)]'
                      }`}
                    >
                      <Icone className="w-4 h-4" />
                    </div>

                    {/* Texto da Etapa */}
                    <div className="pt-0.5">
                      <p
                        className={`text-sm font-bold ${
                          concluida ? 'text-[var(--saboro-text)]' : 'text-[var(--saboro-muted)]'
                        }`}
                      >
                        {etapa.titulo}
                      </p>
                      <p className="text-xs text-[var(--saboro-muted)] mt-0.5">
                        {etapa.descricao}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Resumo do Pedido */}
        <div className="bg-[var(--saboro-surface)] rounded-2xl p-5 shadow-sm border border-[var(--saboro-border)] space-y-2 text-sm">
          <h3 className="font-bold text-[var(--saboro-text)]">Detalhes da entrega</h3>
          {pedido.clienteNome && (
            <p className="text-[var(--saboro-text)]">
              <span className="text-[var(--saboro-muted)]">Cliente:</span> {pedido.clienteNome}
            </p>
          )}
          <p className="text-[var(--saboro-text)]">
            <span className="text-[var(--saboro-muted)]">Itens:</span> {pedido.resumoItens}
          </p>
          {pedido.endereco && (
            <p className="text-[var(--saboro-text)]">
              <span className="text-[var(--saboro-muted)]">Endereço:</span> {pedido.endereco}
            </p>
          )}
          {typeof pedido.total === 'number' && (
            <p className="text-[var(--saboro-text)] font-bold pt-1 tabular-nums">
              <span className="text-[var(--saboro-muted)] font-normal">Total:</span>{' '}
              {formatBRL(pedido.total)}
            </p>
          )}
        </div>

        {/* Avaliação do Pedido Entregue */}
        {(() => {
          const resolvedStoreId = storeId || remoteTracking?.restaurantId;
          const activeReview = submittedReview || existingReview;
          if (pedido.status !== 'concluido' || !resolvedStoreId) return null;

          return (
            <div className="bg-[var(--saboro-surface)] rounded-2xl p-5 shadow-sm border border-[var(--saboro-border)] space-y-3">
              {activeReview ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-[var(--saboro-text)] text-sm">
                      Sua avaliação
                    </h3>
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-600 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      {activeReview.rating.toFixed(1)} estrelas
                    </span>
                  </div>
                  {activeReview.comment && (
                    <p className="text-xs text-[var(--saboro-muted)] italic">
                      “{activeReview.comment}”
                    </p>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-[var(--saboro-text)] text-sm">
                      Como foi seu pedido?
                    </h3>
                    <p className="text-xs text-[var(--saboro-muted)] mt-0.5">
                      Sua nota ajuda outros clientes e valoriza boas lojas.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReviewModalOpen(true)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold whitespace-nowrap shrink-0 active:scale-95 transition"
                  >
                    Avaliar pedido
                  </button>
                </div>
              )}
            </div>
          );
        })()}

        {/* Botão WhatsApp do Restaurante */}
        {waLojaUrl && (
          <a
            href={waLojaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full bg-[#15803D] hover:bg-[#166534] text-white font-semibold py-3.5 px-4 rounded-2xl shadow-sm flex items-center justify-center gap-2 transition active:scale-95 min-h-[48px]"
          >
            <MessageCircle className="w-5 h-5 shrink-0" />
            <span>Falar com o Restaurante no WhatsApp</span>
          </a>
        )}
        </div>
      </main>

      {(storeId || remoteTracking?.restaurantId) && (
        <CustomerReviewModal
          open={reviewModalOpen}
          storeId={storeId || remoteTracking?.restaurantId || ''}
          storeName={pedido.lojaNome}
          orderId={pedido.id}
          orderCode={cleanCodigo}
          customerName={customerName || pedido.clienteNome || 'Cliente Saborô'}
          onClose={() => setReviewModalOpen(false)}
          onSubmitted={(review) => {
            setSubmittedReview(review);
            setReviewModalOpen(false);
            onReviewSubmitted?.(review);
          }}
          onToast={(msg) => onToast?.(msg)}
        />
      )}
    </div>
  );
};
