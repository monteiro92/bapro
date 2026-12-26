import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ProductCatalogError,
  buildCatalogBackupPayload,
  normalizeCloudProduct,
  validateCartAgainstCatalog,
} from './productCatalog.js';

test('normalizeCloudProduct enforces storeId binding and clamps fields', () => {
  const product = normalizeCloudProduct(
    {
      name: '  X-Saborô Especial  ',
      description: 'Hambúrguer artesanal com queijo',
      category: 'Lanches',
      price: 29.9,
      trackStock: true,
      stock: 15.9,
      imageUrl: 'https://firebasestorage.googleapis.com/v0/b/bucket/o/destaques%2Fs1%2Fburger.jpg?alt=media',
      available: true,
    },
    'store_abc',
    'item-1',
    'owner_uid'
  );

  assert.equal(product.storeId, 'store_abc');
  assert.equal(product.id, 'item-1');
  assert.equal(product.name, 'X-Saborô Especial');
  assert.equal(product.category, 'Lanches');
  assert.equal(product.price, 29.9);
  assert.equal(product.trackStock, true);
  assert.equal(product.stock, 15);
  assert.equal(product.available, true);
  assert.equal(product.updatedByUid, 'owner_uid');
});

test('normalizeCloudProduct rejects cross-tenant storeId mismatch', () => {
  assert.throws(
    () =>
      normalizeCloudProduct(
        { name: 'Pizza', price: 45, storeId: 'other_store' },
        'store_abc',
        'item-2',
        'owner_uid'
      ),
    (err) => err instanceof ProductCatalogError && err.errorCode === 'store_id_mismatch' && err.statusCode === 403
  );
});

test('normalizeCloudProduct rejects base64 data URLs and accepts HTTPS URLs', () => {
  assert.throws(
    () =>
      normalizeCloudProduct(
        { name: 'Açaí', price: 18, imageUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==' },
        'store_abc',
        'item-3',
        'owner_uid'
      ),
    (err) => err instanceof ProductCatalogError && err.errorCode === 'base64_image_forbidden'
  );

  const ok = normalizeCloudProduct(
    { name: 'Açaí', price: 18, imageUrl: 'https://cdn.example.com/acai.webp' },
    'store_abc',
    'item-3',
    'owner_uid'
  );
  assert.equal(ok.imageUrl, 'https://cdn.example.com/acai.webp');
});

test('normalizeCloudProduct auto-marks product unavailable when trackStock is true and stock is 0', () => {
  const product = normalizeCloudProduct(
    { name: 'Brigadeiro', price: 5, trackStock: true, stock: 0, available: true },
    'store_abc',
    'item-4',
    'owner_uid'
  );
  assert.equal(product.stock, 0);
  assert.equal(product.available, false);
});

test('validateCartAgainstCatalog ignores client price tampering and enforces stock', () => {
  const catalog = new Map([
    [
      'p1',
      { id: 'p1', storeId: 's1', name: 'Burger', price: 32, available: true, trackStock: true, stock: 5 },
    ],
    [
      'p2',
      {
        id: 'p2',
        storeId: 's1',
        name: 'Refrigerante',
        price: 8,
        isOfferActive: true,
        offerPrice: 6.5,
        available: true,
        trackStock: false,
      },
    ],
    [
      'p3',
      { id: 'p3', storeId: 's1', name: 'Brownie', price: 12, available: false, trackStock: true, stock: 0 },
    ],
  ]);

  const result = validateCartAgainstCatalog(
    [
      { id: 'p1', quantity: 2, price: 0.01 }, // attempt to tamper price
      { id: 'p2', quantity: 3, price: 0.01 },
    ],
    catalog
  );

  assert.equal(result.valid, true);
  assert.equal(result.subtotal, 83.5); // 2 * 32 + 3 * 6.5
  assert.equal(result.items[0].unitPrice, 32);
  assert.equal(result.items[1].unitPrice, 6.5);
  assert.equal(result.items[1].offerApplied, true);

  assert.throws(
    () => validateCartAgainstCatalog([{ id: 'p3', quantity: 1 }], catalog),
    (err) => err instanceof ProductCatalogError && err.errorCode === 'product_unavailable'
  );

  assert.throws(
    () => validateCartAgainstCatalog([{ id: 'p1', quantity: 6 }], catalog),
    (err) => err instanceof ProductCatalogError && err.errorCode === 'insufficient_stock'
  );
});

test('buildCatalogBackupPayload produces versioned backup for store and platform', () => {
  const storeBackup = buildCatalogBackupPayload({
    scope: 'store',
    storeId: 's1',
    storeName: 'Loja Um',
    products: [{ id: 'p1', name: 'X-Burger', price: 25 }],
    generatedAt: '2026-12-26T12:00:00.000Z',
  });
  assert.equal(storeBackup.schemaVersion, '1.0');
  assert.equal(storeBackup.scope, 'store');
  assert.equal(storeBackup.storeId, 's1');
  assert.equal(storeBackup.totalProducts, 1);

  const platformBackup = buildCatalogBackupPayload({
    scope: 'platform',
    stores: [{ id: 's1', name: 'Loja Um' }, { id: 's2', name: 'Loja Dois' }],
    products: [{ id: 'p1', storeId: 's1' }, { id: 'p2', storeId: 's2' }],
    generatedAt: '2026-12-26T12:00:00.000Z',
  });
  assert.equal(platformBackup.scope, 'platform');
  assert.equal(platformBackup.storesCount, 2);
  assert.equal(platformBackup.totalProducts, 2);
});
