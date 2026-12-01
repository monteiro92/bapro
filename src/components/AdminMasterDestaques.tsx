import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  Camera,
  CalendarPlus,
  Crown,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { db, isVerifiedAdminUser, storage } from '../firebase';
import type { Restaurant } from '../types/saboro';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const BANNERS_PADRAO = [
  'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=600&q=80',
];

interface Destaque {
  id: string;
  lojaId: string;
  lojaNome: string;
  cidade: string;
  descontoTexto: string;
  bannerUrl: string;
  ativo: boolean;
  expiraEm: string;
}

interface Props {
  user: User | null;
  lojas: Restaurant[];
  onToast: (message: string) => void;
}

export function AdminMasterDestaques({ user, lojas, onToast }: Props) {
  const isMaster = isVerifiedAdminUser(user);

  const [destaques, setDestaques] = useState<Destaque[]>([]);
  const [lojaSelecionadaId, setLojaSelecionadaId] = useState('');
  const [nomeManual, setNomeManual] = useState('');
  const [cidadeManual, setCidadeManual] = useState('Balsas');
  const [descontoTexto, setDescontoTexto] = useState('50%');
  const [diasDuracao, setDiasDuracao] = useState(7);
  const [bannerUrl, setBannerUrl] = useState(BANNERS_PADRAO[0]);
  const [previewLocal, setPreviewLocal] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!isMaster) return;
    return onSnapshot(
      collection(db, 'destaques_ativos'),
      (snapshot) => setDestaques(snapshot.docs.map((item) => ({
        id: item.id,
        ...(item.data() as Omit<Destaque, 'id'>),
      }))),
      (error) => {
        console.error('Falha ao carregar destaques:', error);
        setErro('Não foi possível carregar os destaques. Verifique as regras do Firestore.');
      }
    );
  }, [isMaster]);

  useEffect(() => () => {
    if (previewLocal) URL.revokeObjectURL(previewLocal);
  }, [previewLocal]);

  const lojaSelecionada = useMemo(
    () => lojas.find((loja) => loja.id === lojaSelecionadaId),
    [lojas, lojaSelecionadaId]
  );

  if (!isMaster) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-center text-xs font-bold text-red-700">
        Acesso restrito ao Administrador Master verificado do Saborô.
      </div>
    );
  }

  const handleUploadFoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setErro('Envie uma imagem JPG, PNG, WebP ou GIF (SVG não é permitido).');
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErro('A imagem deve ter no máximo 5 MB.');
      return;
    }
    const localUrl = URL.createObjectURL(file);
    setPreviewLocal(localUrl);
    setBannerUrl(localUrl);
    setErro('');
    try {
      if (!user?.uid) throw new Error('Sessão Master inválida.');
      const storageRef = ref(storage, `destaques/${user.uid}/master_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
      await uploadBytes(storageRef, file, { contentType: file.type });
      const remoteUrl = await getDownloadURL(storageRef);
      setBannerUrl(remoteUrl);
      setPreviewLocal(null);
      URL.revokeObjectURL(localUrl);
      onToast('Imagem enviada ao Firebase Storage.');
    } catch (error) {
      console.error(error);
      setErro('Upload não autorizado ou indisponível. A prévia local foi mantida, mas envie novamente antes de publicar.');
    } finally {
      event.target.value = '';
    }
  };

  const handleSalvarBanner = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nome = lojaSelecionada?.name || nomeManual.trim();
    if (!nome) {
      setErro('Selecione uma loja ou informe o nome do restaurante.');
      return;
    }
    if (bannerUrl.startsWith('blob:')) {
      setErro('A imagem está apenas na prévia local. Envie-a ao Storage ou escolha um banner pronto.');
      return;
    }
    setSalvando(true);
    setErro('');
    try {
      const idFinal = lojaSelecionada?.id || `manual_${Date.now()}`;
      const cidade = lojaSelecionada?.city || cidadeManual.trim() || 'Balsas';
      const expiraEm = new Date(Date.now() + diasDuracao * 86400000).toISOString();
      await setDoc(doc(db, 'destaques_ativos', idFinal), {
        lojaId: idFinal,
        lojaNome: nome,
        cidade,
        descontoTexto,
        bannerUrl,
        icone: '🔥',
        ativo: true,
        expiraEm,
        criadoPorMaster: true,
        updatedAt: serverTimestamp(),
      }, { merge: true });

      setNomeManual('');
      onToast('Banner publicado na vitrine Restaurantes em destaque!');
    } catch (error) {
      console.error(error);
      setErro('Não foi possível publicar. Confirme se as regras atualizadas do Firestore foram implantadas.');
    } finally {
      setSalvando(false);
    }
  };

  const alternarVisibilidade = async (item: Destaque) => {
    try {
      await updateDoc(doc(db, 'destaques_ativos', item.id), {
        ativo: !item.ativo,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.error(error);
      onToast('Não foi possível alterar a visibilidade do banner.');
    }
  };

  const renovarMais7Dias = async (item: Destaque) => {
    try {
      const atual = new Date(item.expiraEm);
      const base = Number.isNaN(atual.getTime()) || atual.getTime() < Date.now() ? new Date() : atual;
      const novaExpiracao = new Date(base.getTime() + 7 * 86400000).toISOString();
      await updateDoc(doc(db, 'destaques_ativos', item.id), {
        ativo: true,
        expiraEm: novaExpiracao,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.error(error);
      onToast('Não foi possível renovar o destaque.');
    }
  };

  const removerBanner = async (item: Destaque) => {
    try {
      await deleteDoc(doc(db, 'destaques_ativos', item.id));
      setConfirmDeleteId(null);
      onToast('Banner removido da vitrine.');
    } catch (error) {
      console.error(error);
      onToast('Não foi possível remover o banner.');
    }
  };

  return (
    <div className="space-y-5 pb-10">
      <div className="flex items-center justify-between rounded-2xl bg-gray-900 p-4 text-white shadow-sm">
        <div>
          <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-gray-950">
            Master Multi-Lojas
          </span>
          <h2 className="mt-1 flex items-center gap-1.5 text-base font-extrabold">
            <Crown className="h-4 w-4 text-amber-400" />
            Controle de Banners em Destaque
          </h2>
        </div>
        <span className="text-xs font-bold text-gray-300">{destaques.length} banner(s)</span>
      </div>

      <form onSubmit={handleSalvarBanner} className="space-y-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-bold text-gray-900">Adicionar / Editar Banner na Vitrine</h3>
        <div>
          <label className="mb-1 block text-[11px] font-bold text-gray-500">Vincular loja cadastrada (opcional)</label>
          <select value={lojaSelecionadaId} onChange={(event) => setLojaSelecionadaId(event.target.value)} className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-xs font-semibold text-gray-800">
            <option value="">-- Digitar nome manualmente --</option>
            {lojas.map((loja) => <option key={loja.id} value={loja.id}>{loja.name} ({loja.city || 'Balsas'})</option>)}
          </select>
        </div>
        {!lojaSelecionada && (
          <div className="grid grid-cols-2 gap-2">
            <input value={nomeManual} onChange={(event) => setNomeManual(event.target.value)} placeholder="Nome do restaurante" className="min-w-0 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-xs" />
            <input value={cidadeManual} onChange={(event) => setCidadeManual(event.target.value)} placeholder="Cidade" className="min-w-0 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-xs" />
          </div>
        )}
        <div className="grid grid-cols-3 gap-2">
          <label className="text-[10px] font-bold text-gray-500">Selo % OFF
            <select value={descontoTexto} onChange={(event) => setDescontoTexto(event.target.value)} className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-2 py-2 text-xs font-bold">
              <option>30%</option><option>50%</option><option>60%</option>
            </select>
          </label>
          <label className="text-[10px] font-bold text-gray-500">Duração
            <select value={diasDuracao} onChange={(event) => setDiasDuracao(Number(event.target.value))} className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-2 py-2 text-xs font-bold">
              <option value={7}>7 dias</option><option value={15}>15 dias</option><option value={30}>30 dias</option>
            </select>
          </label>
          <label className="text-[10px] font-bold text-gray-500">Foto de fundo
            <span className="mt-1 flex w-full cursor-pointer items-center justify-center gap-1 rounded-xl bg-orange-50 px-2 py-2 text-xs font-bold text-[#EA580C]">
              <Camera className="h-3.5 w-3.5" /> Upload
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(event) => void handleUploadFoto(event)} className="hidden" />
            </span>
          </label>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-gray-500">Banners prontos:</span>
          {BANNERS_PADRAO.map((url, index) => (
            <button key={url} type="button" onClick={() => { setBannerUrl(url); setPreviewLocal(null); }} className={`h-10 w-10 overflow-hidden rounded-lg border-2 ${bannerUrl === url ? 'border-[#EA580C]' : 'border-transparent opacity-60'}`}>
              <img src={url} alt={`Banner pronto ${index + 1}`} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
        <div className="relative h-36 overflow-hidden rounded-xl bg-gray-950">
          <img src={bannerUrl} alt="Prévia do banner" className="h-full w-full object-cover opacity-60" />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />
          <span className="absolute right-2 top-2 rounded-bl-lg rounded-tr-lg bg-red-600 px-2 py-1 text-[10px] font-black text-white">{descontoTexto} OFF</span>
          <div className="absolute bottom-3 left-3 text-white">
            <p className="text-sm font-extrabold text-amber-400">{lojaSelecionada?.name || nomeManual || 'Saborô'}</p>
            <p className="text-[11px] text-gray-200">{lojaSelecionada?.city || cidadeManual || 'Balsas'}</p>
          </div>
        </div>
        {erro && <p role="alert" className="text-xs font-semibold text-red-600">{erro}</p>}
        <button type="submit" disabled={salvando} className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#EA580C] py-3 text-xs font-bold text-white transition hover:bg-[#C2410C] disabled:opacity-60">
          <Plus className="h-4 w-4" />{salvando ? 'Publicando...' : 'Publicar Banner na Vitrine'}
        </button>
      </form>

      <section className="space-y-2.5">
        <h3 className="px-1 text-sm font-bold text-gray-900">Banners cadastrados</h3>
        {destaques.map((item) => {
          const expirado = !item.expiraEm || new Date(item.expiraEm).getTime() <= Date.now();
          return (
            <article key={item.id} className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-white p-3 shadow-sm">
              <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-xl bg-gray-900">
                <img src={item.bannerUrl} alt={item.lojaNome} className="h-full w-full object-cover opacity-65" />
                <span className="absolute right-0 top-0 rounded-bl-lg bg-red-600 px-1.5 py-0.5 text-[9px] font-black text-white">{item.descontoTexto} OFF</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h4 className="truncate text-xs font-bold text-gray-900">{item.lojaNome}</h4>
                  <span className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold ${!item.ativo || expirado ? 'bg-gray-100 text-gray-500' : 'bg-emerald-100 text-emerald-800'}`}>
                    {expirado ? 'Expirado' : item.ativo ? 'No Ar' : 'Pausado'}
                  </span>
                </div>
                <p className="text-[11px] text-gray-500">{item.cidade || 'Balsas'}</p>
                <p className="mt-0.5 text-[10px] text-gray-400">Expira: {item.expiraEm ? new Date(item.expiraEm).toLocaleDateString('pt-BR') : '—'}</p>
              </div>
              <div className="flex shrink-0 flex-col gap-1.5">
                <button type="button" onClick={() => void alternarVisibilidade(item)} title={item.ativo ? 'Pausar banner' : 'Ativar banner'} className="rounded-lg bg-gray-100 p-1.5 text-gray-700 hover:bg-gray-200">
                  {item.ativo ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>
                <button type="button" onClick={() => void renovarMais7Dias(item)} title="Adicionar +7 dias" className="rounded-lg bg-amber-50 p-1.5 text-amber-700 hover:bg-amber-100"><CalendarPlus className="h-3.5 w-3.5" /></button>
                {confirmDeleteId === item.id ? (
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => void removerBanner(item)} className="rounded-lg bg-red-600 px-2 py-1 text-[10px] font-extrabold text-white hover:bg-red-700">Confirmar</button>
                    <button type="button" onClick={() => setConfirmDeleteId(null)} aria-label="Cancelar exclusão" className="rounded-lg bg-gray-100 p-1 text-gray-600"><X className="h-3 w-3" /></button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirmDeleteId(item.id)} title="Excluir banner" className="rounded-lg bg-red-50 p-1.5 text-red-600 hover:bg-red-100"><Trash2 className="h-3.5 w-3.5" /></button>
                )}
              </div>
            </article>
          );
        })}
        {destaques.length === 0 && <p className="rounded-xl bg-white p-4 text-xs text-gray-500">Nenhum banner cadastrado.</p>}
      </section>
    </div>
  );
}
