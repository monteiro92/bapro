import React, { useEffect, useState } from 'react';
import {
  Bell,
  ChevronRight,
  LogOut,
  MapPin,
  Menu,
  Search,
  ShoppingBag,
  ShoppingCart,
  Shield,
  Store,
  Ticket,
  X,
} from 'lucide-react';

type DrawerTab = 'inicio' | 'buscar' | 'cupons' | 'pedidos' | 'perfil';

type HeaderSaboroProps = {
  bairroSelecionado?: string | null;
  cidadeSelecionada?: string | null;
  notificacoesNaoLidas: number;
  cartQty: number;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  avatarInicial?: string;
  avatarPhotoUrl?: string | null;
  userName?: string | null;
  userEmail?: string | null;
  isDemoMode?: boolean;
  isStoreOwner?: boolean;
  isMasterAdmin?: boolean;
  onAbrirSeletorBairro: () => void;
  onAbrirNotificacoes: () => void;
  onAbrirPerfilFoto: () => void;
  onAbrirSacola: () => void;
  onAbrirSaboroIa: () => void;
  onIrParaAba?: (tab: DrawerTab) => void;
  onAbrirPainelDemo?: () => void;
  onSairDemo?: () => void;
  onAbrirPainelLoja?: () => void;
  onAbrirAdmin?: () => void;
  onLogoClick?: () => void;
};

