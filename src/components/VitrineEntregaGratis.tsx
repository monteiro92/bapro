import React from 'react';

export type OfertaEntregaGratis = {
  id: string;
  lojaId: string;
  lojaNome?: string;
  titulo: string;
  precoPromo: string;
  precoOriginal?: string | null;
  tempo: string;
  entregaGratis: boolean;
  destaque?: boolean;
  imagemUrl?: string;
};

type VitrineEntregaGratisProps = {
  itens?: OfertaEntregaGratis[];
  onSelecionarItem?: (item: OfertaEntregaGratis) => void;
  onVerMais?: () => void;
  emptyMessage?: string;
};

export function VitrineEntregaGratis({
  itens = [],
  onSelecionarItem,
  onVerMais,
  emptyMessage = 'Nenhum item com entrega grátis disponível agora.',
}: VitrineEntregaGratisProps) {
  const [failedImages, setFailedImages] = React.useState<Record<string, boolean>>({});
  const trackRef = React.useRef<HTMLDivElement>(null);
  const pausedRef = React.useRef(false);

  React.useEffect(() => {
    if (itens.length <= 1) return;
    const timer = window.setInterval(() => {
      if (pausedRef.current) return;
      const track = trackRef.current;
      if (!track || track.scrollWidth <= track.clientWidth + 4) return;

      const step = 280; // w-[268px] + gap-3 (12px)
      const isAtEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 8;
      track.scrollTo({
        left: isAtEnd ? 0 : track.scrollLeft + step,
        behavior: 'smooth',
      });
    }, 2000);

    return () => window.clearInterval(timer);
  }, [itens.length]);

  return (
    <section className="space-y-3 py-3" aria-label="Itens com entrega grátis">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[17px] font-extrabold tracking-tight text-[var(--saboro-text)]">
          Tudo com entrega grátis
        </h2>
        <button
          type="button"
          onClick={onVerMais}
          className="text-xs font-bold text-[var(--saboro-red)] transition hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--saboro-red)]"
        >
          Ver mais
        </button>
      </div>

      {itens.length === 0 ? (
        <p className="rounded-2xl border border-[var(--saboro-border)] bg-[var(--saboro-surface)] px-4 py-5 text-center text-xs font-semibold text-[var(--saboro-muted)]">{emptyMessage}</p>
      ) : (
        <div
          ref={trackRef}
          onMouseEnter={() => {
            pausedRef.current = true;
          }}
          onMouseLeave={() => {
            pausedRef.current = false;
          }}
          onTouchStart={() => {
            pausedRef.current = true;
          }}
          onTouchEnd={() => {
            pausedRef.current = false;
          }}
          className="flex gap-3 overflow-x-auto snap-x scroll-smooth px-1 pb-2 scrollbar-none"
        >
          {itens.map((item) => {
            const showImage = Boolean(item.imagemUrl && !failedImages[item.id]);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelecionarItem?.(item)}
                className="group flex w-[268px] shrink-0 snap-start items-center gap-3 rounded-2xl border border-[var(--saboro-border)] bg-[var(--saboro-surface)] p-2.5 text-left shadow-2xs transition active:scale-[0.98]"
              >
                <div className="relative h-[74px] w-[74px] shrink-0 overflow-hidden rounded-xl bg-[var(--saboro-placeholder)]">
                  {showImage ? (
                    <img
                      src={item.imagemUrl}
                      alt={item.titulo}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="flex h-full w-full items-center justify-center text-2xl font-black text-[var(--saboro-red)]/80"
                    >
                      {item.titulo.trim().charAt(0).toUpperCase() || '🍽️'}
                    </span>
                  )}
                  {item.destaque && (
                    <span className="absolute right-1 top-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[9px] font-extrabold text-white backdrop-blur-sm">
                      Top
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <h3 className="line-clamp-1 text-[13px] font-bold leading-snug text-[var(--saboro-text)]">
                    {item.titulo}
                  </h3>
                  {item.lojaNome && (
                    <p className="truncate text-[11px] font-semibold text-[var(--saboro-muted)]">
                      {item.lojaNome}
                    </p>
                  )}
                  <div className="flex flex-wrap items-baseline gap-1.5 pt-0.5">
                    <span className="text-[13px] font-extrabold tabular-nums text-[var(--saboro-text)]">
                      {item.precoPromo}
                    </span>
                    {item.precoOriginal && (
                      <span className="text-[11px] tabular-nums text-[var(--saboro-muted)] line-through">
                        {item.precoOriginal}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 text-[11px] font-medium text-[var(--saboro-muted)]">
                    <span>{item.tempo}</span>
                    <span>•</span>
                    <span className="font-bold text-[var(--saboro-green)]">
                      {item.entregaGratis ? 'Grátis' : 'Entrega'}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
