# KhataCircle — Complete Feature Documentation

A plain-language guide to every feature in **KhataCircle** across Personal Khata, Group Circles, Split Methods, Settlement Engines, Privacy, Security, Offline Sync, and Exports.

---

## 1. Personal Khata (1-on-1 Customer Ledgers)

- **You Gave ₹ / You Got ₹ Tracking:** Log daily credit/debit entries with optional notes, shop names, dates, and `#tags`. Running balances (`Bal. ₹...`) update automatically after every entry.
- **1-Tap Settle Full Balance (`✅ Settle ₹...`):** Clears an entire pending customer balance in one tap by pre-filling `You Got` or `You Gave` with the exact balance and `"Full Settlement"` note.
- **Calculated Till Checkpoint (`⚡`):** Mark any transaction as a verified balance milestone. A golden milestone banner highlights it, and you can filter to see only entries after the previous checkpoint (`After Prev Calculated`) or tap `↺` to undo.
- **Customer Receipt & Bill Photo Gallery (`🖼️ Bills`):** Browse all receipt photos and PDF invoices attached across a customer's transactions in one gallery, and tap any bill to zoom or share.
- **Edit History & Audit Trail (`Edited ℹ️`):** Any modified transaction or group expense records its previous amounts, notes, and timestamps. Tap `Edited ℹ️` to view the full edit history table.
- **Bidirectional Swipe Actions:**
  - **Customer & Group Cards:** Swipe left-to-right to **Pin** (up to 3 items) or **Delete** to Bin.
  - **Transaction & Expense Rows:** Swipe **right** to **Edit** or toggle **Calc (`⚡`)**; swipe **left** to move to **Recycle Bin**.
- **Recycle Bin & Safe Restore:** Deleted transactions and group expenses move to the Bin first, where you can **Restore** individual items or **Empty Bin** permanently.
- **Smart Filters, Sorting & Analytics:**
  - Filter ledgers by **All**, **Receive**, **Pay**, or **Settled**, and search by name, shop, or phone.
  - Filter transactions by **All**, **After Prev Calculated**, **Specific Month**, or **Custom Date Range**, and **Sort By** `Newest First`, `Oldest First`, `Highest ₹`, or `Lowest ₹`.
  - View cashflow donut charts, recovery rate, and volume in **Customer Analytics**.

---

## 2. Group Circles & Recurring Bills

- **Shared Expense Circles:** Create groups for Flatmates, Trips, Food, Office, or Family and track spending in active cycles.
- **Cycle Budget Target:** Set a spending budget on any Circle and track live progress (`% spent`, amount left, or over-budget alerts).
- **Recurring Bills (`🔁`):** Automate repeating expenses (rent, Wi-Fi, electricity, maid) on weekly, monthly, or yearly schedules.
- **Zero Cycle & Certified Monthly History:** Close an active cycle at month-end or trip-end, lock an immutable historical snapshot, and start the next cycle at `₹0.00`.
- **QR Code & Circle Invite Codes:** Invite members using a scannable QR code or short Circle Code (with optional **Open Join Mode** or owner approval).

---

## 3. 6 Group Split Methods

| Method | How It Works | Best For |
| :--- | :--- | :--- |
| **Equal (`=`)** | Splits total evenly across selected members with exact paise rounding | Everyday shared bills |
| **Percentage (`% Split`)** | Assigns custom `%` shares per member (validated to `100%`) | Proportional splitting |
| **Custom (`₹`)** | Explicit rupee amounts per participant | Fixed unequal shares |
| **Itemized Bill** | Assigns individual bill items to specific members + auto pro-rates tax & delivery | Restaurant & grocery bills |
| **Shares (`1x`, `2x`, `3x`)** | Proportional split using multipliers | Couples, families, nights stayed |
| **Equal `± ₹`** | Applies per-member `±₹` adjustments first, then splits the remainder equally | Equal split + extra add-ons |

*(You can also set your preferred default split method in **Settings**.)*

---

## 4. 5 Group Settlement Engines