export function HeaderSaboro({
  bairroSelecionado,
  cidadeSelecionada,
  notificacoesNaoLidas,
  cartQty,
  searchQuery,
  onSearchChange,
  avatarInicial = 'S',
  avatarPhotoUrl = null,
  userName = null,
  userEmail = null,
  isDemoMode = false,
  isStoreOwner = false,
  isMasterAdmin = false,
  onAbrirSeletorBairro,
  onAbrirNotificacoes,
  onAbrirPerfilFoto,
  onAbrirSacola,
  onAbrirSaboroIa,
  onIrParaAba,
  onAbrirPainelDemo,
  onSairDemo,
  onAbrirPainelLoja,
  onAbrirAdmin,
  onLogoClick,
}: HeaderSaboroProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [photoError, setPhotoError] = useState(false);

  useEffect(() => {
    setPhotoError(false);
  }, [avatarPhotoUrl]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const textoBairro = bairroSelecionado?.trim() || 'Selecionar bairro';
  const inicialLimpa = (avatarInicial?.trim()[0] || 'S').toUpperCase();
  const mostrarFoto = Boolean(avatarPhotoUrl && !photoError);
  const displayTitle = userName?.trim() || userEmail?.split('@')[0] || 'Cliente Saborô';
  const displaySubtitle = userEmail?.trim() || cidadeSelecionada?.trim() || 'Conta e foto de perfil';

  const runAndClose = (action: () => void) => {
    setDrawerOpen(false);
    action();
  };

  return (
    <>
      {/* Faixa fixa em vermelho sólido cobrindo apenas a área do relógio (safe area superior) */}
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 z-40 w-full bg-[#D73837] opacity-100 [backdrop-filter:none] [-webkit-backdrop-filter:none] [transform:translateZ(0)] h-[max(env(safe-area-inset-top,0px),var(--saboro-clock-safe-top,0px))] pointer-events-none"
      />
      <header className="relative w-full bg-[#D73837] opacity-100 [backdrop-filter:none] [-webkit-backdrop-filter:none] pt-[calc(max(env(safe-area-inset-top,0px),var(--saboro-clock-safe-top,0px))_+_16px)]">
        <div className="mx-auto w-full max-w-[480px] md:max-w-3xl lg:max-w-5xl px-4 pb-3.5">
          {/* Linha superior: Menu hambúrguer · Logotipo Saborô. · Carrinho */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center min-h-[52px]">
            <div className="justify-self-start flex items-center">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label={
                  notificacoesNaoLidas > 0
                    ? `Abrir menu, ${notificacoesNaoLidas} notificações não lidas`
                    : 'Abrir menu'
                }
                aria-expanded={drawerOpen}
                className="-ml-2 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-white hover:bg-white/15 active:scale-95 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFC64A]"
              >
                <Menu className="w-6 h-6" strokeWidth={2.2} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (onLogoClick) {
                  onLogoClick();
                } else {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              }}
              aria-label="Saborô - voltar ao topo"
              className="justify-self-center inline-flex flex-col items-center justify-center leading-none select-none cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFC64A] rounded-xl px-2 py-1 active:scale-[0.98] transition"
            >
              <span className="font-['Nunito',system-ui,sans-serif] text-[30px] sm:text-[32px] font-[1000] tracking-[-0.045em] text-white leading-none">
                Saborô.
              </span>
              <svg
                aria-hidden="true"
                viewBox="0 0 180 26"
                className="w-[74px] sm:w-[80px] h-[11px] -mt-[1px] text-[#FFC64A] overflow-visible"
                fill="none"
              >
                <path
                  d="M14 5Q90 36 166 5"
                  stroke="currentColor"
                  strokeWidth="10"
                  strokeLinecap="round"
                />
              </svg>
            </button>

            <div className="justify-self-end flex items-center">
              <button
                type="button"
                onClick={onAbrirSacola}
                aria-label={
                  cartQty > 0
                    ? `Abrir sacola com ${cartQty} ${cartQty === 1 ? 'item' : 'itens'}`
                    : 'Abrir pedidos e sacola'
                }
                className="relative -mr-2 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-white hover:bg-white/15 active:scale-95 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFC64A]"
              >
                <ShoppingCart className="w-[24px] h-[24px]" strokeWidth={2.15} />
                {cartQty > 0 && (
                  <span className="absolute top-1 right-0.5 min-w-[20px] h-[20px] px-1 rounded-full bg-[#FFC64A] text-[#241B19] text-[11px] font-black leading-none flex items-center justify-center shadow-xs tabular-nums">
                    {cartQty > 99 ? '99+' : cartQty}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Barra de busca integrada no topo vermelho */}
          <div className="mt-2">
            <label className="sr-only" htmlFor="saboro-home-search">
              Qual comida ou restaurante você procura?
            </label>
            <div className="relative flex items-center h-[46px] bg-white rounded-full shadow-[0_2px_10px_rgba(0,0,0,0.08)] px-4 gap-2.5 focus-within:ring-2 focus-within:ring-[#FFC64A] transition">
              <Search className="w-5 h-5 text-[#756B67] shrink-0" strokeWidth={2.1} />
              <input
                id="saboro-home-search"
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Qual comida ou restaurante?"
                className="w-full min-w-0 bg-transparent text-base sm:text-[15px] text-[#241B19] placeholder:text-[#756B67] focus:outline-none font-medium"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Limpar busca"
                  className="-mr-2 min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-[#756B67] hover:text-[#241B19] hover:bg-neutral-100 transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" strokeWidth={2.4} />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Gaveta lateral do menu hambúrguer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu principal"
        >
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px] cursor-pointer"
          />

          <aside className="relative z-10 w-[296px] max-w-[84vw] h-full bg-white text-[#241B19] shadow-2xl flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom,0px)]">
            <div className="bg-[#D73837] px-4 py-4 flex items-center justify-between gap-3">
              <div className="inline-flex flex-col items-start leading-none select-none">
                <span className="font-['Nunito',system-ui,sans-serif] text-[26px] font-[1000] tracking-[-0.045em] text-white leading-none">
                  Saborô.
                </span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 180 26"
                  className="w-[64px] h-[9px] -mt-[1px] text-[#FFC64A] overflow-visible"
                  fill="none"
                >
                  <path
                    d="M14 5Q90 36 166 5"
                    stroke="currentColor"
                    strokeWidth="10"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Fechar menu"
                className="min-w-[44px] min-h-[44px] -mr-2 rounded-full flex items-center justify-center text-white hover:bg-white/15 active:scale-95 transition cursor-pointer"
              >
                <X className="w-5 h-5" strokeWidth={2.4} />
              </button>
            </div>

            {/* Conta & foto */}
            <button
              type="button"
              onClick={() => runAndClose(onAbrirPerfilFoto)}
              className="px-4 py-4 border-b border-[#E9E1DC] flex items-center gap-3 text-left hover:bg-[#FAF7F2] transition cursor-pointer"
            >
              <div className="w-11 h-11 rounded-full overflow-hidden bg-[#7F1D1D] text-white font-black text-sm flex items-center justify-center shrink-0">
                {mostrarFoto ? (
                  <img
                    src={avatarPhotoUrl || ''}
                    alt={displayTitle}
                    referrerPolicy="no-referrer"
                    onError={() => setPhotoError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  inicialLimpa
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold text-[#241B19] truncate">
                  {displayTitle}
                </p>
                <p className="text-xs text-[#756B67] truncate">{displaySubtitle}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-[#756B67] shrink-0" />
            </button>

            <nav aria-label="Atalhos do menu" className="flex-1 overflow-y-auto py-2 divide-y divide-[#F4EFEA]">
              <div className="py-1">
                <button
                  type="button"
                  onClick={() => runAndClose(onAbrirSeletorBairro)}
                  className="w-full min-h-[52px] px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF7F2] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <MapPin className="w-5 h-5 text-[#D92027] shrink-0" strokeWidth={2.1} />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#241B19] whitespace-nowrap">
                        Entregar em
                      </p>
                      <p className="text-xs text-[#756B67] truncate">{textoBairro}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#756B67] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => runAndClose(onAbrirNotificacoes)}
                  className="w-full min-h-[52px] px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF7F2] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Bell className="w-5 h-5 text-[#241B19] shrink-0" strokeWidth={2.1} />
                    <span className="text-sm font-bold text-[#241B19] whitespace-nowrap">
                      Notificações
                    </span>
                  </div>
                  <span className="text-xs font-extrabold text-[#D92027] tabular-nums shrink-0">
                    {notificacoesNaoLidas > 0 ? `${notificacoesNaoLidas}` : ''}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => runAndClose(onAbrirSaboroIa)}
                  className="w-full min-h-[52px] px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF7F2] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src="/pwa-512x512.png?v=3"
                      alt=""
                      aria-hidden="true"
                      className="w-5 h-5 rounded-full object-cover object-top bg-[#FFF6E0] shrink-0"
                    />
                    <span className="text-sm font-bold text-[#241B19] whitespace-nowrap">
                      Saborô IA
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#756B67] shrink-0" />
                </button>
              </div>

              {onIrParaAba && (
                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => runAndClose(() => onIrParaAba('pedidos'))}
                    className="w-full min-h-[48px] px-4 py-2 flex items-center gap-3 text-left hover:bg-[#FAF7F2] transition cursor-pointer"
                  >
                    <ShoppingBag className="w-5 h-5 text-[#241B19] shrink-0" strokeWidth={2.1} />
                    <span className="text-sm font-bold text-[#241B19] whitespace-nowrap">
                      Meus pedidos
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => runAndClose(() => onIrParaAba('cupons'))}
                    className="w-full min-h-[48px] px-4 py-2 flex items-center gap-3 text-left hover:bg-[#FAF7F2] transition cursor-pointer"
                  >
                    <Ticket className="w-5 h-5 text-[#241B19] shrink-0" strokeWidth={2.1} />
                    <span className="text-sm font-bold text-[#241B19] whitespace-nowrap">
                      Cupons
                    </span>
                  </button>
                </div>
              )}

              {(isStoreOwner || isMasterAdmin || isDemoMode) && (
                <div className="py-1">
                  {isDemoMode && onAbrirPainelDemo && (
                    <button
                      type="button"
                      onClick={() => runAndClose(onAbrirPainelDemo)}
                      className="w-full min-h-[48px] px-4 py-2 flex items-center gap-3 text-left hover:bg-[#FFF8E8] transition cursor-pointer"
                    >
                      <Store className="w-5 h-5 text-[#8A5600] shrink-0" strokeWidth={2.1} />
                      <span className="text-sm font-bold text-[#5C3000] whitespace-nowrap">
                        Painel Saborô Demo
                      </span>
                    </button>
                  )}
                  {isDemoMode && onSairDemo && (
                    <button
                      type="button"
                      onClick={() => runAndClose(onSairDemo)}
                      className="w-full min-h-[48px] px-4 py-2 flex items-center gap-3 text-left hover:bg-[#FFF0F0] transition cursor-pointer"
                    >
                      <LogOut className="w-5 h-5 text-[#D92027] shrink-0" strokeWidth={2.1} />
                      <span className="text-sm font-bold text-[#D92027] whitespace-nowrap">
                        Sair do Demo
                      </span>
                    </button>
                  )}
                  {isStoreOwner && onAbrirPainelLoja && (
                    <button
                      type="button"
                      onClick={() => runAndClose(onAbrirPainelLoja)}
                      className="w-full min-h-[48px] px-4 py-2 flex items-center gap-3 text-left hover:bg-[#FAF7F2] transition cursor-pointer"
                    >
                      <Store className="w-5 h-5 text-[#241B19] shrink-0" strokeWidth={2.1} />
                      <span className="text-sm font-bold text-[#241B19] whitespace-nowrap">
                        Painel da Loja
                      </span>
                    </button>
                  )}
                  {isMasterAdmin && onAbrirAdmin && (
                    <button
                      type="button"
                      onClick={() => runAndClose(onAbrirAdmin)}
                      className="w-full min-h-[48px] px-4 py-2 flex items-center gap-3 text-left hover:bg-[#FAF7F2] transition cursor-pointer"
                    >
                      <Shield className="w-5 h-5 text-[#D92027] shrink-0" strokeWidth={2.1} />
                      <span className="text-sm font-bold text-[#241B19] whitespace-nowrap">
                        Admin Master
                      </span>
                    </button>
                  )}
                </div>
              )}
            </nav>
          </aside>
        </div>
      )}
    </>
  );
}
