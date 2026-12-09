import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  Store,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  PartnerStoreDoc,
  signInWithGoogle,
} from '../firebase';

interface AuthRestauranteProps {
  defaultCadastro?: boolean;
  cityContext?: string;
  onLoginSuccess?: (user: User, storeData: PartnerStoreDoc | null) => void;
  onCancel?: () => void;
}

export const AuthRestaurante: React.FC<AuthRestauranteProps> = ({
  defaultCadastro = false,
  cityContext,
  onLoginSuccess,
  onCancel,
}) => {
  const [modoCadastro, setModoCadastro] = useState(defaultCadastro);
  const [nomeLoja, setNomeLoja] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState('');
  const [avisoReset, setAvisoReset] = useState('');

  // Formatação automática de telefone brasileiro
  const formatarTelefone = (valor: string): string => {
    const nums = valor.replace(/\D/g, '').slice(0, 11);
    if (nums.length <= 2) return nums;
    if (nums.length <= 7) return `(${nums.slice(0, 2)}) ${nums.slice(2)}`;
    return `(${nums.slice(0, 2)}) ${nums.slice(2, 7)}-${nums.slice(7)}`;
  };

  const handleGoogleLogin = async () => {
    setErro('');
    setAvisoReset('');
    setLoading(true);
    try {
      const user = await signInWithGoogle();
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
      onLoginSuccess?.(user, storeData);
    } catch {
      setErro('Não foi possível conectar com o Google agora.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    setErro('');
    setAvisoReset('');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErro('Digite o e-mail da sua loja acima para receber o link de redefinição.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setAvisoReset(`Enviamos um link de redefinição de senha para ${cleanEmail}.`);
    } catch (err: unknown) {
      const firebaseErr = err as { code?: string; message?: string };
      if (firebaseErr.code === 'auth/user-not-found') {
        setErro('Nenhuma conta encontrada com este e-mail.');
      } else if (firebaseErr.code === 'auth/invalid-email') {
        setErro('Digite um e-mail válido.');
      } else {
        setErro('Não foi possível enviar o e-mail de redefinição agora.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    setAvisoReset('');
    setLoading(true);

    try {
      if (modoCadastro) {
        const cleanNome = nomeLoja.trim().slice(0, 120);
        const cleanWhatsapp = whatsapp.replace(/\D/g, '').slice(0, 30);
        const cleanEmail = email.trim().toLowerCase().slice(0, 160);

        if (!cleanNome) {
          throw new Error('Informe o nome do restaurante.');
        }
        if (cleanWhatsapp.length < 8) {
          throw new Error('Informe um WhatsApp válido com DDD.');
        }

        // 1. Cria conta no Firebase Auth
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, senha);

        // 2. Cria o documento da loja no Firestore vinculado ao UID do dono
        const storePayload: PartnerStoreDoc = {
          ownerId: cred.user.uid,
          nome: cleanNome,
          whatsapp: cleanWhatsapp,
          email: cleanEmail,
          aberta: true,
        };

        const storePath = `stores/${cred.user.uid}`;
        try {
          await setDoc(doc(db, 'stores', cred.user.uid), {
            ...storePayload,
            createdAt: serverTimestamp(),
          });
        } catch (fsErr) {
          handleFirestoreError(fsErr, OperationType.WRITE, storePath);
        }

        if (onLoginSuccess) onLoginSuccess(cred.user, storePayload);
      } else {
        // Login normal
        const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), senha);
        let storeData: PartnerStoreDoc | null = null;
        const storePath = `stores/${cred.user.uid}`;
        try {
          const snap = await getDoc(doc(db, 'stores', cred.user.uid));
          if (snap.exists()) {
            storeData = snap.data() as PartnerStoreDoc;
          }
        } catch (fsErr) {
          handleFirestoreError(fsErr, OperationType.GET, storePath);
        }
        if (onLoginSuccess) onLoginSuccess(cred.user, storeData);
      }
    } catch (err: unknown) {
      const firebaseErr = err as { code?: string; message?: string };
      const mensagens: Record<string, string> = {
        'auth/invalid-credential': 'E-mail ou senha incorretos.',
        'auth/user-not-found': 'Conta não encontrada.',
        'auth/wrong-password': 'Senha incorreta.',
        'auth/email-already-in-use': 'Este e-mail já está cadastrado.',
        'auth/weak-password': 'A senha deve ter pelo menos 6 caracteres.',
        'auth/invalid-email': 'Digite um e-mail válido.',
        'auth/operation-not-allowed':
          'Ative E-mail/Senha e Google no Firebase Console (Authentication → Sign-in method).',
      };
      setErro(
        (firebaseErr.code && mensagens[firebaseErr.code]) ||
          firebaseErr.message ||
          'Erro ao autenticar.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#FFF7EC] text-[#1F1713] flex flex-col">
      <header className="bg-white border-b border-[#EADFCF] sticky top-0 z-30">
        <div className="max-w-lg w-full mx-auto px-3.5 sm:px-4 h-[60px] flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-['Nunito',sans-serif] text-xl sm:text-2xl font-black tracking-tight text-[#D71920] leading-none shrink-0">
              Saborô<span className="text-[#F2A20C]">.</span>
            </span>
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

      <div className="flex-1 flex flex-col justify-center px-4 py-8">
        <div className="max-w-sm w-full mx-auto space-y-5">
          {/* Marca Saborô */}
          <div className="text-center space-y-1.5">
            <div className="w-12 h-12 bg-[#D71920] text-white rounded-2xl mx-auto flex items-center justify-center shadow-xs mb-2">
              <Store className="w-6 h-6" />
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
                  : 'Cadastre sua loja para gerenciar pedidos e cupons'
                : 'Entre com e-mail ou Google para abrir o painel da sua loja'}
            </p>
          </div>

          {/* Card do Formulário */}
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-3xl p-5 sm:p-6 shadow-xs border border-[#EADFCF] space-y-4"
          >
            {erro && (
              <div className="bg-[#FFF0F0] text-[#D71920] text-xs font-semibold p-3 rounded-xl border border-[#F3C8CA]">
                {erro}
              </div>
            )}
            {avisoReset && (
              <div className="bg-emerald-50 text-emerald-800 text-xs font-semibold p-3 rounded-xl border border-emerald-200">
                {avisoReset}
              </div>
            )}

            {modoCadastro && (
              <>
                <div>
                  <label className="block text-xs font-bold text-[#4A3B33] mb-1.5">
                    {cityContext ? 'Nome do Restaurante ou Loja' : 'Nome do Restaurante'}
                  </label>
                  <div className="relative">
                    <Store className="w-4 h-4 text-[#8C7A70] absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      required
                      maxLength={120}
                      placeholder="Ex: Brasa & Pão"
                      value={nomeLoja}
                      onChange={(e) => setNomeLoja(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-[#FFFDF9] border border-[#EADFCF] rounded-xl text-sm text-[#1F1713] focus:outline-none focus:border-[#D71920] transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#4A3B33] mb-1.5">
                    WhatsApp da Loja
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#8C7A70] absolute left-3.5 top-3.5" />
                    <input
                      type="tel"
                      required
                      maxLength={15}
                      placeholder={cityContext ? '(94) 99999-9999' : '(99) 99999-9999'}
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(formatarTelefone(e.target.value))}
                      className="w-full pl-10 pr-4 py-3 bg-[#FFFDF9] border border-[#EADFCF] rounded-xl text-sm text-[#1F1713] focus:outline-none focus:border-[#D71920] transition"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-bold text-[#4A3B33] mb-1.5">
                E-mail de acesso
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#8C7A70] absolute left-3.5 top-3.5" />
                <input
                  type="email"
                  required
                  maxLength={160}
                  placeholder="loja@saboro.pro"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-[#FFFDF9] border border-[#EADFCF] rounded-xl text-sm text-[#1F1713] focus:outline-none focus:border-[#D71920] transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#4A3B33] mb-1.5">
                Senha
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8C7A70] absolute left-3.5 top-3.5" />
                <input
                  type={mostrarSenha ? 'text' : 'password'}
                  required
                  minLength={6}
                  placeholder="••••••••"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  className="w-full pl-10 pr-10 py-3 bg-[#FFFDF9] border border-[#EADFCF] rounded-xl text-sm text-[#1F1713] focus:outline-none focus:border-[#D71920] transition"
                />
                <button
                  type="button"
                  onClick={() => setMostrarSenha(!mostrarSenha)}
                  aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-3.5 top-3.5 text-[#8C7A70] hover:text-[#1F1713]"
                >
                  {mostrarSenha ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {!modoCadastro && (
                <div className="mt-1.5 text-right">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleResetPassword()}
                    className="text-[11px] font-bold text-[#D71920] hover:underline disabled:opacity-60"
                  >
                    Esqueci minha senha
                  </button>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#D71920] hover:bg-[#B8141A] text-white font-extrabold py-3.5 px-4 rounded-2xl text-sm flex items-center justify-center gap-2 shadow-xs transition active:scale-[0.98] disabled:opacity-60 min-h-[48px]"
            >
              <span>
                {loading
                  ? 'Aguarde...'
                  : modoCadastro
                    ? 'Criar Conta e Abrir Painel'
                    : 'Abrir Painel da Minha Loja'}
              </span>
              {!loading && <ArrowRight className="w-4 h-4 shrink-0" />}
            </button>

            {!modoCadastro && (
              <>
                <div className="flex items-center gap-2.5">
                  <div className="flex-1 h-px bg-[#EADFCF]" />
                  <span className="text-[11px] font-bold text-[#8C7A70] uppercase">ou</span>
                  <div className="flex-1 h-px bg-[#EADFCF]" />
                </div>

                <button
                  type="button"
                  onClick={() => void handleGoogleLogin()}
                  disabled={loading}
                  className="w-full min-h-[46px] rounded-2xl border border-[#EADFCF] bg-white hover:bg-[#FFF7EC] px-4 py-2.5 text-sm font-extrabold text-[#1F1713] inline-flex items-center justify-center gap-2.5 transition disabled:opacity-60"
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
              </>
            )}

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => {
                  setModoCadastro(!modoCadastro);
                  setErro('');
                  setAvisoReset('');
                }}
                className="text-xs font-bold text-[#6E5C52] hover:text-[#D71920] transition"
              >
                {modoCadastro
                  ? 'Já tem uma loja cadastrada? Fazer login'
                  : 'Ainda não tem painel? Cadastrar restaurante'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
