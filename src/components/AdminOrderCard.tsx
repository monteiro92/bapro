import React, { useState } from 'react';
import { Bike, CheckCircle2, Clock, MessageCircle, Printer, XCircle } from 'lucide-react';
import { formatBRL } from '../data/saboroData';
import { updateFirestoreOrderStatus } from '../firebase';
import { AdminOrderLifecycleStatus, BranchOrderStatus } from '../types/saboro';
import { gerarLinkWhatsAppPedido } from '../utils/whatsappOrder';

export interface AdminOrderCardPedido {
  id: string;
  codigo: string;
  clienteNome: string;
  clienteTelefone: string;
  resumoItens: string;
  formaPagamento: string;
  endereco?: string;
  horario?: string;
  total?: number;
  status: BranchOrderStatus;
  printCount?: number;
}

interface AdminOrderCardProps {
  pedido: AdminOrderCardPedido;
  lojaNome: string;
  onStatusChange: (orderId: string, novoStatus: AdminOrderLifecycleStatus) => void;
  onMarkPreparing?: (orderId: string) => void;
  onPrintOrder?: () => void;
  onToast: (msg: string) => void;
}

export function normalizeAdminOrderStatus(
  status: BranchOrderStatus
): AdminOrderLifecycleStatus {
  if (status === 'novo' || status === 'aguardando_pix') return 'aguardando_pix';
  if (status === 'preparo' || status === 'pix_recebido') return 'pix_recebido';
  if (status === 'entrega' || status === 'em_rota') return 'em_rota';
  if (status === 'concluido') return 'concluido';
  if (status === 'recusado') return 'recusado';
  return 'aguardando_pix';
}

