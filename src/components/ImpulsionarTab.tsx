import React, { useEffect, useMemo, useState } from 'react';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, storage } from '../firebase';
import { BadgeCheck, Camera, Check, Copy, Crown, Image as ImageIcon, QrCode, Rocket, Ticket, X } from 'lucide-react';
import { Coupon, PromoBoostConfig, PromoCarouselCard } from '../types/saboro';
import { MerchantPromoCardBoostSection } from './MerchantPromoCardBoostSection';

type Plan = { id: string; tipo: 'destaque' | 'cupom' | 'selo'; quantidade?: number; titulo: string; subtitulo: string; valor: number; precoTexto: string; badge: string };
type Props = {
  loja: { id: string; nome: string; cidade?: string; email?: string; emDestaque?: boolean; destaqueAte?: string; saldoCupons?: number; bannerUrl?: string };
  storeCoupons?: Coupon[];
  storePromoCards?: PromoCarouselCard[];
  promoBoostConfig?: PromoBoostConfig;
  onSavePromoCard?: (card: PromoCarouselCard) => void;
  onDeletePromoCard?: (cardId: string) => void;
  onIrParaCupons?: () => void;
  onToast?: (message: string) => void;
};
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const BANNERS = [
  { id: 'burger', label: 'Hambúrguer', url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80' },
  { id: 'pizza', label: 'Pizza', url: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=600&q=80' },
  { id: 'petiscos', label: 'Porções & Bar', url: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=600&q=80' },
];
const PLANOS: Plan[] = [
  { id: 'destaque_7d', tipo: 'destaque', titulo: 'Ativar Destaque 7 Dias', subtitulo: 'Topo do app Saborô com foto + selo % OFF', valor: 29.9, precoTexto: 'R$ 29,90', badge: 'Mais rápido' },
  { id: 'cupom_10', tipo: 'cupom', quantidade: 10, titulo: 'Pacote 10 Cupons', subtitulo: 'Crie ofertas relâmpago com barra de escassez', valor: 19.9, precoTexto: 'R$ 19,90', badge: 'Starter' },
  { id: 'cupom_30', tipo: 'cupom', quantidade: 30, titulo: 'Pacote 30 Cupons', subtitulo: 'Ideal para lotar o balcão ou delivery', valor: 44.9, precoTexto: 'R$ 44,90', badge: 'Mais vendido' },
  { id: 'selo_verificado_30d', tipo: 'selo', titulo: 'Selo Loja Verificada (30 Dias)', subtitulo: 'Estrela vermelha no logo + selo Super Experiência na lista', valor: 24.9, precoTexto: 'R$ 24,90', badge: 'Autoridade' },
];

export function ImpulsionarTab({
  loja,
  storeCoupons = [],
  storePromoCards = [],
  promoBoostConfig,
  onSavePromoCard,
  onDeletePromoCard,
  onIrParaCupons,
  onToast,
}: Props) {
  const [bannerUrl, setBannerUrl] = useState(loja.bannerUrl || BANNERS[0].url);
  const [bannerCheckoutUrl, setBannerCheckoutUrl] = useState(loja.bannerUrl || BANNERS[0].url);
  const isDemo = Boolean(auth.currentUser?.isAnonymous);
  const [desconto, setDesconto] = useState('50%');
  const [uploading, setUploading] = useState(false);
  const [plano, setPlano] = useState<Plan | null>(null);
  const [pix, setPix] = useState<{ paymentId: string; payload: string; encodedImage?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [paid, setPaid] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const previewName = useMemo(() => loja.nome?.trim() || 'Saborô', [loja.nome]);

  useEffect(() => () => {
    if (bannerUrl.startsWith('blob:')) URL.revokeObjectURL(bannerUrl);
  }, [bannerUrl]);

  useEffect(() => {
    if (!pix?.paymentId || paid) return;
    let active = true;
    const check = async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        const response = await fetch(`/api/asaas-payment/${encodeURIComponent(pix.paymentId)}`, { headers: { Authorization: `Bearer ${token}` } });
        if (!response.ok) return;
        const data = await response.json();
        if (active && (data.status === 'RECEIVED' || data.status === 'CONFIRMED')) setPaid(true);
      } catch { /* polling será repetido */ }
    };
    void check();
    const timer = window.setInterval(() => void check(), 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [pix?.paymentId, paid]);

  const uploadBanner = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type) || file.size > 5 * 1024 * 1024) {
      onToast?.('Escolha uma imagem JPG, PNG, WebP ou GIF de até 5 MB.');
      event.target.value = '';
      return;
    }
    if (!auth.currentUser) { onToast?.('Faça login novamente para enviar a foto.'); return; }
    const localPreview = URL.createObjectURL(file);
    setBannerUrl(localPreview);
    setUploading(true);
    try {
      const path = `destaques/${loja.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const imageRef = ref(storage, path);
      await uploadBytes(imageRef, file, { contentType: file.type });
      const downloadUrl = await getDownloadURL(imageRef);
      setBannerUrl(downloadUrl);
      setBannerCheckoutUrl(downloadUrl);
      onToast?.('Foto enviada. Ela será publicada após a confirmação do pagamento.');
    } catch (e) {
      console.error(e);
      onToast?.('Prévia local aplicada. O envio ao Storage falhou; selecione um banner pronto ou tente enviar novamente antes de comprar.');
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const buy = async (selected: Plan) => {
    setPlano(selected); setPix(null); setPaid(false); setError(''); setLoading(true);
    try {
      if (auth.currentUser?.isAnonymous) {
        setPix({ paymentId: 'DEMO-' + Date.now(), payload: 'MODO DEMONSTRAÇÃO — nenhum pagamento real será cobrado.' });
        return;
      }
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Sua sessão expirou. Entre novamente.');
      const response = await fetch('/api/asaas-pix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ planoId: selected.id, bannerUrl: selected.tipo === 'destaque' ? bannerCheckoutUrl : undefined, descontoDestaque: desconto }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível gerar o PIX.');
      if (!data.paymentId || !data.payload) throw new Error('O Asaas não retornou os dados do PIX.');
      setPix(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao gerar PIX.');
    } finally { setLoading(false); }
  };

  const simulateAsaasPaid = async () => {
    if (!isDemo || !plano) return;
    setLoading(true);
    setError('');
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Sessão demo expirada. Entre novamente no modo demo.');
      const response = await fetch('/api/asaas-simulate-paid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ planoId: plano.id, bannerUrl: plano.tipo === 'destaque' ? bannerCheckoutUrl : undefined, descontoDestaque: desconto }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Simulação indisponível. Ative ASAAS_ENABLE_TEST_SIMULATION no servidor.');
      setPaid(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao simular confirmação.');
    } finally {
      setLoading(false);
    }
  };
  const copyPix = async () => {
    if (!pix?.payload) return;
    try { await navigator.clipboard.writeText(pix.payload); setCopied(true); window.setTimeout(() => setCopied(false), 2200); }
    catch { onToast?.('Não foi possível copiar. Selecione o código PIX manualmente.'); }
  };

  return (
    <div className="space-y-4 pb-8">
      <section className="rounded-2xl bg-gradient-to-r from-[#EA580C] to-[#D92D20] p-4 text-white shadow-sm">
        <div className="flex items-center gap-2"><Rocket className="h-5 w-5" /><h2 className="text-base font-extrabold">Impulsionar Restaurante</h2></div>
        <p className="mt-1 text-xs text-white/90">Destaque seu restaurante por 7 dias ou compre créditos para criar cupons.</p>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-white/15 p-2.5"><span className="block text-[11px] text-white/80">Status Destaque</span><strong className="text-sm">{loja.emDestaque ? '👑 Ativo' : 'Padrão'}</strong></div>
          <div className="rounded-xl bg-white/15 p-2.5"><span className="block text-[11px] text-white/80">Créditos Cupons</span><strong className="text-sm">🎟️ {loja.saldoCupons || 0} disponíveis</strong></div>
        </div>
      </section>

      {onSavePromoCard && onDeletePromoCard && (
        <MerchantPromoCardBoostSection
          storeId={loja.id}
          storeName={previewName}
          storeCoupons={storeCoupons}
          storePromoCards={storePromoCards}
          promoBoostConfig={promoBoostConfig}
          onSaveCard={onSavePromoCard}
          onDeleteCard={onDeletePromoCard}
          onToast={onToast}
        />
      )}

      <section className="space-y-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2"><h3 className="flex items-center gap-1.5 text-sm font-bold text-gray-900"><ImageIcon className="h-4 w-4 text-[#EA580C]" /> Foto do Card em Destaque</h3>
          <label className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-orange-50 px-3 py-1.5 text-xs font-bold text-[#EA580C]"><Camera className="h-3.5 w-3.5" />{uploading ? 'Enviando...' : 'Adicionar Foto'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" disabled={uploading} onChange={uploadBanner} /></label>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative h-[122px] w-[168px] shrink-0 overflow-hidden rounded-2xl bg-[#14110F] text-center shadow-sm">
            <img src={bannerUrl} alt="Prévia do destaque" className="absolute inset-0 h-full w-full object-cover opacity-55" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/60" />
            <div className="absolute right-0 top-0 rounded-bl-xl bg-[#DC2626] px-2.5 py-1.5 leading-none text-white"><span className="block text-sm font-black">{desconto}</span><span className="mt-0.5 block text-[10px] font-bold uppercase">OFF</span></div>
            <div className="relative z-10 flex h-full flex-col items-center justify-center px-2 pt-2"><span>🔥</span><p className="line-clamp-2 text-sm font-extrabold text-amber-400">{previewName}</p><span className="mt-0.5 text-[11px] text-gray-200">{loja.cidade || 'Redenção - PA'}</span></div>
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div><span className="mb-1 block text-[11px] font-bold text-gray-500">Selo % OFF:</span><div className="flex gap-1.5">{['30%', '50%', '60%'].map(p => <button key={p} type="button" onClick={() => setDesconto(p)} className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${desconto === p ? 'bg-[#DC2626] text-white' : 'bg-gray-100 text-gray-700'}`}>{p}</button>)}</div></div>
            <div><span className="mb-1 block text-[11px] font-bold text-gray-500">Ou foto pronta:</span><div className="flex gap-1.5">{BANNERS.map(b => <button key={b.id} type="button" title={b.label} onClick={() => { setBannerUrl(b.url); setBannerCheckoutUrl(b.url); }} className={`h-9 w-9 overflow-hidden rounded-lg border-2 ${bannerUrl === b.url ? 'border-[#EA580C]' : 'border-transparent opacity-70'}`}><img src={b.url} alt={b.label} className="h-full w-full object-cover" /></button>)}</div></div>
          </div>
        </div>
      </section>

      <section className="space-y-3">{PLANOS.map(p => { const Icon = p.tipo === 'destaque' ? Crown : p.tipo === 'selo' ? BadgeCheck : Ticket; return <article key={p.id} className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="flex items-start justify-between gap-2"><div className="flex items-start gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#EA580C]"><Icon className="h-5 w-5" /></div><div><span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-800">{p.badge}</span><h3 className="mt-1 text-sm font-bold text-gray-900">{p.titulo}</h3><p className="text-xs text-gray-500">{p.subtitulo}</p></div></div><strong className="shrink-0 text-base text-gray-900">{p.precoTexto}</strong></div>
        <button type="button" disabled={loading || uploading || (p.tipo === 'destaque' && bannerUrl.startsWith('blob:'))} onClick={() => void buy(p)} className="w-full rounded-xl bg-[#EA580C] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#C2410C] disabled:opacity-60">{p.tipo === 'destaque' && bannerUrl.startsWith('blob:') ? 'Envie a foto para publicar' : 'Comprar via PIX Asaas'}</button>
      </article>; })}</section>

      {plano && <div onClick={() => { setPlano(null); setPix(null); }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4 popup-backdrop-opening">
        <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[380px] max-h-[82dvh] overflow-y-auto no-scrollbar space-y-4 rounded-3xl bg-white p-5 shadow-2xl animate-in zoom-in-95 duration-200">
          <div className="flex items-center justify-between"><div><span className="text-[11px] font-extrabold uppercase text-[#EA580C]">Checkout PIX • Asaas</span><h3 className="text-base font-extrabold text-gray-900">{plano.titulo}</h3></div><button type="button" onClick={() => { setPlano(null); setPix(null); }} className="rounded-full bg-gray-100 p-2 text-gray-500" aria-label="Fechar"><X className="h-4 w-4" /></button></div>
          {loading ? <div className="space-y-2 py-10 text-center"><QrCode className="mx-auto h-10 w-10 animate-pulse text-[#EA580C]" /><p className="text-sm font-semibold text-gray-600">Gerando QR Code no Asaas...</p></div>
          : paid ? <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#15803D] text-white"><Check className="h-6 w-6" /></div><h4 className="text-base font-extrabold text-gray-900">Pagamento confirmado!</h4><p className="text-xs text-gray-600">{plano.tipo === 'destaque' ? 'Seu destaque foi ativado por 7 dias.' : plano.tipo === 'selo' ? 'O Selo Loja Verificada foi ativado por 30 dias.' : `+${plano.quantidade} créditos adicionados à loja.`}</p><button type="button" onClick={() => { const coupons = plano.tipo === 'cupom'; setPlano(null); if (coupons) onIrParaCupons?.(); }} className="w-full rounded-xl bg-[#15803D] py-3 text-sm font-bold text-white">Concluir</button></div>
          : error ? <div className="space-y-3 rounded-2xl bg-red-50 p-4 text-sm text-red-700"><p>{error}</p><button type="button" onClick={() => void buy(plano)} className="rounded-xl bg-[#EA580C] px-4 py-2 font-bold text-white">Tentar novamente</button></div>
          : pix ? <div className="space-y-3 rounded-2xl border border-gray-100 bg-[#FAF8F5] p-4 text-center"><p className="text-2xl font-extrabold text-gray-900">{plano.precoTexto}</p>{pix.encodedImage ? <img src={`data:image/png;base64,${pix.encodedImage}`} alt="QR Code PIX" className="mx-auto h-40 w-40 rounded-xl border border-gray-200 bg-white p-2" /> : <QrCode className="mx-auto h-36 w-36 text-gray-700" />}<div className="text-left"><label className="text-[11px] font-bold text-gray-500">PIX Copia e Cola:</label><div className="mt-1 flex items-center gap-2 rounded-xl border border-gray-200 bg-white p-2"><input readOnly value={pix.payload} className="min-w-0 flex-1 truncate bg-transparent font-mono text-base sm:text-[11px] text-gray-700 outline-none" /><button type="button" onClick={() => void copyPix()} className="flex shrink-0 items-center gap-1 rounded-lg bg-orange-50 px-2.5 py-1.5 text-xs font-bold text-[#EA580C]"><Copy className="h-3.5 w-3.5" />{copied ? 'Copiado!' : 'Copiar'}</button></div></div><p className="text-[11px] text-gray-500">{isDemo ? 'Ambiente de demonstração: não há cobrança real.' : 'Aguardando confirmação automática do Asaas. Esta tela atualiza sozinha.'}</p>{isDemo && <button type="button" disabled={loading} onClick={() => void simulateAsaasPaid()} className="w-full rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs font-extrabold text-emerald-800 disabled:opacity-60">Simular Webhook Asaas Pago (Test ✔️)</button>}</div>
          : <p className="py-6 text-center text-sm text-gray-500">Preparando pagamento...</p>}
        </div>
      </div>}
    </div>
  );
}
