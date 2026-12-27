import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSafePushPayload,
  createWebPushService,
  subscriptionMatchesEvent,
} from './webPush.js';

const MOCK_ENV = {
  VAPID_PUBLIC_KEY: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
  VAPID_PRIVATE_KEY: 'test-private-key-placeholder-only',
  VAPID_SUBJECT: 'mailto:contato@saboro.pro',
};

function makeSub(suffix) {
  return {
    endpoint: `https://push.example.com/sub/${suffix}`,
    keys: {
      p256dh: `p256dh_${suffix}_key_value`,
      auth: `auth_${suffix}_value`,
    },
  };
}

test('buildSafePushPayload never leaks customer address or phone', () => {
  const payload = buildSafePushPayload({
    eventType: 'new_order',
    data: {
      storeId: 'store-1',
      storeName: 'Pizzaria Redenção',
      orderId: 'SB-9001',
      orderCode: 'SB-9001',
      customerAddress: 'Rua Brasil 999 Centro',
      customerPhone: '(94) 99999-8888',
      endereco: 'Avenida Teste 123',
      telefone: '94988887777',
    },
  });

  const serialized = JSON.stringify(payload);
  assert.doesNotMatch(serialized, /Rua Brasil/i);
  assert.doesNotMatch(serialized, /99999-8888/);
  assert.doesNotMatch(serialized, /Avenida Teste/i);
  assert.doesNotMatch(serialized, /94988887777/);
  assert.equal(payload.url, '/?painel=dono&orderId=SB-9001');
});

test('subscriptionMatchesEvent strictly routes by role and storeId', () => {
  const ownerA = { uid: 'store-a', role: 'owner', storeId: 'store-a', active: true };
  const ownerB = { uid: 'store-b', role: 'owner', storeId: 'store-b', active: true };
  const motoA = { uid: 'moto-a', role: 'motoboy', storeId: 'store-a', active: true };
  const motoGlobal = { uid: 'moto-g', role: 'motoboy', storeId: '', active: true };
  const admin = { uid: 'admin-1', role: 'admin', storeId: '', active: true };

  // Owner gets only own store order events
  assert.equal(subscriptionMatchesEvent(ownerA, 'new_order', { storeId: 'store-a' }), true);
  assert.equal(subscriptionMatchesEvent(ownerB, 'new_order', { storeId: 'store-a' }), false);
  assert.equal(subscriptionMatchesEvent(ownerA, 'order_cancelled', { storeId: 'store-a' }), true);
  assert.equal(subscriptionMatchesEvent(motoA, 'new_order', { storeId: 'store-a' }), false);
  assert.equal(subscriptionMatchesEvent(admin, 'new_order', { storeId: 'store-a' }), false);

  // Motoboy gets assigned / ready events
  assert.equal(
    subscriptionMatchesEvent(motoA, 'delivery_assigned', { storeId: 'store-a', motoboyUid: 'moto-a' }),
    true
  );
  assert.equal(
    subscriptionMatchesEvent(motoGlobal, 'delivery_assigned', { storeId: 'store-a', motoboyUid: 'moto-a' }),
    false
  );
  assert.equal(subscriptionMatchesEvent(motoA, 'order_ready', { storeId: 'store-a' }), true);
  assert.equal(subscriptionMatchesEvent(motoGlobal, 'order_ready', { storeId: 'store-a' }), true);
  assert.equal(subscriptionMatchesEvent(ownerA, 'order_ready', { storeId: 'store-a' }), false);

  // Admin master gets only MEI queue and new store
  assert.equal(subscriptionMatchesEvent(admin, 'mei_queue_new', { storeId: 'store-a' }), true);
  assert.equal(subscriptionMatchesEvent(ownerA, 'mei_queue_new', { storeId: 'store-a' }), false);
  assert.equal(subscriptionMatchesEvent(admin, 'new_store', { storeId: 'store-a' }), true);
  assert.equal(subscriptionMatchesEvent(motoA, 'new_store', { storeId: 'store-a' }), false);
});

