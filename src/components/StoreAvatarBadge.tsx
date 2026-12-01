import React, { useEffect, useState } from 'react';
import { getStoreAvatarTheme } from '../data/saboroData';
import { CategoryKey } from '../types/saboro';
import { AcaiBowlVector } from './FoodIllustrations';
import { IconeBurgerAnimado } from './IconeBurgerAnimado';
import { IconePizzaAnimada } from './IconePizzaAnimada';

interface StoreAvatarBadgeProps {
  store: {
    id?: string;
    name: string;
    category?: Exclude<CategoryKey, 'Todos'>;
    icon?: string;
    logoUrl?: string;
  };
  size?: 'sm' | 'md' | 'lg';
  shape?: 'rounded' | 'circle';
  animated?: boolean;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { box: string; iconText: string; bowl: string }> = {
  sm: { box: 'w-10 h-10', iconText: 'text-xl', bowl: 'w-9 h-7' },
  md: { box: 'w-12 h-12', iconText: 'text-2xl', bowl: 'w-11 h-8' },
  lg: { box: 'w-14 h-14', iconText: 'text-[28px]', bowl: 'w-12 h-9' },
};

export const StoreAvatarBadge: React.FC<StoreAvatarBadgeProps> = ({
  store,
  size = 'lg',
  shape = 'rounded',
  animated = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [store.logoUrl]);

  const cleanLogoUrl = store.logoUrl?.trim();
  const radiusClass = shape === 'circle' ? 'rounded-full' : 'rounded-2xl';
  const dim = SIZE_CLASSES[size];

  if (cleanLogoUrl && !imgFailed) {
    return (
      <div
        className={`${dim.box} ${radiusClass} overflow-hidden border border-[var(--saboro-border)] bg-white shadow-2xs shrink-0`}
      >
        <img
          src={cleanLogoUrl}
          alt={store.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  const theme = getStoreAvatarTheme(store);

  if (animated && shape === 'rounded' && size === 'lg') {
    if (theme.kind === 'burger') {
      return <IconeBurgerAnimado />;
    }
    if (theme.kind === 'pizza') {
      return <IconePizzaAnimada />;
    }
  }

  return (
    <div
      className={`${dim.box} ${radiusClass} ${theme.bgClass} border flex items-center justify-center shadow-2xs shrink-0 overflow-hidden`}
      aria-hidden="true"
    >
      {theme.kind === 'acai' ? (
        <AcaiBowlVector className={dim.bowl} />
      ) : (
        <span className={`${dim.iconText} leading-none select-none`}>{theme.icon}</span>
      )}
    </div>
  );
};
