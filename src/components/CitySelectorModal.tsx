import React, { useEffect, useMemo, useState } from 'react';
import { BellRing, Check, Search, X } from 'lucide-react';
import { normalizeGeoText } from '../data/saboroData';

interface CitySelectorModalProps {
  isOpen: boolean;
  activeCities: string[];
  currentCity: string;
  canClose?: boolean;
  onSelectActiveCity: (cityState: string) => void;
  onNotifyComingSoon?: (cityState: string) => void;
  onClose: () => void;
}

interface CityOption {
  label: string;
  subtitle: string;
  isActive: boolean;
}

const EXPANSION_CITIES = ['Carolina - MA', 'Estreito - MA', 'Imperatriz - MA'];
const WAITLIST_STORAGE_KEY = 'saboro_waitlist_cities_v1';

export const CitySelectorModal: React.FC<CitySelectorModalProps> = ({
  isOpen,
  activeCities,
  currentCity,
  canClose = true,
  onSelectActiveCity,
  onNotifyComingSoon,
  onClose,
}) => {
  const cityOptions = useMemo<CityOption[]>(() => {
    const activeSet = new Set(activeCities.map((c) => normalizeGeoText(c)));
    const actives: CityOption[] = activeCities.map((city) => ({
      label: city,
      subtitle: 'Entrega ativa na cidade',
      isActive: true,
    }));

    const comingSoon: CityOption[] = EXPANSION_CITIES.filter(
      (city) => !activeSet.has(normalizeGeoText(city))
    ).map((city) => ({
      label: city,
      subtitle: 'Expansão regional Maranhão',
      isActive: false,
    }));

    return [...actives, ...comingSoon];
  }, [activeCities]);

  const [selectedCity, setSelectedCity] = useState<string>(() => {
    return currentCity || activeCities[0] || EXPANSION_CITIES[0];
  });
  const [comingSoonScreenCity, setComingSoonScreenCity] = useState<string | null>(null);
  const [notifiedCities, setNotifiedCities] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(WAITLIST_STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!isOpen) return;
    setComingSoonScreenCity(null);
    const matching = cityOptions.find(
      (c) => normalizeGeoText(c.label) === normalizeGeoText(currentCity)
    );
    setSelectedCity(matching?.label || cityOptions[0]?.label || 'Balsas - MA');
  }, [isOpen, currentCity, cityOptions]);

  useEffect(() => {
    if (!isOpen || !canClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (comingSoonScreenCity) {
          setComingSoonScreenCity(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, canClose, comingSoonScreenCity, onClose]);

  if (!isOpen) return null;

  const selectedOption =
    cityOptions.find((c) => normalizeGeoText(c.label) === normalizeGeoText(selectedCity)) ||
    cityOptions[0];

  const handleConfirm = () => {
    if (!selectedOption) return;
    if (selectedOption.isActive) {
      onSelectActiveCity(selectedOption.label);
      return;
    }

    setNotifiedCities((prev) => {
      if (prev.includes(selectedOption.label)) return prev;
      const next = [...prev, selectedOption.label];
      try {
        localStorage.setItem(WAITLIST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage failures
      }
      return next;
    });
    setComingSoonScreenCity(selectedOption.label);
    onNotifyComingSoon?.(selectedOption.label);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Escolha sua cidade"
      onClick={() => {
        if (canClose) onClose();
      }}
      className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 popup-backdrop-opening"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[395px] max-h-[92dvh] rounded-[30px] overflow-hidden bg-[#FFF7EC] dark:bg-[#1E1512] text-[#2A1A14] dark:text-[#FFF7F2] shadow-2xl border border-[#EADFCF] dark:border-[#3A2924] flex flex-col animate-in zoom-in-95 duration-200"
      >
        {canClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar seleção de cidade"
            className="absolute top-3 right-3 z-30 w-11 h-11 rounded-full bg-white/95 dark:bg-[#2A1C18]/95 text-[#2A1A14] dark:text-[#FFF7F2] border border-[#EADFCF] dark:border-[#3A2924] shadow-md flex items-center justify-center hover:scale-105 active:scale-95 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB52E]"
          >
            <X className="w-5 h-5" strokeWidth={2.5} />
          </button>
        )}

        {/* Tela Principal: Escolha sua cidade */}
        <div className="flex-1 overflow-y-auto overscroll-contain no-scrollbar flex flex-col">
          {/* Hero ilustrado com mascote e beira-rio */}
          <div
            aria-hidden="true"
            className="relative h-[200px] sm:h-[225px] shrink-0 overflow-hidden bg-[linear-gradient(180deg,#FFD9A0_0%,#FFE9C4_45%,#F7C98B_100%)]"
          >
            {/* Sol */}
            <div className="absolute right-12 top-8 w-[52px] h-[52px] rounded-full bg-[#FFF3C9] shadow-[0_0_40px_18px_#FFE3A0]" />
            {/* Ponte */}
            <div className="absolute right-0 bottom-[31%] w-[46%] h-3 bg-[#C9A27E] rounded-tl-[6px]" />
            {/* Casario colorido */}
            <div className="absolute left-0 right-0 bottom-[30%] h-[38px] flex items-end gap-[3px] px-1.5">
              <i className="flex-1 h-[30px] rounded-t-[4px] bg-[#F2A65A]" />
              <i className="flex-1 h-[38px] rounded-t-[4px] bg-[#E86F6F]" />
              <i className="flex-1 h-[26px] rounded-t-[4px] bg-[#F7D26B]" />
              <i className="flex-1 h-[34px] rounded-t-[4px] bg-[#7CC6A4]" />
              <i className="flex-1 h-[28px] rounded-t-[4px] bg-[#F2A65A]" />
              <i className="flex-1 h-[36px] rounded-t-[4px] bg-[#E86F6F]" />
              <i className="flex-1 h-[30px] rounded-t-[4px] bg-[#9BC4E8]" />
            </div>
            {/* Palmeiras */}
            <div className="absolute left-[8%] bottom-[28%] w-1.5 h-[70px] bg-[#6b4a2e] rounded-[3px]">
              <span className="absolute -left-[18px] -top-3 w-[42px] h-[22px] bg-[#4C9A5B] rounded-[50%_50%_10%_10%]" />
            </div>
            <div className="absolute left-[88%] bottom-[28%] w-1.5 h-[56px] bg-[#6b4a2e] rounded-[3px]">
              <span className="absolute -left-[18px] -top-3 w-[42px] h-[22px] bg-[#4C9A5B] rounded-[50%_50%_10%_10%]" />
            </div>
            {/* Rio */}
            <div className="absolute inset-x-0 bottom-0 h-[34%] bg-[linear-gradient(180deg,#7FC4D8,#4FA3C2)]" />
            {/* Mascote Saborô */}
            <img
              src="/assets/saboro-mascote.jpg"
              alt=""
              className="absolute left-1/2 -bottom-1.5 -translate-x-1/2 w-[54%] max-w-[215px] aspect-square rounded-t-full object-cover object-top drop-shadow-[0_8px_14px_rgba(0,0,0,0.25)]"
            />
            {/* Degradê inferior para o fundo creme */}
            <div className="absolute inset-x-0 bottom-0 h-[30%] bg-gradient-to-b from-transparent to-[#FFF7EC] dark:to-[#1E1512]" />
          </div>

          <div className="px-[18px] pt-1.5 pb-3 flex flex-col gap-2.5">
            <h1 className="m-0 text-center text-[25px] font-black text-[#D71920] dark:text-[#FF5A52] tracking-[-0.4px] leading-tight">
              Escolha sua cidade
            </h1>
            <p className="m-0 mb-1 text-center text-[13.5px] font-semibold text-[#7A6558] dark:text-[#B9A9A2]">
              Selecione onde você quer pedir ou acompanhe nossa expansão.
            </p>

            <div className="flex flex-col gap-2.5" role="radiogroup" aria-label="Cidades disponíveis e em expansão">
              {cityOptions.map((city) => {
                const isSelected =
                  selectedOption &&
                  normalizeGeoText(selectedOption.label) === normalizeGeoText(city.label);

                return (
                  <button
                    key={city.label}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setSelectedCity(city.label)}
                    className={`w-full min-h-[60px] flex items-center gap-3 rounded-[18px] px-3.5 py-2.5 border-2 text-left transition active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-[#FFB52E] ${
                      isSelected
                        ? 'border-[#D71920] bg-[#FFF1EC] dark:bg-[#331B18]'
                        : 'border-[#EADFCF] dark:border-[#3A2924] bg-white dark:bg-[#261A16] hover:border-[#D71920]/40'
                    }`}
                  >
                    {/* Ícone pin */}
                    <span
                      aria-hidden="true"
                      className={`w-9 h-9 rounded-xl grid place-items-center shrink-0 transition ${
                        isSelected
                          ? 'bg-[#D71920]'
                          : 'bg-[#F4E6D2] dark:bg-[#3A2A24]'
                      }`}
                    >
                      <span
                        className={`w-3 h-3 rounded-full border-[3px] ${
                          isSelected
                            ? 'border-white'
                            : 'border-[#9a8574] dark:border-[#B9A9A2]'
                        }`}
                      />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block font-extrabold text-[15.5px] leading-tight text-[#2A1A14] dark:text-[#FFF7F2] truncate">
                        {city.label}
                      </span>
                      <span
                        className={`block text-[12px] font-semibold mt-0.5 ${
                          isSelected
                            ? 'text-[#1E9E55] dark:text-[#4ADE80]'
                            : 'text-[#7A6558] dark:text-[#B9A9A2]'
                        }`}
                      >
                        {city.subtitle}
                      </span>
                    </span>

                    <span className="flex items-center gap-2 shrink-0 ml-auto">
                      <span
                        className={`text-[11px] font-extrabold rounded-full px-2.5 py-1 whitespace-nowrap ${
                          city.isActive
                            ? 'bg-[#E6F7ED] text-[#157A40] dark:bg-[#143D25] dark:text-[#6EE7A0]'
                            : 'bg-[#F1E7D8] text-[#7A6558] dark:bg-[#382A23] dark:text-[#C4B2A5]'
                        }`}
                      >
                        {city.isActive ? 'Disponível' : 'Em breve'}
                      </span>

                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="w-[26px] h-[26px] rounded-full bg-[#1E9E55] text-white grid place-items-center shrink-0"
                        >
                          <Check className="w-4 h-4" strokeWidth={3} />
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Rodapé fixo com CTA principal */}
        <div className="shrink-0 px-[18px] pt-2 pb-[calc(16px+env(safe-area-inset-bottom,0px))] bg-[#FFF7EC]/95 dark:bg-[#1E1512]/95 border-t border-[#EADFCF]/70 dark:border-[#3A2924]/70">
          <button
            type="button"
            onClick={handleConfirm}
            className="w-full min-h-[52px] rounded-[18px] bg-[#D71920] hover:bg-[#BE151B] text-white font-black text-[16px] shadow-[0_8px_18px_rgba(215,25,32,0.35)] active:scale-[0.98] transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB52E]"
          >
            {selectedOption?.isActive
              ? `Pedir em ${selectedOption.label.split(' - ')[0]} →`
              : 'Me avise quando chegar'}
          </button>
        </div>

        {/* Tela secundária: Cidade "Em breve" */}
        {comingSoonScreenCity && (
          <div className="absolute inset-0 z-10 bg-[#FFF7EC] dark:bg-[#1E1512] flex flex-col animate-in fade-in duration-150">
            <div className="bg-[#D71920] text-white pt-5 px-5 pb-5 rounded-b-[28px] shrink-0">
              <small className="block font-bold opacity-85 text-[13px]">Pedindo em</small>
              <b className="block text-[22px] font-black leading-tight mt-0.5 pr-10">
                {comingSoonScreenCity}
              </b>
            </div>

            <div className="mx-[18px] mt-3.5 bg-white dark:bg-[#261A16] border-2 border-[#EADFCF] dark:border-[#3A2924] rounded-[16px] px-3.5 py-3 text-[#7A6558] dark:text-[#B9A9A2] font-semibold text-sm flex items-center gap-2 shrink-0">
              <Search className="w-4 h-4 shrink-0" strokeWidth={2.2} />
              <span>O que você quer comer?</span>
            </div>

            <div className="flex-1 flex flex-col items-center text-center px-6 pt-6 pb-[calc(18px+env(safe-area-inset-bottom,0px))] overflow-y-auto no-scrollbar">
              <img
                src="/assets/saboro-mascote.jpg"
                alt="Mascote Saborô"
                className="w-[144px] h-[144px] rounded-full object-cover object-top border-4 border-white dark:border-[#2A1C18] shadow-[0_8px_20px_rgba(0,0,0,0.18)] shrink-0"
              />
              <h2 className="mt-4 mb-1.5 text-[22px] font-black text-[#D71920] dark:text-[#FF5A52] leading-snug">
                Estamos chegando em {comingSoonScreenCity}
              </h2>
              <p className="m-0 text-sm font-medium text-[#7A6558] dark:text-[#B9A9A2] max-w-[300px]">
                Ainda não há restaurantes ativos por aqui. Volte em breve!
              </p>

              {notifiedCities.includes(comingSoonScreenCity) && (
                <div className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-[#E6F7ED] dark:bg-[#143D25] border border-[#1E9E55]/30 px-3.5 py-2 text-xs font-extrabold text-[#157A40] dark:text-[#6EE7A0]">
                  <BellRing className="w-4 h-4 shrink-0" />
                  <span>Aviso salvo! Você será notificado no lançamento.</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setComingSoonScreenCity(null)}
                className="mt-auto pt-0 w-full min-h-[54px] rounded-[18px] bg-[#D71920] hover:bg-[#BE151B] text-white font-black text-[16px] shadow-[0_8px_18px_rgba(215,25,32,0.35)] active:scale-[0.98] transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB52E]"
              >
                Escolher outra cidade
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
