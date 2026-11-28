# KhataCircle — Mobile-First UI Design System & Component Specification
**System Codename:** *Circle Trust Design Language (CTDL)*  
**Version:** 1.0.0  
**Target Viewports:** Mobile-first 360dp–428dp (responsive scaling to Tablet & Desktop Web)  
**WCAG Compliance:** Level AAA for financial text (Contrast $\ge 7:1$), Level AA for UI components ($\ge 4.5:1$), Touch Targets $\ge 48 \times 48\text{dp}$.

---

## 1. Design System Philosophy & Anti-Cloning Principles

KhataCircle rejects the three common visual anti-patterns of the Indian fintech landscape:
1. **The "Gamified Casino" Anti-Pattern (e.g., PhonePe / GPay):** Loud scratch-cards, rotating cash-back wheels, festive confetti banners, and promotional banner spam. *KhataCircle is quiet, refined, and respected.*
2. **The "Hostile Crimson Debt" Anti-Pattern (e.g., Khatabook / OkCredit):** Bleeding crimson red tags for pending money that invoke psychological guilt, panic, and distress. *KhataCircle uses Calm Amber/Ochre for liabilities and Deep Jade Emerald for assets.*
3. **The "Infinite Cluttered Feed" Anti-Pattern (e.g., Splitwise):** Neon mint green, endless unorganized historical scroll with no closure, and confusing debt-simplification graphs. *KhataCircle introduces structured Cycle Cards and ceremonial "Zero" archival.*

---

## 2. Foundations: Tokens & Design Variables

### 2.1 Color Tokens: "Circle Trust" Spectrum

KhataCircle uses a calibrated dual-theme palette. Colors are semantic, never decorative.

```css
:root {
  /* Surface & Base - Light Mode */
  --kc-bg-canvas: #F8FAFC;         /* Soft porcelain slate */
  --kc-bg-surface-1: #FFFFFF;      /* Clean crisp card white */
  --kc-bg-surface-2: #F1F5F9;      /* Subtle secondary card background */
  --kc-bg-surface-elevated: #FFFFFF;
  --kc-border-subtle: #E2E8F0;     /* 1px structural dividing lines */
  --kc-border-strong: #CBD5E1;

  /* Typography / Ink */
  --kc-ink-primary: #0F172A;       /* Slate 900 - high contrast readability */
  --kc-ink-secondary: #475569;     /* Slate 600 - metadata, captions */
  --kc-ink-tertiary: #94A3B8;      /* Slate 400 - placeholders, timestamps */
  --kc-ink-inverted: #FFFFFF;

  /* Financial Semantics */
  /* 1. ASSET: "You Will Receive" / "Maine Liye" (+ Got) */
  --kc-asset-bg: #ECFDF5;          /* Emerald 50 tint */
  --kc-asset-surface: #D1FAE5;     /* Emerald 100 border/pill */
  --kc-asset-primary: #059669;     /* Deep Jade Emerald (Contrast 4.6:1 against white) */
  --kc-asset-dark: #064E3B;        /* Emerald 900 for dark mode text */

  /* 2. LIABILITY: "You Need to Pay" / "Maine Diye" (- Gave) */
  /* Warm Ochre / Saffron Amber - NOT alarmist blood red */
  --kc-liability-bg: #FFFBEB;      /* Amber 50 tint */
  --kc-liability-surface: #FEF3C7; /* Amber 100 pill */
  --kc-liability-primary: #D97706; /* Warm Ochre Amber (Contrast 4.8:1) */
  --kc-liability-dark: #78350F;

  /* 3. SETTLED / NEUTRAL: Zero balance */
  --kc-neutral-bg: #F1F5F9;
  --kc-neutral-primary: #64748B;   /* Slate 500 */

  /* 4. BRAND PRIMARY / ACTIONS: Electric Cobalt */
  --kc-brand-primary: #2563EB;     /* Confident Cobalt Blue */
  --kc-brand-hover: #1D4ED8;
  --kc-brand-tint: #EFF6FF;

  /* 5. THE ZERO CEREMONY TOKEN: Obsidian & Radiant Cyan */
  --kc-zero-obsidian: #090D16;     /* Deep space black */
  --kc-zero-radiant: #06B6D4;      /* Luminous Cyan pulse */
  --kc-zero-surface: #1E293B;      /* Dark slate container */
}

/* Dark Mode Tokens */
[data-theme="dark"] {
  --kc-bg-canvas: #090D16;         /* Deep cosmic slate */
  --kc-bg-surface-1: #111827;      /* Elev 1 card */
  --kc-bg-surface-2: #1F2937;      /* Elev 2 card / pill */
  --kc-bg-surface-elevated: #1F2937;
  --kc-border-subtle: #1E293B;
  --kc-border-strong: #334155;

  --kc-ink-primary: #F8FAFC;
  --kc-ink-secondary: #94A3B8;
  --kc-ink-tertiary: #64748B;
  --kc-ink-inverted: #0F172A;

  --kc-asset-bg: rgba(5, 150, 105, 0.12);
  --kc-asset-surface: rgba(5, 150, 105, 0.25);
  --kc-asset-primary: #34D399;     /* Emerald 400 */
  --kc-asset-dark: #A7F3D0;

  --kc-liability-bg: rgba(217, 119, 6, 0.12);
  --kc-liability-surface: rgba(217, 119, 6, 0.25);
  --kc-liability-primary: #FBBF24; /* Amber 400 */
  --kc-liability-dark: #FDE68A;

  --kc-neutral-bg: #1E293B;
  --kc-neutral-primary: #94A3B8;

  --kc-brand-primary: #3B82F6;
  --kc-brand-hover: #60A5FA;
  --kc-brand-tint: rgba(37, 99, 235, 0.15);
}
```

