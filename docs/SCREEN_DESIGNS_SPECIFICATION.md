# KhataCircle: 34-Screen UI Layout & Interaction Blueprint
**Target Platform:** Mobile-First Responsive (iOS / Android / PWA)  
**Design System:** Circle Trust Design Language (CTDL)  
**Companion Documents:** [`docs/UI_DESIGN_SYSTEM.md`](file:///d:/DEVELOPMENT/KhataCircle/docs/UI_DESIGN_SYSTEM.md) | [`docs/PRODUCT_ARCHITECTURE.md`](file:///d:/DEVELOPMENT/KhataCircle/docs/PRODUCT_ARCHITECTURE.md)

---

## Screen Catalog Index

- **Authentication & Setup:** [1. Splash](#screen-1-splash-screen) | [2. Google Login](#screen-2-google-login) | [3. Onboarding](#screen-3-onboarding--upi-setup)
- **Dashboard & Personal Khata:** [4. Home Dashboard](#screen-4-home-dashboard) | [5. Personal Khata](#screen-5-personal-khata-overview) | [6. Customer List](#screen-6-customer-list) | [7. Add Customer](#screen-7-add-customer-modal-sheet) | [8. Customer Detail](#screen-8-customer-ledger-detail-view) | [9. Add Transaction Sheet](#screen-9-add-transaction-fast-numpad-sheet) | [10. Transaction Detail](#screen-10-transaction-detail-view)
- **Circles & Groups:** [11. Group List](#screen-11-group-list-circles-hub) | [12. Create Group](#screen-12-create-group) | [13. Invite Members](#screen-13-invite-members-screen) | [14. Pending Invitations](#screen-14-pending-invitations-banner--sheet) | [15. Group Dashboard](#screen-15-group-workspace-dashboard) | [16. Group Members](#screen-16-group-members-list) | [17. Add Group Expense](#screen-17-add-group-expense) | [18. Select Participants](#screen-18-select-participants-split-sheet) | [19. Expense Detail](#screen-19-expense-detail-view)
- **Settlement & The "Zero" Ceremony:** [20. Group Report](#screen-20-group-analytics-report) | [21. Who Owes Whom](#screen-21-who-owes-whom-settlement-matrix) | [22. Settlement View & UPI](#screen-22-settlement-view--upi-deep-link) | [23. Zero / Cycle Closing Modal](#screen-23-the-signature-zero-cycle-closing-modal) | [24. Cycle Closed Confirmation](#screen-24-cycle-closed-success-confirmation)
- **History & Records:** [25. Monthly History](#screen-25-permanent-monthly-history-catalog) | [26. Historical Report](#screen-26-historical-report-detail-immutable)
- **Account & System:** [27. Profile](#screen-27-profile-screen) | [28. Settings](#screen-28-settings-screen) | [29. Notification Center](#screen-29-notification-center)
- **Resilience States:** [30. Empty States](#screen-30-empty-states-catalog) | [31. Loading Skeletons](#screen-31-loading-skeleton-states) | [32. Error States](#screen-32-error-states--validation) | [33. Offline Banner](#screen-33-offline-first-state) | [34. Permission Prompts](#screen-34-permission-dialogs-camera--contacts)

---

### Screen 1: Splash Screen
- **Visual Structure:**
  ```
  +------------------------------------------+
  |                                          |
  |                  [  ◎  ]                 |
  |                KhataCircle               |
  |          Clarity in every rupee          |
  |                                          |
  |               ( Spinner )                |
  +------------------------------------------+
  ```
- **Micro-Interaction:** 400ms circle trace animation $\to$ checks local JWT/session $\to$ transitions via fade to Screen 4 (Dashboard) or Screen 2 (Login).

---

### Screen 2: Google Login
- **Visual Structure:**
  ```
  +------------------------------------------+
  |              [ Shield Logo ]             |
  |                                          |
  |      Your Ledger, Always Protected       |
  |    Sign in to sync your personal khata   |
  |    and split group bills with friends.   |
  |                                          |
  |  +------------------------------------+  |
  |  | [G] Continue with Google           |  |
  |  +------------------------------------+  |
  |                                          |
  |  🔒 Zero spam SMS. 100% private data.    |
  +------------------------------------------+
  ```
- **Primary CTA:** Google OAuth 2.0 Web Client button.
- **Copy Mandate:** Explicit reassurance that KhataCircle will never spam SMS to phone contacts.

---

### Screen 3: Onboarding & UPI Setup
- **Visual Structure:**
  ```
  +------------------------------------------+
  |  Step 2 of 2: Receiving Settings         |
  |                                          |
  |  Enter your UPI ID                       |
  |  Friends can settle debts directly       |
  |  to your bank account via GPay/PhonePe.  |
  |                                          |
  |  [ yourname@okhdfcbank             ]     |
  |                                          |
  |  [ Save & Enter KhataCircle ]            |
  |  [ Skip for now ]                        |
  +------------------------------------------+
  ```
- **Validation:** Regex for standard VPA format (`[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}`).

---

### Screen 4: Home Dashboard
- **Visual Structure:**
  ```
  +------------------------------------------+
  | [Avatar] Krishna's Workspace        [🔔] |
  +------------------------------------------+
  | TOTAL NET LIQUIDITY                      |
  | ₹ +11,150.00                             |
  |                                          |
  |   YOU'LL GET ↗           YOU'LL PAY ↘    |
  |   ₹ 14,250.00            ₹ 3,100.00      |
  +------------------------------------------+
  | [ Personal Khata (12) ]  [ Circles (3) ] |
  +------------------------------------------+
  | (Active tab feed rendered here)          |
  +------------------------------------------+
  | [Book]       [Users]       (+)       [Clock]   [You] |
  +------------------------------------------+
  ```

---

### Screen 5: Personal Khata Overview
- **Visual Structure:**
  - Sticky Top: Metric breakdown of total receivables vs payables across all customers.
  - Quick Search input with debounced filtering.
  - Filter Chips: `All`, `You'll Get`, `You'll Pay`, `Settled`.

---

### Screen 6: Customer List
- **Visual Structure:**
  ```
  +------------------------------------------+
  | (RK) Ramesh Kumar            YOU'LL GET  |
  |      Gupta General Store     ₹ 1,450.00  |
  +------------------------------------------+
  | (SD) Sharma Dairy            YOU'LL PAY  |
  |      Daily Essentials        ₹ 800.00    |
  +------------------------------------------+
  | (AE) Ankit Electrician       SETTLED     |
  |      Wiring Repairs          ₹ 0.00      |
  +------------------------------------------+
  ```
- **Actions:** Tapping a row opens Screen 8 (Customer Ledger Detail).

---

### Screen 7: Add Customer (Modal Sheet)
- **Visual Structure:**
  ```
  +------------------------------------------+
  | Add New Customer / Store                 |
  |                                          |
  | Customer Name*  [ Ramesh Sharma        ] |
  | Phone Number    [ +91 98765 43210  (👥)] |
  | Shop/Business   [ Kirana Store         ] |
  |                                          |
  | Initial Balance:                         |
  | (o) Nil (₹0)  ( ) They Owe  ( ) You Owe  |
  |                                          |
  | [ Save Customer Record ]                 |
  +------------------------------------------+
  ```

---

### Screen 8: Customer Ledger Detail View
- **Visual Structure:**
  ```
  +------------------------------------------+
  | [←] Ramesh Kumar            [📞] [WhatsApp] |
  |     Gupta General Store                  |
  +------------------------------------------+
  | NET OUTSTANDING: ₹ 1,450.00 (You'll Get) |
  +------------------------------------------+
  | November 2026                            |
  |                                          |
  | [You gave ₹1,200]                        |
  | Ration & spices • 02 Nov                 |
  |                                          |
  |                [Ramesh gave ₹500]        |
  |                Cash received • 04 Nov    |
  |                                          |
  | [You gave ₹750]                          |
  | Detergent & oil • Today                  |
  +------------------------------------------+
  | [- Maine Diye (Gave)]  [+ Maine Liye (Got)] |
  +------------------------------------------+
  ```

---

### Screen 9: Add Transaction (Fast Numpad Sheet)
- **Visual Structure:**
  ```
  +------------------------------------------+
  | [--- Drag Bar ---]                       |
  | You Gave to Ramesh                       |
  | ₹ [ 750.00                            ]  |
  +------------------------------------------+
  | [ 1 ]   [ 2 ]   [ 3 ]                    |
  | [ 4 ]   [ 5 ]   [ 6 ]                    |
  | [ 7 ]   [ 8 ]   [ 9 ]                    |
  | [ . ]   [ 0 ]   [ ⌫ ]                    |
  +------------------------------------------+
  | Date: Today  • 📍 Indiranagar  • 📷 Bill |
  +------------------------------------------+
  | [ SAVE RECORD (₹750) ]                   |
  +------------------------------------------+
  ```

---

### Screen 10: Transaction Detail View
- **Data Attributes:** Exact timestamp, created by user, editable date, shop tag, GPS coordinates on static map preview, full high-res receipt photo viewer.
- **Controls:** `[Edit]`, `[Share WhatsApp Receipt]`, `[Delete]`.

---

### Screen 11: Group List (Circles Hub)
- **Visual Structure:**
  ```
  +------------------------------------------+
  | Active Circles                       [+] |
  +------------------------------------------+
  | [🏡 Flatmates] Flat 402 - Windmere       |
  | Cycle #2 • 4 Members                     |
  | Cycle Total: ₹34,800  YOU ARE OWED ₹3,500|
  +------------------------------------------+
  | [✈️ Trip] Goa Roadtrip                   |
  | Cycle #1 • 5 Members                     |
  | Cycle Total: ₹62,000  YOU OWE ₹1,200     |
  +------------------------------------------+
  ```

---

### Screen 12: Create Group
- **Fields:** Group Name, Category selection icons (`Flat`, `Trip`, `Office`, `Family`, `Event`), Currency default (`INR ₹`).

---

### Screen 13: Invite Members Screen
- **Fields:** Gmail address input, auto-complete from synced contacts.
- **Queue Preview:** List of invited emails with pending indicators.

---

### Screen 14: Pending Invitations Banner & Sheet
- **Controls:** `[Accept]` (adds to active circles) and `[Reject]` (cleans up record).

---

### Screen 15: Group Workspace Dashboard
- **Visual Structure:**
  ```
  +------------------------------------------+
  | [←] Flat 402 - Windmere             [⚙️] |
  +------------------------------------------+
  | CYCLE #2 (ACTIVE)                        |
  | Total Spend: ₹34,800.00                  |
  | Your Share: ₹8,500   Your Net: +₹3,500   |
  |                                          |
  | [+ Add Expense]     [⟳ ZERO / CLOSE]     |
  +------------------------------------------+
  | [Expenses]   [Who Owes Whom]   [Members] |
  +------------------------------------------+
  | (Feed of active cycle expenses)          |
  +------------------------------------------+
  ```

---

### Screen 16: Group Members List
- **Attributes:** Member Avatar, Display Name, Google Email, Role (Creator / Member), Total cycle payments, Total share consumed.

---

### Screen 17: Add Group Expense
- **Fields:** Amount, Title ("Groceries at Nature's Basket"), Payer selector dropdown (defaults to current user), Split Type (Equal, Unequal, Percent).

---

### Screen 18: Select Participants (Split Sheet)
- **Visual Structure:**
  ```
  +------------------------------------------+
  | Who was in on this? (4 of 4 selected)    |
  | Split: ₹ 600.00 / person                 |
  +------------------------------------------+
  | [✓] Krishna (You)            (₹ 600.00)  |
  | [✓] Rohan Sharma             (₹ 600.00)  |
  | [✓] Ananya Mukherjee         (₹ 600.00)  |
  | [ ] Vikram Patel (Unchecked) (₹   0.00)  |
  +------------------------------------------+
  | (Unchecking instantly recalculates to    |
  |  ₹ 800.00 / person for the 3 ticked)     |
  +------------------------------------------+
  ```

---

### Screen 19: Expense Detail View
- **Details:** Payer breakdown, participant shares breakdown, receipt zoom modal, geotag map.

---

### Screen 20: Group Analytics Report
- **Visuals:** Category breakdown pie chart, monthly spending trend line, top spender leaderboard.

---

### Screen 21: Who Owes Whom (Settlement Matrix)
- **Algorithm:** Greedy Heap Debt Minimization.
- **Visual Output:** Minimal directed transfer list. Each transfer row contains direct `[Pay UPI]` button.

---

### Screen 22: Settlement View & UPI Deep Link
- **Visual Flow:**
  - Debtor $\longrightarrow$ Creditor.
  - Amount: `₹ 600.00`.
  - UPI deep link string: `upi://pay?pa=payee@bank&pn=PayeeName&am=600&cu=INR&tn=KhataCircle-Flat402`.
  - Manual action: `[Mark Settled in Cash]`.

---

### Screen 23: The Signature "ZERO" Cycle Closing Modal
- **Visual Design:** Dark obsidian card with radiant cyan circular arrow icon $\circlearrowright$.
- **Header:** *"Close & Zero This Cycle?"*
- **Bullet Clarifications:**
  - Balances archived permanently.
  - Cycle #3 starts at ₹0.00 fresh.
  - All past receipts, notes, and locations preserved.
- **CTA:** `[ Confirm & Zero Cycle ]`.

---

### Screen 24: Cycle Closed Success Confirmation
- **Visual:** Celebratory circle stamp animation with summary metrics (Total Spent, Total Expenses, Audit Hash).

---

### Screen 25: Permanent Monthly History Catalog
- **Visual:** Chronological timeline cards of all zeroed cycles with search and year/month filters.

---

### Screen 26: Historical Report Detail (Immutable)
- **Visual:** Read-only certified view with full list of expenses, notes, receipts, and settlement verification logs. Exportable to PDF and CSV.

---

### Screen 27: Profile Screen
- **Fields:** Name, Google profile photo, verified UPI ID, customer statistics, safety badges.

---

### Screen 28: Settings Screen
- **Controls:** Dark mode switch, biometric PIN lock toggle, notification toggles, offline database cache size.

---

### Screen 29: Notification Center
- **Tabs:** `All`, `Invites`, `Settlements`. Real-time event log with timestamps.

---

### Screen 30: Empty States Catalog
- **States:** Empty Personal Khata, Empty Circles, No Transactions Found, No Pending Debts. Each has friendly illustrated iconography and a primary action button.

---

### Screen 31: Loading Skeleton States
- **Design:** Geometric gray shimmer bars matching exact layout dimensions of cards and lists to prevent layout shift.

---

### Screen 32: Error States & Validation
- **Patterns:** Inline non-blocking banners for network timeouts, shaking input fields for zero/negative amounts, friendly retry triggers.

---

### Screen 33: Offline-First State
- **Banner:** Persistent yet non-obtrusive top bar: `⚡ Offline Mode — Changes will sync when connected`. All local writes are immediately committed.

---

### Screen 34: Permission Dialogs (Camera & Contacts)
- **Copy:** Educational, trust-first explainers that assure users contacts are never uploaded or spammed.

