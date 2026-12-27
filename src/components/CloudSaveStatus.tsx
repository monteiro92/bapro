import React from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

export type CloudSaveState = 'idle' | 'saving' | 'saved' | 'error';

interface CloudSaveStatusProps {
  status: CloudSaveState;
  errorMessage?: string;
  onRetry?: () => void;
  className?: string;
}

export const CloudSaveStatus: React.FC<CloudSaveStatusProps> = ({
  status,
  errorMessage,
  onRetry,
  className = '',
}) => {
  if (status === 'idle') return null;

  if (status === 'saving') {
    return (
      <span
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFF7EC] border border-[#E9DCC8] text-[11px] font-bold text-[#5A5048] whitespace-nowrap ${className}`}
      >
        <Loader2 className="w-3 h-3 animate-spin text-[#C62F2B] shrink-0" />
        <span>Salvando</span>
      </span>
    );
  }

  if (status === 'saved') {
    return (
      <span
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800 whitespace-nowrap ${className}`}
      >
        <CheckCircle2 className="w-3 h-3 shrink-0" />
        <span>Salvo</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={onRetry}
      title={errorMessage || 'Erro ao salvar na nuvem'}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFF0F0] hover:bg-[#FFE0E0] border border-[#F3C8CA] text-[11px] font-bold text-[#C62F2B] whitespace-nowrap transition cursor-pointer ${className}`}
    >
      <AlertCircle className="w-3 h-3 shrink-0" />
      <span>Erro ao salvar, tentar novamente</span>
    </button>
  );
};
