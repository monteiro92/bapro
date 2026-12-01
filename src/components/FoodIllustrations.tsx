import React from 'react';
import { CategoryKey, RestaurantId } from '../types/saboro';

export const SaboroLogo: React.FC<{ onClick?: () => void }> = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="relative flex flex-col items-start text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D92027] rounded-lg shrink-0"
  >
    <span className="text-[28px] font-extrabold tracking-tight leading-none text-[#D92027]">
      Saborô<span className="text-[#FFB52E]">.</span>
    </span>
    <svg className="w-24 h-2.5 -mt-0.5 ml-1" viewBox="0 0 110 12" fill="none" aria-hidden="true">
      <path d="M4 4.5C34 10.5 74 10.5 106 4.5" stroke="#FFB52E" strokeWidth="4.2" strokeLinecap="round" />
    </svg>
  </button>
);

export const BurgerVector: React.FC<{ className?: string }> = ({ className = 'w-24 h-16' }) => (
  <svg viewBox="0 0 120 84" fill="none" className={className} aria-hidden="true">
    {/* Top Sesame Bun */}
    <path d="M18 40C18 19 36 10 60 10C84 10 102 19 102 40H18Z" fill="#D97706" />
    <path d="M22 38C24 21 39 14 60 14C81 14 96 21 98 38H22Z" fill="#F59E0B" />
    <ellipse cx="42" cy="24" rx="3" ry="1.6" transform="rotate(-18 42 24)" fill="#FEF3C7" />
    <ellipse cx="58" cy="20" rx="3" ry="1.6" transform="rotate(8 58 20)" fill="#FEF3C7" />
    <ellipse cx="75" cy="25" rx="3" ry="1.6" transform="rotate(20 75 25)" fill="#FEF3C7" />
    <ellipse cx="50" cy="30" rx="2.6" ry="1.4" transform="rotate(-8 50 30)" fill="#FEF3C7" />
    <ellipse cx="69" cy="31" rx="2.6" ry="1.4" transform="rotate(14 69 31)" fill="#FEF3C7" />
    {/* Lettuce */}
    <path d="M14 43C19 37 28 38 34 42C41 37 50 38 56 42C63 37 72 38 78 42C85 37 96 38 106 43C102 48 94 49 87 46C79 50 70 49 63 46C55 50 45 49 38 46C30 50 20 49 14 43Z" fill="#22C55E" />
    {/* Melted Cheese */}
    <path d="M18 46H102L96 55L82 49L69 57L55 49L40 56L26 50L18 46Z" fill="#FACC15" />
    {/* Patty */}
    <rect x="16" y="48" width="88" height="14" rx="7" fill="#5C2D16" />
    <rect x="20" y="50" width="80" height="4" rx="2" fill="#7C3F1E" opacity="0.6" />
    {/* Bottom Bun */}
    <path d="M19 63H101V69C101 74 96 78 90 78H30C24 78 19 74 19 69V63Z" fill="#D97706" />
  </svg>
);

export const PizzaVector: React.FC<{ className?: string }> = ({ className = 'w-28 h-16' }) => (
  <svg viewBox="0 0 130 72" fill="none" className={className} aria-hidden="true">
    {/* Crust shadow & base */}
    <ellipse cx="65" cy="52" rx="56" ry="22" fill="#B45309" />
    <ellipse cx="65" cy="49" rx="55" ry="21" fill="#D97706" />
    {/* Melted Cheese */}
    <ellipse cx="65" cy="49" rx="47" ry="16" fill="#FACC15" />
    {/* Pepperoni Slices */}
    <ellipse cx="44" cy="45" rx="7.5" ry="3.8" fill="#DC2626" />
    <ellipse cx="66" cy="41" rx="8" ry="4" fill="#DC2626" />
    <ellipse cx="87" cy="47" rx="7.5" ry="3.8" fill="#DC2626" />
    <ellipse cx="56" cy="54" rx="8" ry="3.8" fill="#DC2626" />
    <ellipse cx="77" cy="55" rx="7" ry="3.5" fill="#DC2626" />
    {/* Basil leaves */}
    <ellipse cx="53" cy="42" rx="3.5" ry="1.8" transform="rotate(-20 53 42)" fill="#16A34A" />
    <ellipse cx="75" cy="48" rx="3.5" ry="1.8" transform="rotate(24 75 48)" fill="#16A34A" />
    <ellipse cx="65" cy="58" rx="3.2" ry="1.6" transform="rotate(-8 65 58)" fill="#16A34A" />
  </svg>
);

