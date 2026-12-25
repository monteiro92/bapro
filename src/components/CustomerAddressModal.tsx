import React, { useEffect, useMemo, useState } from 'react';
import { Briefcase, Check, Home, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';
import { extractNeighborhoodShortName, formatBRL, normalizeGeoText } from '../data/saboroData';
import { auth, saveUserCloudProfilePatch } from '../firebase';
import type { Neighborhood, Restaurant } from '../types/saboro';

export const CUSTOMER_ADDRESS_STORAGE_KEY = 'saboro_checkout_customer_v1';
export const SAVED_ADDRESSES_STORAGE_KEY = 'saboro_saved_addresses_v1';

export interface SavedCustomerAddressFields {
  nome?: string;
  whatsapp?: string;
  enderecoNumero?: string;
  referencia?: string;
}

export interface SavedCustomerAddress {
  id: string;
  label: string;
  cityState: string;
  neighborhoodId: string;
  neighborhoodLabel: string;
  streetAddress: string;
  referencePoint?: string;
}

const ADDRESS_LABEL_PRESETS = ['Casa', 'Trabalho', 'Outro'] as const;

let memoryCustomerAddressFields: SavedCustomerAddressFields = {};
const memorySavedAddressesByScope = new Map<string, SavedCustomerAddress[]>();

export function hydrateCustomerCloudAddressState(data: {
  uid?: string | null;
  checkoutCustomer?: SavedCustomerAddressFields;
  savedAddresses?: SavedCustomerAddress[];
}): void {
  if (data.checkoutCustomer && typeof data.checkoutCustomer === 'object') {
    memoryCustomerAddressFields = { ...data.checkoutCustomer };
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('saboro:customer-address-updated', { detail: memoryCustomerAddressFields })
      );
    }
  }
  if (Array.isArray(data.savedAddresses)) {
    const scope = data.uid || 'guest';
    memorySavedAddressesByScope.set(scope, data.savedAddresses);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('saboro:saved-addresses-updated'));
    }
  }
}

export function loadSavedCustomerAddressFields(): SavedCustomerAddressFields {
  return { ...memoryCustomerAddressFields };
}

export function saveCustomerAddressFields(partial: SavedCustomerAddressFields): boolean {
  const next: SavedCustomerAddressFields = {
    ...memoryCustomerAddressFields,
    ...partial,
  };
  memoryCustomerAddressFields = next;
  const uid = auth.currentUser?.uid;
  if (uid) {
    void saveUserCloudProfilePatch(uid, { checkoutCustomer: next });
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('saboro:customer-address-updated', { detail: next }));
  }
  return true;
}

function getScopedAddressesKey(uid?: string | null): string {
  return uid || 'guest';
}

export function loadSavedCustomerAddresses(
  fallbackNeighborhood: Neighborhood,
  uid?: string | null
): SavedCustomerAddress[] {
  const scope = getScopedAddressesKey(uid);
  const saved = memorySavedAddressesByScope.get(scope);
  if (Array.isArray(saved) && saved.length > 0) {
    return saved;
  }
  const legacyStreet = memoryCustomerAddressFields.enderecoNumero?.trim() || '';
  if (legacyStreet) {
    return [
      {
        id: 'migrated-legacy-address',
        label: 'Casa',
        cityState: fallbackNeighborhood.cityState,
        neighborhoodId: fallbackNeighborhood.id,
        neighborhoodLabel: fallbackNeighborhood.label,
        streetAddress: legacyStreet,
        referencePoint: memoryCustomerAddressFields.referencia?.trim() || '',
      },
    ];
  }
  return [];
}

export function saveCustomerAddressesList(
  addresses: SavedCustomerAddress[],
  uid?: string | null
): boolean {
  const scope = getScopedAddressesKey(uid);
  memorySavedAddressesByScope.set(scope, addresses);
  const targetUid = uid || auth.currentUser?.uid;
  if (targetUid && auth.currentUser?.uid === targetUid) {
    void saveUserCloudProfilePatch(targetUid, { savedAddresses: addresses });
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('saboro:saved-addresses-updated'));
  }
  return true;
}

