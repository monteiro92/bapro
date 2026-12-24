import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDemoFirebaseUser,
  createInitialDemoState,
  DEMO_DATA_STORAGE_KEY,
  DEMO_SESSION_STORAGE_KEY,
  DEMO_STORE_ID,
  DEMO_USER_EMAIL,
  DEMO_USER_UID,
  isDemoStoreId,
  isDemoUser,
} from './demoMode';

test('createInitialDemoState creates Saborô Demo store isolated from real data', () => {
  const fixedNow = Date.UTC(2026, 11, 14, 15, 0, 0);
  const state = createInitialDemoState(fixedNow);

  assert.equal(state.store.id, DEMO_STORE_ID);
  assert.equal(state.store.name, 'Saborô Demo');
  assert.equal(state.store.isDemo, true);
  assert.equal(state.store.isOpen, true);
  assert.ok(state.store.menu.length >= 5);
  assert.ok(state.store.liveOrders.length >= 5);
  assert.ok(state.store.liveOrders.every((ord) => ord.isDemo === true && ord.restaurantId === DEMO_STORE_ID));
  assert.ok(state.coupons.length >= 1 && state.coupons.every((c) => c.isDemo === true));
  assert.ok(state.stories.length >= 1 && state.stories.every((s) => s.isDemo === true));
  assert.ok(state.promoCards.length >= 1 && state.promoCards.every((p) => p.isDemo === true));
  assert.ok(state.turbinarAds.length >= 1 && state.turbinarAds.every((a) => a.isDemo === true));
  assert.ok(state.reviews.length >= 3);
  assert.equal(state.customerOrders.length, 0);
});

test('demo user and storage keys remain completely separate from real keys', () => {
  const demoUser = createDemoFirebaseUser();

  assert.equal(demoUser.uid, DEMO_USER_UID);
  assert.equal(demoUser.email, DEMO_USER_EMAIL);
  assert.equal(isDemoUser(demoUser), true);
  assert.equal(isDemoUser({ uid: 'real-uid', email: 'real@loja.com' }), false);

  assert.equal(isDemoStoreId(DEMO_STORE_ID), true);
  assert.equal(isDemoStoreId('brasa'), false);
  assert.equal(isDemoStoreId(null), false);

  assert.ok(!DEMO_SESSION_STORAGE_KEY.startsWith('saboro_'));
  assert.ok(!DEMO_DATA_STORAGE_KEY.startsWith('saboro_'));
});
