import React, { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';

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
};

type Props = {
  cidadeFiltro?: string;
  onSelecionarLoja?: (lojaId: string) => void;
  dadosLoja?: Record<string, { nota: string; tempo: string; taxa: string }>;
};

const BANNERS_FALLBACK: BannerDestaque[] = [
  {
    id: 'default-1',
    lojaId: 'brasa',
    lojaNome: 'Brasa & Pão',
    cidade: 'Balsas',
    descontoTexto: '60%',
    icone: '🔥',
    bannerUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'default-2',
    lojaId: 'top-sabor',
    lojaNome: 'Pizzaria Top Sabor',
    cidade: 'Balsas',
    descontoTexto: '30%',
    icone: '🍕',
    bannerUrl: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'default-3',
    lojaId: 'saboro-express',
    lojaNome: 'Saborô Express',
    cidade: 'Balsas',
    descontoTexto: '50%',
    icone: '🔥',
    bannerUrl: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=80',
  },
];

function normalizarCidade(valor?: string) {
  return (valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(' - ')[0].trim().toLowerCase();
}

export function BannerCarrossel3({ cidadeFiltro, onSelecionarLoja, dadosLoja = {} }: Props) {
  const [banners, setBanners] = useState<BannerDestaque[]>(BANNERS_FALLBACK);
  const [indiceAtivo, setIndiceAtivo] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(collection(db, 'destaques_ativos'), where('ativo', '==', true)),
      (snapshot) => {
        const agora = Date.now();
        let lista = snapshot.docs
          .map((item) => ({ id: item.id, ...item.data() } as BannerDestaque))
          .filter((item) => {
            const expiracao = Date.parse(item.expiraEm || '');
            return Boolean(item.lojaId && item.bannerUrl && Number.isFinite(expiracao) && expiracao > agora);
          })
          .sort((a, b) => Date.parse(a.expiraEm || '') - Date.parse(b.expiraEm || ''));

        if (cidadeFiltro) {
          const daCidade = lista.filter((item) => normalizarCidade(item.cidade) === normalizarCidade(cidadeFiltro));
          if (daCidade.length > 0) lista = daCidade;
        }

        const ids = new Set(lista.map((item) => item.id));
        const fallback = BANNERS_FALLBACK.filter((item) => !ids.has(item.id));
        setBanners([...lista, ...fallback].slice(0, 3));
        setIndiceAtivo(0);
        if (scrollRef.current) scrollRef.current.scrollTo({ left: 0, behavior: 'auto' });
      },
      (error) => {
        console.error('Erro ao carregar banners em destaque:', error);
        setBanners(BANNERS_FALLBACK);
      }
    );
    return () => unsubscribe();
  }, [cidadeFiltro]);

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

  return (
    <section className="space-y-2.5" aria-label="Restaurantes em destaque">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[17px] font-extrabold tracking-tight text-[var(--saboro-text)]">Restaurantes em destaque</h2>
      </div>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="w-full h-[128px] rounded-2xl overflow-hidden shadow-md bg-[#14110F] scrollbar-none flex snap-x snap-mandatory overflow-x-auto"
      >
        {banners.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelecionarLoja?.(item.lojaId)}
            aria-label={`Abrir ${item.lojaNome}`}
            className="group relative w-full h-[128px] shrink-0 snap-center overflow-hidden bg-[#14110F] text-center transition active:scale-[0.99]"
          >
            <img src={item.bannerUrl} alt={item.lojaNome} loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-55 transition duration-500 group-hover:scale-105" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/60" />
            <div className="absolute right-0 top-0 rounded-bl-2xl bg-[var(--saboro-green)] px-3 py-1.5 leading-none text-white shadow-sm">
              <span className="block text-sm font-black">{item.descontoTexto || '50%'}</span>
              <span className="mt-0.5 block text-[9px] font-bold uppercase">OFF</span>
            </div>
            <div className="relative z-10 flex h-full flex-col items-center justify-center px-4 pt-1">
              <span className="mb-0.5 text-lg leading-none drop-shadow">{item.icone || '🔥'}</span>
              <h3 className="line-clamp-1 text-base font-extrabold leading-tight text-white drop-shadow">{item.lojaNome}</h3>
              <span className="mt-1 text-[11px] font-bold text-white/90 drop-shadow">{dadosLoja[item.lojaId] ? `★ ${dadosLoja[item.lojaId].nota} · ${dadosLoja[item.lojaId].tempo} · ${dadosLoja[item.lojaId].taxa}` : (item.cidade || 'Balsas')}</span>
            </div>
          </button>
        ))}
      </div>

      <div className="flex items-center justify-center gap-1.5 pt-0.5">
        {banners.map((item, index) => (
          <button
            key={item.id}
            type="button"
            aria-label={`Ir para banner ${index + 1}`}
            aria-current={indiceAtivo === index ? 'true' : undefined}
            onClick={() => irParaSlide(index)}
            className={`h-1.5 rounded-full transition-all duration-300 ${indiceAtivo === index ? 'w-6 bg-[var(--saboro-red)]' : 'w-1.5 bg-[var(--saboro-border)]'}`}
          />
        ))}
      </div>
    </section>
  );
}