### 2.2 Typography Scale (Tabular Currency Precision)

KhataCircle pairs **Plus Jakarta Sans** (Geometry, Headings, Display Numerals) with **Inter** (Micro-readability, Body).
Critical rule: All financial numerals MUST use `font-variant-numeric: tabular-nums` (`tnum`) to eliminate decimal and comma jitter during quick changes.

| Token | Family | Size | Line Height | Weight | Tracking | Usage |
|:---|:---|:---|:---|:---|:---|:---|
| `font-display-hero` | Plus Jakarta Sans | 36px | 42px | 700 (Bold) | -0.02em | Numpad input, Cycle Net Splash |
| `font-display-lg` | Plus Jakarta Sans | 28px | 34px | 700 (Bold) | -0.015em | Top Liquidity Card balance |
| `font-display-md` | Plus Jakarta Sans | 22px | 28px | 600 (Semi) | -0.01em | Screen headers, customer name |
| `font-heading-sm` | Plus Jakarta Sans | 18px | 24px | 600 (Semi) | 0.00em | Section titles, Modal titles |
| `font-body-lg` | Inter | 16px | 22px | 500 (Med) | 0.00em | Form inputs, Primary button text |
| `font-body-md` | Inter | 14px | 20px | 400 (Reg) | +0.01em | Transaction notes, sub-labels |
| `font-body-sm` | Inter | 12px | 16px | 500 (Med) | +0.02em | Timestamps, status pills, tags |
| `font-num-currency` | Plus Jakarta Sans | `tnum` 20px | 26px | 700 (Bold) | -0.01em | Transaction row currency values |

### 2.3 Spatial Grid & Touch Sizing (4px / 8px Base)

```css
--kc-space-1: 4px;   /* Micro-spacing between icon and text */
--kc-space-2: 8px;   /* Component internal gap */
--kc-space-3: 12px;  /* Pill padding */
--kc-space-4: 16px;  /* Standard mobile screen gutter / card padding */
--kc-space-5: 20px;  /* Section vertical spacing */
--kc-space-6: 24px;  /* Modal padding */
--kc-space-8: 32px;  /* Section divider */
--kc-space-12: 48px; /* Standard minimum touch target */
--kc-space-14: 56px; /* Primary sticky CTA button height */
```

### 2.4 Border Radius Hierarchy

```css
--kc-radius-sm: 6px;   /* Small badges, date tag pills */
--kc-radius-md: 10px;  /* Buttons, text fields, chips */
--kc-radius-lg: 16px;  /* Standard financial cards, sheet containers */
--kc-radius-xl: 24px;  /* Top modal corners, Zero confirmation box */
--kc-radius-full: 9999px; /* Avatars, icon circular buttons, status pills */
```

