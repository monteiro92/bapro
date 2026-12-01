import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { Eye, EyeOff, Lock, ShieldCheck, Store } from 'lucide-react';
import { getStoreAvatarTheme } from '../data/saboroData';
import { isVerifiedAdminUser } from '../firebase';
import { Restaurant } from '../types/saboro';

export type PortalInitialFocus = 'choice' | 'dono' | 'master';

interface ManagementPortalProps {
  stores: Restaurant[];
  authUser: User | null;
  masterPinExpected: string;
  initialFocus?: PortalInitialFocus;
  onEnterOwnerStore: (storeId: string) => void;
  onEnterMaster: () => void;
  onOpenPartnerEmailAuth: () => void;
  onSignInGoogle: () => Promise<void> | void;
  onExitToClient: () => void;
}

export const ManagementPortal: React.FC<ManagementPortalProps> = ({
  stores,
  authUser,
  masterPinExpected,
  initialFocus = 'choice',
  onEnterOwnerStore,
  onEnterMaster,
  onOpenPartnerEmailAuth,
  onSignInGoogle,
  onExitToClient,
}) => {
  const [selectedStoreId, setSelectedStoreId] = useState<string>(stores[0]?.id || 'brasa');
  const [ownerPin, setOwnerPin] = useState('');
  const [showOwnerPin, setShowOwnerPin] = useState(false);
  const [ownerError, setOwnerError] = useState('');

  const [masterPin, setMasterPin] = useState('');
  const [showMasterPin, setShowMasterPin] = useState(false);
  const [masterError, setMasterError] = useState('');

  const isGoogleMaster = isVerifiedAdminUser(authUser);

  const handleOwnerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const store = stores.find((s) => s.id === selectedStoreId);
    if (!store) {
      setOwnerError('Selecione um restaurante válido.');
      return;
    }
    const expectedPin = (store.ownerPin || '1234').trim();
    if (ownerPin.trim() !== expectedPin) {
      setOwnerError('PIN incorreto para esta loja. Confira com a equipe Saborô.');
      return;
    }
    setOwnerError('');
    setOwnerPin('');
    onEnterOwnerStore(store.id);
  };

  const handleMasterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (masterPin.trim() !== masterPinExpected.trim()) {
      setMasterError('PIN Master inválido. Acesso negado.');
      return;
    }
    setMasterError('');
    setMasterPin('');
    onEnterMaster();
  };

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
              ? 'Selecione sua loja e informe o PIN para gerenciar pedidos, cardápio e entregas.'
              : initialFocus === 'master'
                ? 'Área administrativa exclusiva da plataforma Saborô.'
                : 'Ambientes 100% separados para donos de loja e administração geral.'}
          </p>
        </div>

        <div
          className={`grid gap-5 ${
            showOwnerCard && showMasterCard
              ? 'grid-cols-1 md:grid-cols-2'
              : 'grid-cols-1 max-w-md mx-auto'
          }`}
        >
          {/* CARD 1: SOU DONO DE RESTAURANTE (1 LOJA) */}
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
                      Acesso isolado apenas aos dados e pedidos da sua loja.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleOwnerSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1.5">
                      Selecione sua loja
                    </label>
                    <select
                      value={selectedStoreId}
                      onChange={(e) => {
                        setSelectedStoreId(e.target.value);
                        setOwnerError('');
                      }}
                      className="w-full px-3.5 py-3 rounded-xl border border-gray-200 bg-gray-50 text-sm font-bold text-gray-900 focus:outline-none focus:border-[#D92027]"
                    >
                      {stores.map((store) => {
                        const theme = getStoreAvatarTheme(store);
                        return (
                          <option key={store.id} value={store.id}>
                            {theme.icon} {store.name} ({store.city})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1.5">
                      PIN da Loja
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showOwnerPin ? 'text' : 'password'}
                        inputMode="numeric"
                        maxLength={8}
                        required
                        value={ownerPin}
                        onChange={(e) => {
                          setOwnerPin(e.target.value);
                          setOwnerError('');
                        }}
                        placeholder="Digite o PIN (ex: 1234)"
                        className="w-full pl-10 pr-10 py-3 rounded-xl border border-gray-200 bg-white text-sm font-bold tracking-widest focus:outline-none focus:border-[#D92027]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowOwnerPin((prev) => !prev)}
                        aria-label={showOwnerPin ? 'Ocultar PIN' : 'Mostrar PIN'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 p-1"
                      >
                        {showOwnerPin ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    <p className="text-[11px] text-gray-400 mt-1">
                      PIN padrão de demonstração: <strong>1234</strong>
                    </p>
                  </div>

                  {ownerError && (
                    <p
                      role="alert"
                      className="text-xs font-bold text-[#D92027] bg-red-50 px-3 py-2 rounded-xl"
                    >
                      {ownerError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full min-h-[46px] py-3 px-4 rounded-2xl bg-[#D92027] hover:bg-red-700 text-white text-sm font-extrabold shadow-sm transition active:scale-[0.99]"
                  >
                    Entrar na Minha Loja →
                  </button>
                </form>
              </div>

              <div className="pt-3 border-t border-gray-100 text-center">
                <button
                  type="button"
                  onClick={onOpenPartnerEmailAuth}
                  className="text-xs font-bold text-gray-500 hover:text-[#D92027] transition"
                >
                  Possui conta Google/E-mail Parceiro? Entrar por aqui →
                </button>
              </div>
            </section>
          )}

          {/* CARD 2: SOU MASTER ADMIN (MULTI-LOJAS) */}
          {showMasterCard && (
            <section className="bg-neutral-950 text-white rounded-[24px] p-5 sm:p-6 border border-neutral-800 shadow-lg flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#FFB52E]/15 text-[#FFB52E] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-white">
                      👑 Sou Master Admin (Acesso Total Multi-Lojas)
                    </h2>
                    <p className="text-xs text-neutral-400 mt-0.5">
                      Controle geral da rede, comissões, cupons globais e novas lojas.
                    </p>
                  </div>
                </div>

                {isGoogleMaster && authUser && (
                  <div className="bg-white/5 border border-[#FFB52E]/30 rounded-2xl p-3.5 space-y-2.5">
                    <p className="text-xs text-neutral-200">
                      Perfil Master conectado: <strong className="text-[#FFB52E]">{authUser.email}</strong>
                    </p>
                    <button
                      type="button"
                      onClick={onEnterMaster}
                      className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#FFB52E] hover:brightness-95 text-neutral-950 text-xs sm:text-sm font-extrabold transition"
                    >
                      Entrar Direto como Master →
                    </button>
                  </div>
                )}

                <form onSubmit={handleMasterSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-neutral-300 mb-1.5">
                      PIN Master Exclusivo
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showMasterPin ? 'text' : 'password'}
                        inputMode="numeric"
                        maxLength={8}
                        required
                        value={masterPin}
                        onChange={(e) => {
                          setMasterPin(e.target.value);
                          setMasterError('');
                        }}
                        placeholder="Digite o PIN Master (ex: 9999)"
                        className="w-full pl-10 pr-10 py-3 rounded-xl border border-neutral-800 bg-neutral-900 text-white text-sm font-bold tracking-widest placeholder:text-neutral-500 focus:outline-none focus:border-[#FFB52E]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowMasterPin((prev) => !prev)}
                        aria-label={showMasterPin ? 'Ocultar PIN Master' : 'Mostrar PIN Master'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white p-1"
                      >
                        {showMasterPin ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    <p className="text-[11px] text-neutral-500 mt-1">
                      PIN Master de demonstração: <strong className="text-neutral-300">9999</strong>
                    </p>
                  </div>

                  {masterError && (
                    <p
                      role="alert"
                      className="text-xs font-bold text-red-300 bg-red-950/60 border border-red-800/60 px-3 py-2 rounded-xl"
                    >
                      {masterError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full min-h-[46px] py-3 px-4 rounded-2xl bg-white hover:bg-neutral-100 text-neutral-950 text-sm font-extrabold transition active:scale-[0.99]"
                  >
                    Acessar Painel Master →
                  </button>
                </form>
              </div>

              {!isGoogleMaster && (
                <div className="pt-3 border-t border-neutral-800 text-center">
                  <button
                    type="button"
                    onClick={() => void onSignInGoogle()}
                    className="text-xs font-bold text-neutral-400 hover:text-[#FFB52E] transition"
                  >
                    Ou autenticar com sua Conta Google Master →
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
};
