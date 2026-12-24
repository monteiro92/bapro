import React, { useEffect } from 'react';
import type { User } from 'firebase/auth';
import { ArrowLeft, ArrowRight, LogOut, ShieldCheck, Store } from 'lucide-react';
import { isVerifiedAdminUser } from '../firebase';
import { SaboroBrandLogo } from './SaboroBrandLogo';

export type PortalInitialFocus = 'choice' | 'dono' | 'master';

interface ManagementPortalProps {
  authUser: User | null;
  onOpenPartnerEmailAuth: () => void;
  onEnterDemoMode?: () => void;
  onEnterAdmin: () => Promise<void> | void;
  onSignInGoogle: () => Promise<void> | void;
  onSignOutGoogle: () => Promise<void> | void;
  onExitToClient: () => void;
}

export const ManagementPortal: React.FC<ManagementPortalProps> = ({
  authUser,
  onOpenPartnerEmailAuth,
  onEnterDemoMode,
  onEnterAdmin,
  onSignInGoogle,
  onSignOutGoogle,
  onExitToClient,
}) => {
  const activeEmail = authUser?.email || authUser?.displayName || null;
  const isGoogleMaster = isVerifiedAdminUser(authUser);

  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const metaTheme = document.getElementById('saboro-theme-color');
    const prevMeta = metaTheme?.getAttribute('content') || '#FFFFFF';

    document.documentElement.style.backgroundColor = '#FFF7EC';
    document.body.style.backgroundColor = '#FFF7EC';
    if (metaTheme) {
      metaTheme.setAttribute('content', '#FFFFFF');
    }

    return () => {
      document.documentElement.style.backgroundColor = prevHtmlBg;
      document.body.style.backgroundColor = prevBodyBg;
      if (metaTheme) {
        metaTheme.setAttribute('content', prevMeta);
      }
    };
  }, []);

  return (
    <div className="h-dvh w-full bg-[#FFF7EC] text-[#1F1713] flex flex-col overflow-hidden">
      <header className="shrink-0 bg-white border-b border-[#EADFCF] pt-[max(env(safe-area-inset-top,0px),var(--saboro-ios-top-pad,0px))] z-30">
        <div className="max-w-3xl w-full mx-auto px-3.5 sm:px-4 h-[62px] flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <SaboroBrandLogo size="sm" />
            <span className="px-2.5 py-1 rounded-full bg-[#FFF7EC] border border-[#EADFCF] text-[#5C493F] text-[11px] font-extrabold whitespace-nowrap truncate">
              Área de Gestão
            </span>
          </div>

          <button
            type="button"
            onClick={onExitToClient}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] active:scale-95 text-xs font-extrabold text-[#1F1713] whitespace-nowrap shrink-0 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Voltar</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full overflow-y-auto overscroll-contain">
        <div className="max-w-3xl w-full mx-auto px-4 pt-6 sm:pt-10 pb-[calc(env(safe-area-inset-bottom,0px)+32px)] space-y-5">
        <div className="text-center space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#1F1713] tracking-tight">
            Portal de Gestão Saborô
          </h1>
          <p className="text-xs sm:text-sm text-[#6E5C52] leading-relaxed">
            Acesse o painel da sua loja ou entre na administração da plataforma.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          {/* CARD 1: LOJA (MANTIDO) */}
          <section className="bg-white rounded-3xl p-5 sm:p-6 border border-[#EADFCF] shadow-xs space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#D71920]/10 text-[#D71920] flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-[#1F1713]">
                  Sou Dono de Restaurante
                </h2>
                <p className="text-xs text-[#6E5C52] mt-0.5 leading-relaxed">
                  Gerencie pedidos em tempo real, cardápio e cupons da sua loja.
                </p>
              </div>
            </div>

            {authUser ? (
              <div className="rounded-2xl bg-[#FFF7EC] border border-[#EADFCF] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    <span className="text-xs font-extrabold text-[#1F1713]">
                      Sessão ativa
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onSignOutGoogle()}
                    className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#D71920] hover:underline whitespace-nowrap"
                  >
                    <LogOut className="w-3 h-3 shrink-0" />
                    <span>Trocar conta</span>
                  </button>
                </div>
                {activeEmail && (
                  <p className="text-xs font-semibold text-[#4A3B33] break-all">
                    {activeEmail}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-[#FFF7EC] border border-[#EADFCF] p-4 space-y-1.5">
                <p className="text-xs font-extrabold text-[#1F1713]">
                  Acesso com Conta Google
                </p>
                <p className="text-[11px] text-[#6E5C52] leading-relaxed">
                  Conecte sua Conta Google para cadastrar sua loja ou abrir o painel do restaurante.
                </p>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={onOpenPartnerEmailAuth}
                className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] active:scale-[0.99] text-white text-sm font-extrabold shadow-xs inline-flex items-center justify-center gap-2 transition"
              >
                <span>Abrir Painel da Minha Loja</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              {!authUser && (
                <button
                  type="button"
                  onClick={() => void onSignInGoogle()}
                  className="w-full min-h-[46px] py-2.5 px-4 rounded-2xl bg-white border border-[#EADFCF] hover:bg-[#FFF7EC] active:scale-[0.99] text-xs sm:text-sm font-extrabold text-[#1F1713] inline-flex items-center justify-center gap-2 transition"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.01c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.27v3.11A12 12 0 0 0 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.61H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.39l4.01-3.11Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4.01 3.11C6.23 6.87 8.88 4.76 12 4.76Z"
                    />
                  </svg>
                  <span>Entrar com Google</span>
                </button>
              )}

              {onEnterDemoMode && (
                <button
                  type="button"
                  onClick={onEnterDemoMode}
                  className="w-full min-h-[46px] py-2.5 px-4 rounded-2xl bg-[#FFF7EC] border border-[#E5CFA9] hover:bg-[#F7EBDC] active:scale-[0.99] text-xs sm:text-sm font-extrabold text-[#7A3E00] inline-flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <img
                    src="/pwa-512x512.png?v=3"
                    alt=""
                    aria-hidden="true"
                    className="w-5 h-5 rounded-full object-cover object-top bg-[#FFF6E0] shrink-0"
                  />
                  <span>Entrar no Modo Demo (Saborô Demo)</span>
                </button>
              )}
            </div>
          </section>

          {/* CARD 2: ADMIN (ABRIR ADMIN) */}
          <section className="bg-white rounded-3xl p-5 sm:p-6 border border-[#EADFCF] shadow-xs space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#D71920]/10 text-[#D71920] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-[#1F1713]">
                  Administração Master
                </h2>
                <p className="text-xs text-[#6E5C52] mt-0.5 leading-relaxed">
                  Gestão global de lojas, cidades, destaques e impulsionamentos.
                </p>
              </div>
            </div>

            {isGoogleMaster && authUser ? (
              <div className="rounded-2xl bg-[#FFF7EC] border border-[#EADFCF] p-4 space-y-1">
                <div className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-xs font-extrabold text-[#1F1713]">
                    Conta Admin conectada
                  </span>
                </div>
                <p className="text-xs font-semibold text-[#4A3B33] break-all">
                  {authUser.email}
                </p>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#FFF7EC] border border-[#EADFCF] p-4 space-y-1.5">
                <p className="text-xs font-extrabold text-[#1F1713]">
                  Acesso Administrativo
                </p>
                <p className="text-[11px] text-[#6E5C52] leading-relaxed">
                  Entre com a Conta Google autorizada para gerenciar todas as lojas da plataforma.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => void onEnterAdmin()}
              className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] active:scale-[0.99] text-white text-sm font-extrabold shadow-xs inline-flex items-center justify-center gap-2 transition"
            >
              <span>Abrir Painel Admin</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </section>
        </div>
        </div>
      </main>
    </div>
  );
};
