import React, { useEffect } from 'react';
import { FlaskConical } from 'lucide-react';

interface DemoModeNoticeModalProps {
  isOpen: boolean;
  onAcknowledge: () => void;
}

export const DemoModeNoticeModal: React.FC<DemoModeNoticeModalProps> = ({
  isOpen,
  onAcknowledge,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onAcknowledge();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onAcknowledge]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-mode-notice-title"
      className="fixed inset-0 z-[85] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 popup-backdrop-opening"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[360px] bg-[var(--saboro-surface)] text-[var(--saboro-text)] rounded-3xl border border-[#E5B85C] shadow-2xl p-6 text-center space-y-4 popup-card-opening"
      >
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FFF4DC] border border-[#E5B85C] text-[#9A5B00] flex items-center justify-center">
          <FlaskConical className="w-7 h-7" strokeWidth={2} aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h2
            id="demo-mode-notice-title"
            className="text-lg font-black text-[var(--saboro-text)]"
          >
            Ambiente de demonstração
          </h2>
          <p className="text-sm text-[var(--saboro-muted)] leading-relaxed">
            Algumas empresas exibidas são apenas exemplos e não recebem pedidos.
          </p>
        </div>
        <button
          type="button"
          onClick={onAcknowledge}
          className="w-full min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#D92027] hover:bg-[#B8141A] active:scale-[0.98] text-white text-sm font-extrabold transition cursor-pointer"
        >
          Entendi
        </button>
      </div>
    </div>
  );
};