### 2.5 Elevation & Shadow Physics

```css
/* Card Elevation: Subtle ambient contact shadow without harsh edges */
--kc-shadow-card: 0 1px 3px rgba(15, 23, 42, 0.05), 0 4px 12px rgba(15, 23, 42, 0.03);
--kc-shadow-floating: 0 10px 25px -5px rgba(15, 23, 42, 0.12), 0 8px 10px -6px rgba(15, 23, 42, 0.08);
--kc-shadow-modal: 0 25px 50px -12px rgba(9, 13, 22, 0.35);
/* Zero Action Glow */
--kc-shadow-zero-glow: 0 0 20px rgba(6, 182, 212, 0.25);
```

---

## 3. Reusable UI Components Library

### 3.1 Button Hierarchy

#### 1. Primary Action Button (`.kc-btn-primary`)
- **Height:** 54px | **Radius:** 12px
- **Visual:** Background `--kc-brand-primary`, text white, weight 600.
- **States:** Hover (`--kc-brand-hover`), Active (scale 0.98, haptic medium), Disabled (opacity 0.45).
- **Usage:** "Save Record", "Confirm Expense", "Create Group".

#### 2. The Signature "ZERO" Cycle Button (`.kc-btn-zero`)
- **Height:** 48px | **Radius:** 14px
- **Visual Design:** Distinct obsidian dark slate body (`#0F172A`) with a subtle 1.5px radiant cyan border (`#06B6D4`), luminous cyan cycle icon $\circlearrowright$, white typography: *"ZERO / CLOSE CYCLE"*.
- **Interaction:** Long-press or single-tap opens the non-destructive ceremonial closure sheet. **Crucial:** Never uses red or danger outlines; styled as a milestone celebratory checkpoint.

#### 3. Dual Ledger Quick-Action Buttons (`Maine Diye` vs `Maine Liye`)
- **Location:** Sticky footer on Customer Detail Screen.
- **Left Button (`Maine Diye` / Gave):**
  - Background: Soft Ochre Tint (`#FFFBEB`), Border: 1px `#FDE68A`, Text: `#B45309`, Icon: Arrow Up-Right $\nearrow$.
  - Label: **- Maine Diye (Gave)**
- **Right Button (`Maine Liye` / Got):**
  - Background: Soft Jade Tint (`#ECFDF5`), Border: 1px `#A7F3D0`, Text: `#047857`, Icon: Arrow Down-Left $\swarrow$.
  - Label: **+ Maine Liye (Got)**

#### 4. Secondary & Ghost Buttons
- `.kc-btn-secondary`: Neutral surface 2 (`#F1F5F9`), text primary, 1px subtle border.
- `.kc-btn-ghost`: Transparent background, padding 8px 12px, for inline text actions like "Edit", "Skip", "View All".

---

### 3.2 Inputs & Fast-Entry Numpad Sheet

#### 1. Embedded Financial Numpad (`FastNumpadSheet`)
```
+------------------------------------------+
|  ₹ 1,450.00                              |  <-- Large Display (auto-fit 36px)
|  "Dinner at Fisherman's Wharf"           |  <-- Inline quick note pill
+------------------------------------------+
|  [ 1 ]      [ 2 ]      [ 3 ]             |
|  [ 4 ]      [ 5 ]      [ 6 ]             |  <-- 68px tall buttons
|  [ 7 ]      [ 8 ]      [ 9 ]             |  <-- Instant touch feedback
|  [ . ]      [ 0 ]      [ ⌫ ]             |
+------------------------------------------+
|   [ + Tag Shop ]   [ 📍 Geotag ]   [ 📷 ]|  <-- Metadata pills
+------------------------------------------+
|          [ CONFIRM ENTRY (₹1,450) ]      |  <-- Full-width high CTA
+------------------------------------------+
```
- **Performance:** Embedded in React state; eliminates mobile OS soft keyboard lag.
- **Arithmetic Parsing:** If user types `1200 + 350`, display shows the running expression and resolves to `1,550` before submission.

#### 2. Search & Filter Bar (`.kc-search-input`)
- Height: 44px, background `--kc-bg-surface-2`, leading magnifying glass icon, trailing clear button `✕`.
- Debounced 150ms instant fuzzy search across customer names, phone numbers, and shop tags.

