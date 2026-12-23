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
  isDemo?: boolean;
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

      const step = 164; // w-[152px] + gap-3 (12px)
      const isAtEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 8;
      track.scrollTo({
        left: isAtEnd ? 0 : track.scrollLeft + step,
        behavior: 'smooth',
      });
    }, 2600);

    return () => window.clearInterval(timer);
  }, [itens.length]);

  return (
    <section className="space-y-2.5 py-2" aria-label="Entrega grátis">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[17px] font-black tracking-tight text-[var(--saboro-text)]">
          Entrega grátis
        </h2>
        <button
          type="button"
          onClick={onVerMais}
          className="text-[12px] font-extrabold text-[var(--saboro-red)] transition hover:opacity-80 focus-visible:outline-2 focus-visible:outline-[#FFB52E]"
        >
          Ver mais
        </button>
      </div>

      {itens.length === 0 ? (
        <p className="rounded-2xl border border-[var(--saboro-border)] bg-[var(--saboro-surface)] px-4 py-5 text-center text-xs font-semibold text-[var(--saboro-muted)]">
          {emptyMessage}
        </p>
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
          className="flex gap-3 overflow-x-auto snap-x scroll-smooth pb-1.5 scrollbar-none"
        >
          {itens.map((item) => {
            const showImage = Boolean(item.imagemUrl && !failedImages[item.id]);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelecionarItem?.(item)}
                className="group flex w-[152px] shrink-0 snap-start flex-col rounded-[18px] border border-[var(--saboro-border)] bg-[var(--saboro-surface)] p-2.5 text-left shadow-2xs transition active:scale-[0.98]"
              >
                <div className="relative h-[74px] w-full overflow-hidden rounded-xl bg-[#FBEBD3] dark:bg-[var(--saboro-placeholder)] mb-2">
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
                  {item.isDemo && (
                    <span className="absolute left-1.5 top-1.5 rounded-md border border-[#E5B85C] bg-[#FFF4DC] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#7A4300] shadow-xs">
                      DEMONSTRAÇÃO
                    </span>
                  )}
                </div>

                <h3 className="line-clamp-1 text-[13px] font-extrabold leading-snug text-[var(--saboro-text)]">
                  {item.lojaNome || item.titulo}
                </h3>
                <p className="line-clamp-1 text-[11px] font-semibold text-[var(--saboro-muted)] mt-0.5">
                  {item.titulo} · {item.precoPromo}
                </p>
                <span className="mt-1 inline-block text-[12px] font-extrabold text-[#1E9E55] dark:text-[#4ADE80]">
                  {item.entregaGratis ? 'Grátis' : item.tempo}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
