import React, { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, doc, onSnapshot, query, serverTimestamp, Timestamp, updateDoc, where } from 'firebase/firestore';
import { auth, db, isVerifiedAdminUser } from '../firebase';

type BoostKind = 'banner_topo' | 'fome_20m' | 'entrega_gratis';
type BoostStatus = 'aguardando_validacao' | 'ativo' | 'pausado' | 'encerrado' | 'rejeitado';
type Boost = {
  id: string; lojaId: string; lojaNome: string; cidade: string; tipo: BoostKind;
  valor: number; status: BoostStatus; aprovadoPorMaster: boolean; isBonusGratuito?: boolean;
  criadoPorUid: string; criadoEm?: Timestamp; dataInicio?: Timestamp; dataExpiracao?: Timestamp;
  comprovantePix?: string; valorConfirmado?: number;
};
type Props =
  | { mode: 'owner'; loja: { id: string; nome: string; cidade: string }; onToast?: (msg: string) => void }
  | { mode: 'master'; onToast?: (msg: string) => void };

const PLANS: { id: BoostKind; nome: string; preco: number; descricao: string }[] = [
  { id: 'banner_topo', nome: '🏆 Banner em Destaque (Topo)', preco: 49.9, descricao: 'Vitrine principal por 7 dias' },
  { id: 'fome_20m', nome: '⚡ Selo & Lista FOME 20m', preco: 39.9, descricao: 'Lista Entrega Turbo por 7 dias' },
  { id: 'entrega_gratis', nome: '🛵 Vitrine Tudo com Entrega Grátis', preco: 29.9, descricao: 'Carrossel de combos com entrega grátis por 7 dias' },
];
const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const statusLabel: Record<BoostStatus, string> = {
  aguardando_validacao: 'Aguardando validação do PIX', ativo: 'Ativo', pausado: 'Pausado',
  encerrado: 'Encerrado', rejeitado: 'Rejeitado',
};

