import React from 'react';
import type { User } from 'firebase/auth';
import { ArrowLeft, ArrowRight, LogOut, Mail, ShieldCheck, Store } from 'lucide-react';
import { isVerifiedAdminUser } from '../firebase';

export type PortalInitialFocus = 'choice' | 'dono' | 'master';

interface ManagementPortalProps {
  authUser: User | null;
  onOpenPartnerEmailAuth: () => void;
  onEnterAdmin: () => Promise<void> | void;
  onSignInGoogle: () => Promise<void> | void;
  onSignOutGoogle: () => Promise<void> | void;
  onExitToClient: () => void;
}

export const ManagementPortal: React.FC<ManagementPortalProps> = ({
  authUser,
  onOpenPartnerEmailAuth,
  onEnterAdmin,
  onSignInGoogle,
  onSignOutGoogle,
  onExitToClient,
}) => {
  const activeEmail = authUser?.email || authUser?.displayName || null;
  const isGoogleMaster = isVerifiedAdminUser(authUser);

  return (
    <div className="min-h-dvh bg-[#FFF7EC] text-[#1F1713] flex flex-col">
      <header className="bg-white border-b border-[#EADFCF] sticky top-0 z-30">
        <div className="max-w-3xl w-full mx-auto px-3.5 sm:px-4 h-[60px] flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-['Nunito',sans-serif] text-xl sm:text-2xl font-black tracking-tight text-[#D71920] leading-none shrink-0">
              Saborô<span className="text-[#F2A20C]">.</span>
            </span>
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

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-6 sm:py-10 space-y-5">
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
                  Acesso por E-mail ou Google
                </p>
                <p className="text-[11px] text-[#6E5C52] leading-relaxed">
                  Entre com o e-mail e senha da sua loja ou conecte sua Conta Google.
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
                <>
                  <div className="flex items-center gap-2.5 py-0.5">
                    <div className="flex-1 h-px bg-[#EADFCF]" />
                    <span className="text-[11px] font-bold text-[#8C7A70] uppercase">
                      ou acesse com
                    </span>
                    <div className="flex-1 h-px bg-[#EADFCF]" />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={onOpenPartnerEmailAuth}
                      className="w-full min-h-[44px] py-2.5 px-3 rounded-2xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] active:scale-[0.99] text-xs font-extrabold text-[#1F1713] inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <Mail className="w-4 h-4 text-[#D71920] shrink-0" />
                      <span>E-mail</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void onSignInGoogle()}
                      className="w-full min-h-[44px] py-2.5 px-3 rounded-2xl bg-white border border-[#EADFCF] hover:bg-[#FFF7EC] active:scale-[0.99] text-xs font-extrabold text-[#1F1713] inline-flex items-center justify-center gap-1.5 transition"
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
                      <span>Google</span>
                    </button>
                  </div>
                </>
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
      </main>
    </div>
  );
};
