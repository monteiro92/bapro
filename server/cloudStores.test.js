import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CloudStoreError,
  buildPublicStoreMirror,
  buildStoreDedupKey,
  validateAdminImportStoreInput,
} from './cloudStores.js';

test('buildPublicStoreMirror strips all PII fields from public_stores', () => {
  const mirror = buildPublicStoreMirror({
    storeId: 'uid-abc-123',
    storeData: {
      ownerId: 'uid-abc-123',
      nome: 'Teste Up',
      cidade: 'Redenção - PA',
      categoria: 'Lanches',
      icone: '🍔',
      logoUrl: 'https://firebasestorage.googleapis.com/v0/b/test/o/logo.jpg',
      email: 'dono@secret.com',
      whatsapp: '5594999998888',
      cpfCnpj: '11222333000181',
      asaasCustomerId: 'cus_secret_123',
      ownerName: 'Dono Secreto',
      liveOrders: [{ id: '#1', clienteNome: 'Maria' }],
      aberta: true,
      bloqueada: false,
    },
    nowIso: '2026-12-26T12:00:00.000Z',
  });

  assert.equal(mirror.id, 'uid-abc-123');
  assert.equal(mirror.name, 'Teste Up');
  assert.equal(mirror.city, 'Redenção - PA');
  assert.equal('email' in mirror, false);
  assert.equal('whatsapp' in mirror, false);
  assert.equal('cpfCnpj' in mirror, false);
  assert.equal('asaasCustomerId' in mirror, false);
  assert.equal('ownerName' in mirror, false);
  assert.equal('liveOrders' in mirror, false);
});

test('buildStoreDedupKey matches accent and whitespace variations for Teste Up', () => {
  const k1 = buildStoreDedupKey('Teste Up', 'Redenção - PA');
  const k2 = buildStoreDedupKey('  teste   up ', 'redencao - pa');
  assert.equal(k1, k2);
});

test('validateAdminImportStoreInput rejects base64 data URLs and validates store data', () => {
  assert.throws(
    () =>
      validateAdminImportStoreInput({
        name: 'Teste Up',
        city: 'Redenção - PA',
        logoUrl: 'data:image/png;base64,iVBORw0KGgo=',
      }),
    (err) => err instanceof CloudStoreError && err.errorCode === 'base64_image_forbidden'
  );

  const valid = validateAdminImportStoreInput({
    name: 'Teste Up',
    city: 'Redenção - PA',
    category: 'Lanches',
    logoUrl: 'https://firebasestorage.googleapis.com/v0/b/test/o/logo.jpg',
    menu: [
      { id: 'p1', name: 'X-Burger', price: 24.9, imageUrl: 'https://example.com/burger.jpg' },
    ],
  });
  assert.equal(valid.id, 'loja-teste-up');
  assert.equal(valid.menu.length, 1);
});
