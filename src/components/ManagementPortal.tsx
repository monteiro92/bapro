import React from 'react';
import type { User } from 'firebase/auth';
import { LogOut, ShieldAlert, ShieldCheck, Store } from 'lucide-react';
import { isVerifiedAdminUser } from '../firebase';

export type PortalInitialFocus = 'choice' | 'dono' | 'master';

interface ManagementPortalProps {
  authUser: User | null;
  initialFocus?: PortalInitialFocus;
  onEnterMaster: () => void;
  onOpenPartnerEmailAuth: () => void;
  onSignInGoogle: () => Promise<void> | void;
  onSignOutGoogle: () => Promise<void> | void;
  onExitToClient: () => void;
}

export const ManagementPortal: React.FC<ManagementPortalProps> = ({
  authUser,
  initialFocus = 'choice',
  onEnterMaster,
  onOpenPartnerEmailAuth,
  onSignInGoogle,
  onSignOutGoogle,
  onExitToClient,
}) => {
  const isGoogleMaster = isVerifiedAdminUser(authUser);

  const showOwnerCard = initialFocus === 'choice' || initialFocus === 'dono';
  const showMasterCard = initialFocus === 'choice' || initialFocus === 'master';

  return (
    <div className="min-h-dvh bg-[#F6F7F9] text-[#1A1A1A] flex flex-col">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 h-[60px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xl font-extrabold tracking-tight text-[#D92027]">
              Saborô<span className="text-[#FFB52E]">.</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700 text-[11px] font-extrabold">
              Área de Gestão
            </span>
          </div>

          <button
            type="button"
            onClick={onExitToClient}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-extrabold text-gray-800 transition"
          >
            &lt; Voltar ao App Cliente
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 sm:py-10 space-y-6">
        <div className="text-center space-y-1.5 max-w-xl mx-auto">
          <h1 className="text-xl sm:text-2xl font-extrabold text-gray-950">
            {initialFocus === 'dono'
              ? 'Acesso Exclusivo do Restaurante'
              : initialFocus === 'master'
                ? 'Acesso Master Multi-Lojas'
                : 'Escolha seu perfil de acesso'}
          </h1>
          <p className="text-xs sm:text-sm text-gray-500">
            {initialFocus === 'dono'
              ? 'Autentique-se com a conta da sua loja para gerenciar pedidos, cardápio e impulsionamentos.'
              : initialFocus === 'master'
                ? 'Área administrativa exclusiva protegida por Conta Google Master verificada.'
                : 'Ambientes 100% isolados por autenticação para donos de loja e administração geral.'}
          </p>
        </div>

        <div
          className={`grid gap-5 ${
            showOwnerCard && showMasterCard
              ? 'grid-cols-1 md:grid-cols-2'
              : 'grid-cols-1 max-w-md mx-auto'
          }`}
        >
          {/* CARD 1: SOU DONO DE RESTAURANTE (ACESSO ISOLADO AO UID DA LOJA) */}
          {showOwnerCard && (
            <section className="bg-white rounded-[24px] p-5 sm:p-6 border border-gray-200/90 shadow-xs flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-red-50 text-[#D92027] flex items-center justify-center shrink-0">
                    <Store className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-gray-950">
                      🏪 Sou Dono de Restaurante (1 Loja)
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Cada lojista acessa exclusivamente os dados, pedidos e impulsionamentos da própria loja autenticada.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-gray-50 border border-gray-200/80 p-4 space-y-2">
                  <p className="text-xs font-bold text-gray-800">
                    Acesso Protegido por Conta Parceiro
                  </p>
                  <p className="text-[11px] text-gray-500 leading-relaxed">
                    Entre com seu e-mail e senha cadastrados ou crie sua conta de restaurante para gerenciar cardápio, cupons, entregas e impulsionamento de cards via PIX.
                  </p>
                </div>

                {authUser && !isGoogleMaster && (
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
                    Sessão ativa: <strong>{authUser.email}</strong>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onOpenPartnerEmailAuth}
                className="w-full min-h-[46px] py-3 px-4 rounded-2xl bg-[#D92027] hover:bg-red-700 text-white text-sm font-extrabold shadow-sm transition active:scale-[0.99]"
              >
                {authUser && !isGoogleMaster
                  ? 'Abrir Painel da Minha Loja →'
                  : 'Entrar com Minha Conta de Restaurante →'}
              </button>
            </section>
          )}

          {/* CARD 2: SOU MASTER ADMIN (CONTA GOOGLE MASTER VERIFICADA) */}
          {showMasterCard && (
            <section className="bg-neutral-950 text-white rounded-[24px] p-5 sm:p-6 border border-neutral-800 shadow-lg flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#FFB52E]/15 text-[#FFB52E] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-white">
                      👑 Sou Master Admin (Acesso Total)
                    </h2>
                    <p className="text-xs text-neutral-400 mt-0.5">
                      Controle geral da plataforma, aprovação de impulsionamentos, cards oficiais e regras globais.
                    </p>
                  </div>
                </div>

                {isGoogleMaster && authUser ? (
                  <div className="bg-white/5 border border-[#FFB52E]/30 rounded-2xl p-4 space-y-3">
                    <p className="text-xs text-neutral-200">
                      Conta Master verificada:{' '}
                      <strong className="text-[#FFB52E]">{authUser.email}</strong>
                    </p>
                    <button
                      type="button"
                      onClick={onEnterMaster}
                      className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#FFB52E] hover:brightness-95 text-neutral-950 text-xs sm:text-sm font-extrabold transition"
                    >
                      Entrar no Painel Master →
                    </button>
                  </div>
                ) : authUser ? (
                  <div className="bg-red-950/50 border border-red-800/60 rounded-2xl p-4 space-y-3">
                    <div className="flex items-start gap-2 text-red-200">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                      <div className="text-xs leading-relaxed">
                        <p className="font-extrabold">Acesso Master não autorizado</p>
                        <p className="text-red-300/90 mt-0.5">
                          A conta conectada ({authUser.email}) não possui permissão de Master Admin.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onSignOutGoogle()}
                      className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Desconectar e trocar conta</span>
                    </button>
                  </div>
                ) : (
                  <div className="bg-white/5 border border-neutral-800 rounded-2xl p-4 space-y-2">
                    <p className="text-xs font-bold text-neutral-200">
                      Autenticação Obrigatória
                    </p>
                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      Conecte sua Conta Google Master verificada para desbloquear as configurações globais, preços e fila de impulsionamentos.
                    </p>
                  </div>
                )}
              </div>

              {!isGoogleMaster && (
                <button
                  type="button"
                  onClick={() => void onSignInGoogle()}
                  className="w-full min-h-[46px] py-3 px-4 rounded-2xl bg-white hover:bg-neutral-100 text-neutral-950 text-sm font-extrabold transition active:scale-[0.99]"
                >
                  Conectar Conta Google Master →
                </button>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
};
