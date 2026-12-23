import React, { useEffect, useMemo, useState } from 'react';
import { Check, MapPin, X } from 'lucide-react';
import { extractNeighborhoodShortName, normalizeGeoText } from '../data/saboroData';
import type { Neighborhood } from '../types/saboro';

export const CUSTOMER_ADDRESS_STORAGE_KEY = 'saboro_checkout_customer_v1';

export interface SavedCustomerAddressFields {
  nome?: string;
  whatsapp?: string;
  enderecoNumero?: string;
  referencia?: string;
}

export function loadSavedCustomerAddressFields(): SavedCustomerAddressFields {
  try {
    const raw = localStorage.getItem(CUSTOMER_ADDRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SavedCustomerAddressFields;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCustomerAddressFields(partial: SavedCustomerAddressFields): boolean {
  try {
    const current = loadSavedCustomerAddressFields();
    const next: SavedCustomerAddressFields = {
      ...current,
      ...partial,
    };
    localStorage.setItem(CUSTOMER_ADDRESS_STORAGE_KEY, JSON.stringify(next));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('saboro:customer-address-updated', { detail: next }));
    }
    return true;
  } catch {
    return false;
  }
}

interface CustomerAddressModalProps {
  isOpen: boolean;
  mode: 'cidade' | 'endereco';
  selectedNeighborhood: Neighborhood;
  neighborhoodGroups: [string, Neighborhood[]][];
  onClose: () => void;
  onSelectNeighborhood: (neighborhood: Neighborhood, closeAfter?: boolean) => void;
  onSavedAddress: (fields: SavedCustomerAddressFields, neighborhood: Neighborhood) => void;
  onToast: (msg: string) => void;
}

export const CustomerAddressModal: React.FC<CustomerAddressModalProps> = ({
  isOpen,
  mode,
  selectedNeighborhood,
  neighborhoodGroups,
  onClose,
  onSelectNeighborhood,
  onSavedAddress,
  onToast,
}) => {
  const [activeCity, setActiveCity] = useState(selectedNeighborhood.cityState);
  const [pendingNeighborhoodId, setPendingNeighborhoodId] = useState(selectedNeighborhood.id);
  const [streetAddress, setStreetAddress] = useState('');
  const [referencePoint, setReferencePoint] = useState('');
  const [isEditingAddress, setIsEditingAddress] = useState(mode === 'endereco');

  useEffect(() => {
    if (!isOpen) return;
    setActiveCity(selectedNeighborhood.cityState);
    setPendingNeighborhoodId(selectedNeighborhood.id);
    const saved = loadSavedCustomerAddressFields();
    setStreetAddress(saved.enderecoNumero || '');
    setReferencePoint(saved.referencia || '');
    setIsEditingAddress(mode === 'endereco');
  }, [isOpen, mode, selectedNeighborhood.cityState, selectedNeighborhood.id]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const activeCityOptions = useMemo(
    () => neighborhoodGroups.map(([cityState]) => cityState),
    [neighborhoodGroups]
  );

  const neighborhoodsForActiveCity = useMemo(() => {
    const match = neighborhoodGroups.find(
      ([cityState]) => normalizeGeoText(cityState) === normalizeGeoText(activeCity)
    );
    return match ? match[1] : neighborhoodGroups[0]?.[1] || [];
  }, [neighborhoodGroups, activeCity]);

  const pendingNeighborhood = useMemo(() => {
    for (const [, list] of neighborhoodGroups) {
      const found = list.find((item) => item.id === pendingNeighborhoodId);
      if (found) return found;
    }
    return neighborhoodsForActiveCity[0] || selectedNeighborhood;
  }, [neighborhoodGroups, neighborhoodsForActiveCity, pendingNeighborhoodId, selectedNeighborhood]);

  if (!isOpen) return null;

  const handleCityClick = (cityState: string) => {
    setActiveCity(cityState);
    const group = neighborhoodGroups.find(
      ([c]) => normalizeGeoText(c) === normalizeGeoText(cityState)
    );
    if (group && group[1].length > 0) {
      const stillInCity = group[1].some((n) => n.id === pendingNeighborhoodId);
      if (!stillInCity) {
        setPendingNeighborhoodId(group[1][0].id);
      }
    }
  };

  const handleNeighborhoodTap = (item: Neighborhood) => {
    setPendingNeighborhoodId(item.id);
    if (!isEditingAddress) {
      onSelectNeighborhood(item, true);
    }
  };

  const handleSaveFullAddress = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedStreet = streetAddress.trim();
    const cleanedRef = referencePoint.trim();
    const saved = saveCustomerAddressFields({
      enderecoNumero: cleanedStreet,
      referencia: cleanedRef,
    });
    if (!saved) {
      onToast('Não foi possível salvar o endereço neste aparelho.');
      return;
    }
    onSelectNeighborhood(pendingNeighborhood, false);
    onSavedAddress(
      { enderecoNumero: cleanedStreet, referencia: cleanedRef },
      pendingNeighborhood
    );
    onClose();
    const shortName = extractNeighborhoodShortName(pendingNeighborhood.label);
    onToast(
      cleanedStreet
        ? `Endereço atualizado: ${cleanedStreet} · ${shortName}`
        : `Entrega definida para ${shortName} (${pendingNeighborhood.cityState})`
    );
  };

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isEditingAddress ? 'Endereços de entrega' : 'Cidade e bairro de entrega'}
      className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 popup-backdrop-opening"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] max-h-[88dvh] flex flex-col bg-[#F8F6F2] text-[#241B19] font-['Nunito',sans-serif] rounded-3xl overflow-hidden shadow-2xl border border-[#E9E1DC] popup-card-opening"
      >
        <div className="shrink-0 flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-[#E9E1DC]/80">
          <div>
            <h2 className="text-[20px] leading-[1.2] font-black tracking-[-0.02em] text-[#241B19]">
              {isEditingAddress ? 'Endereço de entrega' : 'Onde vamos entregar?'}
            </h2>
            <p className="mt-1 text-[13px] font-bold text-[#6B625E]">
              {isEditingAddress
                ? 'Escolha cidade, bairro e seu endereço salvo'
                : 'Selecione a cidade e seu bairro'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar seleção de endereço"
            className="w-8 h-8 rounded-full bg-[#F0E9E7] hover:bg-[#E4DAD7] text-[#241B19] flex items-center justify-center shrink-0 transition cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={2.4} />
          </button>
        </div>

        <form
          onSubmit={handleSaveFullAddress}
          className="flex-1 overflow-y-auto no-scrollbar px-5 py-4 space-y-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))]"
        >
          {/* Seletor de cidade */}
          {activeCityOptions.length > 1 && (
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#6B625E] mb-2">
                Cidade
              </p>
              <div className="flex flex-wrap gap-2">
                {activeCityOptions.map((cityState) => {
                  const active = normalizeGeoText(cityState) === normalizeGeoText(activeCity);
                  return (
                    <button
                      key={cityState}
                      type="button"
                      onClick={() => handleCityClick(cityState)}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
                        active
                          ? 'bg-[#C62828] text-white shadow-xs'
                          : 'bg-[#F0E9E7] text-[#241B19] hover:bg-[#E6DCD9]'
                      }`}
                    >
                      {cityState}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Lista de bairros */}
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#6B625E] mb-2">
              Bairros em {activeCity}
            </p>
            <div className="flex flex-col gap-2.5" role="radiogroup" aria-label={`Bairros de ${activeCity}`}>
              {neighborhoodsForActiveCity.map((item) => {
                const isSelected = item.id === pendingNeighborhoodId;
                const shortName = extractNeighborhoodShortName(item.label);
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => handleNeighborhoodTap(item)}
                    className={`w-full min-h-[58px] rounded-[18px] px-4 py-3 flex items-center justify-between gap-3 text-left transition duration-150 active:scale-[0.99] cursor-pointer ${
                      isSelected
                        ? 'bg-white border border-[#C62828] text-[#C62828] shadow-[0_6px_18px_rgba(198,40,40,0.08)]'
                        : 'bg-[#F0E9E7] border border-transparent hover:border-[#C62828]/25 text-[#241B19]'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <MapPin
                        className="w-[18px] h-[18px] text-[#C62828] shrink-0"
                        strokeWidth={2.3}
                        aria-hidden="true"
                      />
                      <span className="text-[14px] font-extrabold truncate">{shortName}</span>
                    </span>
                    <span
                      className={`text-xs shrink-0 whitespace-nowrap ${
                        isSelected
                          ? 'font-extrabold text-[#C62828]'
                          : 'font-bold text-[#6B625E]'
                      }`}
                    >
                      {isSelected ? 'Selecionado ✓' : 'Selecionar'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Edição de Rua/Número e Referência */}
          {isEditingAddress ? (
            <div className="space-y-3 pt-2 border-t border-[#E9E1DC]">
              <div className="space-y-1">
                <label
                  htmlFor="modal-endereco-rua"
                  className="text-[11px] font-extrabold uppercase tracking-wide text-[#6B625E] block"
                >
                  Rua e número
                </label>
                <input
                  id="modal-endereco-rua"
                  type="text"
                  autoComplete="street-address"
                  maxLength={140}
                  value={streetAddress}
                  onChange={(e) => setStreetAddress(e.target.value)}
                  placeholder="Ex.: Rua Principal, 120"
                  className="w-full min-h-[44px] bg-white border border-[#E2D8D2] focus:border-[#C62828] rounded-2xl px-3.5 py-2.5 text-base sm:text-[13px] font-semibold text-[#241B19] placeholder:text-[#8E7F74] outline-none transition"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="modal-endereco-ref"
                  className="text-[11px] font-extrabold uppercase tracking-wide text-[#6B625E] block"
                >
                  Ponto de referência (opcional)
                </label>
                <input
                  id="modal-endereco-ref"
                  type="text"
                  autoComplete="address-line2"
                  maxLength={140}
                  value={referencePoint}
                  onChange={(e) => setReferencePoint(e.target.value)}
                  placeholder="Ex.: Próx. à praça / portão preto"
                  className="w-full min-h-[44px] bg-white border border-[#E2D8D2] focus:border-[#C62828] rounded-2xl px-3.5 py-2.5 text-base sm:text-[13px] font-medium text-[#241B19] placeholder:text-[#8E7F74] outline-none transition"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#D92027] hover:bg-[#B8141A] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition active:scale-[0.98] cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Salvar endereço</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsEditingAddress(true)}
              className="w-full min-h-[42px] px-4 py-2 rounded-2xl bg-white border border-[#E2D8D2] hover:border-[#C62828]/40 text-xs font-extrabold text-[#241B19] transition cursor-pointer"
            >
              + Informar rua, número e referência
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
