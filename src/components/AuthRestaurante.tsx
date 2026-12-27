import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ArrowLeft, Phone, Store } from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  isVerifiedAdminUser,
  OperationType,
  PartnerStoreDoc,
  signInWithGoogle,
  signOutFirebase,
  subscribeAuthState,
  syncPublicStoreMirrorFirestore,
} from '../firebase';
import { triggerServerPushNotification } from '../utils/webPushClient';
import { SaboroBrandLogo } from './SaboroBrandLogo';
import { formatCnpjInput, isValidCnpjClient } from './StoreMeiSection';

interface AuthRestauranteProps {
  defaultCadastro?: boolean;
  cityContext?: string;
  onLoginSuccess?: (user: User, storeData: PartnerStoreDoc | null) => void;
  onAdminMasterDetected?: (user: User) => void;
  onEnterDemoMode?: () => void;
  onCancel?: () => void;
}

export const AuthRestaurante: React.FC<AuthRestauranteProps> = ({
  defaultCadastro = false,
  cityContext,
  onLoginSuccess,
  onAdminMasterDetected,
  onEnterDemoMode,
  onCancel,
}) => {
  const [modoCadastro, setModoCadastro] = useState(defaultCadastro);
  const [nomeLoja, setNomeLoja] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [isMei, setIsMei] = useState(false);
  const [meiCnpj, setMeiCnpj] = useState('');
  const [meiCity, setMeiCity] = useState(
    cityContext && cityContext.toLowerCase().includes('redenção')
      ? 'Redenção - PA'
      : cityContext?.trim() || 'Redenção - PA'
  );
  const [meiNoticesAuthorized, setMeiNoticesAuthorized] = useState(false);
  const [createdStoreCache, setCreatedStoreCache] = useState<PartnerStoreDoc | null>(null);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [googlePendingUser, setGooglePendingUser] = useState<User | null>(null);
  const [activeAuthUser, setActiveAuthUser] = useState<User | null>(() => auth.currentUser);

  useEffect(() => {
    return subscribeAuthState((user) => {
      setActiveAuthUser(user);
    });
  }, []);

  const connectedAdminUser = isVerifiedAdminUser(activeAuthUser) ? activeAuthUser : null;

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

  const formatarTelefone = (valor: string): string => {
    const nums = valor.replace(/\D/g, '').slice(0, 11);
    if (nums.length <= 2) return nums;
    if (nums.length <= 7) return `(${nums.slice(0, 2)}) ${nums.slice(2)}`;
    return `(${nums.slice(0, 2)}) ${nums.slice(2, 7)}-${nums.slice(7)}`;
  };

  const createStoreDocForUser = async (
    targetUser: User,
    cleanNome: string,
    cleanWhatsapp: string
  ): Promise<PartnerStoreDoc> => {
    const cleanEmail = (targetUser.email || '').trim().toLowerCase().slice(0, 160);
    const resolvedCidade =
      cityContext && cityContext.toLowerCase().includes('redenção')
        ? 'Redenção - PA'
        : cityContext?.trim() || 'Redenção - PA';
    const storePayload: PartnerStoreDoc = {
      ownerId: targetUser.uid,
      nome: cleanNome,
      whatsapp: cleanWhatsapp,
      email: cleanEmail,
      aberta: true,
      cidade: resolvedCidade,
    };

    const storePath = `stores/${targetUser.uid}`;
    try {
      await setDoc(doc(db, 'stores', targetUser.uid), {
        ...storePayload,
        createdAt: serverTimestamp(),
      });
      await syncPublicStoreMirrorFirestore(targetUser.uid, {
        name: cleanNome,
        city: resolvedCidade,
        category: 'Restaurantes',
        isOpen: true,
        bloqueada: false,
      });
      void triggerServerPushNotification('new_store', {
        storeId: targetUser.uid,
        storeName: cleanNome,
        city: resolvedCidade,
      });
    } catch (fsErr) {
      handleFirestoreError(fsErr, OperationType.WRITE, storePath);
    }
    return storePayload;
  };

  const validateMeiFields = (): string | null => {
    if (!isMei) return null;
    if (!isValidCnpjClient(meiCnpj)) {
      return 'Informe um CNPJ válido com 14 dígitos.';
    }
    if (meiCity.trim().length < 2) {
      return 'Informe a cidade da sua loja.';
    }
    if (!meiNoticesAuthorized) {
      return 'Autorize o recebimento de avisos para cadastrar sua loja como MEI.';
    }
    return null;
  };

  const saveMeiProfileForUser = async (
    targetUser: User,
    cleanNome: string,
    cleanWhatsapp: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!isMei) return { ok: true };
    const token = await targetUser.getIdToken();
    const response = await fetch('/api/mei/profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        isMei: true,
        cnpj: meiCnpj,
        storeName: cleanNome,
        city: meiCity.trim() || 'Redenção - PA',
        whatsapp: cleanWhatsapp,
        noticesAuthorized: meiNoticesAuthorized,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        ok: false,
        error: data?.error || 'Não foi possível registrar os dados MEI agora.',
      };
    }
    return { ok: true };
  };

  const handleGoogleContinue = async () => {
    setErro('');
    setAviso('');

    const cleanNome = nomeLoja.trim().slice(0, 120);
    const cleanWhatsapp = whatsapp.replace(/\D/g, '').slice(0, 30);

    if (modoCadastro && googlePendingUser) {
      if (!cleanNome) {
        setErro('Informe o nome do restaurante ou loja.');
        return;
      }
      if (cleanWhatsapp.length < 8) {
        setErro('Informe um WhatsApp válido com DDD.');
        return;
      }
      const meiValidationError = validateMeiFields();
      if (meiValidationError) {
        setErro(meiValidationError);
        return;
      }
      setLoading(true);
      try {
        const storeToUse =
          createdStoreCache && createdStoreCache.ownerId === googlePendingUser.uid
            ? createdStoreCache
            : await createStoreDocForUser(googlePendingUser, cleanNome, cleanWhatsapp);
        if (!createdStoreCache || createdStoreCache.ownerId !== googlePendingUser.uid) {
          setCreatedStoreCache(storeToUse);
        }
        const meiRes = await saveMeiProfileForUser(googlePendingUser, cleanNome, cleanWhatsapp);
        if (!meiRes.ok) {
          setErro(meiRes.error || 'Erro ao salvar dados MEI.');
          return;
        }
        onLoginSuccess?.(googlePendingUser, storeToUse);
      } catch {
        setErro('Não foi possível concluir o cadastro agora.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (modoCadastro && (cleanNome || cleanWhatsapp || isMei)) {
      if (!cleanNome) {
        setErro('Informe o nome do restaurante ou loja.');
        return;
      }
      if (cleanWhatsapp.length < 8) {
        setErro('Informe um WhatsApp válido com DDD.');
        return;
      }
      const meiValidationError = validateMeiFields();
      if (meiValidationError) {
        setErro(meiValidationError);
        return;
      }
    }

    setLoading(true);
    try {
      const user = await signInWithGoogle();
      if (isVerifiedAdminUser(user)) {
        if (onAdminMasterDetected) {
          onAdminMasterDetected(user);
          return;
        }
        setErro(
          'Esta conta Google pertence ao Administrador Master. Use outra conta Google para cadastrar ou acessar uma loja.'
        );
        return;
      }

      let storeData: PartnerStoreDoc | null = null;
      const storePath = `stores/${user.uid}`;
      try {
        const snap = await getDoc(doc(db, 'stores', user.uid));
        if (snap.exists()) {
          storeData = snap.data() as PartnerStoreDoc;
        }
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.GET, storePath);
      }

      if (storeData) {
        onLoginSuccess?.(user, storeData);
        return;
      }

      if (cleanNome && cleanWhatsapp.length >= 8) {
        const createdStore = await createStoreDocForUser(user, cleanNome, cleanWhatsapp);
        setCreatedStoreCache(createdStore);
        const meiRes = await saveMeiProfileForUser(user, cleanNome, cleanWhatsapp);
        if (!meiRes.ok) {
          setModoCadastro(true);
          setGooglePendingUser(user);
          setErro(meiRes.error || 'Erro ao salvar dados MEI.');
          return;
        }
        onLoginSuccess?.(user, createdStore);
        return;
      }

      setModoCadastro(true);
      setGooglePendingUser(user);
      setAviso(
        `Conta Google conectada (${user.email || 'Google'}). Informe os dados da sua loja para concluir.`
      );
    } catch {
      setErro('Não foi possível conectar com o Google agora.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-dvh w-full bg-[#FFF7EC] text-[#1F1713] flex flex-col overflow-hidden">
      <header className="shrink-0 bg-white border-b border-[#EADFCF] pt-[max(env(safe-area-inset-top,0px),var(--saboro-ios-top-pad,0px))] z-30">
        <div className="max-w-lg w-full mx-auto px-3.5 sm:px-4 h-[62px] flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <SaboroBrandLogo size="sm" />
            <span className="px-2.5 py-1 rounded-full bg-[#FFF7EC] border border-[#EADFCF] text-[#5C493F] text-[11px] font-extrabold whitespace-nowrap truncate">
              Área de Gestão
            </span>
          </div>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] active:scale-95 text-xs font-extrabold text-[#1F1713] whitespace-nowrap shrink-0 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Voltar</span>
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto overscroll-contain px-4 pt-6 pb-[calc(env(safe-area-inset-bottom,0px)+32px)]">
        <div className="max-w-sm w-full mx-auto space-y-5">
          {/* Marca Saborô */}
          <div className="text-center space-y-1.5">
            <div className="w-16 h-16 rounded-full p-[2.5px] bg-[#D71920] mx-auto shadow-xs mb-2 flex items-center justify-center">
              <div className="w-full h-full rounded-full overflow-hidden bg-[#FFF7EC] flex items-center justify-center">
                <img
                  src="/pwa-512x512.png?v=3"
                  alt="Logo Saborô"
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>
            <h1 className="text-xl font-extrabold text-[#1F1713] tracking-tight">
              {modoCadastro
                ? cityContext
                  ? 'Cadastrar Restaurante ou Loja'
                  : 'Cadastrar Restaurante'
                : 'Acesso do Lojista'}
            </h1>
            <p className="text-xs sm:text-sm text-[#6E5C52]">
              {modoCadastro
                ? cityContext
                  ? `Cadastro aberto para restaurantes e lojas de ${cityContext}`
                  : 'Cadastre sua loja com sua conta Google para gerenciar pedidos e cupons'
                : 'Entre com sua conta Google para abrir o painel da sua loja'}
            </p>
          </div>

          {/* Card do Formulário (Somente Google) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleGoogleContinue();
            }}
            className="bg-white rounded-3xl p-5 sm:p-6 shadow-xs border border-[#EADFCF] space-y-4"
          >
            {connectedAdminUser && (
              <div className="bg-[#FFF7EC] border border-[#EADFCF] rounded-2xl p-3.5 space-y-2.5">
                <div>
                  <p className="text-xs font-extrabold text-[#1F1713]">
                    Conta Admin Master conectada
                  </p>
                  <p className="text-[11px] font-semibold text-[#6E5C52] break-all">
                    {connectedAdminUser.email}
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  {onAdminMasterDetected && (
                    <button
                      type="button"
                      onClick={() => onAdminMasterDetected(connectedAdminUser)}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#D71920] hover:bg-[#B8141A] active:scale-[0.98] text-white text-xs font-extrabold transition cursor-pointer"
                    >
                      Abrir Painel Admin Master
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      setErro('');
                      setGooglePendingUser(null);
                      try {
                        await signOutFirebase();
                        setAviso('Conta desconectada. Escolha outra conta Google para sua loja.');
                      } catch {
                        setErro('Não foi possível desconectar a conta agora.');
                      }
                    }}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-white hover:bg-[#F7EBDC] border border-[#EADFCF] text-[#1F1713] text-xs font-bold transition cursor-pointer"
                  >
                    Trocar para outra conta Google
                  </button>
                </div>
              </div>
            )}
            {erro && (
              <div className="bg-[#FFF0F0] text-[#D71920] text-xs font-semibold p-3 rounded-xl border border-[#F3C8CA]">
                {erro}
              </div>
            )}
            {aviso && (
              <div className="bg-emerald-50 text-emerald-800 text-xs font-semibold p-3 rounded-xl border border-emerald-200">
                {aviso}
              </div>
            )}

            {modoCadastro && (
              <>
                <div>
                  <label
                    htmlFor="store-name-input"
                    className="block text-xs font-bold text-[#4A3B33] mb-1.5"
                  >
                    {cityContext ? 'Nome do Restaurante ou Loja' : 'Nome do Restaurante'}
                  </label>
                  <div className="relative">
                    <Store className="w-4 h-4 text-[#8C7A70] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="store-name-input"
                      type="text"
                      autoComplete="organization"
                      enterKeyHint="next"
                      maxLength={120}
                      placeholder="Ex: Brasa & Pão"
                      value={nomeLoja}
                      onChange={(e) => setNomeLoja(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-[#FFFDF9] border border-[#EADFCF] rounded-xl text-base text-[#1F1713] focus:outline-none focus:border-[#D71920] transition"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="store-whatsapp-input"
                    className="block text-xs font-bold text-[#4A3B33] mb-1.5"
                  >
                    WhatsApp da Loja
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#8C7A70] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="store-whatsapp-input"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      enterKeyHint="done"
                      maxLength={15}
                      placeholder={cityContext ? '(94) 99999-9999' : '(99) 99999-9999'}
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(formatarTelefone(e.target.value))}
                      className="w-full pl-10 pr-4 py-3 bg-[#FFFDF9] border border-[#EADFCF] rounded-xl text-base text-[#1F1713] focus:outline-none focus:border-[#D71920] transition"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-[#F0E6D8] space-y-3">
                  <p className="text-xs font-extrabold text-[#4A3B33]">
                    Sua loja é MEI?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMei(false);
                        setErro('');
                      }}
                      className={`min-h-[40px] rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                        !isMei
                          ? 'bg-[#1F1713] text-white border-[#1F1713]'
                          : 'bg-[#FFFDF9] text-[#5C493F] border-[#EADFCF] hover:bg-[#FFF7EC]'
                      }`}
                    >
                      Não
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMei(true);
                        setErro('');
                      }}
                      className={`min-h-[40px] rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                        isMei
                          ? 'bg-[#D71920] text-white border-[#D71920]'
                          : 'bg-[#FFFDF9] text-[#5C493F] border-[#EADFCF] hover:bg-[#FFF7EC]'
                      }`}
                    >
                      Sim, é MEI
                    </button>
                  </div>

                  {isMei && (
                    <div className="space-y-3 bg-[#FFF7EC] border border-[#EADFCF] rounded-2xl p-3.5">
                      <div>
                        <label
                          htmlFor="signup-mei-cnpj"
                          className="block text-xs font-bold text-[#4A3B33] mb-1"
                        >
                          CNPJ
                        </label>
                        <input
                          id="signup-mei-cnpj"
                          type="text"
                          inputMode="numeric"
                          maxLength={18}
                          placeholder="00.000.000/0000-00"
                          value={meiCnpj}
                          onChange={(e) => setMeiCnpj(formatCnpjInput(e.target.value))}
                          className="w-full px-3.5 py-2.5 bg-white border border-[#EADFCF] rounded-xl text-sm text-[#1F1713] focus:outline-none focus:border-[#D71920]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="signup-mei-city"
                          className="block text-xs font-bold text-[#4A3B33] mb-1"
                        >
                          Cidade
                        </label>
                        <input
                          id="signup-mei-city"
                          type="text"
                          maxLength={100}
                          placeholder="Redenção - PA"
                          value={meiCity}
                          onChange={(e) => setMeiCity(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-white border border-[#EADFCF] rounded-xl text-sm text-[#1F1713] focus:outline-none focus:border-[#D71920]"
                        />
                      </div>

                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={meiNoticesAuthorized}
                          onChange={(e) => setMeiNoticesAuthorized(e.target.checked)}
                          className="mt-0.5 w-4 h-4 accent-[#D71920] shrink-0"
                        />
                        <span className="text-[11px] font-semibold text-[#4A3B33] leading-snug">
                          Autorizo receber avisos do Saborô sobre o lançamento MEI.
                        </span>
                      </label>
                    </div>
                  )}
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-2xl border border-[#EADFCF] bg-white hover:bg-[#FFF7EC] active:scale-[0.98] px-4 py-3 text-sm font-extrabold text-[#1F1713] inline-flex items-center justify-center gap-2.5 shadow-xs transition disabled:opacity-60 cursor-pointer"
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
              <span>
                {loading
                  ? 'Conectando...'
                  : modoCadastro
                    ? googlePendingUser
                      ? 'Concluir Cadastro e Abrir Painel'
                      : 'Cadastrar com Google'
                    : 'Entrar com Google'}
              </span>
            </button>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => {
                  setModoCadastro(!modoCadastro);
                  setGooglePendingUser(null);
                  setErro('');
                  setAviso('');
                }}
                className="text-xs font-bold text-[#6E5C52] hover:text-[#D71920] transition"
              >
                {modoCadastro
                  ? 'Já tem uma loja cadastrada? Entrar com Google'
                  : cityContext
                    ? 'Ainda não tem painel? Cadastrar restaurante ou loja'
                    : 'Ainda não tem painel? Cadastrar restaurante'}
              </button>
            </div>

            {onEnterDemoMode && (
              <div className="pt-3 border-t border-[#EADFCF] space-y-2">
                <button
                  type="button"
                  onClick={onEnterDemoMode}
                  className="w-full min-h-[46px] rounded-2xl bg-[#FFF7EC] hover:bg-[#F7EBDC] border border-[#E5CFA9] active:scale-[0.98] px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[#7A3E00] inline-flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <img
                    src="/pwa-512x512.png?v=3"
                    alt=""
                    aria-hidden="true"
                    className="w-5 h-5 rounded-full object-cover object-top bg-[#FFF6E0] shrink-0"
                  />
                  <span>Entrar no Modo Demo (Saborô Demo)</span>
                </button>
                <p className="text-[11px] font-semibold text-[#6E5C52] text-center leading-snug">
                  Teste o painel completo sem login Google, cartão ou IAM.
                </p>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};
