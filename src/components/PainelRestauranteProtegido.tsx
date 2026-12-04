import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { auth, PartnerStoreDoc } from '../firebase';
import { AuthRestaurante } from './AuthRestaurante';

interface PainelRestauranteProtegidoRenderProps {
  usuario: User;
  sair: () => Promise<void>;
}

interface PainelRestauranteProtegidoProps {
  children: (props: PainelRestauranteProtegidoRenderProps) => React.ReactNode;
  onLoginSuccess?: (user: User, storeData: PartnerStoreDoc | null) => void;
  onCancel?: () => void;
}

export const PainelRestauranteProtegido: React.FC<
  PainelRestauranteProtegidoProps
> = ({ children, onLoginSuccess, onCancel }) => {
  const [usuario, setUsuario] = useState<User | null>(null);
  const [verificando, setVerificando] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setUsuario(user);
      setVerificando(false);
    });
    return () => unsub();
  }, []);

  if (verificando) {
    return (
      <div className="min-h-dvh bg-[#FFF7EC] flex items-center justify-center p-6">
        <p className="text-sm font-semibold text-[#6E5C52] animate-pulse">
          Verificando acesso...
        </p>
      </div>
    );
  }

  if (!usuario) {
    return (
      <AuthRestaurante
        onLoginSuccess={(u, storeData) => {
          setUsuario(u);
          if (onLoginSuccess) onLoginSuccess(u, storeData);
        }}
        onCancel={onCancel}
      />
    );
  }

  // Passa o usuário logado e a função de sair para o painel
  return <>{children({ usuario, sair: () => signOut(auth) })}</>;
};