test('service deduplicates events, stops on unsubscribe, and removes 410 stale endpoints', async () => {
  const sentMessages = [];
  const service = createWebPushService({
    env: MOCK_ENV,
    sender: async (sub, payloadStr) => {
      if (sub.endpoint.endsWith('/expired')) {
        const err = new Error('Gone');
        err.statusCode = 410;
        throw err;
      }
      sentMessages.push({ endpoint: sub.endpoint, payload: JSON.parse(payloadStr) });
    },
  });

  await service.subscribe({ uid: 'store-1', role: 'owner', storeId: 'store-1', subscription: makeSub('owner1') });
  await service.subscribe({ uid: 'store-2', role: 'owner', storeId: 'store-2', subscription: makeSub('owner2') });
  await service.subscribe({ uid: 'store-1', role: 'owner', storeId: 'store-1', subscription: makeSub('expired') });

  const first = await service.sendEvent({
    eventType: 'new_order',
    data: { storeId: 'store-1', storeName: 'Loja 1', orderId: 'SB-100', orderCode: 'SB-100' },
  });
  assert.equal(first.sent, 1);
  assert.equal(first.removed, 1);
  assert.equal(sentMessages.length, 1);
  assert.equal(sentMessages[0].endpoint, 'https://push.example.com/sub/owner1');

  // Duplicate event must be skipped
  const second = await service.sendEvent({
    eventType: 'new_order',
    data: { storeId: 'store-1', storeName: 'Loja 1', orderId: 'SB-100', orderCode: 'SB-100' },
  });
  assert.equal(second.duplicated, true);
  assert.equal(sentMessages.length, 1);

  // After logout/unsubscribe, no more sends
  await service.unsubscribe({ uid: 'store-1' });
  const third = await service.sendEvent({
    eventType: 'order_cancelled',
    data: { storeId: 'store-1', storeName: 'Loja 1', orderId: 'SB-101', orderCode: 'SB-101' },
  });
  assert.equal(third.sent, 0);
  assert.equal(sentMessages.length, 1);
});

test('customer receives only own order status updates across all 5 statuses', async () => {
  const sent = [];
  const service = createWebPushService({
    env: MOCK_ENV,
    sender: async (sub, payloadStr) => {
      sent.push({ endpoint: sub.endpoint, payload: JSON.parse(payloadStr) });
    },
  });

  await service.subscribe({ uid: 'cust-1', role: 'customer', subscription: makeSub('c1') });
  await service.subscribe({ uid: 'cust-2', role: 'customer', subscription: makeSub('c2') });

  const statuses = ['aceito', 'em_preparo', 'saiu_para_entrega', 'entregue', 'cancelado'];
  for (const status of statuses) {
    await service.sendEvent({
      eventType: 'customer_order_status',
      data: {
        customerUid: 'cust-1',
        customerStatus: status,
        storeId: 'store-1',
        storeName: 'Brasa Redenção',
        orderId: 'SB-555',
        orderCode: 'SB-555',
      },
    });
  }

  assert.equal(sent.length, 5);
  assert.ok(sent.every((m) => m.endpoint === 'https://push.example.com/sub/c1'));
  assert.equal(sent[0].payload.title, 'Pedido aceito');
  assert.equal(sent[1].payload.title, 'Pedido em preparo');
  assert.equal(sent[2].payload.title, 'Saiu para entrega');
  assert.equal(sent[3].payload.title, 'Pedido entregue');
  assert.equal(sent[4].payload.title, 'Pedido cancelado');
});

test('promotions require separate opt-in and broadcast requires explicit confirmation', async () => {
  const sent = [];
  const service = createWebPushService({
    env: MOCK_ENV,
    sender: async (sub, payloadStr) => {
      sent.push({ endpoint: sub.endpoint, payload: JSON.parse(payloadStr) });
    },
  });

  await service.subscribe({ uid: 'cust-optout', role: 'customer', subscription: makeSub('optout') });
  await service.subscribe({ uid: 'cust-optin', role: 'customer', promotionsEnabled: true, subscription: makeSub('optin') });

  const stats = service.getBroadcastStats();
  assert.equal(stats.totalUsers, 2);
  assert.equal(stats.promoUsers, 1);

  await assert.rejects(
    () => service.sendBroadcast({ title: 'Promoção', message: 'Cupom hoje!', isPromotion: true, confirmed: false }),
    /Confirme o envio/i
  );

  const promoRes = await service.sendBroadcast({
    title: 'Cupom de Hoje',
    message: 'Use SABORO10 no app!',
    isPromotion: true,
    confirmed: true,
  });
  assert.equal(promoRes.sent, 1);
  assert.equal(sent[0].endpoint, 'https://push.example.com/sub/optin');

  // Turn off promos in Perfil
  await service.setPromotionsPreference({ uid: 'cust-optin', enabled: false });
  assert.equal(service.getBroadcastStats().promoUsers, 0);

  const promoAfterOff = await service.sendBroadcast({
    title: 'Outra Promoção',
    message: 'Mais desconto!',
    isPromotion: true,
    confirmed: true,
  });
  assert.equal(promoAfterOff.sent, 0);

  // Non-promo broadcast reaches both active users
  const generalRes = await service.sendBroadcast({
    title: 'Aviso do Saborô',
    message: 'Horário especial de feriado.',
    isPromotion: false,
    confirmed: true,
  });
  assert.equal(generalRes.sent, 2);
});

