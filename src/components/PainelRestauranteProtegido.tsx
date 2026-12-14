import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { auth, isVerifiedAdminUser, PartnerStoreDoc } from '../firebase';
import { createDemoFirebaseUser } from '../utils/demoMode';
import { AuthRestaurante } from './AuthRestaurante';

interface PainelRestauranteProtegidoRenderProps {
  usuario: User;
  sair: () => Promise<void>;
}

interface PainelRestauranteProtegidoProps {
  children: (props: PainelRestauranteProtegidoRenderProps) => React.ReactNode;
  isDemoMode?: boolean;
  onExitDemoMode?: () => Promise<void> | void;
  onEnterDemoMode?: () => void;
  isRoleResolved?: boolean;
  isStoreOwner?: boolean;
  onUnauthorized?: () => void;
  onLoginSuccess?: (user: User, storeData: PartnerStoreDoc | null) => void;
  onOpenMasterPanel?: () => void;
  onCancel?: () => void;
}

export const PainelRestauranteProtegido: React.FC<
  PainelRestauranteProtegidoProps
> = ({
  children,
  isDemoMode = false,
  onExitDemoMode,
  onEnterDemoMode,
  isRoleResolved = true,
  isStoreOwner,
  onUnauthorized,
  onLoginSuccess,
  onOpenMasterPanel,
  onCancel,
}) => {
  const [usuario, setUsuario] = useState<User | null>(null);
  const [verificando, setVerificando] = useState(true);

  useEffect(() => {
    if (isDemoMode) {
      setVerificando(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, (user) => {
      setUsuario(user);
      setVerificando(false);
    });
    return () => unsub();
  }, [isDemoMode]);

  const aguardandoPermissao = !isDemoMode && (verificando || !isRoleResolved);
  const isAdminAccount = Boolean(usuario && isVerifiedAdminUser(usuario));
  const acessoLojistaNegado =
    !isDemoMode &&
    !aguardandoPermissao &&
    !(isAdminAccount && Boolean(onOpenMasterPanel)) &&
    (isStoreOwner === false || (isAdminAccount && Boolean(onUnauthorized)));

  useEffect(() => {
    if (acessoLojistaNegado && onUnauthorized) {
      onUnauthorized();
    }
  }, [acessoLojistaNegado, onUnauthorized]);

  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const metaTheme = document.getElementById('saboro-theme-color');
    const prevMeta = metaTheme?.getAttribute('content') || '#2B0F10';

    document.documentElement.style.backgroundColor = '#FFF7EC';
    document.body.style.backgroundColor = '#FFF7EC';
    if (metaTheme) {
      metaTheme.setAttribute('content', '#FFF7EC');
    }

    return () => {
      document.documentElement.style.backgroundColor = prevHtmlBg;
      document.body.style.backgroundColor = prevBodyBg;
      if (metaTheme) {
        metaTheme.setAttribute('content', prevMeta);
      }
    };
  }, []);

  if (isDemoMode) {
    return (
      <>
        {children({
          usuario: createDemoFirebaseUser(),
          sair: async () => {
            await onExitDemoMode?.();
          },
        })}
      </>
    );
  }

  if (aguardandoPermissao) {
    return (
      <div className="min-h-dvh bg-[#FFF7EC] flex items-center justify-center px-6 pt-[calc(env(safe-area-inset-top,0px)+24px)] pb-[calc(env(safe-area-inset-bottom,0px)+24px)]">
        <p className="text-sm font-semibold text-[#6E5C52] animate-pulse">
          Verificando acesso...
        </p>
      </div>
    );
  }

  if (acessoLojistaNegado) {
    return null;
  }

  if (!usuario) {
    return (
      <AuthRestaurante
        onLoginSuccess={(u, storeData) => {
          setUsuario(u);
          if (onLoginSuccess) onLoginSuccess(u, storeData);
        }}
        onEnterDemoMode={onEnterDemoMode}
        onCancel={onCancel}
      />
    );
  }

  if (isVerifiedAdminUser(usuario)) {
    return (
      <div className="min-h-dvh bg-[#FFF7EC] text-[#1F1713] flex items-center justify-center px-4 pt-[calc(env(safe-area-inset-top,0px)+16px)] pb-[calc(env(safe-area-inset-bottom,0px)+16px)]">
        <div className="max-w-md w-full bg-white rounded-3xl p-6 border border-[#EADFCF] shadow-sm space-y-4 text-center">
          <span className="inline-block px-3 py-1 rounded-full bg-[#FFF0F0] border border-[#F3C8CA] text-[#D71920] text-[11px] font-extrabold">
            Perfis Separados
          </span>
          <h1 className="text-lg font-extrabold text-[#1F1713]">
            Conta exclusiva do Admin Master
          </h1>
          <p className="text-xs text-[#6E5C52] leading-relaxed">
            A conta <strong className="text-[#1F1713]">{usuario.email}</strong> é exclusiva da administração da plataforma e não compartilha acesso com o painel de Dono da Loja.
          </p>
          <div className="space-y-2.5 pt-1">
            {onOpenMasterPanel && (
              <button
                type="button"
                onClick={onOpenMasterPanel}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs sm:text-sm font-extrabold transition"
              >
                Ir para Admin Master (/admin)
              </button>
            )}
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#FFF7EC] hover:bg-[#F7EBDC] border border-[#EADFCF] text-[#1F1713] text-xs font-extrabold transition"
            >
              Sair e entrar como Dono da Loja
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="w-full py-2 text-xs font-bold text-[#6E5C52] hover:text-[#D71920] transition"
              >
                Voltar ao App Cliente
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return <>{children({ usuario, sair: () => signOut(auth) })}</>;
};