export const AdminOrderCard: React.FC<AdminOrderCardProps> = ({
  pedido,
  lojaNome,
  onStatusChange,
  onMarkPreparing,
  onPrintOrder,
  onToast,
}) => {
  const [loading, setLoading] = useState(false);

  const normalizedStatus = normalizeAdminOrderStatus(pedido.status);
  const cleanId = pedido.id.replace(/^#/, '').trim();
  const cleanCodigo = pedido.codigo.replace(/^#/, '').trim();

  const waPayload = {
    id: cleanId,
    codigo: cleanCodigo,
    clienteNome: pedido.clienteNome,
    clienteTelefone: pedido.clienteTelefone,
    lojaNome,
  };

  const waPixUrl = gerarLinkWhatsAppPedido(waPayload, 'pix_recebido');
  const waRotaUrl = gerarLinkWhatsAppPedido(waPayload, 'em_rota');

  const atualizarStatus = async (novoStatus: AdminOrderLifecycleStatus) => {
    if (loading) return;
    setLoading(true);
    try {
      onStatusChange(pedido.id, novoStatus);
      await updateFirestoreOrderStatus(cleanId, novoStatus);
    } catch (error) {
      console.error('Erro ao atualizar pedido:', error);
      onToast('Status atualizado localmente. Sincronize com o Google no topo do painel.');
    } finally {
      setLoading(false);
    }
  };

  const statusLabelResumo: Record<AdminOrderLifecycleStatus, string> = {
    aguardando_pix: 'Recebido / Aguardando confirmação',
    pix_recebido: 'Aceito e em preparo',
    em_rota: 'Saiu para entrega',
    concluido: 'Concluído / Entregue',
    recusado: 'Recusado',
  };

  const resumoMensagemWhatsApp =
    `Olá, *${pedido.clienteNome}*! 👋\n\n` +
    `Resumo do seu pedido *#${cleanCodigo}* no *${lojaNome}*:\n` +
    `• *Itens:* ${pedido.resumoItens}\n` +
    (typeof pedido.total === 'number' ? `• *Total:* ${formatBRL(pedido.total)}\n` : '') +
    `• *Pagamento:* ${pedido.formaPagamento}\n` +
    (pedido.endereco ? `• *Endereço:* ${pedido.endereco}\n` : '') +
    `• *Status atual:* ${statusLabelResumo[normalizedStatus]}\n\n` +
    `📍 Acompanhe ao vivo:\nhttps://saboro.pro/${encodeURIComponent(cleanId)}`;

  const phoneDigits = (pedido.clienteTelefone || '').replace(/\D/g, '');
  const ddiPhone = phoneDigits
    ? phoneDigits.startsWith('55')
      ? phoneDigits
      : `55${phoneDigits}`
    : '';
  const waResumoUrl = ddiPhone
    ? `https://wa.me/${ddiPhone}?text=${encodeURIComponent(resumoMensagemWhatsApp)}`
    : `https://wa.me/?text=${encodeURIComponent(resumoMensagemWhatsApp)}`;

  const badges: Record<AdminOrderLifecycleStatus, { texto: string; cor: string }> = {
    aguardando_pix: { texto: 'Novo / Aguardando', cor: 'bg-amber-100 text-amber-800' },
    pix_recebido: {
      texto: 'Aceito • Em Preparo',
      cor: 'bg-emerald-100 text-emerald-800',
    },
    em_rota: { texto: 'Saiu para Entrega', cor: 'bg-sky-100 text-sky-800' },
    concluido: { texto: 'Concluído', cor: 'bg-gray-100 text-gray-600' },
    recusado: { texto: 'Recusado', cor: 'bg-red-100 text-red-700' },
  };

  const badgeAtual = badges[normalizedStatus];

  return (
    <div className="bg-white rounded-3xl p-4 shadow-xs border border-[#EADFCF] space-y-3">
      {/* Cabeçalho do Card */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-extrabold text-[#1F1713] text-base truncate">
            {pedido.clienteNome}
          </h3>
          <p className="text-xs text-[#6E5C52] tabular-nums">
            Pedido #{cleanCodigo} • {pedido.horario || 'Agora mesmo'}
            {(pedido.printCount ?? 0) > 0 && ` · Impresso ${pedido.printCount}x`}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onPrintOrder && (
            <button
              type="button"
              onClick={onPrintOrder}
              title={(pedido.printCount ?? 0) > 0 ? 'Reimprimir comanda (2ª via)' : 'Imprimir comanda'}
              aria-label={`Imprimir comanda do pedido ${cleanCodigo}`}
              className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[#FAF7F2] border border-[#E2D4BF] hover:border-[#C62F2B] text-[#1F1A17] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#C62F2B]" />
              <span>{(pedido.printCount ?? 0) > 0 ? '2ª via' : 'Imprimir'}</span>
            </button>
          )}
          <span
            className={`text-[11px] font-extrabold px-2.5 py-1 rounded-full shrink-0 ${badgeAtual.cor}`}
          >
            {badgeAtual.texto}
          </span>
        </div>
      </div>

      {/* Resumo dos Itens e Pagamento */}
      <div className="bg-[#FFF7EC] border border-[#EADFCF] rounded-2xl p-3 text-sm space-y-1 text-[#3B2E28]">
        <p>
          <span className="text-[#6E5C52]">Item:</span>{' '}
          <strong>{pedido.resumoItens}</strong>
        </p>
        <p className="flex items-center justify-between gap-2 flex-wrap">
          <span>
            <span className="text-[#6E5C52]">Forma:</span>{' '}
            <strong className="text-[#D71920]">{pedido.formaPagamento}</strong>
          </span>
          {typeof pedido.total === 'number' && (
            <strong className="text-[#1F1713] tabular-nums">
              {formatBRL(pedido.total)}
            </strong>
          )}
        </p>
        {pedido.endereco && (
          <p className="text-xs text-[#6E5C52] pt-1">📍 {pedido.endereco}</p>
        )}
      </div>

      {/* Botões de Ação Dinâmicos */}
      <div className="pt-1 flex flex-col gap-2">
        {normalizedStatus === 'aguardando_pix' && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void atualizarStatus('pix_recebido')}
              className="flex-1 bg-[#D71920] hover:bg-[#B8141A] text-white font-extrabold py-2.5 px-3.5 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-1.5 transition active:scale-95 min-h-[42px] disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Aceitar</span>
            </button>
            <a
              href={waPixUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition active:scale-95 min-h-[42px]"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>WhatsApp</span>
            </a>
            <button
              type="button"
              disabled={loading}
              onClick={() => void atualizarStatus('recusado')}
              className="px-3 py-2.5 rounded-xl text-xs font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition flex items-center justify-center gap-1 min-h-[42px]"
            >
              <XCircle className="w-4 h-4 text-red-500 shrink-0" />
              <span>Recusar</span>
            </button>
          </div>
        )}

        {normalizedStatus === 'pix_recebido' && (
          <div className="flex flex-wrap gap-2">
            {onMarkPreparing && (
              <button
                type="button"
                disabled={loading}
                onClick={() => onMarkPreparing(pedido.id)}
                className="px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition active:scale-95 min-h-[42px] disabled:opacity-60 cursor-pointer"
              >
                <Clock className="w-4 h-4 shrink-0" />
                <span>Em preparo</span>
              </button>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={() => void atualizarStatus('em_rota')}
              className="flex-1 bg-sky-600 hover:bg-sky-700 text-white font-extrabold py-2.5 px-4 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition active:scale-95 min-h-[42px] disabled:opacity-60"
            >
              <Bike className="w-4 h-4 shrink-0" />
              <span>Saiu para Entrega</span>
            </button>
            <a
              href={waResumoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition active:scale-95 min-h-[42px]"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>WhatsApp</span>
            </a>
          </div>
        )}

        {normalizedStatus === 'em_rota' && (
          <div className="flex gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void atualizarStatus('concluido')}
              className="flex-1 bg-[#15803D] hover:bg-[#166534] text-white font-extrabold py-2.5 px-4 rounded-xl text-xs sm:text-sm transition active:scale-95 min-h-[42px] disabled:opacity-60"
            >
              Concluído
            </button>
            <a
              href={waRotaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition active:scale-95 min-h-[42px]"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>WhatsApp</span>
            </a>
          </div>
        )}

        {(normalizedStatus === 'concluido' || normalizedStatus === 'recusado') && (
          <div className="flex items-center justify-between text-xs font-semibold text-gray-500 px-1 pt-0.5 gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {normalizedStatus === 'concluido'
                ? 'Entrega concluída'
                : 'Pedido recusado'}
            </span>
            <a
              href={waResumoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white font-extrabold text-[11px] inline-flex items-center gap-1 transition"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span>WhatsApp</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