export const SteakPlateVector: React.FC<{ className?: string }> = ({ className = 'w-28 h-16' }) => (
  <svg viewBox="0 0 130 72" fill="none" className={className} aria-hidden="true">
    {/* Ceramic Plate */}
    <ellipse cx="65" cy="50" rx="54" ry="19" fill="#CBD5E1" />
    <ellipse cx="65" cy="48" rx="52" ry="17.5" fill="#F8FAFC" />
    <ellipse cx="65" cy="48" rx="40" ry="12.5" fill="#E2E8F0" />
    {/* Grilled Picanha Steak */}
    <path d="M30 46C30 37 42 32 58 32C74 32 82 37 82 45C82 52 72 56 56 56C40 56 30 53 30 46Z" fill="#7C2D12" />
    <path d="M34 45C34 38 44 34 57 34C70 34 78 38 78 44C78 49 69 52 55 52C42 52 34 49 34 45Z" fill="#9A3412" />
    {/* Grill Marks */}
    <path d="M42 37L48 49M53 35L59 50M64 36L69 49" stroke="#451A03" strokeWidth="2.5" strokeLinecap="round" />
    {/* Golden French Fries */}
    <rect x="76" y="34" width="5" height="18" rx="2" transform="rotate(14 76 34)" fill="#FACC15" />
    <rect x="83" y="35" width="5" height="17" rx="2" transform="rotate(24 83 35)" fill="#FBBF24" />
    <rect x="90" y="38" width="5" height="16" rx="2" transform="rotate(34 90 38)" fill="#FACC15" />
    <rect x="72" y="38" width="5" height="15" rx="2" transform="rotate(6 72 38)" fill="#FDE047" />
  </svg>
);

export const AcaiBowlVector: React.FC<{ className?: string }> = ({ className = 'w-28 h-16' }) => (
  <svg viewBox="0 0 130 76" fill="none" className={className} aria-hidden="true">
    {/* Açaí Base */}
    <ellipse cx="65" cy="36" rx="34" ry="13" fill="#4C1D95" />
    <ellipse cx="65" cy="35" rx="30" ry="10" fill="#5B21B6" />
    {/* Banana slices */}
    <ellipse cx="52" cy="34" rx="6" ry="3.2" fill="#FEF08A" />
    <ellipse cx="62" cy="31" rx="6" ry="3.2" fill="#FDE047" />
    <ellipse cx="75" cy="34" rx="6" ry="3.2" fill="#FEF08A" />
    {/* Strawberry */}
    <path d="M45 27C47 24 51 24 52 28C51 32 47 33 45 31C43 29 44 28 45 27Z" fill="#EF4444" />
    <path d="M47 24L49 26L50 24" stroke="#22C55E" strokeWidth="1.6" strokeLinecap="round" />
    {/* Granola bits */}
    <circle cx="67" cy="37" r="2.2" fill="#D97706" />
    <circle cx="72" cy="38" r="2" fill="#B45309" />
    <circle cx="83" cy="36" r="2.1" fill="#D97706" />
    {/* White Ceramic Bowl */}
    <path d="M31 36C31 58 46 68 65 68C84 68 99 58 99 36H31Z" fill="#FFFFFF" />
    <path d="M34 38C36 55 48 64 65 64C82 64 94 55 96 38H34Z" fill="#F8FAFC" />
    <rect x="52" y="66" width="26" height="4" rx="2" fill="#E2E8F0" />
  </svg>
);

export const RestaurantCardArtwork: React.FC<{
  id: RestaurantId;
  category?: Exclude<CategoryKey, 'Todos'>;
}> = ({ id, category }) => {
  switch (id) {
    case 'brasa':
      return <BurgerVector className="w-24 h-16 -mb-3" />;
    case 'top-sabor':
      return <PizzaVector className="w-28 h-16 -mb-3" />;
    case 'saboro-express':
      return <SteakPlateVector className="w-28 h-16 -mb-2" />;
    case 'acai-vale':
      return <AcaiBowlVector className="w-28 h-16 -mb-2" />;
    default:
      if (category === 'Pizzas') return <PizzaVector className="w-28 h-16 -mb-3" />;
      if (category === 'Bebidas') return <AcaiBowlVector className="w-28 h-16 -mb-2" />;
      if (category === 'Restaurantes') return <SteakPlateVector className="w-28 h-16 -mb-2" />;
      return <BurgerVector className="w-24 h-16 -mb-3" />;
  }
};

