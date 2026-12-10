import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, Check, X } from 'lucide-react';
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

export interface CityConfigItem {
  id: string;
  name: string;
  shortName: string;
  subtitle: string;
  statusLabel: 'Disponível' | 'Em breve';
  active: boolean;
  speech?: string;
}

const CITY_CONFIGS: CityConfigItem[] = [
  {
    id: 'redencao-pa',
    name: 'Redenção - PA',
    shortName: 'Redenção',
    subtitle: 'Entrega ativa na cidade',
    statusLabel: 'Disponível',
    active: true,
    speech: 'Oba! Em Redenção - PA já tá rolando entrega rápida. Bora pedir?',
  },
  {
    id: 'balsas-ma',
    name: 'Balsas - MA',
    shortName: 'Balsas',
    subtitle: 'Entrega ativa na cidade',
    statusLabel: 'Disponível',
    active: true,
    speech: 'Oba! Em Balsas - MA já tá rolando entrega rápida. Bora pedir?',
  },
  {
    id: 'riachao-ma',
    name: 'Riachão - MA',
    shortName: 'Riachão',
    subtitle: 'Entrega ativa na cidade',
    statusLabel: 'Disponível',
    active: true,
    speech: 'Riachão - MA tá on! Escolhe teu prato que a gente entrega.',
  },
  {
    id: 'carolina-ma',
    name: 'Carolina - MA',
    shortName: 'Carolina',
    subtitle: 'Expansão regional Maranhão',
    statusLabel: 'Em breve',
    active: false,
    speech: 'Por enquanto peço em Redenção - PA, mas Carolina - MA tá chegando!',
  },
  {
    id: 'estreito-ma',
    name: 'Estreito - MA',
    shortName: 'Estreito',
    subtitle: 'Expansão regional Maranhão',
    statusLabel: 'Em breve',
    active: false,
    speech: 'Estreito - MA entra já já na rota! Hoje seguimos em Redenção - PA.',
  },
  {
    id: 'imperatriz-ma',
    name: 'Imperatriz - MA',
    shortName: 'Imperatriz',
    subtitle: 'Expansão regional Maranhão',
    statusLabel: 'Em breve',
    active: false,
    speech: 'Imperatriz - MA tá no forno! Enquanto isso, pede por Redenção - PA.',
  },
];

const WAITLIST_STORAGE_KEY = 'saboro_waitlist_cities_v1';

function extractShortCityName(name: string): string {
  return name.split(' - ')[0]?.trim() || name;
}

function resolveCitySpeech(city: CityConfigItem, activeCity: CityConfigItem): string {
  if (city.speech && city.speech.trim().length > 0) {
    return city.speech;
  }
  if (city.active) {
    return `Fechado! Entrega ativa em ${city.name}.`;
  }
  return `Por enquanto peço em ${activeCity.name}, mas ${city.name} tá chegando!`;
}

