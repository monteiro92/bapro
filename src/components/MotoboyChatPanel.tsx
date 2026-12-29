import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  Eye,
  MessageCircle,
  Send,
  Users,
  X,
} from 'lucide-react';
import {
  formatChatDateKey,
  formatChatDateLabel,
  formatChatTime,
  type ChatMessageViewItem,
} from '../utils/motoboyChat';

interface MotoboyChatPanelProps {
  mode: 'dm' | 'group';
  title: string;
  subtitle?: string;
  messages: ChatMessageViewItem[];
  viewerUid: string;
  /** Used in DM mode to show whether the other participant already read our messages. */
  otherLastReadAt?: string;
  /** True when Admin Master is viewing as a motoboy — hides composer and blocks sending/read receipts. */
  readOnly?: boolean;
  /** Optional access/connection error banner inside the chat. */
  errorMessage?: string | null;
  /** Optional retry callback shown inside the error banner. */
  onRetry?: () => void;
  /** Optional empty-state description. */
  emptyMessage?: string;
  /** Optional close handler when rendered inside a modal/sheet. */
  onClose?: () => void;
  /** Called to send a new message. */
  onSend?: (text: string) => Promise<{ ok: boolean; error?: string }>;
  /** Height mode: modal fills screen/sheet nicely; embedded fits inside tab view. */
  variant?: 'modal' | 'embedded';
}