interface NeighborhoodStoreMeta {
  feeLabel: string;
  etaLabel: string;
}

function getNeighborhoodStoreMeta(
  item: Neighborhood,
  stores: Restaurant[]
): NeighborhoodStoreMeta | null {
  if (!Array.isArray(stores) || stores.length === 0) return null;
  const targetShort = normalizeGeoText(extractNeighborhoodShortName(item.label));
  const targetCity = normalizeGeoText(item.cityState);

  let matchedCount = 0;
  let hasFree = false;
  let minFee: number | null = null;
  let maxFee: number | null = null;
  const etas: string[] = [];

  for (const store of stores) {
    if (!Array.isArray(store.neighborhoodFees) || store.neighborhoodFees.length === 0) continue;
    const match = store.neighborhoodFees.find((entry) => {
      const entryShort = normalizeGeoText(entry.neighborhood || '');
      const entryCity = normalizeGeoText(entry.cityState || store.city || '');
      return entryShort === targetShort && (!entryCity || entryCity === targetCity);
    });
    if (!match) continue;

    matchedCount += 1;
    const feeValue = match.isFree ? 0 : Number(match.fee);
    if (Number.isFinite(feeValue) && feeValue >= 0) {
      if (feeValue === 0) hasFree = true;
      minFee = minFee === null ? feeValue : Math.min(minFee, feeValue);
      maxFee = maxFee === null ? feeValue : Math.max(maxFee, feeValue);
    }
    const cleanEta = typeof store.eta === 'string' ? store.eta.trim() : '';
    if (cleanEta && !etas.includes(cleanEta)) {
      etas.push(cleanEta);
    }
  }

  if (matchedCount === 0) return null;

  let feeLabel = '';
  if (minFee !== null) {
    if (hasFree && maxFee === 0) {
      feeLabel = 'Grátis';
    } else if (hasFree) {
      feeLabel = 'Grátis+';
    } else if (maxFee !== null && maxFee > minFee) {
      feeLabel = `a partir de ${formatBRL(minFee)}`;
    } else {
      feeLabel = formatBRL(minFee);
    }
  }

  const etaLabel = etas.length === 1 ? etas[0] : '';
  if (!feeLabel && !etaLabel) return null;
  return { feeLabel, etaLabel };
}

function getAddressLabelIcon(label: string) {
  const normalized = normalizeGeoText(label);
  if (normalized.includes('casa')) return Home;
  if (normalized.includes('trabalho') || normalized.includes('escritorio')) return Briefcase;
  return MapPin;
}

interface CustomerAddressModalProps {
  isOpen: boolean;
  userUid?: string | null;
  selectedNeighborhood: Neighborhood;
  neighborhoodGroups: [string, Neighborhood[]][];
  stores: Restaurant[];
  onClose: () => void;
  onSelectNeighborhood: (neighborhood: Neighborhood, closeAfter?: boolean) => void;
  onSavedAddress: (fields: SavedCustomerAddressFields, neighborhood: Neighborhood, label?: string) => void;
  onToast: (msg: string) => void;
}

