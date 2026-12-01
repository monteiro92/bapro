import React from 'react';
import type { CategoryKey } from '../types/saboro';

type Categoria = {
  id: string;
  categoria: CategoryKey;
  nome: string;
  iconeUrl: string;
  bgCard: string;
};

const CATEGORIAS_ATUAIS: Categoria[] = [
  {
    id: 'todos',
    categoria: 'Todos',
    nome: 'Todos',
    iconeUrl: 'https://cdn-icons-png.flaticon.com/512/869/869636.png',
    bgCard: 'bg-[var(--saboro-placeholder)]',
  },

  {
    id: 'lanches',
    categoria: 'Lanches',
    nome: 'Lanches',
    iconeUrl: 'https://cdn-icons-png.flaticon.com/512/3075/3075977.png',
    bgCard: 'bg-[var(--saboro-placeholder)]',
  },
  {
    id: 'pizzas',
    categoria: 'Pizzas',
    nome: 'Pizzas',
    iconeUrl: 'https://cdn-icons-png.flaticon.com/512/3595/3595458.png',
    bgCard: 'bg-[var(--saboro-placeholder)]',
  },
  {
    id: 'restaurantes',
    categoria: 'Restaurantes',
    nome: 'Restaurantes',
    iconeUrl: 'https://cdn-icons-png.flaticon.com/512/3480/3480618.png',
    bgCard: 'bg-[var(--saboro-placeholder)]',
  },
  {
    id: 'bebidas',
    categoria: 'Bebidas',
    nome: 'Bebidas',
    iconeUrl: 'https://cdn-icons-png.flaticon.com/512/2405/2405479.png',
    bgCard: 'bg-[var(--saboro-placeholder)]',
  },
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
    <section className="mt-1" aria-label="Categorias de restaurantes">
      <div className="flex items-center justify-between gap-2 overflow-x-auto px-2 pt-2 pb-1.5 scrollbar-none">
        {CATEGORIAS_ATUAIS.map((cat) => {
          const selecionada = categoriaAtiva === cat.categoria;

          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelecionarCategoria(cat.categoria)}
              aria-pressed={selecionada}
              className="flex flex-col items-center shrink-0 group min-w-[58px] active:scale-95 transition"
            >
              <div
                className={`w-[50px] h-[50px] rounded-full flex items-center justify-center p-2.5 transition ${cat.bgCard} ${
                  selecionada
                    ? 'ring-1 ring-[var(--saboro-red)] ring-offset-1 ring-offset-[var(--saboro-bg)]'
                    : 'hover:brightness-95'
                }`}
              >
                <img
                  src={cat.iconeUrl}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  className="w-6 h-6 object-contain drop-shadow-2xs group-hover:scale-105 transition duration-200"
                />
              </div>

              <span
                className={`mt-1.5 text-[11px] leading-tight text-center ${
                  selecionada
                    ? 'font-extrabold text-[var(--saboro-red)]'
                    : 'font-semibold text-[var(--saboro-text)]'
                }`}
              >
                {cat.nome}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