export const MotoboyChatPanel: React.FC<MotoboyChatPanelProps> = ({
  mode,
  title,
  subtitle,
  messages,
  viewerUid,
  otherLastReadAt = '',
  readOnly = false,
  errorMessage = null,
  onRetry,
  emptyMessage,
  onClose,
  onSend,
  variant = 'embedded',
}) => {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !onSend || sending) return;
    const text = draft.trim();
    if (!text) return;
    setSendError(null);
    setSending(true);
    const res = await onSend(text);
    setSending(false);
    if (!res.ok) {
      setSendError(res.error || 'Não foi possível enviar a mensagem.');
      return;
    }
    setDraft('');
  };

  const containerClass =
    variant === 'modal'
      ? 'w-full max-w-lg h-[min(86dvh,720px)] bg-[#FDF6EC] rounded-3xl border border-[#EADFCF] shadow-2xl flex flex-col overflow-hidden'
      : 'w-full bg-white rounded-[24px] border border-[#E9DCC8] flex flex-col overflow-hidden h-[calc(100dvh-290px)] min-h-[380px] max-h-[620px]';

  let lastDateKey = '';

  return (
    <div className={containerClass}>
      {/* Cabeçalho */}
      <div className="px-4 py-3 bg-white border-b border-[#EADFCF] flex items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
              mode === 'group'
                ? 'bg-amber-100 text-amber-800'
                : 'bg-[#FFF0F0] text-[#D92027]'
            }`}
          >
            {mode === 'group' ? (
              <Users className="w-5 h-5" />
            ) : (
              <MessageCircle className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-[#1F1713] truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[11px] font-medium text-[#7A6658] truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            aria-label="Fechar conversa"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#FFF8EE] hover:bg-[#F3E7D5] text-[#7A6658] hover:text-[#1F1713] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Faixa Modo Master (somente visualização) */}
      {readOnly && (
        <div className="px-4 py-2 bg-[#1F1713] text-[#FFB52E] text-[11px] font-bold flex items-center gap-2 shrink-0">
          <Eye className="w-3.5 h-3.5 shrink-0" />
          <span>Modo Master: apenas visualização (não marca como lida nem envia).</span>
        </div>
      )}

      {/* Banner de erro */}
      {errorMessage && (
        <div
          role="alert"
          className="mx-3 mt-3 rounded-2xl bg-red-50 border border-[#D92027]/30 px-3 py-2.5 flex items-start gap-2 text-xs text-[#9E1419] shrink-0"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D92027]" />
          <div className="flex-1 min-w-0 space-y-1.5">
            <span className="block font-semibold leading-relaxed">{errorMessage}</span>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="min-h-[30px] px-3 py-1 rounded-lg bg-white border border-[#D92027]/30 text-[11px] font-bold text-[#9E1419] hover:bg-[#FFF0F0] cursor-pointer"
              >
                Tentar novamente
              </button>
            )}
          </div>
        </div>
      )}

      {/* Lista de mensagens */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2 bg-[#FDF6EC]">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-8">
            <div className="w-12 h-12 rounded-full bg-white border border-[#EADFCF] flex items-center justify-center text-[#7A6658] mb-3">
              {mode === 'group' ? (
                <Users className="w-5 h-5" />
              ) : (
                <MessageCircle className="w-5 h-5" />
              )}
            </div>
            <p className="text-sm font-bold text-[#1F1713]">
              Nenhuma mensagem ainda
            </p>
            <p className="text-xs text-[#7A6658] mt-1 max-w-[260px]">
              {emptyMessage ||
                (mode === 'group'
                  ? 'Envie um aviso para todos os motoboys ativos.'
                  : 'Comece a conversa enviando uma mensagem abaixo.')}
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderUid === viewerUid;
            const dateKey = formatChatDateKey(msg.createdAt);
            const showDateDivider = Boolean(dateKey && dateKey !== lastDateKey);
            if (dateKey) lastDateKey = dateKey;

            const isReadByOther =
              mode === 'dm' &&
              isMine &&
              Boolean(otherLastReadAt && msg.createdAt && msg.createdAt <= otherLastReadAt);

            return (
              <React.Fragment key={msg.id}>
                {showDateDivider && (
                  <div className="flex justify-center py-1.5">
                    <span className="px-3 py-0.5 rounded-full bg-white/90 border border-[#EADFCF] text-[10px] font-bold text-[#7A6658]">
                      {formatChatDateLabel(msg.createdAt)}
                    </span>
                  </div>
                )}

                <div className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2 shadow-2xs space-y-0.5 ${
                      isMine
                        ? 'bg-[#D92027] text-white rounded-br-sm'
                        : 'bg-white border border-[#EADFCF] text-[#1F1713] rounded-bl-sm'
                    }`}
                  >
                    {/* Nome do remetente no grupo (ou quando for mensagem do outro lado) */}
                    {mode === 'group' && !isMine && (
                      <p className="text-[11px] font-extrabold text-[#D92027] leading-tight">
                        {msg.senderRole === 'admin' ? `${msg.senderName} · Master` : msg.senderName}
                      </p>
                    )}

                    <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                      {msg.text}
                    </p>

                    <div
                      className={`flex items-center justify-end gap-1 text-[10px] pt-0.5 tabular-nums ${
                        isMine ? 'text-white/85' : 'text-[#7A6658]'
                      }`}
                    >
                      <span>{formatChatTime(msg.createdAt)}</span>
                      {mode === 'dm' && isMine && (
                        <span
                          title={isReadByOther ? 'Lida' : 'Enviada'}
                          className="inline-flex items-center gap-0.5 font-semibold"
                        >
                          {isReadByOther ? (
                            <>
                              <CheckCheck className="w-3.5 h-3.5 text-[#FFE08A]" />
                              <span>Lida</span>
                            </>
                          ) : (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Enviada</span>
                            </>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Campo de envio */}
      {!readOnly && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="px-3 py-2.5 bg-white border-t border-[#EADFCF] space-y-2 shrink-0"
        >
          {sendError && (
            <p role="alert" className="text-[11px] font-semibold text-[#D92027] px-1">
              {sendError}
            </p>
          )}
          <div className="flex items-end gap-2">
            <textarea
              rows={1}
              value={draft}
              maxLength={1000}
              onChange={(e) => {
                setSendError(null);
                setDraft(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmit(e);
                }
              }}
              placeholder={
                mode === 'group'
                  ? 'Mensagem para o grupo...'
                  : 'Escreva uma mensagem...'
              }
              aria-label="Mensagem"
              className="flex-1 min-h-[44px] max-h-[112px] py-2.5 px-3.5 rounded-2xl bg-[#FFF8EE] border border-[#EADFCF] text-sm font-medium text-[#1F1713] placeholder:text-[#9A8577] focus:outline-none focus:border-[#D92027] resize-none"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              aria-label="Enviar mensagem"
              className="w-11 h-11 rounded-2xl bg-[#D92027] hover:bg-[#B8141A] disabled:opacity-50 text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
