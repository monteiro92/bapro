import React, { useMemo, useState } from 'react';
import { Heart, Star, Zap, Ticket } from 'lucide-react';
import { CategoryKey } from '../types/saboro';
import { StoreAvatarBadge } from './StoreAvatarBadge';

export type LojaListaItem = {
  id: string;
  nome: string;
  nota: number;
  tempo: string;
  aberta: boolean;
  entregaGratis: boolean;
  taxaEntrega: string;
  cupomTexto?: string;
  icone: string;
  corFundo: string;
  categoria?: Exclude<CategoryKey, 'Todos'>;
  logoUrl?: string;
  seloVerificado?: boolean;
  seloAte?: string;
  seloQualidade?: string;
  seloQualidadeSaboro?: boolean;
  totalAvaliacoes?: number;
  emDestaque?: boolean;
  isDemo?: boolean;
};

type ListaLojasSaboroProps = {
  lojas: LojaListaItem[];
  onAbrirLoja?: (loja: LojaListaItem) => void;
};

export function ListaLojasSaboro({ lojas, onAbrirLoja }: ListaLojasSaboroProps) {
  const [favoritos, setFavoritos] = useState<Record<string, boolean>>({});

  const temSeloAtivo = (loja: LojaListaItem) => {
    if (!loja.seloVerificado) return false;
    if (!loja.seloAte) return true;
    const validade = new Date(loja.seloAte).getTime();
    return Number.isFinite(validade) && validade > Date.now();
  };

  const lojasOrdenadas = useMemo(
    () => [...lojas].sort((a, b) => {
      const scoreA = (temSeloAtivo(a) ? 2 : 0) + (a.emDestaque ? 1 : 0);
      const scoreB = (temSeloAtivo(b) ? 2 : 0) + (b.emDestaque ? 1 : 0);
      return scoreB - scoreA;
    }),
    [lojas]
  );

  const alternarFavorito = (event: React.MouseEvent<HTMLButtonElement>, id: string) => {
    event.stopPropagation();
    setFavoritos((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="py-1 space-y-2.5" aria-label="Lista de lojas">
      <div className="flex items-baseline justify-between">
        <h2 className="font-black text-[var(--saboro-text)] text-[17px] tracking-tight">Lojas</h2>
        <span className="text-[12px] font-extrabold text-[var(--saboro-red)] tabular-nums">
          {lojasOrdenadas.length} {lojasOrdenadas.length === 1 ? 'disponível' : 'disponíveis'}
        </span>
      </div>

      {lojasOrdenadas.length === 0 ? (
        <div className="rounded-2xl border border-[var(--saboro-border)] bg-[var(--saboro-surface)] p-6 text-center">
          <p className="text-sm font-bold text-[var(--saboro-text)]">Nenhuma loja encontrada</p>
          <p className="mt-1 text-xs text-[var(--saboro-muted)]">Tente mudar a categoria ou limpar a busca.</p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--saboro-border)]">
          {lojasOrdenadas.map((loja) => {
            const favoritada = Boolean(favoritos[loja.id]);
            const verificado = temSeloAtivo(loja);

            return (
              <div
                key={loja.id}
                className={'py-3.5 flex items-start gap-3.5 transition ' + (!loja.aberta ? 'opacity-70' : '')}
              >
                <button
                  type="button"
                  onClick={() => onAbrirLoja?.(loja)}
                  className="flex min-w-0 flex-1 items-start gap-3.5 text-left rounded-2xl active:bg-black/5 dark:active:bg-white/5"
                >
                  <div className="relative w-14 h-14 shrink-0">
                    <StoreAvatarBadge
                      store={{
                        id: loja.id,
                        name: loja.nome,
                        category: loja.categoria,
                        icon: loja.icone,
                        logoUrl: loja.logoUrl,
                      }}
                      size="lg"
                      shape="circle"
                    />
                    {verificado && (
                      <span
                        title="Loja Verificada Saborô"
                        aria-label="Loja verificada"
                        className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#DC2626] border-2 border-[var(--saboro-surface)] flex items-center justify-center shadow-sm"
                      >
                        <Star className="w-3.5 h-3.5 fill-white text-white" />
                      </span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="font-bold text-[var(--saboro-text)] text-[15px] leading-snug line-clamp-1">{loja.nome}</h3>
                      {loja.isDemo && (
                        <span className="shrink-0 border border-[#E5B85C] bg-[#FFF4DC] text-[#7A4300] text-[9px] font-black uppercase tracking-wide px-1.5 py-0.5 rounded-full">
                          DEMONSTRAÇÃO
                        </span>
                      )}
                      {(verificado || loja.emDestaque) && (
                        <span className="shrink-0 border border-[var(--saboro-border)] bg-[var(--saboro-surface-alt)] text-[var(--saboro-muted)] text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                          Destaque
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="inline-flex items-center gap-0.5 font-extrabold text-[var(--saboro-text)] tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-[var(--saboro-text)] text-[var(--saboro-text)]" />
                        {loja.nota.toFixed(1)}
                        {(loja.totalAvaliacoes || 0) > 0 && (
                          <span className="font-semibold text-[var(--saboro-muted)]">
                            ({loja.totalAvaliacoes})
                          </span>
                        )}
                      </span>
                      {(verificado || loja.seloQualidade || loja.seloQualidadeSaboro) && (
                        <span className="text-[#D97706] dark:text-[#FBBF24] font-bold truncate">
                          {loja.seloQualidadeSaboro
                            ? 'Selo Qualidade Saborô'
                            : loja.seloQualidade || 'Super Experiência'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-[var(--saboro-muted)] font-medium">
                      <span className="inline-flex items-center gap-0.5">
                        <Zap className="w-3 h-3 fill-[var(--saboro-muted)] text-[var(--saboro-muted)]" />
                        {loja.tempo}
                      </span>
                      <span>•</span>
                      {loja.entregaGratis ? (
                        <strong className="text-[var(--saboro-red)] font-bold">Grátis</strong>
                      ) : (
                        <span>{loja.taxaEntrega}</span>
                      )}
                    </div>

                    {loja.cupomTexto && (
                      <div className="pt-0.5">
                        <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full ${loja.cupomTexto.includes('OFF') ? 'bg-emerald-50 dark:bg-emerald-950/50 text-[var(--saboro-green)]' : 'bg-red-50 dark:bg-red-950/50 text-[var(--saboro-red)]'}`}>
                          <Ticket className="w-3 h-3" />
                          {loja.cupomTexto}
                        </span>
                      </div>
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  aria-label={favoritada ? 'Remover loja dos favoritos' : 'Favoritar loja'}
                  aria-pressed={favoritada}
                  onClick={(event) => alternarFavorito(event, loja.id)}
                  className="p-1.5 text-[var(--saboro-muted)] hover:text-[#DC2626] transition shrink-0"
                >
                  <Heart className={'w-5 h-5 ' + (favoritada ? 'fill-[#DC2626] text-[#DC2626]' : '')} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
