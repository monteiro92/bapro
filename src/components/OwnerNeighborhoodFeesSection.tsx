import React, { useMemo, useState } from 'react';
import { Check, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';
import { formatBRL, NEIGHBORHOODS, normalizeGeoText } from '../data/saboroData';
import { StoreNeighborhoodFee } from '../types/saboro';

export interface OwnerNeighborhoodFeesSectionProps {
  storeName: string;
  storeCity: string;
  entries: StoreNeighborhoodFee[];
  baseDeliveryFee: number;
  onChangeEntries: (nextEntries: StoreNeighborhoodFee[]) => void;
  onToast: (msg: string) => void;
}

export const OwnerNeighborhoodFeesSection: React.FC<OwnerNeighborhoodFeesSectionProps> = ({
  storeName,
  storeCity,
  entries,
  baseDeliveryFee,
  onChangeEntries,
  onToast,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [neighborhoodName, setNeighborhoodName] = useState('');
  const [cityState, setCityState] = useState(storeCity || 'Redenção - PA');
  const [isFree, setIsFree] = useState(false);
  const [feeInput, setFeeInput] = useState('5.00');

  const cityOptions = useMemo(() => {
    const base = new Set(['Redenção - PA', 'Balsas - MA', 'Riachão - MA']);
    if (storeCity) base.add(storeCity);
    return Array.from(base);
  }, [storeCity]);

  const quickNeighborhoods = useMemo(() => {
    const forCity = NEIGHBORHOODS.filter(
      (n) => normalizeGeoText(n.cityState) === normalizeGeoText(cityState)
    );
    const list = forCity.length > 0 ? forCity : NEIGHBORHOODS;
    return list.map((n) => n.label.split(',')[0].trim());
  }, [cityState]);

  const resetForm = () => {
    setEditingId(null);
    setNeighborhoodName('');
    setCityState(storeCity || 'Redenção - PA');
    setIsFree(false);
    setFeeInput('5.00');
  };

  const handleEdit = (entry: StoreNeighborhoodFee) => {
    setEditingId(entry.id);
    setNeighborhoodName(entry.neighborhood);
    setCityState(entry.cityState || storeCity || 'Redenção - PA');
    setIsFree(entry.isFree);
    setFeeInput(entry.isFree ? '0.00' : entry.fee.toFixed(2));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNeighborhood = neighborhoodName.trim();
    if (!cleanNeighborhood) {
      onToast('Informe o nome do bairro.');
      return;
    }

    const parsedFee = isFree ? 0 : parseFloat(feeInput.replace(',', '.'));
    if (!isFree && (Number.isNaN(parsedFee) || parsedFee < 0)) {
      onToast('Informe um valor de taxa válido.');
      return;
    }

    const roundedFee = isFree || parsedFee === 0 ? 0 : Math.round(parsedFee * 100) / 100;
    const effectiveFree = isFree || roundedFee === 0;

    if (editingId) {
      const updated = entries.map((item) =>
        item.id === editingId
          ? {
              ...item,
              neighborhood: cleanNeighborhood,
              cityState,
              fee: roundedFee,
              isFree: effectiveFree,
            }
          : item
      );
      onChangeEntries(updated);
      onToast(`Taxa de ${cleanNeighborhood} atualizada!`);
      resetForm();
      return;
    }

    const existingIndex = entries.findIndex(
      (item) =>
        normalizeGeoText(item.neighborhood) === normalizeGeoText(cleanNeighborhood) &&
        normalizeGeoText(item.cityState) === normalizeGeoText(cityState)
    );

    if (existingIndex >= 0) {
      const updated = entries.map((item, idx) =>
        idx === existingIndex
          ? { ...item, neighborhood: cleanNeighborhood, fee: roundedFee, isFree: effectiveFree }
          : item
      );
      onChangeEntries(updated);
      onToast(`Taxa de ${cleanNeighborhood} atualizada!`);
      resetForm();
      return;
    }

    const created: StoreNeighborhoodFee = {
      id: `nb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      neighborhood: cleanNeighborhood,
      cityState,
      fee: roundedFee,
      isFree: effectiveFree,
    };
    onChangeEntries([created, ...entries]);
    onToast(
      effectiveFree
        ? `${cleanNeighborhood} adicionado com Entrega Grátis!`
        : `${cleanNeighborhood} adicionado (${formatBRL(roundedFee)})!`
    );
    resetForm();
  };

  const handleToggleFree = (entryId: string) => {
    const next = entries.map((item) => {
      if (item.id !== entryId) return item;
      const nextFree = !item.isFree;
      return {
        ...item,
        isFree: nextFree,
        fee: nextFree ? 0 : item.fee > 0 ? item.fee : 5,
      };
    });
    onChangeEntries(next);
    onToast('Taxa do bairro atualizada no App Cliente!');
  };

  const handleDelete = (entryId: string) => {
    if (editingId === entryId) resetForm();
    onChangeEntries(entries.filter((item) => item.id !== entryId));
    onToast('Bairro removido da tabela da loja.');
  };

  return (
    <section className="space-y-4">
      <form
        onSubmit={handleSubmit}
        className={`bg-white rounded-[20px] p-4 sm:p-5 border shadow-xs space-y-3.5 transition ${
          editingId ? 'border-amber-300 ring-2 ring-amber-100' : 'border-gray-200/80'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-gray-950 inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#D92027]" />
              <span>{editingId ? 'Editar Bairro & Taxa' : 'Cadastrar Bairro & Taxa de Entrega'}</span>
            </h3>
            <p className="text-[11px] text-gray-500 mt-0.5">
              {storeName} · Taxa padrão fora da lista:{' '}
              <strong>{baseDeliveryFee === 0 ? 'Grátis' : formatBRL(baseDeliveryFee)}</strong>
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold inline-flex items-center gap-1 transition"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancelar</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {quickNeighborhoods.map((label) => (
            <button
              key={label}
              type="button"
              onClick={() => setNeighborhoodName(label)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                normalizeGeoText(neighborhoodName) === normalizeGeoText(label)
                  ? 'bg-[#D92027] text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              + {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={neighborhoodName}
            onChange={(e) => setNeighborhoodName(e.target.value)}
            placeholder="Nome do bairro (ex: Potosi) *"
            maxLength={60}
            className="px-4 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-semibold focus:outline-none focus:border-[#D92027]"
          />

          <select
            value={cityState}
            onChange={(e) => setCityState(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-bold bg-white focus:outline-none focus:border-[#D92027]"
          >
            {cityOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsFree((prev) => !prev)}
              className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold transition shrink-0 ${
                isFree
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {isFree ? '✓ Entrega Grátis' : 'Entrega Grátis'}
            </button>

            {!isFree && (
              <input
                type="number"
                step="0.50"
                min="0"
                value={feeInput}
                onChange={(e) => setFeeInput(e.target.value)}
                placeholder="Taxa R$"
                required={!isFree}
                className="w-full min-w-0 px-3 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-bold tabular-nums focus:outline-none focus:border-[#D92027]"
              />
            )}
          </div>
        </div>

        <button
          type="submit"
          className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 rounded-xl bg-[#D92027] hover:bg-red-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition"
        >
          {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{editingId ? 'Salvar Bairro' : 'Adicionar Bairro'}</span>
        </button>
      </form>

      {entries.length === 0 ? (
        <div className="bg-white rounded-[20px] p-8 text-center text-xs text-gray-500 border border-gray-200/80">
          Nenhum bairro personalizado cadastrado ainda. Os bairros padrão usam a taxa da loja ({baseDeliveryFee === 0 ? 'Grátis' : formatBRL(baseDeliveryFee)}).
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="bg-white rounded-2xl p-4 border border-gray-200/80 shadow-xs flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-gray-900 truncate">
                  📍 {entry.neighborhood}
                </p>
                <p className="text-[11px] font-semibold text-gray-500">
                  {entry.cityState}
                </p>
                <p
                  className={`text-xs font-extrabold mt-1 tabular-nums ${
                    entry.isFree || entry.fee === 0 ? 'text-emerald-600' : 'text-[#D92027]'
                  }`}
                >
                  {entry.isFree || entry.fee === 0 ? 'Entrega Grátis' : formatBRL(entry.fee)}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleFree(entry.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold transition ${
                    entry.isFree || entry.fee === 0
                      ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {entry.isFree || entry.fee === 0 ? 'Grátis ✓' : 'Deixar grátis'}
                </button>
                <button
                  type="button"
                  onClick={() => handleEdit(entry)}
                  aria-label={`Editar ${entry.neighborhood}`}
                  className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 transition"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(entry.id)}
                  aria-label={`Remover ${entry.neighborhood}`}
                  className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-[#D92027] transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
