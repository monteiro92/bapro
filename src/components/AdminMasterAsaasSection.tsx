import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { CheckCircle2, KeyRound, Lock, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { isVerifiedAdminUser } from '../firebase';

type AsaasEnv = 'sandbox' | 'production';

interface AsaasConfigMetadata {
  env: AsaasEnv;
  source: 'database' | 'env' | 'none';
  hasApiKey: boolean;
  apiKeyLast4: string | null;
  hasWebhookToken: boolean;
  webhookTokenLast4: string | null;
  encryptionConfigured: boolean;
  decryptError: string | null;
  updatedAt: string | null;
  updatedByEmail: string | null;
}

interface AdminMasterAsaasSectionProps {
  authUser: User | null;
  onToast: (msg: string) => void;
}

function formatLast4(hasValue: boolean, last4: string | null, emptyLabel: string): string {
  if (!hasValue) return emptyLabel;
  return last4 ? `••••••••${last4}` : 'Configurada';
}

function formatUpdatedAt(raw: string | null): string {
  if (!raw) return '';
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return '';
  return new Date(parsed).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

export const AdminMasterAsaasSection: React.FC<AdminMasterAsaasSectionProps> = ({
  authUser,
  onToast,
}) => {
  const isAdmin = isVerifiedAdminUser(authUser);
  const [config, setConfig] = useState<AsaasConfigMetadata | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [env, setEnv] = useState<AsaasEnv>('sandbox');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [webhookTokenInput, setWebhookTokenInput] = useState('');

  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    if (!authUser) throw new Error('Conecte a conta Google do Admin Master.');
    const idToken = await authUser.getIdToken();
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    };
  }, [authUser]);

  const loadConfig = useCallback(async () => {
    if (!isAdmin || !authUser) {
      setConfig(null);
      return;
    }
    setLoading(true);
    setFeedback(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/asaas-config', {
        method: 'GET',
        headers,
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível carregar as configurações do Asaas.');
      }
      const next = data as AsaasConfigMetadata;
      setConfig(next);
      setEnv(next.env === 'production' ? 'production' : 'sandbox');
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Erro ao consultar configuração do Asaas.',
      });
    } finally {
      setLoading(false);
    }
  }, [authUser, getAuthHeaders, isAdmin]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isAdmin || !authUser) {
      setFeedback({
        kind: 'error',
        message: 'Apenas o Admin Master autenticado pode alterar estas credenciais.',
      });
      return;
    }

    const trimmedApiKey = apiKeyInput.trim();
    const trimmedWebhookToken = webhookTokenInput.trim();

    if (!trimmedApiKey && !config?.hasApiKey) {
      setFeedback({
        kind: 'error',
        message: 'Informe a Chave de API do Asaas para salvar.',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/asaas-config', {
        method: 'PUT',
        headers,
        cache: 'no-store',
        body: JSON.stringify({
          env,
          ...(trimmedApiKey ? { apiKey: trimmedApiKey } : {}),
          ...(trimmedWebhookToken ? { webhookToken: trimmedWebhookToken } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Não foi possível salvar a configuração do Asaas.');
      }

      const next = data as AsaasConfigMetadata;
      setConfig(next);
      setEnv(next.env === 'production' ? 'production' : 'sandbox');
      // Limpa os campos sensíveis imediatamente após salvar.
      setApiKeyInput('');
      setWebhookTokenInput('');
      setFeedback({
        kind: 'success',
        message: 'Configurações do Asaas salvas com criptografia no servidor.',
      });
      onToast('Chaves do Asaas salvas com segurança.');
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Erro ao salvar configuração do Asaas.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!isAdmin || !authUser) {
      setFeedback({
        kind: 'error',
        message: 'Apenas o Admin Master autenticado pode testar a conexão.',
      });
      return;
    }

    const trimmedApiKey = apiKeyInput.trim();
    if (!trimmedApiKey && !config?.hasApiKey) {
      setFeedback({
        kind: 'error',
        message: 'Informe ou salve uma Chave de API antes de testar a conexão.',
      });
      return;
    }

    setTesting(true);
    setFeedback(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/asaas-config/test', {
        method: 'POST',
        headers,
        cache: 'no-store',
        body: JSON.stringify({
          env,
          ...(trimmedApiKey ? { apiKey: trimmedApiKey } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Falha ao testar conexão com o Asaas.');
      }
      setFeedback({
        kind: 'success',
        message: data?.message || 'Conexão confirmada com o Asaas.',
      });
      onToast('Conexão com o Asaas confirmada.');
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Falha ao testar conexão com o Asaas.',
      });
    } finally {
      setTesting(false);
    }
  };

  if (!isAdmin) {
    return (
      <section className="bg-white rounded-3xl p-5 sm:p-6 border border-[#EADFCF] shadow-xs space-y-2">
        <div className="flex items-center gap-2.5 text-[#D71920]">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <h2 className="text-base font-black text-[#1F1713]">Pagamentos (Asaas)</h2>
        </div>
        <p className="text-xs text-[#6E5C52] leading-relaxed">
          Conecte a conta Google verificada do Admin Master para visualizar ou atualizar as credenciais do Asaas.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#EADFCF] shadow-xs space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#D71920] shrink-0" />
              <h2 className="text-base sm:text-lg font-black text-[#1F1713]">
                Pagamentos (Asaas)
              </h2>
            </div>
            <p className="text-xs text-[#6E5C52] leading-relaxed">
              As credenciais são enviadas por HTTPS ao servidor, criptografadas com a chave dos Secrets e nunca retornam em texto aberto ao navegador.
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadConfig()}
            className="min-h-[40px] px-3.5 py-2 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] hover:bg-[#FFF7EC] text-xs font-bold text-[#1F1713] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>

        {/* Aviso se a chave de criptografia nos Secrets não estiver configurada */}
        {config && !config.encryptionConfigured && (
          <div
            role="alert"
            className="rounded-2xl bg-[#FFF4DC] border border-[#E5B85C] px-4 py-3 text-xs text-[#5C3000] space-y-1"
          >
            <p className="font-extrabold">
              Secret ASAAS_ENCRYPTION_KEY pendente no servidor
            </p>
            <p className="leading-relaxed">
              Cadastre a variável <strong>ASAAS_ENCRYPTION_KEY</strong> (mínimo de 16 caracteres) nos Secrets do ambiente antes de salvar novas chaves no banco.
            </p>
          </div>
        )}

        {config?.decryptError && (
          <div
            role="alert"
            className="rounded-2xl bg-[#FFF0F0] border border-[#F3C8CA] px-4 py-3 text-xs text-[#7F1D1D]"
          >
            <p className="font-bold">{config.decryptError}</p>
          </div>
        )}

        {/* Resumo mascarado do que está salvo (apenas 4 últimos caracteres) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-2xl bg-[#FFFDF9] border border-[#EADFCF] p-3.5 space-y-1">
            <p className="font-bold text-[#6E5C52]">Ambiente ativo</p>
            <p className="text-sm font-black text-[#1F1713]">
              {config
                ? config.env === 'production'
                  ? 'Produção'
                  : 'Sandbox'
                : loading
                  ? 'Carregando...'
                  : '—'}
            </p>
            {config && (
              <p className="text-[11px] text-[#6E5C52]">
                {config.source === 'database'
                  ? 'Salvo criptografado no banco'
                  : config.source === 'env'
                    ? 'Variáveis de ambiente'
                    : 'Não configurado'}
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-[#FFFDF9] border border-[#EADFCF] p-3.5 space-y-1">
            <p className="font-bold text-[#6E5C52]">Chave de API salva</p>
            <p className="text-sm font-black text-[#1F1713] tabular-nums tracking-wide">
              {config
                ? formatLast4(config.hasApiKey, config.apiKeyLast4, 'Não configurada')
                : loading
                  ? 'Carregando...'
                  : '—'}
            </p>
            <p className="text-[11px] text-[#6E5C52]">Exibe apenas os 4 últimos dígitos</p>
          </div>

          <div className="rounded-2xl bg-[#FFFDF9] border border-[#EADFCF] p-3.5 space-y-1">
            <p className="font-bold text-[#6E5C52]">Token do Webhook salvo</p>
            <p className="text-sm font-black text-[#1F1713] tabular-nums tracking-wide">
              {config
                ? formatLast4(config.hasWebhookToken, config.webhookTokenLast4, 'Não configurado')
                : loading
                  ? 'Carregando...'
                  : '—'}
            </p>
            <p className="text-[11px] text-[#6E5C52]">Exibe apenas os 4 últimos dígitos</p>
          </div>
        </div>

        {/* Formulário de inserção/atualização manual */}
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="asaas-env-select" className="block text-xs font-extrabold text-[#1F1713]">
              Ambiente
            </label>
            <select
              id="asaas-env-select"
              value={env}
              onChange={(e) =>
                setEnv(e.target.value === 'production' ? 'production' : 'sandbox')
              }
              className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] text-base sm:text-sm font-bold text-[#1F1713] focus:outline-none focus:border-[#D71920]"
            >
              <option value="sandbox">Sandbox (testes)</option>
              <option value="production">Produção (cobranças reais)</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="asaas-api-key-input" className="block text-xs font-extrabold text-[#1F1713]">
                Chave de API
              </label>
              <input
                id="asaas-api-key-input"
                type="password"
                autoComplete="new-password"
                spellCheck={false}
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={
                  config?.hasApiKey && config.apiKeyLast4
                    ? `Deixe em branco para manter (••••${config.apiKeyLast4})`
                    : 'Cole a chave de API do Asaas'
                }
                className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] text-base sm:text-sm font-semibold text-[#1F1713] placeholder:text-[#8E7B6F] focus:outline-none focus:border-[#D71920]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="asaas-webhook-token-input" className="block text-xs font-extrabold text-[#1F1713]">
                Token do Webhook
              </label>
              <input
                id="asaas-webhook-token-input"
                type="password"
                autoComplete="new-password"
                spellCheck={false}
                value={webhookTokenInput}
                onChange={(e) => setWebhookTokenInput(e.target.value)}
                placeholder={
                  config?.hasWebhookToken && config.webhookTokenLast4
                    ? `Deixe em branco para manter (••••${config.webhookTokenLast4})`
                    : 'Cole o token de validação do webhook'
                }
                className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] text-base sm:text-sm font-semibold text-[#1F1713] placeholder:text-[#8E7B6F] focus:outline-none focus:border-[#D71920]"
              />
            </div>
          </div>

          {feedback && (
            <div
              role="status"
              className={`rounded-2xl px-4 py-3 text-xs font-bold flex items-start gap-2.5 ${
                feedback.kind === 'success'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                  : 'bg-[#FFF0F0] border border-[#F3C8CA] text-[#7F1D1D]'
              }`}
            >
              {feedback.kind === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#D71920]" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="submit"
              disabled={saving || testing}
              className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] active:scale-[0.98] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-xs transition cursor-pointer disabled:opacity-60"
            >
              <Lock className="w-4 h-4 shrink-0" />
              <span>{saving ? 'Salvando...' : 'Salvar'}</span>
            </button>

            <button
              type="button"
              disabled={testing || saving}
              onClick={() => void handleTestConnection()}
              className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#FFF7EC] hover:bg-[#F5E9D6] border border-[#EADFCF] active:scale-[0.98] text-[#1F1713] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-700" />
              <span>{testing ? 'Testando...' : 'Testar conexão'}</span>
            </button>
          </div>
        </form>

        {config?.updatedAt && (
          <p className="text-[11px] text-[#6E5C52] pt-2 border-t border-[#F4EFEA]">
            Última atualização: {formatUpdatedAt(config.updatedAt)}
            {config.updatedByEmail ? ` · por ${config.updatedByEmail}` : ''}
          </p>
        )}
      </div>
    </section>
  );
};