export function ImpulsionamentosPainel(props: Props) {
  const isMaster = props.mode === 'master' && isVerifiedAdminUser(auth.currentUser);
  const [items, setItems] = useState<Boost[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [dias, setDias] = useState(7);
  const [proofByKind, setProofByKind] = useState<Record<BoostKind, string>>({
    banner_topo: '', fome_20m: '', entrega_gratis: '',
  });
  const notify = (message: string) => props.onToast?.(message);

  useEffect(() => {
    if (props.mode === 'master' && !isMaster) { setLoading(false); return; }
    const base = collection(db, 'impulsionamentos');
    const q = props.mode === 'owner' ? query(base, where('lojaId', '==', props.loja.id)) : query(base);
    return onSnapshot(q, (snapshot) => {
      const rows = snapshot.docs.map((entry) => ({ id: entry.id, ...(entry.data() as Omit<Boost, 'id'>) }));
      rows.sort((a, b) => (b.criadoEm?.toMillis?.() || 0) - (a.criadoEm?.toMillis?.() || 0));
      setItems(rows);
      setLoading(false);
    }, (error) => {
      console.error('Falha ao sincronizar impulsionamentos:', error);
      setLoading(false);
      notify('Não foi possível sincronizar os impulsionamentos. Verifique as regras do Firestore.');
    });
  }, [props.mode, props.mode === 'owner' ? props.loja.id : 'master', isMaster]);

  const activeByKind = useMemo(() => {
    const now = Date.now();
    const map = new Map<BoostKind, Boost>();
    for (const item of items) {
      const start = item.dataInicio?.toMillis?.() || 0;
      const end = item.dataExpiracao?.toMillis?.() || 0;
      if (item.status === 'ativo' && item.aprovadoPorMaster === true && start > 0 && now >= start && now < end) map.set(item.tipo, item);
    }
    return map;
  }, [items]);

  const requestPlan = async (kind: BoostKind) => {
    if (props.mode !== 'owner') return;
    const user = auth.currentUser;
    if (!user || user.isAnonymous || user.uid !== props.loja.id) {
      notify('Entre com a conta vinculada à sua loja para solicitar o impulsionamento.');
      return;
    }
    const plan = PLANS.find((entry) => entry.id === kind)!;
    const proof = proofByKind[kind].trim();
    if (!proof) {
      notify('Informe o código, link ou identificação do comprovante PIX antes de enviar.');
      return;
    }
    setBusy(kind);
    try {
      await addDoc(collection(db, 'impulsionamentos'), {
        lojaId: props.loja.id, lojaNome: props.loja.nome, cidade: props.loja.cidade,
        tipo: kind, valor: plan.preco, status: 'aguardando_validacao',
        aprovadoPorMaster: false, isBonusGratuito: false, comprovantePix: proof,
        criadoPorUid: user.uid, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp(),
      });
      setProofByKind((prev) => ({ ...prev, [kind]: '' }));
      notify('Comprovante enviado • Aguardando conferência do Master. O anúncio continua inativo.');
    } catch (error) {
      console.error(error);
      notify('Não foi possível enviar a solicitação. Confira sua conexão e permissões.');
    } finally { setBusy(null); }
  };

  const setMasterStatus = async (item: Boost, action: 'paid' | 'bonus' | 'pause' | 'end' | 'reject') => {
    if (!isMaster) return;
    setBusy(item.id);
    try {
      const now = Date.now();
      if (action === 'paid' || action === 'bonus') {
        const start = Timestamp.fromMillis(now);
        const end = Timestamp.fromMillis(now + dias * 86400000);
        await updateDoc(doc(db, 'impulsionamentos', item.id), {
          status: 'ativo', aprovadoPorMaster: true, isBonusGratuito: action === 'bonus',
          dataInicio: start, dataExpiracao: end, valorConfirmado: action === 'paid' ? item.valor : 0,
          confirmadoPorUid: auth.currentUser?.uid, atualizadoEm: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'impulsionamentos', item.id), {
          status: action === 'pause' ? 'pausado' : action === 'end' ? 'encerrado' : 'rejeitado',
          aprovadoPorMaster: false, atualizadoEm: serverTimestamp(),
          encerradoPorUid: auth.currentUser?.uid,
        });
      }
      notify(action === 'paid' ? 'PIX conferido manualmente. Campanha ativada por ' + dias + ' dias.' :
        action === 'bonus' ? 'Período bônus ativado sem contabilizar receita paga.' : 'Campanha removida da vitrine.');
    } catch (error) {
      console.error(error);
      notify('Falha ao atualizar a campanha. Confira as regras do Firestore.');
    } finally { setBusy(null); }
  };

  if (props.mode === 'master' && !isMaster) return <p className="rounded-xl bg-red-50 p-4 text-sm font-bold text-red-700">Acesso restrito ao Master verificado.</p>;

  if (props.mode === 'owner') return (
    <section className="space-y-4">
      <header><h2 className="text-lg font-black text-gray-950">🚀 Impulsionar Loja</h2><p className="text-sm text-gray-500">O envio do comprovante não ativa o anúncio. A publicação depende da validação manual do Master.</p></header>
      <div className="grid gap-3">
        {PLANS.map((plan) => {
          const active = activeByKind.get(plan.id);
          const pending = items.some((item) => item.tipo === plan.id && item.status === 'aguardando_validacao');
          return <article key={plan.id} className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4">
            <div className="flex items-start justify-between gap-3"><h3 className="font-extrabold text-gray-900">{plan.nome}</h3><strong className="shrink-0 text-[#D92027]">{money(plan.preco)}/semana</strong></div>
            <p className="text-xs text-gray-500">{plan.descricao}</p>
            <p className="text-xs font-bold">{active ? 'Ativo • vence em ' + (active.dataExpiracao?.toDate().toLocaleDateString('pt-BR') || '—') : pending ? 'Aguardando Aprovação' : 'Inativo'}</p>
            {!active && !pending && <>
              <label className="block text-xs font-bold text-gray-700">Comprovante PIX (código, link ou identificação)</label>
              <textarea value={proofByKind[plan.id]} onChange={(e) => setProofByKind((prev) => ({ ...prev, [plan.id]: e.target.value }))} rows={2} placeholder="Cole aqui o código ou link do comprovante" className="w-full rounded-xl border border-gray-300 p-3 text-sm focus:border-[#D92027] focus:outline-none" />
              <button disabled={Boolean(busy)} onClick={() => void requestPlan(plan.id)} className="min-h-11 w-full rounded-xl bg-[#D92027] px-4 py-2 text-sm font-extrabold text-white disabled:opacity-50">{busy === plan.id ? 'Enviando…' : 'Enviar comprovante PIX'}</button>
            </>}
            {pending && <p className="rounded-xl bg-amber-50 p-3 text-xs font-bold text-amber-900">Comprovante enviado • Aguardando conferência do Master</p>}
          </article>;
        })}
      </div>
      <div className="space-y-2"><h3 className="font-extrabold text-gray-900">Histórico de solicitações</h3>{loading ? <p className="text-sm text-gray-500">Carregando…</p> : items.length === 0 ? <p className="text-sm text-gray-500">Nenhuma solicitação ainda.</p> : items.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 p-3 text-xs"><span className="font-bold">{PLANS.find((p) => p.id === item.tipo)?.nome}</span><span className="font-extrabold">{statusLabel[item.status]}</span></div>)}</div>
    </section>
  );

  const pendingItems = items.filter((item) => item.status === 'aguardando_validacao');
  return (
    <section className="space-y-4">
      <header><h2 className="text-lg font-black text-gray-950">🚀 Impulsionamentos & Ads</h2><p className="text-sm text-gray-500">Confira o comprovante e confirme o recebimento antes de ativar. Somente o Master pode aprovar.</p></header>
      <div className="flex items-center gap-2"><label className="text-xs font-bold text-gray-600">Dias de ativação / bônus</label><input type="number" min={1} max={30} value={dias} onChange={(e) => setDias(Math.max(1, Math.min(30, Number(e.target.value) || 1)))} className="w-20 rounded-lg border border-gray-300 p-2 text-sm font-bold" /></div>
      {loading ? <p className="text-sm text-gray-500">Carregando solicitações…</p> : items.length === 0 ? <p className="rounded-xl bg-gray-50 p-5 text-sm text-gray-500">Nenhuma solicitação registrada.</p> : <div className="space-y-3">{items.map((item) => <article key={item.id} className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-extrabold text-gray-900">{item.lojaNome}</h3><p className="text-xs text-gray-500">{item.cidade} · {PLANS.find((p) => p.id === item.tipo)?.nome}</p></div><strong className="text-sm text-[#D92027]">{money(item.valor)}</strong></div>
        <p className="text-xs font-extrabold">Status: {statusLabel[item.status]}</p>
        {item.comprovantePix && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3"><p className="mb-1 text-[11px] font-extrabold text-amber-900">Comprovante PIX enviado pelo lojista</p><a href={item.comprovantePix.startsWith('http') ? item.comprovantePix : undefined} target="_blank" rel="noreferrer" className="break-all text-xs text-blue-700 underline">{item.comprovantePix}</a></div>}
        <div className="flex flex-wrap gap-2">
          {item.status === 'aguardando_validacao' && <>
            <button disabled={Boolean(busy)} onClick={() => void setMasterStatus(item, 'paid')} className="min-h-10 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white disabled:opacity-50">{busy === item.id ? 'Salvando…' : 'Confirmar PIX e Ativar (7 dias)'}</button>
            <button disabled={Boolean(busy)} onClick={() => void setMasterStatus(item, 'bonus')} className="min-h-10 rounded-lg bg-amber-500 px-3 py-2 text-xs font-extrabold text-white disabled:opacity-50">Conceder Dias Bônus</button>
            <button disabled={Boolean(busy)} onClick={() => void setMasterStatus(item, 'reject')} className="min-h-10 rounded-lg bg-gray-100 px-3 py-2 text-xs font-extrabold text-gray-700">Rejeitar</button>
          </>}
          {item.status === 'ativo' && <button disabled={Boolean(busy)} onClick={() => void setMasterStatus(item, 'pause')} className="min-h-10 rounded-lg bg-amber-100 px-3 py-2 text-xs font-extrabold text-amber-900">Pausar / Encerrar</button>}
        </div>
      </article>)}</div>}
      <p className="text-xs text-gray-500">Solicitações pendentes: {pendingItems.length}. Receita confirmada considera apenas PIX conferido manualmente; períodos bônus não entram no total pago.</p>
    </section>
  );
}