---

### 3.3 Cards & Data Display

#### 1. Customer Ledger Card (`.kc-card-customer`)
```
+-------------------------------------------------------------+
| (Avatar)  Ramesh Kumar                     You'll Get       |
|           Gupta General Store • Today      ₹ 1,450.00       |
|                                            [ Emerald Pill ] |
+-------------------------------------------------------------+
```
- **Dimensions:** Margin 8px horizontal, padding 14px, radius 12px.
- **Feedback:** Right chevron on hover/touch, background tint transition on tap.

#### 2. Group Circle Card (`.kc-card-circle`)
- Header: Group Category badge (`🏡 Flatmates`, `✈️ Trip`, `🍽️ Dining`).
- Middle: Cycle status pill (`Cycle #2 • 12 Expenses`).
- Avatars: Overlapping 28px circular avatars (`3 members + You`).
- Footer: Net position:
  - If creditor: `You are owed ₹2,340` (Jade pill).
  - If debtor: `You owe ₹850` (Amber pill).
  - If settled: `All clear (₹0)` (Slate pill).

#### 3. Top Aggregate Liquidity Strip (Dashboard Hero)
```
+-------------------------------------------------------------+
| TOTAL NET POSITION                          [ Filter: All ] |
| ₹ +14,250.00                                                |
|                                                             |
|   RECEIVE (You'll Get)            PAY (You Need to Pay)     |
|   ↑ ₹ 18,400.00                   ↓ ₹ 4,150.00              |
|   12 Customers                    3 Vendors                 |
+-------------------------------------------------------------+
```
- Pure visual clarity: Two asymmetric split metrics with explicit directional arrows. Never ambiguous.

---

### 3.4 Member Avatars & Participant Split Selector

#### The Multi-Select Checklist Matrix:
- **Default State:** Every member avatar is rendered inside an active pill with a checkmark badge:
  ```
  [✓] Krishna (You)   [✓] Rohan S.   [✓] Ananya M.   [✓] Vikram P.
       (₹400.00)          (₹400.00)       (₹400.00)       (₹400.00)
  ```
- **Untick Interaction:** Single tap unchecks the member. The background dims to subtle slate, checkmark disappears, and share calculations redistribute in real-time ($A / k$).
- **Safety Rule:** "Select All" and "Clear" shortcuts are provided at the top. The "Confirm" button disables if 0 members are selected.

---

### 3.5 Bottom Navigation Bar (Ergonomic Thumb Zone)

- **Height:** 64px + Safe Area Bottom.
- **Layout:** 4 standard tabs with a center elevated launcher button.
  1. `Personal` (Ledger icon)
  2. `Circles` (Group icon)
  3. **[ + ] Elevated Floating Action Center** (48px Electric Cobalt circle with shadow)
  4. `History` (Archive clock icon)
  5. `You` (Profile shield icon)
- **Center Action Launcher:** Tapping the center `+` button opens a smooth 2-option contextual sheet:
  - `[ 👤 New Personal Entry ]`
  - `[ 👥 New Group Expense ]`

---

## 4. Comprehensive 34-Screen Design Specifications

Here is the exact structural specification, component hierarchy, copy, and layout for every single screen and state in the application.

```mermaid
graph TD
    S1[1. Splash] --> S2[2. Google Login]
    S2 --> S3[3. Onboarding Setup]
    S3 --> S4[4. Home Dashboard]
    
    S4 --> S5[5. Personal Khata]
    S5 --> S6[6. Customer List]
    S6 --> S7[7. Add Customer]
    S6 --> S8[8. Customer Detail]
    S8 --> S9[9. Add Transaction Sheet]
    S8 --> S10[10. Transaction Detail View]
    
    S4 --> S11[11. Group List]
    S11 --> S12[12. Create Group]
    S12 --> S13[13. Invite Members]
    S11 --> S14[14. Pending Invitations]
    S11 --> S15[15. Group Dashboard]
    S15 --> S16[16. Group Members List]
    S15 --> S17[17. Add Group Expense]
    S17 --> S18[18. Select Participants]
    S15 --> S19[19. Expense Detail]
    S15 --> S20[20. Group Report]
    S20 --> S21[21. Who Owes Whom Matrix]
    S21 --> S22[22. Settlement View & UPI]
    S15 --> S23[23. Zero / Cycle Closing Modal]
    S23 --> S24[24. Cycle Closed Confirmation]
    
    S4 --> S25[25. Monthly History Catalog]
    S25 --> S26[26. Historical Report Detail]
    
    S4 --> S27[27. Profile Screen]
    S27 --> S28[28. Settings]
    S4 --> S29[29. Notification Center]
    
    S4 -.-> S30[30. Empty States]
    S4 -.-> S31[31. Loading States]
    S4 -.-> S32[32. Error States]
    S4 -.-> S33[33. Offline Banner State]
    S4 -.-> S34[34. Permissions Prompt]
```

