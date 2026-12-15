# KhataCircle

**Offline-first Personal Khata (1-on-1 ledger) and Shared Expense Circle tracker** built with React Native, Expo, TypeScript, and on-device SQLite.

<p align="center">
  <img src="https://img.shields.io/badge/React%20Native-0.88-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React Native" />
  <img src="https://img.shields.io/badge/Expo-SDK%2058-000020?style=for-the-badge&logo=expo&logoColor=white" alt="Expo SDK 58" />
  <img src="https://img.shields.io/badge/TypeScript-5.4-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Offline--First-SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" />
  <a href="https://github.com/Deo-Mohan/KhataCircle/releases">
    <img src="https://img.shields.io/badge/Download-Android%20APK%20(Pre--Release)-3DDC84?style=for-the-badge&logo=android&logoColor=white" alt="Download Android APK" />
  </a>
</p>

<p align="center">
  <img src="./device-shot.svg" alt="KhataCircle App Preview" width="760" />
</p>

---

## Overview

KhataCircle is an offline-first personal ledger and shared expense tracker for individuals, friends, and shopkeepers. Record daily credit/debit entries, split group bills six ways, settle dues via five smart engines, and share UPI QR or WhatsApp reminders. Protected by PIN, biometrics, Privacy Mode, and optional encrypted cloud backup sync anytime.

<p align="center">
  <a href="./docs/FEATURES.md">
    <img src="./docs/images/features-button.svg" alt="Explore Full Feature Guide" width="320" />
  </a>
  &nbsp;&nbsp;
  <a href="./docs/PRODUCT_ARCHITECTURE.md">
    <img src="./docs/images/docs-button.svg" alt="Read Full Architecture & Docs" width="320" />
  </a>
</p>

---

## App Screenshots

| Circle Workspace (Light Mode) | Personal Khata (Dark Mode) | Settings (Walnut & Linen Theme) |
| :---: | :---: | :---: |
| <img src="./docs/images/circle-workspace-light.png" alt="Circle Workspace Light Mode" width="230" /> | <img src="./docs/images/personal-khata-dark.png" alt="Personal Khata Dark Mode" width="230" /> | <img src="./docs/images/settings-walnut-theme.png" alt="Settings Walnut & Linen Theme" width="230" /> |

| Customer Analytics | QR & Circle Invite Code | Expense Breakdown |
| :---: | :---: | :---: |
| <img src="./docs/images/customer-analytics.png" alt="Customer Analytics" width="230" /> | <img src="./docs/images/circle-qr-invite.png" alt="QR & Circle Invite Code" width="230" /> | <img src="./docs/images/expense-breakdown.png" alt="Expense Breakdown" width="230" /> |

---

## Architecture & Offline-First Flow

```mermaid
flowchart LR
    UI["React Native Screens & Components"] --> Hook["Custom Hooks (useCustomersList, useGroupWorkspace)"]
    Hook --> LocalDB["On-Device SQLite (Offline-First)"]
    Hook --> Privacy["PrivacyAmount (₹•••• + 1s Hold-to-Peek)"]
    LocalDB --> SyncQ["Sync Queue (Pending Changes)"]
    SyncQ -->|When Online| Cloud["Encrypted Cloud Sync (Multi-Device)"]
    UI --> Share["WhatsApp / Telegram / PDF / CSV / Tally XML / UPI QR"]
```

---

## 6 Group Split Methods

| Method | How It Works | Best For |
| :--- | :--- | :--- |
| **Equal (`=`)** | Splits total evenly with exact paise remainder distribution | Everyday group bills |
| **Percentage (`%`)** | Assigns custom `%` shares per member (validated to 100%) | Proportional sharing |
| **Custom (`₹`)** | Explicit rupee amount per participant | Unequal fixed shares |
| **Itemized Bill** | Assigns individual items to members + auto pro-rated tax/delivery | Restaurant & grocery bills |
| **Shares (`1x`, `2x`)** | Proportional split using multipliers (`1x`, `2x`, `3x`) | Couples, families, nights stayed |
| **Equal `± ₹`** | Applies per-member `±₹` adjustments, splits remainder equally | Equal split + extra add-ons |

---

## 5 Group Settlement Engines

| Engine | Strategy | Best For |
| :--- | :--- | :--- |
| **⚡ Classic** | Direct pairwise bilateral netting (`A ↔ B` only) | Personal-ledger style hisaab |
| **🧠 Advance** | Greedy heap debt minimization (fewest transfers) | Friend groups & trips |
| **🏦 Single-Pool** | Routes all dues through one designated Group Treasurer | Pooled trip/event funds |
| **🎯 Exact-Match** | Matches exact 1-to-1 & 3-member zero-sum subgroups first | Larger Circles (5+ members) |
| **🧾 Expense-by-Expense** | Un-netted bill-by-bill reimbursement | Strict itemized reimbursement |

---

## Key Features

