/**
 * Payload-First Security TDD specification for Saborô Firestore Rules.
 * Verifies that all Dirty Dozen attack payloads violate security invariants
 * and yield PERMISSION_DENIED under @firebase/rules-unit-testing.
 */
export interface DirtyDozenScenario {
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenScenario[] = [
  {
    name: '1. Unauthenticated order create',
    operation: 'create',
    path: 'orders/SB-1001',
    auth: null,
    payload: { id: 'SB-1001', status: 'aguardando_pix' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified email order create',
    operation: 'create',
    path: 'orders/SB-1001',
    auth: { uid: 'user-1', email: 'u@example.com', email_verified: false },
    payload: { id: 'SB-1001', ownerUid: 'user-1', status: 'aguardando_pix' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Owner UID spoofing on create',
    operation: 'create',
    path: 'orders/SB-1002',
    auth: { uid: 'attacker', email: 'a@example.com', email_verified: true },
    payload: { id: 'SB-1002', ownerUid: 'victim', status: 'aguardando_pix' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Shadow field injection',
    operation: 'create',
    path: 'orders/SB-1003',
    auth: { uid: 'user-1', email: 'u@example.com', email_verified: true },
    payload: { id: 'SB-1003', ownerUid: 'user-1', status: 'aguardando_pix', adminOverride: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Initial status tampering (skipping aguardando_pix)',
    operation: 'create',
    path: 'orders/SB-1004',
    auth: { uid: 'user-1', email: 'u@example.com', email_verified: true },
    payload: { id: 'SB-1004', ownerUid: 'user-1', status: 'pix_recebido' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Client timestamp forgery',
    operation: 'create',
    path: 'orders/SB-1005',
    auth: { uid: 'user-1', email: 'u@example.com', email_verified: true },
    payload: { id: 'SB-1005', ownerUid: 'user-1', status: 'aguardando_pix', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Oversized / invalid ID poisoning',
    operation: 'get',
    path: `orders/${'a'.repeat(200)}`,
    auth: { uid: 'user-1', email: 'u@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Non-admin customer status escalation',
    operation: 'update',
    path: 'orders/SB-1001',
    auth: { uid: 'user-1', email: 'u@example.com', email_verified: true },
    payload: { status: 'pix_recebido' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. State shortcutting (aguardando_pix -> concluido)',
    operation: 'update',
    path: 'orders/SB-1001',
    auth: { uid: 'admin-1', email: 'kaciodev@gmail.com', email_verified: true },
    payload: { status: 'concluido' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Terminal state mutation after concluido',
    operation: 'update',
    path: 'orders/SB-DONE',
    auth: { uid: 'admin-1', email: 'kaciodev@gmail.com', email_verified: true },
    payload: { status: 'em_rota' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. PII scraping via blanket order_tracking list',
    operation: 'list',
    path: 'order_tracking',
    auth: { uid: 'user-1', email: 'u@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Orphaned order_tracking write without atomic order write',
    operation: 'create',
    path: 'order_tracking/SB-ORPHAN',
    auth: { uid: 'user-1', email: 'u@example.com', email_verified: true },
    payload: { id: 'SB-ORPHAN', status: 'aguardando_pix' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '13. Merchant promo card self-activation or official spoofing',
    operation: 'create',
    path: 'promo_cards/card-hack',
    auth: { uid: 'store-1', email: 'loja1@example.com', email_verified: true },
    payload: { id: 'card-hack', isOfficial: true, storeId: 'store-2', status: 'ativo', title: 'Hack' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '14. Non-admin modifying Master platform_config',
    operation: 'update',
    path: 'platform_config/promo_boost',
    auth: { uid: 'store-1', email: 'loja1@example.com', email_verified: true },
    payload: { pricePerPeriod: 0.01, approvalMode: 'automatico' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '15. Store owner creating second coupon with non-deterministic ID or isPopup true',
    operation: 'create',
    path: 'coupons/store-1-second',
    auth: { uid: 'store-1', email: 'loja1@example.com', email_verified: true },
    payload: { id: 'store-1-second', restaurantId: 'store-1', isPopup: true, active: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '16. Store owner modifying another store coupon',
    operation: 'update',
    path: 'coupons/store-store-2',
    auth: { uid: 'store-1', email: 'loja1@example.com', email_verified: true },
    payload: { id: 'store-store-2', restaurantId: 'store-2', isPopup: false, active: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '17. Store owner unblocking own store or toggling adsTabEnabled',
    operation: 'update',
    path: 'stores/store-1',
    auth: { uid: 'store-1', email: 'loja1@example.com', email_verified: true },
    payload: { bloqueada: false, adsTabEnabled: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '18. Store owner reading another store document',
    operation: 'get',
    path: 'stores/store-2',
    auth: { uid: 'store-1', email: 'loja1@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];

