import React, { useEffect, useMemo, useState } from 'react';
import { Printer, X } from 'lucide-react';
import type { BranchOrder } from '../../types/saboro';
import type { KitchenPrintConfig, KitchenPrintTemplate } from '../../types/saboro-modules';
import { parseOrderDate, parseOrderItems } from '../../utils/orderIntegrity';

interface KitchenReceiptPrintProps {
  order: BranchOrder | null;
  storeName: string;
  config: KitchenPrintConfig;
  autoPrinted?: boolean;
  onClose: () => void;
  onConfirmPrinted: (order: BranchOrder, meta: { autoPrinted: boolean }) => Promise<void> | void;
}

export const KitchenReceiptPrint: React.FC<KitchenReceiptPrintProps> = ({
  order,
  storeName,
  config,
  autoPrinted = false,
  onClose,
  onConfirmPrinted,
}) => {
  const [template, setTemplate] = useState<KitchenPrintTemplate>(config.defaultTemplate || 'kitchen_only');
  const [paperWidth, setPaperWidth] = useState<'80mm' | '58mm'>(config.paperWidth || '80mm');
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    setTemplate(config.defaultTemplate || 'kitchen_only');
    setPaperWidth(config.paperWidth || '80mm');
  }, [config.defaultTemplate, config.paperWidth, order?.id]);

  const parsedItems = useMemo(() => {
    if (!order) return [];
    return parseOrderItems(
      order.itemsDetail && order.itemsDetail.length > 0 ? order.itemsDetail : order.items,
      order.total
    );
  }, [order]);

  if (!order) return null;

  const isReprint = (Number(order.printCount) || 0) > 0;
  const dt = parseOrderDate(order.createdAt || order.horario);
  const formattedTime = dt
    ? dt.toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : order.horario || 'Agora';

  const handlePrint = async () => {
    setPrinting(true);
    try {
      await onConfirmPrinted(order, { autoPrinted });
      window.setTimeout(() => {
        window.print();
      }, 60);
    } finally {
      setPrinting(false);
    }
  };

  const subtotal = parsedItems.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0);
  const discount = Number(order.rouletteDiscount) || 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 saboro-print-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Imprimir comanda ${order.id}`}
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#FDF6EC] border border-[#E9DCC8] p-5 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
        {/* Controls (hidden during window.print) */}
        <div className="flex items-start justify-between gap-3 no-print">
          <div>
            <h3 className="text-base font-extrabold text-[#1F1A17]">
              Comanda Térmica · #{order.id}
            </h3>
            <p className="text-xs text-[#6B5D52]">
              {autoPrinted
                ? 'Disparo automático para a cozinha'
                : isReprint
                  ? `Impressa ${order.printCount}x anteriormente`
                  : 'Primeira via pronta para impressão'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-full bg-white border border-[#E9DCC8] flex items-center justify-center text-[#1F1A17] cursor-pointer"
            aria-label="Fechar pré-visualização"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 no-print">
          <div className="flex rounded-xl bg-white border border-[#E9DCC8] p-1">
            {([
              ['kitchen_only', 'Só Cozinha'],
              ['full_receipt', 'Caixa / Completo'],
            ] as Array<[KitchenPrintTemplate, string]>).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTemplate(key)}
                className={`flex-1 min-h-[36px] px-2 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  template === key ? 'bg-[#C62F2B] text-white' : 'text-[#5C4E44]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex rounded-xl bg-white border border-[#E9DCC8] p-1">
            {(['80mm', '58mm'] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setPaperWidth(w)}
                className={`flex-1 min-h-[36px] px-2 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                  paperWidth === w ? 'bg-[#1F1A17] text-white' : 'text-[#5C4E44]'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>

        {/* Printable Ticket */}
        <div className="flex justify-center bg-[#EFE7DA] rounded-2xl p-4 overflow-x-auto">
          <div
            id="saboro-print-root"
            data-paper-width={paperWidth}
            className={`saboro-thermal-ticket bg-white text-black font-mono text-[12px] leading-snug p-3 shadow-sm border border-dashed border-neutral-400 ${
              paperWidth === '58mm' ? 'w-[58mm]' : 'w-[80mm]'
            }`}
          >
            {isReprint && (
              <div className="text-center font-bold border-2 border-black py-1 mb-2 text-[11px] tracking-wide uppercase">
                *** 2ª VIA / REIMPRESSÃO ***
              </div>
            )}

            <div className="text-center border-b border-dashed border-black pb-2 mb-2">
              <p className="font-bold text-[14px] uppercase">{storeName}</p>
              <p className="text-[11px]">
                {template === 'kitchen_only' ? 'COMANDA DE COZINHA' : 'CUPOM DO PEDIDO'}
              </p>
              <p className="font-bold text-[15px] mt-1">PEDIDO #{order.id}</p>
              <p className="text-[11px]">{formattedTime}</p>
            </div>

            {template === 'full_receipt' ? (
              <div className="border-b border-dashed border-black pb-2 mb-2 space-y-0.5 text-[11px]">
                <p>
                  <span className="font-bold">Cliente:</span> {order.customer}
                </p>
                {order.phone && (
                  <p>
                    <span className="font-bold">Tel:</span> {order.phone}
                  </p>
                )}
                {order.address && (
                  <p>
                    <span className="font-bold">End:</span> {order.address}
                  </p>
                )}
              </div>
            ) : (
              <div className="border-b border-dashed border-black pb-1.5 mb-2 text-[11px]">
                <p>
                  <span className="font-bold">Cliente:</span> {order.customer}
                </p>
              </div>
            )}

            <div className="border-b border-dashed border-black pb-2 mb-2 space-y-1.5">
              <p className="font-bold text-[11px] uppercase">Itens do Pedido</p>
              {parsedItems.map((item, idx) => (
                <div key={`${item.name}-${idx}`} className="space-y-0.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold">
                      {item.quantity}x {item.name}
                    </span>
                    {template === 'full_receipt' && item.totalPrice > 0 && (
                      <span className="tabular-nums shrink-0">
                        R$ {item.totalPrice.toFixed(2).replace('.', ',')}
                      </span>
                    )}
                  </div>
                  {item.notes && (
                    <p className="text-[11px] pl-3">OBS: {item.notes}</p>
                  )}
                </div>
              ))}
            </div>

            {template === 'full_receipt' && (
              <div className="space-y-1 text-[11px] border-b border-dashed border-black pb-2 mb-2">
                {subtotal > 0 && (
                  <div className="flex justify-between">
                    <span>Subtotal itens</span>
                    <span className="tabular-nums">R$ {subtotal.toFixed(2).replace('.', ',')}</span>
                  </div>
                )}
                {discount > 0 && (
                  <div className="flex justify-between">
                    <span>Desconto Roleta ({order.rouletteCouponCode || 'CUPOM'})</span>
                    <span className="tabular-nums">-R$ {discount.toFixed(2).replace('.', ',')}</span>
                  </div>
                )}
                {order.freeShippingApplied && (
                  <div className="flex justify-between">
                    <span>Frete</span>
                    <span>GRÁTIS (Roleta)</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-[13px] pt-1">
                  <span>TOTAL</span>
                  <span className="tabular-nums">R$ {order.total.toFixed(2).replace('.', ',')}</span>
                </div>
                <p className="pt-1">
                  <span className="font-bold">Pagamento:</span> {order.payment}
                </p>
              </div>
            )}

            <div className="text-center text-[10px] pt-1">
              <p>Saborô · Pedido direto sem comissão</p>
              <p>Via #{(Number(order.printCount) || 0) + 1}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 no-print">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-white border border-[#DECDB6] text-sm font-bold text-[#1F1A17] cursor-pointer"
          >
            Fechar
          </button>
          <button
            type="button"
            disabled={printing}
            onClick={handlePrint}
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#C62F2B] hover:bg-[#A92420] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Printer className="h-4 w-4" />
            {printing ? 'Preparando...' : 'Imprimir agora'}
          </button>
        </div>
      </div>
    </div>
  );
};
