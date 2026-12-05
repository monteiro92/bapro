# Saborô. Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity Integrity**: Every document in `/orders/{orderId}` and `/order_tracking/{orderId}` MUST carry `ownerUid == request.auth.uid` on creation and preserve `ownerUid` immutably on updates.
2. **State Integrity**: Order status transitions are strictly monotonic (`aguardando_pix` -> `pix_recebido` or `recusado`; `pix_recebido` -> `em_rota`; `em_rota` -> `concluido`). Terminal states (`concluido`, `recusado`) are locked against further modifications. Only verified admins (`isAdmin()`) may update order statuses.
3. **PII Isolation**: `/orders/{orderId}` stores customer PII (`clienteNome`, `clienteTelefone`, `endereco`) and forbids non-owner/non-admin reads and blanket `list` queries. `/order_tracking/{orderId}` contains zero PII and allows single-document `get` by exact `orderId` while blocking `list`.
4. **Atomicity Guarantee**: Every write to `/order_tracking/{orderId}` MUST sync atomically (`getAfter`) with `/orders/{orderId}` in the same batch.
5. **Temporal Integrity**: `createdAt`, `updatedAt`, `pixConfirmedAt`, `dispatchedAt`, and `completedAt` MUST equal `request.time` when set; `createdAt` is immutable.

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Order Create**: Creating `/orders/SB-1001` with `request.auth == null`.
2. **Unverified Email Create**: Creating `/orders/SB-1001` when `request.auth.token.email_verified == false`.
3. **UID Spoofing on Create**: Creating `/orders/SB-1001` with `ownerUid: "victim-uid"` while authenticated as `"attacker-uid"`.
4. **Shadow Field Injection**: Creating `/orders/SB-1001` with an extra field `isAdmin: true` or `discountHack: 999`.
5. **Initial Status Tampering**: Creating `/orders/SB-1001` with `status: "pix_recebido"` or `"concluido"` instead of `"aguardando_pix"`.
6. **Client Timestamp Forgery**: Creating `/orders/SB-1001` with a forged `createdAt` not equal to `request.time`.
7. **Oversized ID Poisoning**: Accessing `/orders/${"a".repeat(200)}` or `/orders/invalid$id`.
8. **Customer Status Escalation**: Non-admin owner calling `updateDoc` on `/orders/SB-1001` to set `status: "pix_recebido"`.
9. **State Shortcutting**: Admin attempting to jump directly from `aguardando_pix` to `concluido` without passing `pix_recebido` -> `em_rota`.
10. **Terminal State Mutation**: Modifying an order whose status is already `concluido` or `recusado`.
11. **PII Scraping (`list` / `get`)**: Authenticated non-admin user listing `/orders` without `ownerUid == request.auth.uid` or reading another user's `/orders/{otherId}`, or listing `/order_tracking`.
12. **Orphaned Tracking Write**: Writing `/order_tracking/SB-9999` without an atomic matching `/orders/SB-9999` write in the same batch.
13. **Merchant Promo Card Self-Activation / Official Spoofing**: Store owner creating `/promo_cards/c1` with `status: "ativo"` or `isOfficial: true` or `storeId: "other-store"`.
14. **Merchant Master Config Tampering**: Store owner updating `/platform_config/promo_boost` or writing directly to `/asaas_payments/{id}`.
15. **Store Owner Exceeding 1 Coupon or Spoofing Global Coupon**: Store owner creating `/coupons/custom-id` (anything other than `/coupons/store-{uid}`), creating with `isPopup: true`, or writing `restaurantId != request.auth.uid`.
16. **Store Owner Self-Unblocking or Modifying Master Fields**: Blocked store owner attempting to set `bloqueada: false`, change `adsTabEnabled`, or mutate store/orders/coupons while `bloqueada == true`.
17. **Master / Store Owner Cross-Role Access**: Store owner accessing another store's `/stores/{otherId}` or `/orders/{otherOrder}`; Master attempting store-owner self-registration at `/stores/{adminUid}`.
