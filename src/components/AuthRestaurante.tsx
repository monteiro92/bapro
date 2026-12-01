import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInAnonymously,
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
} from '../firebase';

interface AuthRestauranteProps {
  onLoginSuccess?: (user: User, storeData: PartnerStoreDoc | null) => void;
  onCancel?: () => void;
}

export const AuthRestaurante: React.FC<AuthRestauranteProps> = ({
  onLoginSuccess,
  onCancel,
}) => {
  const [modoCadastro, setModoCadastro] = useState(false);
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

  const handleDemoLogin = async () => {
    setErro('');
    setLoading(true);
    try {
      const credential = await signInAnonymously(auth);
      const storePath = `stores/${credential.user.uid}`;
      const storeRef = doc(db, 'stores', credential.user.uid);
      const existing = await getDoc(storeRef);
      let storeData: PartnerStoreDoc;
      if (existing.exists()) {
        storeData = existing.data() as PartnerStoreDoc;
      } else {
        storeData = {
          ownerId: credential.user.uid,
          nome: 'Restaurante Parceiro',
          whatsapp: '5599999999999',
          email: 'demo@saboro.pro',
          aberta: true,
        };
        await setDoc(storeRef, { ...storeData, createdAt: serverTimestamp() });
      }
      onLoginSuccess?.(credential.user, storeData);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Não foi possível abrir o modo demo.';
      setErro(message);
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
          'Ative E-mail/Senha e o provedor Anônimo no Firebase Console (Authentication → Sign-in method).',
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
    <div className="min-h-dvh bg-[#FAF8F5] flex flex-col justify-center px-4 py-10">
      <div className="max-w-sm w-full mx-auto space-y-6">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-gray-600 hover:text-gray-950 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </button>
        )}

        {/* Marca Saborô */}
        <div className="text-center space-y-1">
          <div className="w-14 h-14 bg-[#EA580C] text-white rounded-2xl mx-auto flex items-center justify-center shadow-sm mb-3">
            <Store className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">
            Saborô<span className="text-[#FFB52E]">.</span>{' '}
            <span className="text-[#EA580C]">Parceiros</span>
          </h1>
          <p className="text-sm text-gray-500">
            {modoCadastro
              ? 'Cadastre seu restaurante para gerenciar pedidos e cupons'
              : 'Acesse o painel administrativo da sua loja'}
          </p>
        </div>

        {/* Card do Formulário */}
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 space-y-4"
        >
          {erro && (
            <div className="bg-red-50 text-red-700 text-xs font-semibold p-3 rounded-xl border border-red-100">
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
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Nome do Restaurante
                </label>
                <div className="relative">
                  <Store className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="Ex: Tempero do Cerrado"
                    value={nomeLoja}
                    onChange={(e) => setNomeLoja(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-[#EA580C] focus:bg-white transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  WhatsApp da Loja
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
                  <input
                    type="tel"
                    required
                    maxLength={15}
                    placeholder="(99) 99999-9999"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(formatarTelefone(e.target.value))}
                    className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-[#EA580C] focus:bg-white transition"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              E-mail de acesso
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
              <input
                type="email"
                required
                maxLength={160}
                placeholder="loja@saboro.pro"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-[#EA580C] focus:bg-white transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              Senha
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
              <input
                type={mostrarSenha ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="••••••••"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="w-full pl-10 pr-10 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-[#EA580C] focus:bg-white transition"
              />
              <button
                type="button"
                onClick={() => setMostrarSenha(!mostrarSenha)}
                aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                className="absolute right-3.5 top-3.5 text-gray-400 hover:text-gray-600"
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
                  className="text-[11px] font-bold text-[#EA580C] hover:underline disabled:opacity-60"
                >
                  Esqueci minha senha
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold py-3.5 px-4 rounded-xl text-sm flex items-center justify-center gap-2 shadow-sm transition active:scale-95 disabled:opacity-60 min-h-[48px]"
          >
            {loading
              ? 'Aguarde...'
              : modoCadastro
                ? 'Criar Conta e Acessar Painel'
                : 'Entrar no Painel'}
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>

          {!modoCadastro && (
            <button
              type="button"
              onClick={() => void handleDemoLogin()}
              disabled={loading}
              className="w-full mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-extrabold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60"
            >
              ⚡ Entrar no Modo Demo (Sem Senha)
            </button>
          )}

          <div className="pt-2 text-center">
            <button
              type="button"
              onClick={() => {
                setModoCadastro(!modoCadastro);
                setErro('');
                setAvisoReset('');
              }}
              className="text-xs font-semibold text-gray-600 hover:text-[#EA580C] transition"
            >
              {modoCadastro
                ? 'Já tem uma loja cadastrada? Fazer login'
                : 'Ainda não tem painel? Cadastrar restaurante'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