export const CategoryIcon: React.FC<{ category: CategoryKey }> = ({ category }) => {
  switch (category) {
    case 'Lanches':
      return (
        <svg viewBox="0 0 64 64" className="w-9 h-9" fill="none" aria-hidden="true">
          <path d="M12 30C12 17 21 12 32 12C43 12 52 17 52 30H12Z" fill="#E28727" />
          <ellipse cx="24" cy="21" rx="2" ry="1.1" fill="#FEF3C7" />
          <ellipse cx="34" cy="18" rx="2" ry="1.1" fill="#FEF3C7" />
          <ellipse cx="42" cy="22" rx="2" ry="1.1" fill="#FEF3C7" />
          <path d="M10 33C15 29 21 33 27 30C33 34 39 29 45 32C49 30 52 31 54 33C51 37 46 36 42 35C36 37 29 36 23 35C18 37 13 36 10 33Z" fill="#22C55E" />
          <path d="M13 35H51L47 41L38 37L31 42L23 37L13 35Z" fill="#FACC15" />
          <rect x="12" y="36" width="40" height="8" rx="4" fill="#6B3418" />
          <path d="M14 45H50V49C50 52 47 54 44 54H20C17 54 14 52 14 49V45Z" fill="#D97706" />
        </svg>
      );
    case 'Pizzas':
      return (
        <svg viewBox="0 0 64 64" className="w-9 h-9" fill="none" aria-hidden="true">
          <path d="M16 20C27 12 40 12 50 20L32 54L16 20Z" fill="#FACC15" />
          <path d="M14 19C26 10 41 10 52 19L49 24C39 17 27 17 17 24L14 19Z" fill="#D97706" />
          <circle cx="29" cy="28" r="3.6" fill="#DC2626" />
          <circle cx="38" cy="31" r="3.4" fill="#DC2626" />
          <circle cx="32" cy="40" r="3.5" fill="#DC2626" />
          <circle cx="35" cy="23" r="1.5" fill="#16A34A" />
          <circle cx="27" cy="35" r="1.5" fill="#16A34A" />
        </svg>
      );
    case 'Restaurantes':
      return (
        <svg viewBox="0 0 64 64" className="w-9 h-9" fill="none" aria-hidden="true">
          {/* Fork */}
          <path d="M22 14V26M26 14V26M30 14V26M22 25C22 28 24 30 26 30V50" stroke="#475569" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          {/* Knife */}
          <path d="M40 14C44 18 44 27 40 31V50" stroke="#475569" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M40 14V31" stroke="#64748B" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'Bebidas':
      return (
        <svg viewBox="0 0 64 64" className="w-9 h-9" fill="none" aria-hidden="true">
          {/* Straw */}
          <path d="M35 23L41 10L47 12" stroke="#DC2626" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          {/* Cup Body */}
          <path d="M20 24H44L40 52H24L20 24Z" fill="#DC2626" />
          {/* Cup Lid */}
          <rect x="18" y="21" width="28" height="4.5" rx="2.2" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1" />
          {/* Label Stripe */}
          <path d="M21.5 33H42.5L41.5 40H22.5L21.5 33Z" fill="#FFFFFF" opacity="0.92" />
        </svg>
      );
    case 'Todos':
      return (
        <svg viewBox="0 0 64 64" className="w-9 h-9" fill="none" aria-hidden="true">
          {/* Storefront */}
          <rect x="14" y="26" width="36" height="24" rx="3" fill="#E2E8F0" />
          <path d="M12 22C12 18 16 14 22 14H42C48 14 52 18 52 22V26H12V22Z" fill="#15803D" />
          <rect x="23" y="16" width="18" height="8" rx="4" fill="#FFFFFF" />
          <text x="32" y="22.5" textAnchor="middle" fill="#15803D" fontSize="7.5" fontWeight="800">
            24
          </text>
          <rect x="18" y="32" width="11" height="10" rx="1.5" fill="#94A3B8" />
          <rect x="35" y="32" width="11" height="18" rx="1.5" fill="#334155" />
        </svg>
      );
  }
};