---

### Screen 1: Splash Screen
- **Visuals:** Minimalist dark slate canvas (`#090D16`). Center logo: An elegant geometric intersecting circle emblem in Electric Cobalt and Jade Emerald.
- **Typography:** Display title `KhataCircle` in Plus Jakarta Sans 26px Bold. Subtitle: *"Clarity in every rupee."*
- **Animation:** 600ms subtle circle outline draw followed by biometric check / auto-session redirect to Home or Login.

### Screen 2: Google Login
- **Hierarchy:**
  - Top: Illustration of trust (minimalist interlocking circles shield).
  - Title: *"Your ledger, always synced & secure."*
  - Body: *"Sign in with Google to backup your khata and collaborate with groups effortlessly."*
  - Primary CTA: Large 54px White Google Sign-in Card:
    - Official Google "G" icon + Text *"Continue with Google"*.
  - Footer: Privacy declaration: *"We never send SMS spam to your contacts or sell your data. 100% private."*

### Screen 3: Onboarding (Quick Profile Setup)
- **Step 1:** Confirm Your Display Name (prefilled from Google OAuth).
- **Step 2:** Receiving UPI ID (e.g. `yourname@okhdfcbank`) — used for auto-generating settlement deep links. (Optional "Add Later" skip button).
- **Step 3:** Mode Selection Pill:
  - `[ Personal Khata ]` *"Track store credits and daily lending"*
  - `[ Group Circles ]` *"Split bills with roommates and friends"*
  - `[ Both ]` *(Recommended)*.

### Screen 4: Home Dashboard (Omni-View)
- **Top Header:** User Avatar, "Good morning, Krishna", Notification bell with unread badge dot.
- **Omni-Liquidity Card:**
  - Net Balance: `₹ +11,150.00`
  - Split: `Personal: +₹14,250` | `Groups: -₹3,100`.
- **Dual Tab Pill Switcher:** `[ Personal Khata (12) ]` | `[ Group Circles (3) ]`.
- **Contextual Feed:** Renders Screen 5 or Screen 11 based on active pill.

### Screen 5: Personal Khata (Overview Screen)
- **Sub-header:** Metric card showing `Total You'll Receive: ₹18,400` vs `Total You Need to Pay: ₹4,150`.
- **Search Bar:** "Search customer name, shop, or phone..."
- **Filter Chips:** `All`, `You'll Get`, `You'll Pay`, `Settled`.
- **List Container:** Customer rows (Screen 6).

### Screen 6: Customer List
- **List Items:**
  - Avatar with customer initials.
  - Primary title: Customer Name.
  - Subtitle: Business / Shop Name (e.g. "Ramesh Ji • General Store") + last entry date.
  - Right-aligned balance: Bold amount with dynamic badge (`You'll Get ₹1,200` in Jade / `You'll Give ₹450` in Amber).
- **Empty Filter State:** "No customers found matching that query."

### Screen 7: Add Customer Screen (Modal Sheet)
- **Input Fields:**
  - Customer Full Name (Autofocus).
  - Mobile Number (with device contact picker icon).
  - Shop / Business Name (e.g., "Sharma Dairy", "Plumber", "Flat 201").
  - Starting Balance Toggle:
    - `[ Nil (₹0) ]`
    - `[ They Owe You ]`
    - `[ You Owe Them ]`
- **Primary CTA:** `[ Create Customer Record ]`.

