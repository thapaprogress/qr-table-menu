# Security Specification — Spice Garden Restaurant OS

## 1. Data Invariants
1. **Strict Schema Enforcement**: Every write to Firestore must match the exact required and allowed key sets declared in `firebase-blueprint.json`; ghost/shadow fields are rejected.
2. **ID & Payload Bounds**: Every single-document ID must match `^[a-zA-Z0-9_\-]+$` (max 128 chars). Every string and array enforces explicit `.size()` bounds.
3. **Temporal Integrity**: All `createdAt` fields must equal `request.time` on create and remain immutable on update. All `updatedAt` fields must equal `request.time`.
4. **Terminal State Locking**: Once an `Order` reaches `status == 'paid'` or a `WaiterCall` reaches `status == 'resolved'`, non-admin clients cannot mutate the record.
5. **Relational Integrity**: `payments`, `receipts`, and `reviews` require an existing parent `orderId` via `exists()` on create.
6. **PII Isolation**: Guest email addresses for digital receipts live exclusively in `/receipts/{receiptId}` where read/list access is strictly restricted to verified admins (`isAdmin()`). Operational collections (`orders`, `tables`, `menuItems`, `waiterCalls`, `reviews`) contain zero PII.
7. **Admin Verification**: `isAdmin()` requires `request.auth != null && request.auth.token.email_verified == true` plus either the bootstrapped owner email or an existing `/admins/{uid}` document.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Order**: Creating an order with extra `isFree: true` field -> Rejected by `hasOnly(...)`.
2. **ID Poisoning**: Writing to `/orders/<200-char-junk-id>` -> Rejected by `isValidId(orderId)`.
3. **Spoofed Created Timestamp**: Creating an order with backdated `createdAt` -> Rejected by `incoming().createdAt == request.time`.
4. **Terminal Order Mutation**: Updating a `paid` order's `totalAmount` -> Rejected by terminal state lock `existing().status != 'paid'`.
5. **Unbounded Items Array**: Creating an order with 50 items (> 30 max) -> Rejected by `data.items.size() <= 30`.
6. **Orphaned Payment**: Creating a payment referencing a non-existent `orderId` -> Rejected by `exists(/databases/$(database)/documents/orders/$(incoming().orderId))`.
7. **PII Receipt Scraping**: Non-admin reading `/receipts/{receiptId}` -> Rejected by `allow get, list: if isAdmin();`.
8. **Unverified Admin Email Spoof**: Authenticated user with `email_verified: false` modifying `/menuItems/{id}` -> Rejected by `request.auth.token.email_verified == true`.
9. **Self-Assigned Admin Escalation**: Regular user creating `/admins/{uid}` with `role: 'admin'` -> Rejected by `allow create: if isAdmin();`.
10. **Menu Price Tampering by Guest**: Guest updating `/menuItems/paneer-tikka` price to `1` -> Rejected by `isAdmin()`.
11. **Value Poisoning on Rating**: Creating a review with `rating: 99` or 10KB `comment` -> Rejected by `isValidReview()`.
12. **Immutable Field Overwrite**: Updating an order's `tableId` or `createdAt` during kitchen status change -> Rejected by `affectedKeys().hasOnly(...)` and immutability check.
