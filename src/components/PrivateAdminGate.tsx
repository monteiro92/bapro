import React, { useEffect } from 'react';
import type { User } from 'firebase/auth';
import { ArrowLeft, ArrowRight, LogOut, ShieldCheck } from 'lucide-react';
import { ADMIN_BOOTSTRAP_EMAIL, isVerifiedAdminUser } from '../firebase';
import { SaboroBrandLogo } from './SaboroBrandLogo';

interface PrivateAdminGateProps {
  authUser: User | null;
  onEnterMaster: () => void;
  onSignInGoogle: () => Promise<void> | void;
  onSignOutGoogle: () => Promise<void> | void;
  onExitToClient: () => void;
}

export const PrivateAdminGate: React.FC<PrivateAdminGateProps> = ({
  authUser,
  onEnterMaster,
  onSignInGoogle,
  onSignOutGoogle,
  onExitToClient,
}) => {
  const isAuthorizedAdmin = isVerifiedAdminUser(authUser);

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
        <div className="max-w-lg w-full mx-auto px-3.5 sm:px-4 h-[62px] flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <SaboroBrandLogo size="sm" />
            <span className="px-2.5 py-1 rounded-full bg-[#FFF7EC] border border-[#EADFCF] text-[#5C493F] text-[11px] font-extrabold whitespace-nowrap">
              Admin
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
        <div className="max-w-lg w-full mx-auto min-h-full px-4 pt-8 pb-[calc(env(safe-area-inset-bottom,0px)+32px)] flex flex-col justify-center">
        <section className="bg-white rounded-3xl p-5 sm:p-6 border border-[#EADFCF] shadow-xs space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#D71920]/10 text-[#D71920] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-[#1F1713]">
                Administração Saborô
              </h1>
              <p className="text-xs text-[#6E5C52] mt-0.5 leading-relaxed">
                Rota privada restrita à conta autorizada ({ADMIN_BOOTSTRAP_EMAIL}).
              </p>
            </div>
          </div>

          {isAuthorizedAdmin && authUser ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#FFF7EC] border border-[#EADFCF] p-4 space-y-1">
                <p className="text-xs font-extrabold text-[#1F1713]">
                  Conta autorizada conectada
                </p>
                <p className="text-xs font-semibold text-[#4A3B33] break-all">
                  {authUser.email}
                </p>
              </div>
              <button
                type="button"
                onClick={onEnterMaster}
                className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition"
              >
                <span>Entrar no Painel Admin</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          ) : authUser ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#FFF0F0] border border-[#F3C8CA] p-4 space-y-1">
                <p className="text-xs font-extrabold text-[#D71920]">
                  Acesso exclusivo do Admin Master
                </p>
                <p className="text-xs text-[#5C493F] break-all">
                  Conectado como {authUser.email || 'usuário atual'}. Contas de Dono da Loja ou cliente não têm acesso ao painel Master. Entre com {ADMIN_BOOTSTRAP_EMAIL}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onSignOutGoogle()}
                className="w-full min-h-[46px] py-2.5 px-4 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Desconectar e trocar conta</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#FFF7EC] border border-[#EADFCF] p-4 text-xs text-[#6E5C52] leading-relaxed">
                Conecte a Conta Google autorizada para acessar o painel administrativo da plataforma.
              </div>
              <button
                type="button"
                onClick={() => void onSignInGoogle()}
                className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition"
              >
                <span>Entrar com Google</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          )}
        </section>
        </div>
      </main>
    </div>
  );
};