### Personal Khata & Group Workflows
- **You Gave ₹ / You Got ₹** tracking with automatic running balances.
- **Fast Numpad & Quick Calculator:** Custom calculator keypad with `+`, `-`, `×`, `=`, `+₹100`, `+₹500`, `+₹1,000` chips, learned frequent amounts, `▾` hide button, and tap-outside dismissal.
- **Payment Mode Icons:** Tag entries with **Cash, GPay, PhonePe, Paytm, BHIM, CRED, Amazon Pay, or Bank / Card** — rendered as crisp icons across ledgers, analytics, edit history, and recycle bins.
- **Exact Date & Time Picker:** Adjust entry date, hour, minute, and AM/PM with full timestamp visibility in details and edit history.
- **Edit History (`Edited`):** Minimal WhatsApp-style `Edited` label at the bottom of cards opening theme-aware chronological NOW vs PREV snapshots with payment icons and timestamps.
- **Recurring Bills (`🔁`):** Automate repeating group bills (rent, Wi-Fi, utilities) on weekly, monthly, or yearly schedules.
- **1-Tap Settle Full Balance** button to pre-fill `"Full Settlement"` in one tap.
- **Calculated Till Checkpoint (`⚡`)** to mark verified balance milestones and filter newer entries.
- **Customer Receipt & Bill Photo Gallery (`🖼️ Bills`) & Zoomable Viewer:** Browse attached receipt images and PDFs with `note + date` auto-naming, on-device compression, 2-finger pinch/double-tap zoom (`1x–4x`), Save, and Share.
- **Offline Shopping List (`🛒`):** Quick checklist with optional price & quantity (defaults to `1`), check-off strikethrough, long-press multi-select delete, and **Uncheck All** from the 3-dot menu.
- **Instant Ledger Filters, Monthly Cashflow & Double-Entry Guard:** 1-tap `All`, `This Month`, `Cash`, `UPI / Online` filter chips, `THIS MONTH` Gave/Got/Net summary pill, 2-minute duplicate-entry confirmation guard, and a 30-day local backup nudge.
- **5 Themes + Frosted Glass Blur:** Crisp **Light**, warm **Walnut & Linen**, **Dark**, low-glare **Night Dim**, and 5-color **Pastel Pop** (with ambient mesh backdrop) plus native frosted-glass modal blur.
- **3 Built-In Language Modes & Downloadable Packs:** Built-in **English**, **En + Hinglish**, and **Hinglish (Full)**, plus lightweight (~6 KB) downloadable offline packs for **हिन्दी (Hindi)**, **मराठी (Marathi)**, **ગુજરાતી (Gujarati)**, **தமிழ் (Tamil)**, and **বাংলা (Bengali)** in **Settings → Language** — including localized WhatsApp summaries & payment reminders.
- **Multi-Currency Display (8 Currencies):** Switch between **INR (`₹`)**, **USD (`$`)**, **EUR (`€`)**, **GBP (`£`)**, **AED**, **SAR**, **SGD (`S$`)**, and **JPY (`¥`)** in **Settings → Ledger & Group Rules** with automatic Indian or international grouping across ledgers, numpad chips, charts, and the brand coin.
- **Compressed Google Drive Backup (`appDataFolder`):** Sign in with Google to upload, restore, or delete a compressed backup inside your hidden Google Drive App Data folder — never touching any other Drive files.
- **UPI App Pay & Auto-Return Settlement:** Launch any UPI app from Settlement View and get a 1-tap *"Did you pay?"* confirmation prompt on return.

### Privacy, Security & Exports
| Feature | Details |
| :--- | :--- |
| **Privacy Mode (`₹••••`)** | Masks all balances; hold any amount **1s** to peek with a live `5s → 1s` countdown |
| **Built-in Privacy Policy** | Transparent local-first data & camera/sync policy in **Settings → About KhataCircle** |
| **App PIN & Biometrics** | 4-digit PIN (PBKDF2-SHA256 + lockout timer) & Fingerprint / Face ID (requires PIN) |
| **Auto-Lock Timeout** | Re-locks automatically after `Immediate`, `1 min`, or `5 min` in background |
| **Haptic Feedback** | Tactile feedback on PIN entry, swipe gestures, and privacy peek |
| **WhatsApp & UPI** | Polite / Short / Formal reminder tones, tap-to-copy UPI ID, & Shareable PNG UPI QR Card |
| **Multi-Format Exports** | PDF, CSV, Excel, JSON backup, and Tally XML |

---

## Download & Documentation

<p>
  <a href="https://github.com/Deo-Mohan/KhataCircle/releases">
    <img src="./docs/images/apk-prerelease-button.svg" alt="Download Pre-Release APK" width="320" />
  </a>
  &nbsp;&nbsp;
  <a href="./docs/FEATURES.md">
    <img src="./docs/images/features-button.svg" alt="Explore Full Feature Guide" width="320" />
  </a>
  &nbsp;&nbsp;
  <a href="./docs/PRODUCT_ARCHITECTURE.md">
    <img src="./docs/images/docs-button.svg" alt="Read Full Architecture & Docs" width="320" />
  </a>
</p>

---

## Author & License

- **Author:** Krishna Mohan
- **License:** Private & Proprietary — All rights reserved by **Krishna Mohan**.