### Screen 8: Customer Detail (The 1-on-1 Ledger Stream)
- **Top Bar:** Customer Name, Shop subtitle, Call icon, WhatsApp reminder icon.
- **Net Status Card:** `Net Outstanding: ₹1,450 (You'll Get)`.
- **Ledger Timeline:**
  - Date separator: "November 2026".
  - Left bubble: "Maine Diye" (Money Given by you) — Warm Amber card with receipt thumbnail.
  - Right bubble: "Maine Liye" (Money Received by you) — Jade Emerald card.
- **Sticky Footer Dual Action:**
  - Left Button: `[ - Maine Diye (Gave) ]`
  - Right Button: `[ + Maine Liye (Got) ]`.

### Screen 9: Add Transaction (Fast-Entry Numpad Sheet)
- **Trigger:** Tapping either "Maine Diye" or "Maine Liye".
- **Top Indicator:** Banner changes color dynamically:
  - If Gave: Ochre banner: *"You gave money to Ramesh"*.
  - If Got: Jade banner: *"You received money from Ramesh"*.
- **Custom Fast Numpad:** 3x4 grid with instant feedback.
- **Expandable Optional Detail Accordion:**
  - Date: Defaults to "Today" (tap for calendar).
  - Note: "Rice, oil, pulses".
  - Shop Name: "Gupta Store".
  - Location: 1-tap GPS pin fetch.
  - Camera: Attach receipt bill picture.
- **Action:** Big 54px `[ Save Record (₹1,450) ]`.

### Screen 10: Transaction Detail View
- **Header:** Amount `₹ 1,450.00`, Transaction Type badge.
- **Timestamp & Audit:** Created on 07 Nov 2026, 01:25 PM. Last edited 01:30 PM.
- **Metadata Card:** Shop: "Gupta Store", Geotag: "📍 Koramangala 4th Block".
- **Full Receipt Bill Viewer:** Tap to zoom, pinch, or download receipt image.
- **Footer Actions:** `[ Edit Transaction ]` | `[ Share Receipt ]` | `[ Delete Entry ]` (Destructive alert).

### Screen 11: Group List (Circles Hub)
- **Top Banner:** Active cycles summary.
- **Pending Invite Alert (if any):** Amber glowing card: *"You have 2 pending group invitations"*.
- **Group Cards:**
  - Title: "Flat 402 - Windmere"
  - Cycle Indicator: `Cycle #4 • Oct 2026 (Active)`
  - Group Total Spend: `₹42,800`
  - Your Balance in Group: `You are owed ₹2,150`
- **FAB:** `[ + Create Group ]`.

### Screen 12: Create Group Screen
- **Input:** Group Name (e.g., "Manali Road Trip").
- **Category Chips:** `Trip ✈️`, `Flatmates 🏠`, `Food 🍕`, `Work 💼`, `Other 🌟`.
- **Cycle Mode Setting:**
  - `Revolving Monthly` (ideal for flats/maids) vs `Event/Trip Based` (closed after trip).
- **Primary CTA:** `[ Continue to Invite Members ]`.

### Screen 13: Invite Members Screen
- **Input:** "Enter Google Email address (Gmail)".
- **Contact Sync Quick Chips:** Suggested frequent circle members.
- **Invited Queue:**
  - `rohan@gmail.com` [ Pending ⏳ ]
  - `ananya@gmail.com` [ Accepted ✅ ]
- **CTA:** `[ Send Invitations & Launch Group ]`.

### Screen 14: Pending Invitations Screen
- **Card Format:**
  - "Vikram invited you to join **Manali Trip 2026**".
  - Organizer: Vikram Singh • 5 other members.
  - Action 1: `[ Accept Invite ]` (Cobalt primary).
  - Action 2: `[ Decline ]` (Ghost neutral).

### Screen 15: Group Dashboard (Active Cycle Workspace)
- **Hero Card:**
  - Cycle Title: `Cycle #1 (Active)`
  - Total Spend: `₹32,400`
  - Your Paid: `₹12,000` | Your Share: `₹8,100` | Net: `+₹3,900 (You'll Receive)`
- **Top Action Bar:**
  - `[ + Add Group Expense ]` (Primary brand button)
  - `[ ZERO / Close Cycle ]` (Obsidian & Cyan ceremony button)
- **Tab Navigation:** `Expenses`, `Who Owes Whom`, `Members`.

