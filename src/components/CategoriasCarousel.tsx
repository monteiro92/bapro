import React from 'react';
import type { CategoryKey } from '../types/saboro';

type Categoria = {
  id: string;
  categoria: CategoryKey;
  label: string;
};

const CATEGORIAS_CHIPS: Categoria[] = [
  { id: 'todos', categoria: 'Todos', label: 'Todos' },
  { id: 'lanches', categoria: 'Lanches', label: '🍔 Lanches' },
  { id: 'pizzas', categoria: 'Pizzas', label: '🍕 Pizzas' },
  { id: 'restaurantes', categoria: 'Restaurantes', label: '🍽️ Restaurantes' },
  { id: 'bebidas', categoria: 'Bebidas', label: '🥤 Bebidas' },
];

type CategoriasCarouselProps = {
  categoriaAtiva?: CategoryKey;
  onSelecionarCategoria: (categoria: CategoryKey) => void;
};

export function CategoriasCarousel({
  categoriaAtiva = 'Todos',
  onSelecionarCategoria,
}: CategoriasCarouselProps) {
  return (
    <section className="space-y-2.5" aria-label="Categorias de restaurantes">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[17px] font-black tracking-tight text-[var(--saboro-text)]">
          Categorias
        </h2>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {CATEGORIAS_CHIPS.map((cat) => {
          const selecionada = categoriaAtiva === cat.categoria;

          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelecionarCategoria(cat.categoria)}
              aria-pressed={selecionada}
              className={`shrink-0 min-h-[40px] rounded-full border-[1.5px] px-3.5 py-2 text-[13px] font-extrabold whitespace-nowrap transition active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB52E] ${
                selecionada
                  ? 'bg-[#D92027] border-[#D92027] text-white shadow-xs'
                  : 'bg-[var(--saboro-surface)] border-[var(--saboro-border)] text-[var(--saboro-text)] hover:border-[#D92027]/45'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