export const CustomerAddressModal: React.FC<CustomerAddressModalProps> = ({
  isOpen,
  userUid = null,
  selectedNeighborhood,
  neighborhoodGroups,
  stores,
  onClose,
  onSelectNeighborhood,
  onSavedAddress,
  onToast,
}) => {
  const [savedAddresses, setSavedAddresses] = useState<SavedCustomerAddress[]>([]);
  const [activeCity, setActiveCity] = useState('');
  const [pendingNeighborhoodId, setPendingNeighborhoodId] = useState('');
  const [addressLabel, setAddressLabel] = useState<string>('Casa');
  const [streetAddress, setStreetAddress] = useState('');
  const [referencePoint, setReferencePoint] = useState('');
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeCityOptions = useMemo(
    () => neighborhoodGroups.map(([cityState]) => cityState),
    [neighborhoodGroups]
  );

  const resolveValidCity = (candidate: string): string => {
    if (activeCityOptions.length === 0) return '';
    const norm = normalizeGeoText(candidate);
    const match = activeCityOptions.find((city) => normalizeGeoText(city) === norm);
    return match || activeCityOptions[0];
  };

  useEffect(() => {
    if (!isOpen) {
      setConfirmDeleteId(null);
      return;
    }
    const list = loadSavedCustomerAddresses(selectedNeighborhood, userUid);
    setSavedAddresses(list);
    setEditingAddressId(null);
    setConfirmDeleteId(null);

    const nextCity = resolveValidCity(selectedNeighborhood.cityState);
    const sameCityAsSelected =
      normalizeGeoText(nextCity) === normalizeGeoText(selectedNeighborhood.cityState);

    if (list.length === 0) {
      setShowForm(true);
      setActiveCity(nextCity);
      setPendingNeighborhoodId(sameCityAsSelected ? selectedNeighborhood.id : '');
      const savedFields = loadSavedCustomerAddressFields();
      setStreetAddress(savedFields.enderecoNumero || '');
      setReferencePoint(savedFields.referencia || '');
      setAddressLabel('Casa');
    } else {
      setShowForm(false);
      setActiveCity(nextCity);
      setPendingNeighborhoodId('');
      setStreetAddress('');
      setReferencePoint('');
      setAddressLabel('Casa');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, selectedNeighborhood, userUid]);

  useEffect(() => {
    if (!isOpen || activeCityOptions.length === 0) return;
    const isCurrentActive = activeCityOptions.some(
      (city) => normalizeGeoText(city) === normalizeGeoText(activeCity)
    );
    if (!isCurrentActive) {
      setActiveCity(activeCityOptions[0]);
      setPendingNeighborhoodId('');
    }
  }, [isOpen, activeCityOptions, activeCity]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const neighborhoodsForActiveCity = useMemo(() => {
    if (!activeCity) return [];
    const match = neighborhoodGroups.find(
      ([cityState]) => normalizeGeoText(cityState) === normalizeGeoText(activeCity)
    );
    return match ? match[1] : [];
  }, [neighborhoodGroups, activeCity]);

  const pendingNeighborhood = useMemo(() => {
    if (!pendingNeighborhoodId) return null;
    return neighborhoodsForActiveCity.find((item) => item.id === pendingNeighborhoodId) || null;
  }, [neighborhoodsForActiveCity, pendingNeighborhoodId]);

  const neighborhoodMetaMap = useMemo(() => {
    const map = new Map<string, NeighborhoodStoreMeta | null>();
    for (const item of neighborhoodsForActiveCity) {
      map.set(item.id, getNeighborhoodStoreMeta(item, stores));
    }
    return map;
  }, [neighborhoodsForActiveCity, stores]);

  if (!isOpen) return null;

  const canSave = Boolean(
    activeCity.trim() && pendingNeighborhood && streetAddress.trim().length > 0
  );

  const handleStartAdd = () => {
    setEditingAddressId(null);
    setAddressLabel('Casa');
    setActiveCity(resolveValidCity(selectedNeighborhood.cityState));
    setPendingNeighborhoodId('');
    setStreetAddress('');
    setReferencePoint('');
    setConfirmDeleteId(null);
    setShowForm(true);
  };

  const handleStartEdit = (addr: SavedCustomerAddress) => {
    const nextCity = resolveValidCity(addr.cityState);
    const sameCity = normalizeGeoText(nextCity) === normalizeGeoText(addr.cityState);
    setEditingAddressId(addr.id);
    setAddressLabel(addr.label || 'Casa');
    setActiveCity(nextCity);
    setPendingNeighborhoodId(sameCity ? addr.neighborhoodId : '');
    setStreetAddress(addr.streetAddress);
    setReferencePoint(addr.referencePoint || '');
    setConfirmDeleteId(null);
    setShowForm(true);
  };

  const handleSelectSavedAddress = (addr: SavedCustomerAddress) => {
    const matchedNeighborhood =
      neighborhoodGroups
        .flatMap(([, list]) => list)
        .find((item) => item.id === addr.neighborhoodId) || {
        id: addr.neighborhoodId,
        label: addr.neighborhoodLabel || addr.cityState,
        cityState: addr.cityState,
        extraFee: 0,
      };
    const fields: SavedCustomerAddressFields = {
      enderecoNumero: addr.streetAddress,
      referencia: addr.referencePoint || '',
    };
    saveCustomerAddressFields(fields);
    onSelectNeighborhood(matchedNeighborhood, false);
    onSavedAddress(fields, matchedNeighborhood, addr.label);
    onClose();
    onToast(
      `Entrega definida: ${addr.label} · ${extractNeighborhoodShortName(matchedNeighborhood.label)}`
    );
  };

  const handleDeleteAddress = (id: string) => {
    const next = savedAddresses.filter((item) => item.id !== id);
    if (!saveCustomerAddressesList(next, userUid)) {
      onToast('Não foi possível excluir o endereço.');
      return;
    }
    setSavedAddresses(next);
    setConfirmDeleteId(null);
    if (editingAddressId === id) {
      setEditingAddressId(null);
      setStreetAddress('');
      setReferencePoint('');
      setPendingNeighborhoodId('');
    }
    if (next.length === 0) {
      setShowForm(true);
    }
    onToast('Endereço removido.');
  };

  // Regra 1: Ao trocar de cidade, NÃO pré-seleciona nenhum bairro.
  const handleCityClick = (cityState: string) => {
    if (normalizeGeoText(cityState) === normalizeGeoText(activeCity)) return;
    setActiveCity(cityState);
    setPendingNeighborhoodId('');
  };

  const handleSaveFullAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave || !pendingNeighborhood) return;

    const cleanedLabel = addressLabel.trim().slice(0, 32) || 'Endereço';
    const cleanedStreet = streetAddress.trim();
    const cleanedRef = referencePoint.trim();

    const newRecord: SavedCustomerAddress = {
      id: editingAddressId || `addr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: cleanedLabel,
      cityState: pendingNeighborhood.cityState,
      neighborhoodId: pendingNeighborhood.id,
      neighborhoodLabel: pendingNeighborhood.label,
      streetAddress: cleanedStreet,
      referencePoint: cleanedRef,
    };

    const nextList = editingAddressId
      ? savedAddresses.map((item) => (item.id === editingAddressId ? newRecord : item))
      : [newRecord, ...savedAddresses];

    if (!saveCustomerAddressesList(nextList, userUid)) {
      onToast('Não foi possível salvar o endereço neste aparelho.');
      return;
    }

    const fields: SavedCustomerAddressFields = {
      enderecoNumero: cleanedStreet,
      referencia: cleanedRef,
    };
    saveCustomerAddressFields(fields);
    setSavedAddresses(nextList);
    onSelectNeighborhood(pendingNeighborhood, false);
    onSavedAddress(fields, pendingNeighborhood, cleanedLabel);
    onClose();
    const shortName = extractNeighborhoodShortName(pendingNeighborhood.label);
    onToast(`Endereço salvo: ${cleanedLabel} · ${shortName}`);
  };

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Endereço de entrega"
      className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 popup-backdrop-opening"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[420px] max-h-[88dvh] flex flex-col bg-[#F8F6F2] text-[#241B19] font-['Nunito',sans-serif] rounded-3xl overflow-hidden shadow-2xl border border-[#E9E1DC] popup-card-opening"
      >
        {/* Cabeçalho fixo */}
        <div className="shrink-0 flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-[#E9E1DC]">
          <div>
            <h2 className="text-[20px] leading-[1.2] font-black tracking-[-0.02em] text-[#241B19]">
              Endereço de entrega
            </h2>
            <p className="mt-1 text-[13px] font-bold text-[#6B625E]">
              Gerencie seus endereços ou escolha um novo local
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de endereço de entrega"
            className="w-8 h-8 rounded-full bg-[#F0E9E7] hover:bg-[#E4DAD7] text-[#241B19] flex items-center justify-center shrink-0 transition cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={2.4} />
          </button>
        </div>

        {/* Corpo rolável */}
        <form
          id="saboro-address-form"
          onSubmit={handleSaveFullAddress}
          className="flex-1 overflow-y-auto no-scrollbar px-5 py-4 space-y-5"
        >
          {/* 4. Endereços salvos no topo */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#6B625E]">
                Endereços salvos
              </p>
              <button
                type="button"
                onClick={handleStartAdd}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white border border-[#E2D8D2] hover:border-[#C62828]/50 text-[11px] font-extrabold text-[#C62828] transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2.4} />
                <span>Adicionar endereço</span>
              </button>
            </div>

            {savedAddresses.length > 0 ? (
              <div className="space-y-2">
                {savedAddresses.map((addr) => {
                  const Icon = getAddressLabelIcon(addr.label);
                  const shortNeighborhood = extractNeighborhoodShortName(addr.neighborhoodLabel);
                  const isActive =
                    addr.neighborhoodId === selectedNeighborhood.id &&
                    normalizeGeoText(addr.streetAddress) ===
                      normalizeGeoText(loadSavedCustomerAddressFields().enderecoNumero || '');
                  const isConfirmingDelete = confirmDeleteId === addr.id;

                  return (
                    <div
                      key={addr.id}
                      className={`rounded-2xl border p-3 transition ${
                        isActive
                          ? 'bg-white border-[#C62828] shadow-[0_4px_14px_rgba(198,40,40,0.08)]'
                          : 'bg-[#F0E9E7]/85 border-transparent'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelectSavedAddress(addr)}
                          className="flex-1 min-w-0 flex items-start gap-2.5 text-left cursor-pointer"
                        >
                          <span
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                              isActive
                                ? 'bg-[#C62828]/10 text-[#C62828]'
                                : 'bg-white text-[#6B625E]'
                            }`}
                          >
                            <Icon className="w-4 h-4" strokeWidth={2.1} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="text-[13px] font-extrabold text-[#241B19] truncate">
                                {addr.label}
                              </span>
                              {isActive && (
                                <span className="text-[10px] font-extrabold text-[#C62828] bg-[#FFF0F0] px-1.5 py-0.5 rounded-full shrink-0">
                                  Ativo
                                </span>
                              )}
                            </span>
                            <span className="block text-xs font-semibold text-[#5C534F] truncate">
                              {addr.streetAddress}
                            </span>
                            <span className="block text-[11px] font-medium text-[#756B67] truncate">
                              {shortNeighborhood} · {addr.cityState}
                            </span>
                          </span>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(addr)}
                            aria-label={`Editar endereço ${addr.label}`}
                            className="w-8 h-8 rounded-full hover:bg-white text-[#6B625E] hover:text-[#241B19] flex items-center justify-center transition cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" strokeWidth={2.2} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteId(isConfirmingDelete ? null : addr.id)
                            }
                            aria-label={`Excluir endereço ${addr.label}`}
                            className="w-8 h-8 rounded-full hover:bg-white text-[#6B625E] hover:text-[#C62828] flex items-center justify-center transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={2.2} />
                          </button>
                        </div>
                      </div>

                      {isConfirmingDelete && (
                        <div className="mt-2.5 pt-2.5 border-t border-[#E2D8D2] flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#6B625E]">
                            Excluir &ldquo;{addr.label}&rdquo;?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1 rounded-full bg-white text-[11px] font-bold text-[#6B625E] cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAddress(addr.id)}
                              className="px-2.5 py-1 rounded-full bg-[#C62828] text-[11px] font-extrabold text-white cursor-pointer"
                            >
                              Excluir
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs font-medium text-[#756B67] bg-[#F0E9E7]/65 rounded-2xl px-3.5 py-3">
                Nenhum endereço salvo ainda. Preencha os campos abaixo para adicionar.
              </p>
            )}
          </div>

          {/* Formulário de novo / edição */}
          {showForm && (
            <div className="space-y-4 pt-3 border-t border-[#E9E1DC]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-[#241B19]">
                  {editingAddressId ? 'Editar endereço' : 'Novo endereço'}
                </p>
                {savedAddresses.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      setEditingAddressId(null);
                    }}
                    className="text-[11px] font-bold text-[#756B67] hover:text-[#241B19] cursor-pointer"
                  >
                    Fechar formulário
                  </button>
                )}
              </div>

              {/* Rótulo (Casa, Trabalho, Outro) */}
              <div className="space-y-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#6B625E]">
                  Identificação
                </p>
                <div className="flex flex-wrap gap-2">
                  {ADDRESS_LABEL_PRESETS.map((preset) => {
                    const active = normalizeGeoText(addressLabel) === normalizeGeoText(preset);
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAddressLabel(preset)}
                        className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-extrabold transition cursor-pointer ${
                          active
                            ? 'bg-[#241B19] text-white'
                            : 'bg-[#F0E9E7] text-[#241B19] hover:bg-[#E4DAD7]'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  maxLength={32}
                  value={addressLabel}
                  onChange={(e) => setAddressLabel(e.target.value)}
                  placeholder="Ex.: Casa, Trabalho, Faculdade"
                  className="w-full min-h-[40px] bg-white border border-[#E2D8D2] focus:border-[#C62828] rounded-2xl px-3.5 py-2 text-base sm:text-[13px] font-semibold text-[#241B19] placeholder:text-[#8E7F74] outline-none transition"
                />
              </div>

              {/* 1. Seletor de Cidade */}
              <div className="space-y-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#6B625E]">
                  Cidade *
                </p>
                <div className="flex flex-wrap gap-2">
                  {activeCityOptions.map((cityState) => {
                    const active = normalizeGeoText(cityState) === normalizeGeoText(activeCity);
                    return (
                      <button
                        key={cityState}
                        type="button"
                        onClick={() => handleCityClick(cityState)}
                        className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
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

              {/* 2 & 5. Bairros compactos lado a lado com quebra de linha + taxa/prazo reais da loja */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#6B625E]">
                    Bairro *
                  </p>
                  {!pendingNeighborhoodId && activeCity && (
                    <span className="text-[11px] font-bold text-[#C62828]">
                      Selecione um bairro
                    </span>
                  )}
                </div>
                <div
                  className="flex flex-wrap gap-2"
                  role="radiogroup"
                  aria-label={`Bairros de ${activeCity}`}
                >
                  {neighborhoodsForActiveCity.map((item) => {
                    const isSelected = item.id === pendingNeighborhoodId;
                    const shortName = extractNeighborhoodShortName(item.label);
                    const meta = neighborhoodMetaMap.get(item.id) || null;
                    const metaText = meta
                      ? [meta.feeLabel, meta.etaLabel].filter(Boolean).join(' · ')
                      : '';

                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setPendingNeighborhoodId(item.id)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-2xl border text-left transition active:scale-[0.98] cursor-pointer ${
                          isSelected
                            ? 'bg-white border-[#C62828] text-[#C62828] shadow-[0_3px_10px_rgba(198,40,40,0.1)]'
                            : 'bg-[#F0E9E7] border-transparent hover:border-[#C62828]/30 text-[#241B19]'
                        }`}
                      >
                        <span className="block text-xs font-extrabold leading-tight whitespace-nowrap">
                          {shortName}
                        </span>
                        {metaText && (
                          <span
                            className={`block text-[10px] font-bold leading-tight mt-0.5 whitespace-nowrap ${
                              isSelected ? 'text-[#C62828]/85' : 'text-[#6B625E]'
                            }`}
                          >
                            {metaText}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Rua e número + referência */}
              <div className="space-y-3">
                <div className="space-y-1">
                  <label
                    htmlFor="modal-endereco-rua"
                    className="text-[11px] font-extrabold uppercase tracking-wide text-[#6B625E] block"
                  >
                    Rua e número *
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
              </div>
            </div>
          )}
        </form>

        {/* 3. Rodapé fixo com botão Salvar endereço */}
        {showForm && (
          <div className="shrink-0 border-t border-[#E9E1DC] bg-[#F8F6F2] px-5 pt-3 pb-[calc(14px+env(safe-area-inset-bottom,0px))]">
            <button
              type="submit"
              form="saboro-address-form"
              disabled={!canSave}
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#D92027] hover:bg-[#B8141A] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition active:scale-[0.98] cursor-pointer disabled:opacity-45 disabled:hover:bg-[#D92027] disabled:cursor-not-allowed disabled:active:scale-100"
            >
              <Check className="w-4 h-4" />
              <span>Salvar endereço</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