export const CitySelectorModal: React.FC<CitySelectorModalProps> = ({
  isOpen,
  activeCities,
  currentCity,
  canClose = true,
  onSelectActiveCity,
  onNotifyComingSoon,
  onClose,
}) => {
  const cityOptions = useMemo<CityConfigItem[]>(() => {
    const hasPropCities = activeCities.length > 0;
    const activeSet = new Set(activeCities.map((c) => normalizeGeoText(c)));
    const configuredNorms = new Set(CITY_CONFIGS.map((c) => normalizeGeoText(c.name)));

    const mappedDefaults: CityConfigItem[] = CITY_CONFIGS.map((cfg) => {
      const isActive = hasPropCities ? activeSet.has(normalizeGeoText(cfg.name)) : cfg.active;
      return {
        ...cfg,
        active: isActive,
        statusLabel: isActive ? 'Disponível' : 'Em breve',
        subtitle: isActive ? 'Entrega ativa na cidade' : 'Expansão regional Maranhão',
      };
    });

    const dynamicExtras: CityConfigItem[] = activeCities
      .filter((city) => !configuredNorms.has(normalizeGeoText(city)))
      .map((city) => ({
        id: normalizeGeoText(city).replace(/\s+/g, '-'),
        name: city,
        shortName: extractShortCityName(city),
        subtitle: 'Entrega ativa na cidade',
        statusLabel: 'Disponível',
        active: true,
      }));

    const combined = [...mappedDefaults, ...dynamicExtras];
    return [
      ...combined.filter((c) => c.active),
      ...combined.filter((c) => !c.active),
    ];
  }, [activeCities]);

  const defaultActiveCity = useMemo<CityConfigItem>(() => {
    const redencao = cityOptions.find(
      (c) => c.active && normalizeGeoText(c.name) === normalizeGeoText('Redenção - PA')
    );
    const matchingCurrent = cityOptions.find(
      (c) => c.active && normalizeGeoText(c.name) === normalizeGeoText(currentCity)
    );
    return (
      matchingCurrent ||
      redencao ||
      cityOptions.find((c) => c.active) ||
      cityOptions[0]
    );
  }, [cityOptions, currentCity]);

  const [selectedActiveName, setSelectedActiveName] = useState<string>(
    () => defaultActiveCity?.name || 'Redenção - PA'
  );
  const [speechCityName, setSpeechCityName] = useState<string>(
    () => defaultActiveCity?.name || 'Redenção - PA'
  );
  const [highlightedInactiveName, setHighlightedInactiveName] = useState<string | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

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
    const initialActive = defaultActiveCity?.name || 'Redenção - PA';
    setSelectedActiveName(initialActive);
    setSpeechCityName(initialActive);
    setHighlightedInactiveName(null);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
  }, [isOpen, defaultActiveCity]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen || !canClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, canClose, onClose]);

  if (!isOpen) return null;

  const selectedActiveCity =
    cityOptions.find(
      (c) => c.active && normalizeGeoText(c.name) === normalizeGeoText(selectedActiveName)
    ) ||
    defaultActiveCity ||
    cityOptions[0];

  const speechTargetCity =
    cityOptions.find((c) => normalizeGeoText(c.name) === normalizeGeoText(speechCityName)) ||
    selectedActiveCity;

  const speechText = resolveCitySpeech(speechTargetCity, selectedActiveCity);
  const isSpeechCityNotified = notifiedCities.includes(speechTargetCity.name);

  const handleCityClick = (city: CityConfigItem) => {
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }

    if (city.active) {
      setSelectedActiveName(city.name);
      setSpeechCityName(city.name);
      setHighlightedInactiveName(null);
      return;
    }

    // Cidade "Em breve": mantém a cidade ativa selecionada e atualiza o balão da mascote
    setSpeechCityName(city.name);
    setHighlightedInactiveName(city.name);
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedInactiveName(null);
      highlightTimerRef.current = null;
    }, 2400);
  };

  const handleNotifyCity = (cityName: string) => {
    setNotifiedCities((prev) => {
      if (prev.includes(cityName)) return prev;
      const next = [...prev, cityName];
      try {
        localStorage.setItem(WAITLIST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage failures
      }
      return next;
    });
    onNotifyComingSoon?.(cityName);
  };

  const handleConfirm = () => {
    if (!selectedActiveCity) return;
    onSelectActiveCity(selectedActiveCity.name);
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

        <div className="flex-1 overflow-y-auto overscroll-contain no-scrollbar flex flex-col">
          {/* Hero com mascote Saborô */}
          <div
            aria-hidden="true"
            className="relative h-[186px] sm:h-[204px] shrink-0 overflow-hidden bg-[#FFE9C4]"
          >
            <div className="absolute inset-0 bg-gradient-to-b from-black/15 via-amber-950/10 to-transparent" />
            <img
              src="/assets/saboro-mascote.jpg"
              alt=""
              className="absolute left-1/2 bottom-0 -translate-x-1/2 z-10 h-[86%] w-auto max-w-[78%] aspect-square rounded-t-full object-cover object-top shadow-[0_8px_22px_rgba(0,0,0,0.28)] ring-2 ring-white/75"
            />
            <div className="absolute inset-x-0 bottom-0 z-20 h-[32%] bg-gradient-to-t from-[#FFF7EC] via-[#FFF7EC]/75 to-transparent dark:from-[#1E1512] dark:via-[#1E1512]/75" />
          </div>

          {/* Balão de fala interativo da mascote */}
          <div className="px-[18px] -mt-2 relative z-20 mb-2">
            <div
              key={`${speechTargetCity.id}:${speechText}`}
              role="status"
              aria-live="polite"
              className="relative mx-auto max-w-[342px] rounded-2xl bg-white dark:bg-[#261A16] border border-[#FDE68A] dark:border-[#F59E0B]/40 px-3.5 py-2.5 shadow-[0_6px_18px_rgba(42,26,20,0.08)] text-center animate-speech-bubble"
            >
              {/* Seta apontando para a mascote */}
              <span
                aria-hidden="true"
                className="absolute -top-[7px] left-1/2 -translate-x-1/2 w-3 h-3 rotate-45 bg-white dark:bg-[#261A16] border-l border-t border-[#FDE68A] dark:border-[#F59E0B]/40"
              />
              <p className="relative m-0 text-[12.5px] leading-snug font-bold text-[#2A1A14] dark:text-[#FFF7F2]">
                {speechText}
              </p>

              {!speechTargetCity.active && (
                <div className="mt-1.5 flex items-center justify-center">
                  {isSpeechCityNotified ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#15803D] dark:text-[#4ADE80]">
                      <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
                      <span>Aviso ativado!</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleNotifyCity(speechTargetCity.name)}
                      className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#D91E2A] dark:text-[#FF7A73] hover:underline cursor-pointer"
                    >
                      <BellRing className="w-3 h-3" strokeWidth={2.4} />
                      <span>Avise-me quando chegar</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="px-[18px] pt-0.5 pb-3 flex flex-col gap-2.5">
            <h1 className="m-0 text-center text-[24px] font-black text-[#D71920] dark:text-[#FF5A52] tracking-[-0.4px] leading-tight">
              Escolha sua cidade
            </h1>
            <p className="m-0 mb-0.5 text-center text-[13px] font-semibold text-[#7A6558] dark:text-[#B9A9A2]">
              Selecione onde você quer pedir ou acompanhe nossa expansão.
            </p>

            <div
              className="flex flex-col gap-2.5"
              role="radiogroup"
              aria-label="Cidades disponíveis e em expansão"
            >
              {cityOptions.map((city) => {
                const isSelected =
                  city.active &&
                  selectedActiveCity &&
                  normalizeGeoText(selectedActiveCity.name) === normalizeGeoText(city.name);

                const isInactiveHighlighted =
                  !city.active &&
                  highlightedInactiveName !== null &&
                  normalizeGeoText(highlightedInactiveName) === normalizeGeoText(city.name);

                return (
                  <button
                    key={city.id}
                    type="button"
                    role="radio"
                    aria-checked={Boolean(isSelected)}
                    onClick={() => handleCityClick(city)}
                    className={`w-full min-h-[60px] flex items-center gap-3 rounded-[18px] px-3.5 py-2.5 border-2 text-left transition active:scale-[0.99] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB52E] ${
                      isSelected
                        ? 'border-[#D91E2A] bg-[#FFF1EC] dark:bg-[#331B18]'
                        : isInactiveHighlighted
                          ? 'border-[#F59E0B] bg-[#FFFBEB] dark:bg-[#332614] shadow-[0_4px_14px_rgba(245,158,11,0.18)]'
                          : 'border-[#EADFCF] dark:border-[#3A2924] bg-white dark:bg-[#261A16] hover:border-[#D91E2A]/40'
                    }`}
                  >
                    {/* Ícone radial */}
                    <span
                      aria-hidden="true"
                      className={`w-9 h-9 rounded-xl grid place-items-center shrink-0 transition ${
                        isSelected
                          ? 'bg-[#D91E2A]'
                          : isInactiveHighlighted
                            ? 'bg-[#FEF3C7] dark:bg-[#4A3516]'
                            : 'bg-[#F4E6D2] dark:bg-[#3A2A24]'
                      }`}
                    >
                      <span
                        className={`w-3 h-3 rounded-full border-[3px] ${
                          isSelected
                            ? 'border-white'
                            : isInactiveHighlighted
                              ? 'border-[#D97706]'
                              : 'border-[#9a8574] dark:border-[#B9A9A2]'
                        }`}
                      />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block font-extrabold text-[15.5px] leading-tight text-[#2A1A14] dark:text-[#FFF7F2] truncate">
                        {city.name}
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
                          city.active
                            ? 'bg-[#E6F7ED] text-[#157A40] dark:bg-[#143D25] dark:text-[#6EE7A0]'
                            : 'bg-[#F1E7D8] text-[#7A6558] dark:bg-[#382A23] dark:text-[#C4B2A5]'
                        }`}
                      >
                        {city.statusLabel}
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
            className="w-full min-h-[52px] rounded-[18px] bg-[#D91E2A] hover:bg-[#BE151B] text-white font-black text-[16px] shadow-[0_8px_18px_rgba(217,30,42,0.35)] active:scale-[0.98] transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB52E]"
          >
            {`Pedir em ${selectedActiveCity?.shortName || 'Redenção'} →`}
          </button>
        </div>
      </div>
    </div>
  );
};
