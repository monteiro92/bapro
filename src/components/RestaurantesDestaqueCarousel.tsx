import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { isStoreBoostActive } from '../data/saboroData';
import { Restaurant } from '../types/saboro';
import { isAnyDemoStore, isExampleDemoStoreId } from '../utils/demoMode';

type BannerDestaque = {
  id: string;
  lojaId: string;
  lojaNome: string;
  cidade: string;
  bannerUrl: string;
  descontoTexto: string;
  icone: string;
  ativo?: boolean;
  expiraEm?: string;
  patrocinado?: boolean;
};

type Props = {
  stores: Restaurant[];
  cidadeFiltro?: string;
  onSelecionarLoja?: (lojaId: string) => void;
  dadosLoja?: Record<string, { nota: string; tempo: string; taxa: string }>;
};

const DEFAULT_STORE_BANNER_IMAGES: Record<string, string> = {
  brasa: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80',
  'top-sabor': 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=800&q=80',
  'saboro-express': 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=80',
  'acai-vale': 'https://images.unsplash.com/photo-1590301157890-4810ed352733?auto=format&fit=crop&w=800&q=80',
};

function normalizarCidade(valor?: string) {
  return (valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(' - ')[0].trim().toLowerCase();
}

export function BannerCarrossel3({ stores, cidadeFiltro, onSelecionarLoja, dadosLoja = {} }: Props) {
  const [remoteBanners, setRemoteBanners] = useState<BannerDestaque[]>([]);
  const [indiceAtivo, setIndiceAtivo] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(collection(db, 'destaques_ativos'), where('ativo', '==', true)),
      (snapshot) => {
        const agora = Date.now();
        const lista = snapshot.docs
          .map((item) => ({ id: item.id, ...item.data() } as BannerDestaque))
          .filter((item) => {
            const expiracao = Date.parse(item.expiraEm || '');
            return Boolean(item.lojaId && item.bannerUrl && Number.isFinite(expiracao) && expiracao > agora);
          });
        setRemoteBanners(lista);
      },
      (error) => {
        console.error('Erro ao carregar banners em destaque:', error);
      }
    );
    return () => unsubscribe();
  }, []);

  const banners = useMemo(() => {
    const paidBoostBanners: BannerDestaque[] = stores
      .filter((store) => store.isOpen && isStoreBoostActive(store, 'banner_topo'))
      .map((store) => {
        const boost = store.boosts?.banner_topo;
        const firstImg = store.menu.find((m) => m.imageUrl)?.imageUrl;
        return {
          id: `boost-${store.id}`,
          lojaId: store.id,
          lojaNome: store.name,
          cidade: store.city,
          bannerUrl:
            boost?.bannerUrl ||
            DEFAULT_STORE_BANNER_IMAGES[store.id] ||
            firstImg ||
            DEFAULT_STORE_BANNER_IMAGES['saboro-express'],
          descontoTexto: boost?.discountBadge || store.promoBadge || 'Patrocinado',
          icone: store.icon || '🏆',
          patrocinado: true,
        };
      });

    const seenStoreIds = new Set(paidBoostBanners.map((b) => b.lojaId));
    const visibleStoreIds = new Set(stores.map((s) => s.id));
    const merged = [
      ...paidBoostBanners,
      ...remoteBanners.filter((rb) => {
        if (seenStoreIds.has(rb.lojaId)) return false;
        if (isExampleDemoStoreId(rb.lojaId) && !visibleStoreIds.has(rb.lojaId)) return false;
        const expiracao = Date.parse(rb.expiraEm || '');
        if (!Number.isFinite(expiracao) || expiracao <= nowMs) return false;
        return true;
      }),
    ];

    if (cidadeFiltro) {
      const daCidade = merged.filter(
        (item) => normalizarCidade(item.cidade) === normalizarCidade(cidadeFiltro)
      );
      if (daCidade.length > 0) return daCidade;
    }

    return merged;
  }, [stores, remoteBanners, cidadeFiltro, nowMs]);

  useEffect(() => {
    setIndiceAtivo(0);
    if (scrollRef.current) scrollRef.current.scrollTo({ left: 0, behavior: 'auto' });
  }, [banners.length]);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndiceAtivo((atual) => {
        const proximo = (atual + 1) % banners.length;
        const trilho = scrollRef.current;
        if (trilho) {
          trilho.scrollTo({
            left: proximo * trilho.clientWidth,
            behavior: 'smooth',
          });
        }
        return proximo;
      });
    }, 4000);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  const handleScroll = () => {
    const trilho = scrollRef.current;
    if (!trilho || trilho.clientWidth === 0) return;
    const index = Math.max(0, Math.min(banners.length - 1, Math.round(trilho.scrollLeft / trilho.clientWidth)));
    setIndiceAtivo(index);
  };

  const irParaSlide = (index: number) => {
    setIndiceAtivo(index);
    const trilho = scrollRef.current;
    if (!trilho) return;
    trilho.scrollTo({
      left: index * trilho.clientWidth,
      behavior: 'smooth',
    });
  };

  if (banners.length === 0) {
    return null;
  }

  return (
    <section className="space-y-2.5" aria-label="Em destaque">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[17px] font-black tracking-tight text-[var(--saboro-text)]">
          Em destaque
        </h2>
        <span className="text-[12px] font-extrabold text-[var(--saboro-red)]">
          Patrocinado
        </span>
      </div>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="w-full h-[150px] rounded-[22px] overflow-hidden shadow-md bg-[#14110F] scrollbar-none flex snap-x snap-mandatory overflow-x-auto"
      >
        {banners.map((item) => {
          const badgeRaw = (item.descontoTexto || '').trim();
          const hasPercent = badgeRaw.includes('%');
          const hasOff = badgeRaw.toUpperCase().includes('OFF');
          const badgeDisplay = hasPercent && !hasOff ? `${badgeRaw} OFF` : badgeRaw || 'Cupom da loja';
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelecionarLoja?.(item.lojaId)}
              aria-label={`Abrir ${item.lojaNome}`}
              className="group relative w-full h-[150px] shrink-0 snap-center overflow-hidden bg-gradient-to-br from-[#6b2a1a] to-[#3a1510] text-left transition active:scale-[0.99]"
            >
              <img
                src={item.bannerUrl}
                alt={item.lojaNome}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover opacity-70 transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />

              <div className="absolute left-3.5 top-3.5 flex items-center gap-1.5">
                <span className="rounded-[10px] bg-[#1E9E55] px-2.5 py-1 text-[12px] font-black text-white shadow-sm">
                  {badgeDisplay}
                </span>
                {isAnyDemoStore(stores.find((s) => s.id === item.lojaId) || { id: item.lojaId }) && (
                  <span className="rounded-[10px] border border-[#E5B85C] bg-[#FFF4DC] px-2 py-1 text-[10px] font-black uppercase tracking-wider text-[#7A4300] shadow-sm">
                    DEMONSTRAÇÃO
                  </span>
                )}
              </div>

              <div className="absolute inset-x-0 bottom-0 z-10 px-4 pb-3.5 pt-8">
                <h3 className="line-clamp-1 text-[19px] font-black leading-tight text-white drop-shadow">
                  {item.lojaNome}
                </h3>
                <span className="mt-0.5 block text-[12px] font-bold text-white/90 drop-shadow">
                  {dadosLoja[item.lojaId]
                    ? `★ ${dadosLoja[item.lojaId].nota} · ${dadosLoja[item.lojaId].tempo} · ${dadosLoja[item.lojaId].taxa}`
                    : item.cidade || 'Redenção - PA'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {banners.length > 1 && (
        <div className="flex items-center justify-center gap-1.5 pt-0.5">
          {banners.map((item, index) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Ir para banner ${index + 1}`}
              aria-current={indiceAtivo === index ? 'true' : undefined}
              onClick={() => irParaSlide(index)}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                indiceAtivo === index ? 'w-6 bg-[var(--saboro-red)]' : 'w-1.5 bg-[var(--saboro-border)]'
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
}