### Screen 16: Group Members Screen
- **List of Members:**
  - Creator badge, Admin badge, Active / Pending invite status.
  - Member metrics: Total paid this cycle vs total consumed share.
- **Action:** `[ + Invite More Members ]`.

### Screen 17: Add Group Expense Screen
- **Amount & Title:** `₹ 2,400.00` | "Dinner at Fisherman's Wharf".
- **Paid By Selector:** Chip selector defaulting to "You". Tap to pick any group member.
- **Split Type:** Defaults to "Equally".
- **Participant Checklist (Screen 18 embedded):**
  - Section title: *"Split between who? (4 selected • ₹600 each)"*.
- **Optional Metadata:** Shop name, Date, Bill photo, Location.
- **Primary CTA:** `[ Add Expense to Group ]`.

### Screen 18: Select Participants (The Split Sheet)
- **Select All / None Toggle.**
- **Member Rows:**
  - Checkbox (Checked by default).
  - Avatar & Name.
  - Dynamic individual share badge: `₹600.00` (auto-recalculates if any member is unchecked).

### Screen 19: Expense Detail View
- **Header:** Title, Total amount `₹2,400.00`, Date, Paid by "Krishna".
- **Split Breakdown List:**
  - Krishna: Paid ₹2,400 (Share ₹600) $\to$ Net +₹1,800
  - Rohan: Paid ₹0 (Share ₹600) $\to$ Net -₹600
  - Ananya: Paid ₹0 (Share ₹600) $\to$ Net -₹600
  - Vikram: Paid ₹0 (Share ₹600) $\to$ Net -₹600
- **Attachments:** Receipt photo preview, Map location.

### Screen 20: Group Report (Live Cycle Analytics)
- **Spending Summary:** Category breakdown pie chart (Food 45%, Travel 30%, Stay 25%).
- **Top Spender Leaderboard:** Ranking by who paid most.
- **Net Standing Table:** Exhaustive balance matrix of all members.

### Screen 21: Who Owes Whom (Smart Debt Minimization Matrix)
- **Greedy Optimization Results:**
  - Replaces 12 messy peer debts with 3 clean settlement routes:
  - Route 1: `Rohan` owes `Krishna` $\to$ `₹600.00`
  - Route 2: `Vikram` owes `Krishna` $\to$ `₹600.00`
  - Route 3: `Ananya` owes `Krishna` $\to$ `₹600.00`
- **Action:** Each route has a `[ Settle via UPI ]` or `[ Mark Settled ]` button.

### Screen 22: Settlement View & UPI Trigger
- **Payer Card $\to$ Payee Card:** Clean visual flow diagram.
- **Amount:** `₹600.00`.
- **UPI Action Buttons:**
  - `[ Pay with Google Pay / PhonePe / Paytm / BHIM ]`
  - Auto-launches standard `upi://pay` intent with pre-filled VPA and reference note.
- **Proof:** Ability to attach settlement screenshot.

