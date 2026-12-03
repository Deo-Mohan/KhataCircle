# KhataCircle

**Offline-first Personal Khata (1-on-1 ledger) and Shared Expense Circle tracker** built with React Native, Expo, TypeScript, and on-device SQLite.

<p align="center">
  <img src="./device-shot.svg" alt="KhataCircle App Preview" width="760" />
</p>

---

## Overview

KhataCircle is an offline-first personal ledger and shared expense tracker for individuals, friends, and shopkeepers. Record daily credit/debit entries, split group bills six ways, settle dues via five smart engines, and share UPI QR or WhatsApp reminders. Protected by PIN, biometrics, Privacy Mode, and optional encrypted cloud backup sync anytime.

---

## Key Features

### Personal Khata (1-on-1 Ledgers)
- **You Gave ₹ / You Got ₹** tracking with automatic running balances and edit history.
- **1-Tap Settle Full Balance** button to pre-fill and square up dues in one tap.
- **Calculated Till Checkpoint (`⚡`)** to mark verified balance milestones and filter newer entries.
- **Customer Receipt & Bill Photo Gallery** to browse all attached receipt images and PDF invoices in one place.
- **Bidirectional Swipe Actions:** Swipe right on any transaction to **Edit** or **Mark Calculated**; swipe left to move to **Recycle Bin**.
- **Pinning & Recycle Bin:** Pin up to 3 important customers or groups at the top; safely restore deleted entries from the Bin.

### Group Circles & 6 Split Methods
- **6 Flexible Split Methods:**
  1. **Equal (`=`)** — Even split with exact paise rounding.
  2. **Percentage (`%`)** — Custom percentage shares totaling 100%.
  3. **Custom (`₹`)** — Exact rupee amounts per member.
  4. **Itemized Bill** — Assign individual items to members with automatic pro-rated tax & delivery.
  5. **Shares (`1x`, `2x`, `3x`)** — Proportional splitting by multipliers (couples, nights stayed, etc.).
  6. **Equal `± ₹`** — Apply per-member adjustments before splitting the remainder equally.
- **5 Group Settlement Engines:**
  1. **Classic** — Direct pairwise bilateral netting.
  2. **Advance** — Greedy heap debt minimization (fewest transfers).
  3. **Single-Pool (Treasurer)** — Everyone settles through one designated group Treasurer.
  4. **Exact-Match Optimizer** — Resolves exact 1-to-1 and 3-member zero-sum subgroups first.
  5. **Expense-by-Expense** — Un-netted bill-by-bill reimbursement.
- **QR Code & Circle Invite Codes:** Share a short Circle Code or QR so members can join from their own device.

### Privacy, Security & Offline-First
- **100% Offline-First SQLite:** Works anywhere without internet; queues changes for automatic sync when back online.
- **Privacy Mode (`₹••••`) + 2s Hold-to-Peek:** Masks all balances across dashboards and rows; hold any masked amount for 2 seconds to peek with a live `5s → 1s` countdown.
- **App PIN Lock, Auto-Lock & Biometrics:** 4-digit PIN, configurable background timeout (`Immediate`, `1 min`, `5 min`), and Fingerprint / Face ID unlock.
- **Haptic Feedback:** Tactile feedback on PIN entry, swipe gestures, and privacy peek (toggleable in Settings).

### Sharing, Reminders & Exports
- **WhatsApp Reminders:** 1-tap payment nudges in **Polite**, **Short**, or **Formal** tone with optional UPI payment link.
- **UPI QR & Deep Links:** Personal Receive QR code and ready-to-pay group settlement UPI links.
- **Multi-Format Exports:** Export clean statements as **PDF**, **CSV**, **Excel**, **JSON backup**, or **Tally XML**.

---

## Tech Stack

- **Framework:** React Native + Expo (SDK 58) + TypeScript
- **Local Storage:** `expo-sqlite` + `expo-secure-store`
- **Security:** `expo-local-authentication` + `expo-haptics`
- **Testing:** Vitest (`160` unit & integration tests across `33` test suites)

---

## Author & License

- **Author:** Krishna Mohan
- **License:** Private & Proprietary — All rights reserved by **Krishna Mohan**.
