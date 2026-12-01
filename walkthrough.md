# Security Summary

## Overview of Audit and Fixes
A full technical and security audit was performed on the Saborô. Firebase configuration, Firestore collections, Firestore and Storage rules, Firebase Authentication flows, backend server integration (`server.js`), and client-side real-time listeners.

### Key Fixes Applied
1. **Backend Named-Database Alignment (`server.js`, `.env.example`)**:
   - The backend previously called `initializeApp()` without a `projectId` fallback and `getFirestore()` without the named database ID, targeting `(default)` instead of `ai-studio-sabor-6729e332-063d-42e7-96c2-6fa1262cde73`.
   - Updated `server.js` to load `firebase-applet-config.json`, apply `FIREBASE_PROJECT_ID` / `FIRESTORE_DATABASE_ID` overrides when set, and initialize `getFirestore(adminApp, firestoreDatabaseId)`.
2. **Firestore Security Rules Hardening (`firestore.rules`)**:
   - Added schema, ID format (`isValidId`), HTTPS URL validation (`bannerUrl`), immutable key guards, and server timestamp (`request.time`) enforcement for `destaques_ativos/{lojaId}` and `cidades_atendidas/{cidadeId}`.
   - Added email consistency check on non-anonymous `stores/{storeId}` creation (`incoming().email == request.auth.token.email`).
   - Kept default-deny catch-all, customer PII isolation on `orders/{orderId}`, non-PII single-document tracking on `order_tracking/{orderId}`, and monotonic status state transitions.
   - Deployed updated `firestore.rules` via the Firebase rules deployment action.
3. **Firebase Storage Rules & Client Upload Hardening (`storage.rules`, `AdminMasterDestaques.tsx`, `OwnerMenuAndCoupons.tsx`, `ImpulsionarTab.tsx`)**:
   - Replaced wildcard `image/.*` (which permitted `image/svg+xml` script payloads) with a strict raster allowlist (`image/jpeg`, `image/png`, `image/webp`, `image/gif`).
   - Added `fileName` length/path-traversal bounds, separated `get` from `list` (`allow list: if false`), separated `create, update` from `delete`, and authorized verified Master uploads alongside the store owner.
4. **Firebase Configuration, Composite Indexes & Listener Optimization (`.firebaserc`, `firebase.json`, `firestore.indexes.json`, `src/firebase.ts`, `src/App.tsx`, `PainelRestaurante.tsx`)**:
   - Created missing `.firebaserc`, `firebase.json`, and `firestore.indexes.json`.
   - Bounded `orders` queries with `limit(100)` (and `orderBy('createdAt', 'desc')` for Admin) and prevented duplicate `orders` `onSnapshot` subscriptions while `PainelRestaurante` is mounted.
5. **Partner Authentication & Admin UI Safety (`AuthRestaurante.tsx`, `AdminMasterCidades.tsx`, `AdminMasterDestaques.tsx`)**:
   - Added inline password recovery (`sendPasswordResetEmail`) and lowercase email normalization in `AuthRestaurante.tsx`.
   - Replaced iframe-blocked `window.confirm` dialogs with two-step inline confirmation buttons in Master Admin panels.

## PoC Verification

| Check | Scope | Result |
| --- | --- | --- |
| ESLint Security Rules (`npx eslint .`) | `firestore.rules`, `storage.rules` | Passed (0 errors, 0 warnings) |
| TypeScript (`npx tsc --noEmit`) | Entire React + TypeScript codebase | Passed (0 errors) |
| Production Build (`npm run build`) | Vite bundle + PWA service worker | Passed (`dist/` generated) |
| Dependency Audit (`npm audit --audit-level=moderate --omit=dev`) | Runtime dependencies | Passed (0 moderate+ vulnerabilities) |
| Firestore Rules Deployment (`DeployRules`) | `firestore.rules` | Succeeded |
| Local Firebase Emulator Suite | Automated rule-engine unit tests | Not executed (`java` JRE unavailable in container) |

### Residual Architectural Notes
- Catalog (`restaurants`, `products`), `cupons`, and `notifications` are not yet persisted as Firestore collections; they remain seeded data and browser `localStorage` state.
- Customer checkout orders record the chosen payment method (`aguardando_pix`) and dispatch via WhatsApp (`wa.me`) without automated server-side price recalculation or payment gateway settlement. Automated PIX settlement exists only for Partner Boost plans via Asaas (`/api/asaas-pix`, `/api/asaas-webhook`).
- `storage.rules` and `firestore.indexes.json` were hardened/created in the repository and still require Firebase CLI/Console publishing if not deployed outside `DeployRules`.
