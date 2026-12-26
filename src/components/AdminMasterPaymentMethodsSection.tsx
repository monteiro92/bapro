import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AdPaymentMethodsConfig, TurbinarMasterPricing } from '../types/saboro';
import { formatBRL } from '../data/saboroData';

interface AuditLogItem {
  id: string;
  actorEmail?: string;
  action: string;
  targetId?: string;
  details?: Record<string, unknown>;
  createdAt?: string;
}

interface AdminMasterPaymentMethodsSectionProps {
  authUser: User | null;
  onToast: (msg: string) => void;
  onPricingSaved?: (pricing: TurbinarMasterPricing) => void;
}

const ACTION_LABELS: Record<string, string> = {
  ad_payment_config_updated: 'Formas de pagamento atualizadas',
  ad_pricing_updated: 'Preços de anúncios atualizados',
  manual_pix_submitted: 'Comprovante Pix manual enviado',
  manual_pix_approved: 'Pix manual confirmado e ativado',
  manual_pix_rejected: 'Pix manual recusado',
  ad_expired_auto: 'Anúncio vencido desativado',
};

export const AdminMasterPaymentMethodsSection: React.FC<AdminMasterPaymentMethodsSectionProps> = ({
  authUser,
  onToast,
  onPricingSaved,
}) => {
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savingPricing, setSavingPricing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [config, setConfig] = useState<AdPaymentMethodsConfig>({
    asaasEnabled: true,
    manualPixEnabled: false,
    pixKey: '',
    receiverName: '',
    allowedPeriodsDays: [2, 7, 15, 30],
    updatedAt: null,
    updatedByEmail: null,
  });

  const [pixKeyInput, setPixKeyInput] = useState('');
  const [receiverNameInput, setReceiverNameInput] = useState('');
  const [newPeriodInput, setNewPeriodInput] = useState('');
  const [allowedPeriods, setAllowedPeriods] = useState<number[]>([2, 7, 15, 30]);

  const [confirmToggle, setConfirmToggle] = useState<{
    method: 'asaas' | 'manual_pix';
    nextEnabled: boolean;
  } | null>(null);

  const [pricingForm, setPricingForm] = useState({
    story48hPrice: '',
    cardPrice: '',
    cardDurationDays: '7',
    bannerPrice: '',
    fomePrice: '',
    vitrinePrice: '',
    packageDiscountPct: '25',
  });

  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [periodsDirty, setPeriodsDirty] = useState(false);

  const receiverInputRef = useRef<HTMLInputElement | null>(null);
  const pixSectionRef = useRef<HTMLDivElement | null>(null);
  const confirmBoxRef = useRef<HTMLDivElement | null>(null);

  const isAsaasOnlyActive = config.asaasEnabled && !config.manualPixEnabled;
  const isManualPixOnlyActive = config.manualPixEnabled && !config.asaasEnabled;
  const isPixDraftReady =
    receiverNameInput.trim().length >= 3 && pixKeyInput.trim().length >= 5;

  const focusPixSetupFields = () => {
    pixSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      receiverInputRef.current?.focus();
    }, 220);
  };

  useEffect(() => {
    if (confirmToggle) {
      window.setTimeout(() => {
        confirmBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  }, [confirmToggle]);

  const loadData = useCallback(async (opts?: { silent?: boolean }) => {
    if (!authUser) return;
    const silent = opts?.silent === true;
    if (!silent) {
      setLoading(true);
      setErrorMsg(null);
    }
    try {
      const token = await authUser.getIdToken();
      const resp = await fetch('/api/admin/ads/payment-config', {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Firebase-Auth': token,
        },
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || 'Não foi possível carregar as formas de pagamento.');
      }
      const cfg: AdPaymentMethodsConfig = data.config || {
        asaasEnabled: true,
        manualPixEnabled: false,
        pixKey: '',
        receiverName: '',
        allowedPeriodsDays: [2, 7, 15, 30],
      };
      setConfig(cfg);
      if (!silent) {
        setPixKeyInput(cfg.pixKey || '');
        setReceiverNameInput(cfg.receiverName || '');
        setAllowedPeriods(
          Array.isArray(cfg.allowedPeriodsDays) && cfg.allowedPeriodsDays.length > 0
            ? cfg.allowedPeriodsDays
            : [2, 7, 15, 30]
        );
        setPeriodsDirty(false);
      }
      if (data.pricing && !silent) {
        setPricingForm({
          story48hPrice:
            data.pricing.story48hPrice !== null && data.pricing.story48hPrice !== undefined
              ? String(data.pricing.story48hPrice)
              : '',
          cardPrice: String(data.pricing.cardPrice ?? ''),
          cardDurationDays: String(data.pricing.cardDurationDays ?? 7),
          bannerPrice: String(data.pricing.bannerPrice ?? ''),
          fomePrice: String(data.pricing.fomePrice ?? ''),
          vitrinePrice: String(data.pricing.vitrinePrice ?? ''),
          packageDiscountPct: String(data.pricing.packageDiscountPct ?? 25),
        });
      }
      setAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
    } catch (err) {
      if (!silent) {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar configurações.');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [authUser]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const persistConfig = async (
    body: Record<string, unknown>,
    successMsg: string,
    opts?: { syncDraftFields?: boolean }
  ) => {
    if (!authUser) return false;
    setSavingConfig(true);
    setErrorMsg(null);
    try {
      const token = await authUser.getIdToken();
      const resp = await fetch('/api/admin/ads/payment-config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Firebase-Auth': token,
        },
        body: JSON.stringify(body),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || 'Não foi possível salvar a configuração.');
      }
      const next: AdPaymentMethodsConfig = data.config;
      setConfig(next);
      if (opts?.syncDraftFields) {
        setPixKeyInput(next.pixKey || '');
        setReceiverNameInput(next.receiverName || '');
        setAllowedPeriods(next.allowedPeriodsDays || [2, 7, 15, 30]);
        setPeriodsDirty(false);
      }
      onToast(successMsg);
      void loadData({ silent: true });
      return true;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar configurações.');
      return false;
    } finally {
      setSavingConfig(false);
    }
  };

  const handleRequestToggle = (method: 'asaas' | 'manual_pix') => {
    setErrorMsg(null);
    const nextEnabled = method === 'asaas' ? !config.asaasEnabled : !config.manualPixEnabled;

    // Safeguard: never allow disabling the last active method
    const projectedAsaas = method === 'asaas' ? nextEnabled : config.asaasEnabled;
    const projectedManual = method === 'manual_pix' ? nextEnabled : config.manualPixEnabled;
    if (!projectedAsaas && !projectedManual) {
      if (method === 'asaas') {
        focusPixSetupFields();
      }
      return;
    }

    if (method === 'manual_pix' && nextEnabled) {
      if (!isPixDraftReady) {
        setErrorMsg(
          'Preencha o nome do recebedor e a chave Pix abaixo antes de ativar o Pix manual.'
        );
        focusPixSetupFields();
        return;
      }
    }

    setConfirmToggle({ method, nextEnabled });
  };

  const handleConfirmToggle = async () => {
    if (!confirmToggle) return;
    const { method, nextEnabled } = confirmToggle;
    const payload =
      method === 'asaas'
        ? { asaasEnabled: nextEnabled }
        : nextEnabled
          ? {
              manualPixEnabled: true,
              pixKey: pixKeyInput.trim(),
              receiverName: receiverNameInput.trim(),
            }
          : { manualPixEnabled: false };

    const ok = await persistConfig(
      payload,
      method === 'asaas'
        ? `Asaas ${nextEnabled ? 'ativado' : 'desativado'}. Cobranças abertas foram preservadas.`
        : `Pix manual ${nextEnabled ? 'ativado' : 'desativado'}.`,
      { syncDraftFields: method === 'manual_pix' && nextEnabled }
    );
    if (ok) {
      setConfirmToggle(null);
    }
  };

  const handleAddPeriod = () => {
    const days = Math.round(Number(newPeriodInput));
    if (!Number.isFinite(days) || days < 1 || days > 365) {
      setErrorMsg('Informe um período entre 1 e 365 dias.');
      return;
    }
    if (allowedPeriods.includes(days)) {
      setNewPeriodInput('');
      return;
    }
    setAllowedPeriods((prev) => [...prev, days].sort((a, b) => a - b));
    setPeriodsDirty(true);
    setNewPeriodInput('');
    setErrorMsg(null);
  };

  const handleRemovePeriod = (days: number) => {
    if (allowedPeriods.length <= 1) {
      setErrorMsg('Mantenha pelo menos um período disponível para contratação.');
      return;
    }
    setAllowedPeriods((prev) => prev.filter((d) => d !== days));
    setPeriodsDirty(true);
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    setSavingPricing(true);
    setErrorMsg(null);
    try {
      const token = await authUser.getIdToken();
      const payload = {
        story48hPrice:
          pricingForm.story48hPrice.trim() === '' ? null : Number(pricingForm.story48hPrice),
        cardPrice: Number(pricingForm.cardPrice),
        cardDurationDays: Number(pricingForm.cardDurationDays || 7),
        bannerPrice: Number(pricingForm.bannerPrice),
        fomePrice: Number(pricingForm.fomePrice),
        vitrinePrice: Number(pricingForm.vitrinePrice),
        packageDiscountPct: Number(pricingForm.packageDiscountPct || 25),
      };
      const resp = await fetch('/api/admin/turbinar-pricing', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Firebase-Auth': token,
        },
        body: JSON.stringify(payload),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || 'Não foi possível salvar os preços dos anúncios.');
      }
      onPricingSaved?.(data as TurbinarMasterPricing);
      onToast('Preços dos anúncios atualizados com sucesso.');
      void loadData({ silent: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar preços.');
    } finally {
      setSavingPricing(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-5 border border-[#EADFCF] shadow-xs space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-[#1F1713] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#D71920]" />
            <span>Formas de pagamento de anúncios</span>
          </h2>
          <p className="text-xs text-[#6E5C52] mt-0.5">
            Controle Asaas e Pix manual, defina preços e períodos oficiais exibidos para as lojas.
            Desligar uma modalidade não cancela cobranças já abertas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF7EC] hover:bg-[#F5E9D6] border border-[#EADFCF] text-xs font-bold text-[#1F1713] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Atualizar</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FFF0F0] border border-[#F3C8CA] p-3.5 flex items-start justify-between gap-2.5 text-xs font-bold text-[#D71920]"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Fechar aviso"
            className="text-[#D71920] hover:opacity-70 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs font-bold text-[#6E5C52]">
          <Loader2 className="w-4 h-4 animate-spin text-[#D71920]" />
          <span>Carregando configurações de pagamento...</span>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Toggles Asaas & Pix manual */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] p-4 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-extrabold text-[#1F1713] flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-[#D71920]" />
                  <span>Asaas (Automático)</span>
                </p>
                <p className="text-[11px] text-[#6E5C52] leading-snug">
                  {config.asaasEnabled
                    ? isAsaasOnlyActive
                      ? 'Única modalidade ativa. Para desativar, ative o Pix manual primeiro.'
                      : 'Ativo · Confirmação automática via webhook.'
                    : 'Desativado · Novas cobranças bloqueadas (abertas mantidas).'}
                </p>
                {isAsaasOnlyActive && (
                  <button
                    type="button"
                    onClick={focusPixSetupFields}
                    className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#D71920] hover:underline cursor-pointer pt-0.5"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Configurar Pix manual para trocar</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.asaasEnabled}
                aria-label="Ativar ou desativar Asaas"
                disabled={savingConfig || isAsaasOnlyActive}
                title={
                  isAsaasOnlyActive
                    ? 'Ative o Pix manual primeiro para poder desativar o Asaas.'
                    : undefined
                }
                onClick={() => handleRequestToggle('asaas')}
                className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors mt-0.5 ${
                  config.asaasEnabled ? 'bg-emerald-600' : 'bg-[#D6C7B5]'
                } ${
                  savingConfig || isAsaasOnlyActive
                    ? 'opacity-70 cursor-not-allowed'
                    : 'cursor-pointer'
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
                    config.asaasEnabled ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] p-4 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-extrabold text-[#1F1713] flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-[#D71920]" />
                  <span>Pix manual (Análise)</span>
                </p>
                <p className="text-[11px] text-[#6E5C52] leading-snug">
                  {config.manualPixEnabled
                    ? isManualPixOnlyActive
                      ? 'Única modalidade ativa. Para desativar, ative o Asaas primeiro.'
                      : 'Ativo · Lojista envia comprovante para análise.'
                    : isPixDraftReady
                      ? 'Dados preenchidos · Toque no botão para confirmar ativação.'
                      : 'Desativado · Configure chave e recebedor abaixo para ativar.'}
                </p>
                {!config.manualPixEnabled && !isPixDraftReady && (
                  <button
                    type="button"
                    onClick={focusPixSetupFields}
                    className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#D71920] hover:underline cursor-pointer pt-0.5"
                  >
                    <span>Preencher chave e recebedor ↓</span>
                  </button>
                )}
                {isManualPixOnlyActive && (
                  <button
                    type="button"
                    onClick={() => handleRequestToggle('asaas')}
                    className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#D71920] hover:underline cursor-pointer pt-0.5"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Ativar Asaas para poder desligar</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.manualPixEnabled}
                aria-label="Ativar ou desativar Pix manual"
                disabled={savingConfig || isManualPixOnlyActive}
                title={
                  isManualPixOnlyActive
                    ? 'Ative o Asaas primeiro para poder desativar o Pix manual.'
                    : undefined
                }
                onClick={() => handleRequestToggle('manual_pix')}
                className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors mt-0.5 ${
                  config.manualPixEnabled ? 'bg-emerald-600' : 'bg-[#D6C7B5]'
                } ${
                  savingConfig || isManualPixOnlyActive
                    ? 'opacity-70 cursor-not-allowed'
                    : 'cursor-pointer'
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
                    config.manualPixEnabled ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Confirmação antes de alterar modalidade */}
          {confirmToggle && (
            <div
              ref={confirmBoxRef}
              className="rounded-2xl bg-[#FFF7EC] border border-[#E5B85C] p-4 space-y-3"
            >
              <div>
                <h3 className="text-xs font-black text-[#1F1713]">
                  Confirmar{' '}
                  {confirmToggle.nextEnabled ? 'ativação' : 'desativação'} de{' '}
                  {confirmToggle.method === 'asaas' ? 'Asaas' : 'Pix manual'}?
                </h3>
                <p className="text-[11px] text-[#5C493F] mt-1 leading-relaxed">
                  {confirmToggle.nextEnabled
                    ? confirmToggle.method === 'asaas'
                      ? 'As lojas poderão gerar cobranças PIX automáticas pelo Asaas.'
                      : 'As lojas verão sua chave Pix e poderão anexar comprovantes (até 5 MB) para aprovação manual.'
                    : 'Nenhuma cobrança aberta será cancelada. Apenas novas contratações deixam de exibir esta modalidade.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => void handleConfirmToggle()}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  {savingConfig && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirmar alteração</span>
                </button>
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => setConfirmToggle(null)}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-white border border-[#EADFCF] text-xs font-bold text-[#1F1713] cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* Dados Pix manual & Períodos permitidos */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div
              ref={pixSectionRef}
              className="rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] p-4 space-y-3"
            >
              <h3 className="text-sm font-black text-[#1F1713]">Dados do Pix manual</h3>
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">
                    Nome do recebedor
                  </label>
                  <input
                    ref={receiverInputRef}
                    type="text"
                    value={receiverNameInput}
                    onChange={(e) => setReceiverNameInput(e.target.value)}
                    placeholder="Ex: Saborô Serviços Digitais LTDA"
                    maxLength={120}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADFCF] bg-white text-xs font-semibold text-[#1F1713] focus:outline-none focus:border-[#D71920]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">
                    Chave Pix (CPF, CNPJ, e-mail, telefone ou EVP)
                  </label>
                  <input
                    type="text"
                    value={pixKeyInput}
                    onChange={(e) => setPixKeyInput(e.target.value)}
                    placeholder="Ex: financeiro@saboro.pro"
                    maxLength={140}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADFCF] bg-white text-xs font-semibold text-[#1F1713] focus:outline-none focus:border-[#D71920]"
                  />
                </div>
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() =>
                    void persistConfig(
                      {
                        pixKey: pixKeyInput.trim(),
                        receiverName: receiverNameInput.trim(),
                        allowedPeriodsDays: allowedPeriods,
                      },
                      'Dados comerciais de pagamento salvos com sucesso.',
                      { syncDraftFields: true }
                    )
                  }
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingConfig ? 'Salvando...' : 'Salvar dados e períodos'}</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] p-4 space-y-3">
              <div>
                <h3 className="text-sm font-black text-[#1F1713]">Períodos de contratação (dias)</h3>
                <p className="text-[11px] text-[#6E5C52]">
                  O servidor calcula o valor proporcional conforme a duração escolhida.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {allowedPeriods.map((days) => (
                  <span
                    key={days}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#EADFCF] text-xs font-extrabold text-[#1F1713] tabular-nums"
                  >
                    <span>{days === 1 ? '1 dia' : `${days} dias`}</span>
                    <button
                      type="button"
                      onClick={() => handleRemovePeriod(days)}
                      aria-label={`Remover período de ${days} dias`}
                      className="text-[#6E5C52] hover:text-[#D71920] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={newPeriodInput}
                  onChange={(e) => setNewPeriodInput(e.target.value)}
                  placeholder="Ex: 14"
                  className="w-28 px-3 py-2 rounded-xl border border-[#EADFCF] bg-white text-xs font-bold text-[#1F1713] tabular-nums focus:outline-none focus:border-[#D71920]"
                />
                <button
                  type="button"
                  onClick={handleAddPeriod}
                  className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#FFF7EC] hover:bg-[#F5E9D6] border border-[#EADFCF] text-xs font-extrabold text-[#1F1713] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar</span>
                </button>
                {periodsDirty && (
                  <button
                    type="button"
                    disabled={savingConfig}
                    onClick={() =>
                      void persistConfig(
                        { allowedPeriodsDays: allowedPeriods },
                        'Períodos de contratação atualizados com sucesso.',
                        { syncDraftFields: true }
                      )
                    }
                    className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingConfig ? 'Salvando...' : 'Salvar períodos'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Preços oficiais dos anúncios */}
          <form
            onSubmit={handleSavePricing}
            className="rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] p-4 space-y-3"
          >
            <div>
              <h3 className="text-sm font-black text-[#1F1713]">Preços oficiais dos anúncios</h3>
              <p className="text-[11px] text-[#6E5C52]">
                Estes valores são validados exclusivamente no servidor. Nenhum preço é alterado pelo app do lojista.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">
                  Story Ads (base 2 dias / 48h)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={1}
                  max={10000}
                  value={pricingForm.story48hPrice}
                  onChange={(e) =>
                    setPricingForm((p) => ({ ...p, story48hPrice: e.target.value }))
                  }
                  placeholder="A definir"
                  className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] bg-white text-xs font-bold tabular-nums text-[#1F1713]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">
                  Card 142×188 (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={1}
                  max={10000}
                  required
                  value={pricingForm.cardPrice}
                  onChange={(e) => setPricingForm((p) => ({ ...p, cardPrice: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] bg-white text-xs font-bold tabular-nums text-[#1F1713]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">
                  Banner Topo (7 dias, R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={10000}
                  required
                  value={pricingForm.bannerPrice}
                  onChange={(e) => setPricingForm((p) => ({ ...p, bannerPrice: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] bg-white text-xs font-bold tabular-nums text-[#1F1713]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">
                  FOME 20m (7 dias, R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={10000}
                  required
                  value={pricingForm.fomePrice}
                  onChange={(e) => setPricingForm((p) => ({ ...p, fomePrice: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] bg-white text-xs font-bold tabular-nums text-[#1F1713]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">
                  Vitrine Entrega Grátis (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={10000}
                  required
                  value={pricingForm.vitrinePrice}
                  onChange={(e) => setPricingForm((p) => ({ ...p, vitrinePrice: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] bg-white text-xs font-bold tabular-nums text-[#1F1713]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">
                  Duração base Card (dias)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  required
                  value={pricingForm.cardDurationDays}
                  onChange={(e) =>
                    setPricingForm((p) => ({ ...p, cardDurationDays: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] bg-white text-xs font-bold tabular-nums text-[#1F1713]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">
                  Desconto Pacote (%)
                </label>
                <input
                  type="number"
                  min={1}
                  max={99}
                  required
                  value={pricingForm.packageDiscountPct}
                  onChange={(e) =>
                    setPricingForm((p) => ({ ...p, packageDiscountPct: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] bg-white text-xs font-bold tabular-nums text-[#1F1713]"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-[#6E5C52]">
                Pacote completo estimado (base 7 dias):{' '}
                <strong className="text-[#1F1713] tabular-nums">
                  {formatBRL(
                    Math.max(
                      0,
                      ((Number(pricingForm.cardPrice) || 0) +
                        (Number(pricingForm.bannerPrice) || 0) +
                        (Number(pricingForm.fomePrice) || 0) +
                        (Number(pricingForm.vitrinePrice) || 0)) *
                        (1 - (Number(pricingForm.packageDiscountPct) || 0) / 100)
                    )
                  )}
                </strong>
              </p>
              <button
                type="submit"
                disabled={savingPricing}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{savingPricing ? 'Salvando...' : 'Salvar preços'}</span>
              </button>
            </div>
          </form>

          {/* Registro de auditoria recente */}
          {auditLogs.length > 0 && (
            <div className="rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] p-4 space-y-2.5">
              <h3 className="text-xs font-black text-[#1F1713]">Histórico recente de auditoria</h3>
              <div className="max-h-56 overflow-y-auto divide-y divide-[#EADFCF]">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#1F1713]">
                        {ACTION_LABELS[log.action] || log.action}
                      </p>
                      <p className="text-[#6E5C52] truncate">
                        {log.actorEmail || 'Sistema'} · {log.targetId || '-'}
                      </p>
                    </div>
                    <span className="text-[#6E5C52] tabular-nums shrink-0">
                      {log.createdAt
                        ? new Date(log.createdAt).toLocaleString('pt-BR')
                        : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
