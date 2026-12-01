export type WhatsAppPedidoTipo = 'pix_recebido' | 'em_rota';

export interface WhatsAppPedidoPayload {
  id: string;
  codigo: string;
  clienteNome: string;
  clienteTelefone: string;
  lojaNome: string;
}

export function formatarTelefoneDDI(telefone: string): string {
  const telefoneLimpo = (telefone || '').replace(/\D/g, '');
  if (!telefoneLimpo) return '';
  return telefoneLimpo.startsWith('55') ? telefoneLimpo : `55${telefoneLimpo}`;
}

export function buildOrderTrackingUrl(pedidoId: string): string {
  const cleanId = pedidoId.replace(/^#/, '').trim();
  return `https://saboro.pro/${encodeURIComponent(cleanId)}`;
}

export function gerarMensagemWhatsAppPedido(
  pedido: WhatsAppPedidoPayload,
  tipo: WhatsAppPedidoTipo
): string {
  const codigoLimpo = pedido.codigo.replace(/^#/, '').trim();
  const linkAcompanhar = buildOrderTrackingUrl(pedido.id);

  if (tipo === 'pix_recebido') {
    return (
      `Olá, *${pedido.clienteNome}*! ✅\n\n` +
      `Confirmamos o recebimento do seu PIX referente ao pedido *#${codigoLimpo}* no *${pedido.lojaNome}*.\n` +
      `Seu pedido já entrou em preparo!\n\n` +
      `📍 Acompanhe o andamento ao vivo:\n${linkAcompanhar}`
    );
  }

  return (
    `Olá, *${pedido.clienteNome}*! 🛵💨\n\n` +
    `Seu pedido *#${codigoLimpo}* no *${pedido.lojaNome}* acabou de sair para entrega!\n\n` +
    `📍 Acompanhe o status aqui:\n${linkAcompanhar}`
  );
}

export function gerarLinkWhatsAppPedido(
  pedido: WhatsAppPedidoPayload,
  tipo: WhatsAppPedidoTipo
): string {
  const ddiTelefone = formatarTelefoneDDI(pedido.clienteTelefone);
  const mensagem = gerarMensagemWhatsAppPedido(pedido, tipo);
  return `https://wa.me/${ddiTelefone}?text=${encodeURIComponent(mensagem)}`;
}
