import React, { useState } from 'react';
import { Calendar, Lock, RotateCcw, ShieldCheck, Unlock } from 'lucide-react';
import {
  createDefaultRouletteConfig,
  getRouletteAccessStatus,
  RouletteAdminAccess,
  StoreRouletteConfig,
} from '../../types/saboro-modules';
import { saveStoreRouletteAdminAccessFirestore } from '../../firebase';

interface MasterAdminRouletteControlProps {
  storeId: string;
  storeName: string;
  config?: StoreRouletteConfig;
  onChange?: (nextConfig: StoreRouletteConfig) => void;
  onToast?: (message: string) => void;
}

export const MasterAdminRouletteControl: React.FC<MasterAdminRouletteControlProps> = ({
  storeId,
  storeName,
  config,
  onChange,
  onToast,
}) => {
  const [saving, setSaving] = useState(false);
  const currentConfig = config || createDefaultRouletteConfig();
  const adminAccess = currentConfig.adminAccess;
  const status = getRouletteAccessStatus(adminAccess);

  const applyAccessUpdate = async (nextAccess: RouletteAdminAccess, feedbackMsg: string) => {
    setSaving(true);
    const nextConfig: StoreRouletteConfig = {
      ...currentConfig,
      adminAccess: {
        ...nextAccess,
        updatedAt: new Date().toISOString(),
      },
    };
    onChange?.(nextConfig);
    try {
      await saveStoreRouletteAdminAccessFirestore(storeId, nextConfig.adminAccess, currentConfig);
      onToast?.(feedbackMsg);
    } catch {
      onToast?.('Atualizado localmente. Verifique conexão com Firestore para sincronizar.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAllowed = () => {
    const nextAllowed = !adminAccess.isAllowed;
    const defaultExpiry =
      nextAllowed && (!adminAccess.expiresAt || Date.parse(adminAccess.expiresAt) <= Date.now())
        ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        : adminAccess.expiresAt;

    void applyAccessUpdate(
      {
        ...adminAccess,
        isAllowed: nextAllowed,
        expiresAt: nextAllowed ? defaultExpiry : adminAccess.expiresAt,
      },
      nextAllowed
        ? `Roleta liberada para ${storeName}.`
        : `Roleta bloqueada para ${storeName}.`
    );
  };

  const handleExtendDays = (days: number) => {
    const baseMs =
      adminAccess.expiresAt && Date.parse(adminAccess.expiresAt) > Date.now()
        ? Date.parse(adminAccess.expiresAt)
        : Date.now();
    const nextExpiry = new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString();
    void applyAccessUpdate(
      {
        ...adminAccess,
        isAllowed: true,
        expiresAt: nextExpiry,
      },
      `Validade da roleta estendida em +${days} dias para ${storeName}.`
    );
  };

  const expiryLabel = adminAccess.expiresAt
    ? new Date(adminAccess.expiresAt).toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : 'Sem expiração definida';

  return (
    <div className="rounded-xl border border-[#E9DCC8] bg-[#FAF7F2] p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1F1A17]">
            <ShieldCheck className="h-4 w-4 text-[#C62F2B] shrink-0" />
            <span className="truncate">Roleta de Cupons (Ads / Destaque)</span>
          </div>
          <p className="text-[11px] text-[#6B5D52] mt-0.5">
            Status: <span className={`font-bold ${
              status === 'Liberada'
                ? 'text-emerald-700'
                : status === 'Vencida'
                  ? 'text-amber-700'
                  : 'text-[#8C7B6E]'
            }`}>{status}</span>
            <span aria-hidden="true"> · </span>
            <span className="tabular-nums">Validade: {expiryLabel}</span>
          </p>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={handleToggleAllowed}
          className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60 ${
            adminAccess.isAllowed
              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
              : 'bg-white border border-[#D8C9B4] text-[#1F1A17] hover:bg-[#F3ECE0]'
          }`}
        >
          {adminAccess.isAllowed ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
          {adminAccess.isAllowed ? 'Roleta Liberada' : 'Liberar Roleta'}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-[#6B5D52] inline-flex items-center gap-1 mr-1">
          <Calendar className="h-3.5 w-3.5" />
          Estender acesso:
        </span>
        {[7, 15, 30].map((days) => (
          <button
            key={days}
            type="button"
            disabled={saving}
            onClick={() => handleExtendDays(days)}
            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white border border-[#E2D4BF] text-xs font-semibold text-[#1F1A17] hover:border-[#C62F2B] hover:text-[#C62F2B] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 tabular-nums"
          >
            +{days} dias
          </button>
        ))}
        {adminAccess.isAllowed && adminAccess.expiresAt && (
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void applyAccessUpdate(
                { ...adminAccess, isAllowed: false },
                `Acesso da roleta pausado para ${storeName}.`
              )
            }
            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50 transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RotateCcw className="h-3 w-3" />
            Bloquear
          </button>
        )}
      </div>
    </div>
  );
};
