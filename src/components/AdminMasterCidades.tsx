import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection, doc, onSnapshot, serverTimestamp, setDoc, updateDoc, deleteDoc,
} from 'firebase/firestore';
import { MapPin, Plus, Eye, EyeOff, Trash2, X } from 'lucide-react';
import { db, isVerifiedAdminUser } from '../firebase';

const CIDADES_INICIAIS = [
  { id: 'redencao-pa', nome: 'Redenção', uf: 'PA', ativa: true },
  { id: 'balsas-ma', nome: 'Balsas', uf: 'MA', ativa: true },
  { id: 'riachao-ma', nome: 'Riachão', uf: 'MA', ativa: true },
];

interface Cidade {
  id: string;
  nome: string;
  uf: string;
  ativa: boolean;
}

interface Props { user: User | null; onToast: (message: string) => void }

export function AdminMasterCidades({ user, onToast }: Props) {
  const isMaster = isVerifiedAdminUser(user);
  const [cidades, setCidades] = useState<Cidade[]>([]);
  const [novaCidade, setNovaCidade] = useState('');
  const [novoUf, setNovoUf] = useState('PA');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const seedExecutado = useRef(false);

  useEffect(() => {
    if (!isMaster) return;
    return onSnapshot(collection(db, 'cidades_atendidas'), (snapshot) => {
      if (snapshot.empty && !seedExecutado.current) {
        seedExecutado.current = true;
        void Promise.all(CIDADES_INICIAIS.map((cidade) =>
          setDoc(doc(db, 'cidades_atendidas', cidade.id), {
            ...cidade, createdAt: serverTimestamp(),
          }, { merge: true })
        )).catch((error) => {
          console.error('Falha ao inicializar cidades:', error);
          setErro('Não foi possível cadastrar as cidades iniciais. Verifique as regras do Firestore.');
        });
        return;
      }
      setCidades(snapshot.docs
        .map((item) => ({ id: item.id, ...(item.data() as Omit<Cidade, 'id'>) }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
    }, (error) => {
      console.error('Falha ao carregar cidades:', error);
      setErro('Não foi possível carregar as cidades. Verifique as regras do Firestore.');
    });
  }, [isMaster]);

  if (!isMaster) return (
    <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-center text-xs font-bold text-red-700">
      Acesso restrito ao Administrador Master verificado.
    </div>
  );

  const gerarIdCidade = (nome: string, uf: string) => {
    const slug = nome
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 100);
    return `${slug || 'cidade'}-${uf.toLowerCase()}`;
  };

  const handleAdicionarCidade = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nome = novaCidade.trim();
    const uf = novoUf.trim().toUpperCase();
    if (!nome || !/^[A-Z]{2}$/.test(uf)) {
      setErro('Informe o nome da cidade e uma UF válida com duas letras.');
      return;
    }
    setSalvando(true); setErro('');
    try {
      const id = gerarIdCidade(nome, uf);
      await setDoc(doc(db, 'cidades_atendidas', id), {
        nome, uf, ativa: true, updatedAt: serverTimestamp(),
      }, { merge: true });
      setNovaCidade('');
      onToast('Cidade adicionada à lista de atendimento.');
    } catch (error) {
      console.error(error); setErro('Erro ao adicionar cidade. Confira as regras do Firestore.');
    } finally { setSalvando(false); }
  };

  const alternarStatusCidade = async (cidade: Cidade) => {
    try {
      await updateDoc(doc(db, 'cidades_atendidas', cidade.id), {
        ativa: !cidade.ativa, updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.error(error); onToast('Não foi possível alterar o status da cidade.');
    }
  };

  const removerCidade = async (cidade: Cidade) => {
    try {
      await deleteDoc(doc(db, 'cidades_atendidas', cidade.id));
      setConfirmDeleteId(null);
      onToast('Cidade removida.');
    } catch (error) {
      console.error(error); onToast('Não foi possível remover a cidade.');
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#EA580C]">Administração Master</span>
          <h3 className="mt-1 flex items-center gap-1.5 text-base font-extrabold text-gray-900">
            <MapPin className="h-4 w-4 text-[#EA580C]" /> Cidades Atendidas
          </h3>
        </div>
        <span className="text-xs font-bold text-gray-500">{cidades.filter((cidade) => cidade.ativa).length} ativas</span>
      </div>

      <form onSubmit={handleAdicionarCidade} className="flex gap-2 max-w-full">
        <input value={novaCidade} onChange={(event) => setNovaCidade(event.target.value)} placeholder="Nova cidade (ex: Carolina)" className="min-w-0 flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-base sm:text-xs font-medium" />
        <input value={novoUf} onChange={(event) => setNovoUf(event.target.value.toUpperCase().slice(0, 2))} aria-label="UF" maxLength={2} className="w-16 rounded-xl border border-gray-200 bg-gray-50 px-2 py-2.5 text-center text-base sm:text-xs font-bold uppercase shrink-0" />
        <button type="submit" disabled={salvando} className="flex items-center gap-1 rounded-xl bg-[#EA580C] px-3.5 py-2.5 text-xs font-bold text-white disabled:opacity-60 shrink-0"><Plus className="h-4 w-4" />{salvando ? '...' : 'Add'}</button>
      </form>

      {erro && <p role="alert" className="text-xs font-semibold text-red-600">{erro}</p>}
      <div className="space-y-2">
        {cidades.map((cidade) => (
          <article key={cidade.id} className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 p-3">
            <div className="flex items-center gap-2.5">
              <span className={`h-2.5 w-2.5 rounded-full ${cidade.ativa ? 'bg-green-700' : 'bg-gray-300'}`} />
              <div>
                <p className="text-xs font-bold text-gray-900">{cidade.nome} - {cidade.uf}</p>
                <span className="text-[10px] text-gray-500">{cidade.ativa ? 'Ativa no app e cadastro' : 'Pausada (oculta)'}</span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => void alternarStatusCidade(cidade)} title={cidade.ativa ? 'Pausar cidade' : 'Ativar cidade'} className="rounded-lg border border-gray-200 bg-white p-1.5 text-gray-700">
                {cidade.ativa ? <Eye className="h-3.5 w-3.5 text-green-700" /> : <EyeOff className="h-3.5 w-3.5 text-gray-400" />}
              </button>
              {confirmDeleteId === cidade.id ? (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void removerCidade(cidade)}
                    className="rounded-lg bg-red-600 px-2 py-1 text-[11px] font-extrabold text-white hover:bg-red-700"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    aria-label="Cancelar exclusão"
                    className="rounded-lg border border-gray-200 bg-white p-1 text-gray-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmDeleteId(cidade.id)} title="Excluir cidade" className="rounded-lg border border-gray-200 bg-white p-1.5 text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
              )}
            </div>
          </article>
        ))}
        {cidades.length === 0 && !erro && <p className="rounded-xl bg-gray-50 p-4 text-xs text-gray-500">Nenhuma cidade cadastrada.</p>}
      </div>
    </section>
  );
}