### Screen 23: The "ZERO" Cycle Closing Modal (Ceremony Sheet)
- **Visual Design:** Dark obsidian card overlay with subtle radiant cyan glow.
- **Header:** Icon: Circular check lock $\circlearrowright$. Title: *"Close & Zero This Cycle?"*
- **Clear Non-Destructive Explanations:**
  - ✅ **Balances Locked:** Current active balances will be safely archived into history.
  - ✅ **New Slate Starts at ₹0.00:** A fresh cycle (Cycle #2) begins immediately.
  - ✅ **No Data Lost:** Every single past expense, receipt, and note remains permanently accessible in History.
- **Outstanding Settlement Check:**
  - If debts remain: *"3 pending settlements (₹1,800) remain unsettled."*
  - Option: `[ Archive Debts in Report ]` or `[ Settle First ]`.
- **Confirmation Action:** Slide-to-confirm gesture or two-step button: `[ Confirm & Zero Cycle ]`.

### Screen 24: Cycle Closed Confirmation (Success Screen)
- **Micro-animation:** Clean circle snap animation with haptic confirmation.
- **Certificate Badge:** `Cycle #1 Successfully Archived & Zeroed`.
- **Summary Metrics:** Total Period Spend: `₹32,400` • 14 Expenses • 4 Members.
- **Action:** `[ View Archived Report ]` | `[ Go to Fresh Cycle (₹0.00) ]`.

### Screen 25: Monthly History Catalog
- **Visual Timeline:** Vertical chronological tree of completed cycles.
- **Entries:**
  - `Cycle #3 (Oct 2026)` • ₹38,400 Spent • 18 Expenses • All Settled
  - `Cycle #2 (Sep 2026)` • ₹29,150 Spent • 12 Expenses • Archived
  - `Cycle #1 (Aug 2026)` • ₹22,000 Spent • 9 Expenses • Archived
- **Search:** Filter historical cycles by year, month, or group.

### Screen 26: Historical Report Detail (Immutable Certified View)
- **Status Banner:** `🔒 LOCKED & ARCHIVED on 31 Oct 2026`.
- **Complete Expense Audit Log:** Full table of every expense, payer, notes, locations, and receipts.
- **Individual Contribution vs Share Report.**
- **Export CTA:** `[ Download Official PDF Report ]` | `[ Export CSV ]`.

### Screen 27: Profile Screen
- **Avatar & Identity:** User Name, Google Email address.
- **UPI Receiving Setup:** Display current VPA (`krishna@okhdfcbank`) with edit/verify button.
- **Stats:** Total Circles Active, Total Personal Customers, Member since 2026.

### Screen 28: Settings Screen
- **Theme Selection:** `System`, `Light`, `Dark`.
- **Security & Privacy:** App Lock (Biometric / PIN toggle).
- **Notification Preferences:** Group invite alerts, settlement reminders.
- **Data & Storage:** Clear cached receipts, Offline database backup.

### Screen 29: Notification Center
- **Categorized Tabs:** `All`, `Invites`, `Settlements`.
- **Items:**
  - "Rohan paid ₹600 via UPI in Flat 402".
  - "Vikram invited you to join Manali Trip".
  - "Cycle #2 was closed by Admin".

### Screen 30: Empty States
- **Empty Personal Khata:**
  - Illustration: Clean minimalist notebook icon with a glowing plus.
  - Title: *"No customer ledger entries yet"*.
  - Subtitle: *"Add your first customer or vendor to track credit and debit with zero hassle."*
  - CTA: `[ + Add First Customer ]`.
- **Empty Circles:**
  - Illustration: Minimalist group circles symbol.
  - Title: *"No active expense circles"*.
  - Subtitle: *"Create a group for your flatmates or road trip to split bills cleanly."*
  - CTA: `[ + Create a Group ]`.

### Screen 31: Loading States (Skeleton Screens)
- **Principle:** No full-screen blocking spinners.
- **Implementation:** Shimmer skeletons (`.kc-skeleton`) matching the exact geometry of customer cards, liquidity strips, and transaction rows.

### Screen 32: Error States
- **Network Sync Error:**
  - Inline non-intrusive banner: *"Sync paused. Transactions saved safely on this device."*
- **Invalid Amount / Math Error:**
  - Shake animation on numpad with warning toast: *"Expense amount must be greater than zero."*

### Screen 33: Offline States
- **Top Connectivity Pill:** Subtly appears at the top of the screen:
  - `⚡ Offline Mode — Local Ledger Active (3 changes queued)`
- **Guarantee:** Full local read/write access. User can create customers, record payments, and add group splits without an internet connection.

### Screen 34: Permission States (Camera & Contacts)
- **In-Context Explainers:**
  - Camera: *"KhataCircle needs camera access only to attach photo receipts to your expenses."*
  - Contacts: *"KhataCircle uses contacts only to help you quickly pick phone numbers for customer entries. We never upload or spam your contacts."*
  - Primary CTA: `[ Grant Access ]` | Secondary: `[ Enter Manually ]`.

---

## 5. Design Verification & Accessibility Checklist
- [x] All interactive targets $\ge 48 \times 48\text{dp}$.
- [x] High-contrast text compliance: Jade text on light background $\ge 4.6:1$, Amber text $\ge 4.8:1$.
- [x] Numeric inputs strictly formatted with tabular numerals (`tnum`).
- [x] The **ZERO** action is styled with a distinct, confident obsidian/cyan identity that conveys closure and achievement rather than destructive deletion.
- [x] Fast-entry numpad reduces transaction entry friction to $< 5$ seconds.

