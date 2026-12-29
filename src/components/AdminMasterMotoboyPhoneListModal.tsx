import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Loader2,
  MessageCircle,
  Phone,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  fetchAllMotoboyPhoneListForMaster,
  type MotoboyPhoneListItem,
} from '../firebase';
import {
  buildMotoboyWhatsAppUrl,
  formatMotoboyName,
  formatMotoboyPhone,
  formatMotoboyPhoneListLine,
} from '../utils/motoboyFormat';

interface AdminMasterMotoboyPhoneListModalProps {
  onClose: () => void;
  onToast: (msg: string) => void;
}

async function copyPlainTextWithFallback(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for restricted webviews
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

export const AdminMasterMotoboyPhoneListModal: React.FC<
  AdminMasterMotoboyPhoneListModalProps
> = ({ onClose, onToast }) => {
  const [items, setItems] = useState<MotoboyPhoneListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchAllMotoboyPhoneListForMaster();
    setLoading(false);
    if (!res.ok) {
      setItems([]);
      setError(res.error || 'Não foi possível carregar a lista de números.');
      return;
    }
    setItems(res.items || []);
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const sortedRows = useMemo(() => {
    return items
      .map((item) => {
        const displayName = formatMotoboyName(item.name) || 'Motoboy';
        const formattedPhone = formatMotoboyPhone(item.phone);
        const displayLine = formatMotoboyPhoneListLine(item.name, item.phone);
        const whatsappUrl = buildMotoboyWhatsAppUrl(item.phone);
        return {
          uid: item.uid,
          displayName,
          formattedPhone,
          displayLine,
          whatsappUrl,
        };
      })
      .sort((a, b) =>
        a.displayName.localeCompare(b.displayName, 'pt-BR', {
          sensitivity: 'base',
        })
      );
  }, [items]);

  const plainTextList = useMemo(
    () => sortedRows.map((row) => row.displayLine).join('\n'),
    [sortedRows]
  );

  const handleCopyList = async () => {
    if (!plainTextList) return;
    const ok = await copyPlainTextWithFallback(plainTextList);
    if (ok) {
      setCopied(true);
      onToast('Lista de números copiada!');
    } else {
      onToast('Não foi possível copiar automaticamente.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lista de números dos motoboys"
      className="fixed inset-0 z-[95] bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-lg max-h-[88dvh] bg-white rounded-3xl border border-[#EADFCF] shadow-2xl flex flex-col overflow-hidden">
        {/* Cabeçalho */}
        <div className="px-4 py-3.5 border-b border-[#EADFCF] bg-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#FFF0F0] text-[#D92027] flex items-center justify-center shrink-0">
              <Phone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-[#1F1713] truncate">
                Lista de números
              </h3>
              <p className="text-[11px] font-medium text-[#7A6658] truncate">
                Todos os motoboys cadastrados (ordem alfabética)
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Fechar lista de números"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#FFF8EE] hover:bg-[#F3E7D5] text-[#7A6658] hover:text-[#1F1713] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Topo: Total + Botão Copiar lista */}
        <div className="px-4 py-3 bg-[#FFF8EE] border-b border-[#EADFCF] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <p className="text-xs font-extrabold text-[#1F1713] tabular-nums">
            {loading
              ? 'Carregando total...'
              : `Total: ${sortedRows.length} ${
                  sortedRows.length === 1 ? 'motoboy' : 'motoboys'
                }`}
          </p>

          <button
            type="button"
            disabled={loading || sortedRows.length === 0}
            onClick={() => void handleCopyList()}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition ${
              copied
                ? 'bg-emerald-600 text-white'
                : 'bg-[#D92027] hover:bg-[#B8141A] text-white'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 shrink-0" />
                <span>Lista copiada</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 shrink-0" />
                <span>Copiar lista</span>
              </>
            )}
          </button>
        </div>

        {/* Corpo rolável */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 bg-[#FDF6EC]">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-center">
              <Loader2 className="w-6 h-6 text-[#D92027] animate-spin" />
              <p className="text-xs font-semibold text-[#7A6658]">
                Buscando todos os motoboys no banco de dados...
              </p>
            </div>
          ) : error ? (
            <div
              role="alert"
              className="rounded-2xl bg-red-50 border border-[#D92027]/30 p-4 space-y-3 text-xs text-[#9E1419]"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D92027]" />
                <p className="font-semibold leading-relaxed">{error}</p>
              </div>
              <button
                type="button"
                onClick={() => void loadList()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#D92027]/30 text-[#9E1419] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tentar novamente</span>
              </button>
            </div>
          ) : sortedRows.length === 0 ? (
            <p className="py-10 text-center text-xs font-semibold text-[#7A6658]">
              Nenhum motoboy cadastrado no banco de dados.
            </p>
          ) : (
            <ul className="space-y-2" aria-label="Lista alfabética de motoboys e telefones">
              {sortedRows.map((row) => (
                <li
                  key={row.uid}
                  className="rounded-2xl bg-white border border-[#EADFCF] px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                >
                  <span className="text-xs sm:text-sm font-bold text-[#1F1713] leading-snug break-words min-w-0 tabular-nums">
                    {row.displayLine}
                  </span>

                  {row.whatsappUrl && (
                    <a
                      href={row.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Abrir WhatsApp de ${row.displayName}`}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#1E7A3E] hover:bg-[#176231] text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