| Engine | Strategy | Best For |
| :--- | :--- | :--- |
| **⚡ Classic** | Direct pairwise bilateral netting (`A ↔ B` only) | Personal-ledger style hisaab |
| **🧠 Advance** | Greedy heap debt minimization (fewest transfers) | Friend groups & trips |
| **🏦 Single-Pool** | Everyone who owes pays one designated Group Treasurer, who pays out creditors | Pooled trip/event funds |
| **🎯 Exact-Match** | Matches exact 1-to-1 and 3-member zero-sum subgroups first | Larger Circles (`5+` members) |
| **🧾 Expense-by-Expense** | Un-netted bill-by-bill reimbursement per expense | Strict itemized reimbursement |

---

## 5. Privacy, Security & Personalization

- **Privacy Mode (`₹••••`) + 1s Hold-to-Peek:** Masks all balances across dashboards, customer rows, and expense lists. Press and hold any `₹••••` amount for **1 second** to reveal it with a live `5s → 1s` countdown before it re-masks.
- **App PIN Lock & Biometrics:** Protect your ledger with a 4-digit PIN and **Fingerprint / Face ID** unlock (`expo-local-authentication`).
- **Auto-Lock Timeout:** Automatically re-locks the app when returning from the background after `Immediate`, `After 1 min`, or `After 5 min`.
- **5 App Themes:** Switch seamlessly between **Light**, **Walnut & Linen**, **Dark**, **Night Dim** (low-glare muted palette), and **Pastel Pop** (5-color vibrant palette with ambient corner washes).
- **3 Built-In Language Modes & Downloadable Packs:** Choose between **English**, **En + Hinglish**, or **Hinglish (Full)** built in, plus lightweight (~6 KB) downloadable offline packs for **Hindi**, **Marathi**, **Gujarati**, **Tamil**, and **Bengali** (also applied to WhatsApp summaries & payment reminders).
- **Multi-Currency Display (8 Currencies):** Switch between **INR (`₹`)**, **USD (`$`)**, **EUR (`€`)**, **GBP (`£`)**, **AED**, **SAR**, **SGD (`S$`)**, and **JPY (`¥`)** in **Settings → Ledger & Group Rules** with automatic Indian or international number grouping.
- **Built-in Privacy Policy:** Plain-language local storage, Circle sync, camera, and data control policy accessible from **Settings → About KhataCircle**.
- **Haptic Feedback:** Tactile feedback on PIN entry, swipe gestures, and 2-second privacy peek (toggleable in Settings).

---

## 6. Offline-First, Cloud Sync, Sharing & Exports

- **100% Offline-First SQLite:** All ledgers, splits, and attachments are stored locally on-device first so everything works without internet. Pending changes queue and sync automatically when back online.
- **Google Account & Email Login:** Sign in with Google or Email & Password (with Forgot / Reset Password support) for optional multi-device encrypted cloud sync.
- **WhatsApp & Telegram Reminders:** Send 1-tap payment nudges in **Polite**, **Short**, or **Formal** tone, with an option to automatically include your UPI ID & payment link.
- **Compressed Google Drive Backup (`appDataFolder`):** Sign in with Google to create, restore, or delete a compressed backup inside your Google Drive's hidden App Data folder without accessing any other Drive files.
- **UPI QR, Deep Links & Return Prompt:** Show your personal Receive QR code, launch any UPI app from **Who Owes Whom**, and confirm *"Did you pay?"* in 1 tap upon returning to KhataCircle.
- **Offline Shopping List (`🛒`):** Add items with optional price & default quantity `1`, check off bought items (crossed out & faded), multi-select delete, and **Uncheck All**.
- **Compressed & Zoomable Receipts:** On-device photo compression, `note + date` auto-naming, 2-finger pinch/double-tap zoom (`1x–4x`), Save, and Share.
- **Multi-Format Exports:** Export statements as **PDF**, **CSV**, **Excel**, **JSON full backup**, or **Tally XML**.

---

[← Back to README](../README.md)
