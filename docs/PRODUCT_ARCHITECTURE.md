# KhataCircle: Product Architecture & Design Specification
**Version:** 1.0.0-PROD-ARCH  
**Author:** Lead Product Designer & Principal Systems Architect  
**Platform Scope:** Mobile-First Responsive PWA & Native Android/iOS (React Native / Expo / Flutter target)  

![KhataCircle Device Preview](../device-shot.svg)

---

## 1. Executive Summary & Product Vision

**KhataCircle** is an integrated financial trust platform built for the Indian and global diaspora context. It unifies two traditionally bifurcated financial paradigms:
1. **Asymmetric 1-on-1 Ledger (Personal Khata):** Credit/debit tracking with local vendors, friends, domestic staff, and family ("Maine Diye" / "Maine Liye").
2. **Symmetric N-Way Group Expense Pooling (Circle Mode):** Multi-person split mechanics with a clean **"Zero" Cycle Closure** pattern that eliminates endless debt drag and perpetual balance clutter.

### The Core Architectural Innovation: The "Zero" Cycle Engine
Traditional expense apps (such as Splitwise) suffer from "infinite debt entropy"—balances carry over forever across years, creating phantom debts and social awkwardness. Traditional Indian ledger apps (Khatabook, OkCredit) are cluttered with high-interest loan advertisements, spammy SMS triggers, and opaque balances.

KhataCircle introduces **Closed-Cycle Accounting**:
- Groups operate in discrete **Expense Cycles** (e.g., "Goa Trip Nov 2026", "Apartment Flat 402 - Oct 2026", or monthly revolving cadences).
- Pressing **"Zero"** acts like a balance-sheet settlement checkpoint: it locks the ledger period, computes the minimal settlement matrix, snapshots audit receipts and location data into permanent immutable history, and resets the active balance to clean zero for the next cycle.

```mermaid
graph LR
    A[Active Cycle: Transactions & Splits] --> B{Cycle Climax}
    B -->|Review Balances| C[Settlement Reconciliation]
    C -->|One-Tap UPI| D[Verify Settlements]
    B -->|Press ZERO| E[Zero Cycle Engine]
    E --> F[Generate Immutable Period Snapshot]
    E --> G[Archive Expenses & Media]
    E --> H[Reset Active Ledger to ₹0.00]
    H --> A
```

---

## 2. Product Architecture & Technical Foundations

### 2.1 High-Level Domain Model

```mermaid
classDiagram
    class User {
        +UUID id
        +String name
        +String email
        +String phoneNumber
        +String upiId
        +String avatarUrl
        +DateTime createdAt
    }

    class Customer {
        +UUID id
        +UUID ownerUserId
        +String name
        +String phoneNumber
        +String defaultShopName
        +Decimal currentNetBalance
        +DateTime lastTransactionAt
    }

    class PersonalTransaction {
        +UUID id
        +UUID customerId
        +TransactionType type
        +Decimal amount
        +DateTime transactionDate
        +String note
        +String shopBusinessName
        +GeoLocation location
        +List~String~ receiptImageUrls
        +SyncStatus syncStatus
    }

    class Group {
        +UUID id
        +String title
        +GroupCategory category
        +UUID creatorUserId
        +GroupStatus status
        +UUID activeCycleId
        +DateTime createdAt
    }

    class GroupMember {
        +UUID groupId
        +UUID userId
        +String email
        +MembershipStatus status
        +Role role
        +DateTime invitedAt
        +DateTime respondedAt
    }

    class ExpenseCycle {
        +UUID id
        +UUID groupId
        +Int cycleNumber
        +String cycleTitle
        +DateTime startDate
        +DateTime closedDate
        +CycleStatus status
        +Decimal totalSpending
        +JSON settlementSnapshot
    }

    class GroupExpense {
        +UUID id
        +UUID cycleId
        +UUID payerUserId
        +Decimal totalAmount
        +String description
        +DateTime expenseDate
        +String shopBusinessName
        +GeoLocation location
        +List~String~ receiptImageUrls
        +SplitType splitType
    }

    class ExpenseSplitParticipant {
        +UUID expenseId
        +UUID userId
        +Decimal allocatedShare
        +Boolean isManualOverride
    }

    class SettlementTransfer {
        +UUID id
        +UUID cycleId
        +UUID fromUserId
        +UUID toUserId
        +Decimal amount
        +SettlementStatus status
        +String upiTransactionRef
        +DateTime settledAt
    }

    User "1" --> "*" Customer : owns
    Customer "1" --> "*" PersonalTransaction : logs
    User "1" --> "*" GroupMember : participates
    Group "1" --> "*" GroupMember : includes
    Group "1" --> "*" ExpenseCycle : sequences
    ExpenseCycle "1" --> "*" GroupExpense : contains
    GroupExpense "1" --> "*" ExpenseSplitParticipant : divides
    ExpenseCycle "1" --> "*" SettlementTransfer : settles
```

### 2.2 Balance Computation Engine & Split Math

#### Group Split Algorithm
For an expense with total amount $A$ and a subset of actively ticked members $M \subseteq G$ where $|M| = k$:
1. Base share per participant: $s_{base} = \lfloor \frac{A \times 100}{k} \rfloor / 100$
2. Remainder distribution (in paisa/cents): $r = (A \times 100) - (s_{base} \times 100 \times k)$
3. Remainder paisa is allocated to the payer or deterministically rotated among participants to avoid penny rounding drift:
$$\sum_{i=1}^{k} s_i = A \quad \text{strictly}$$

#### Smart Settlement Optimization (Greedy Debt Minimization)
To avoid circular transactions ($A \to B \to C \to A$), KhataCircle computes the net balance vector $\vec{b}$ for all $N$ group members in the cycle:
$$b_i = \text{Total Paid by } i - \text{Total Share Allocated to } i$$

A positive balance ($b_i > 0$) indicates a **Creditor** (entitled to receive $\lvert b_i \rvert$).  
A negative balance ($b_i < 0$) indicates a **Debtor** (obligated to pay $\lvert b_i \rvert$).  
Naturally, $\sum_{i=1}^{N} b_i = 0$.

**Minimum Transaction Flow Resolution:**
1. Populate Max-Heap of Creditors and Max-Heap of Debtors.
2. Pair the largest debtor with the largest creditor.
3. Transfer amount: $T = \min(\lvert b_{debtor} \rvert, b_{creditor})$.
4. Emit settlement suggestion: $\text{Debtor} \xrightarrow{₹T} \text{Creditor}$.
5. Decrement balances and re-insert into heaps if residual balance $> 0$.
6. Guaranteed completion in at most $N - 1$ payments (versus $N(N-1)/2$ chaotic peer transfers).

---

## 3. User Journeys (Primary End-to-End Scenarios)

### Journey 1: Personal Khata — 10-Second Credit Logging
**Goal:** User pays a local grocery store ("Gupta General Store") or gives cash to a domestic helper/friend and wants instant recorded proof.
```mermaid
sequenceDiagram
    autonumber
    actor User as User
    participant App as KhataCircle Client
    participant OfflineDB as WatermelonDB / SQLite
    participant Cloud as Sync Engine

    User->>App: Tap "Personal" Tab -> Select Customer ("Ramesh Kumar")
    App->>User: Display Customer Card (Net: You'll Get ₹450)
    User->>App: Tap "Maine Diye" (Money Given)
    App->>User: Instant Numpad Bottom Sheet (Auto-focused cursor)
    User->>App: Types "1200" -> Taps "Add Detail" (optional note/receipt)
    User->>App: Snaps bill photo & notes "Ration & Pulses", Shop auto-fills
    User->>App: Tap "Save Record"
    App->>OfflineDB: Local Write (<16ms, optimistic UI update)
    App->>User: Haptic "Tick", Net Updates to: "You'll Get ₹1,650"
    App->>Cloud: Background sync when network available
```

### Journey 2: Group Creation & Google Invitation Flow
**Goal:** Organizer creates an apartment flatmate group and invites roommates via their Google account.
```mermaid
sequenceDiagram
    autonumber
    actor Creator as Group Creator
    participant App as KhataCircle Client
    participant Auth as Google OAuth / Identity
    participant Server as Khata Engine
    actor Roommate as Invited Member

    Creator->>App: Tap "+ New Group" -> Select Category ("Flatmates")
    Creator->>App: Enter Name: "Flat 402 - Windmere"
    Creator->>App: Type roommate Google Emails (roomie@gmail.com)
    App->>Server: POST /groups (Creates Cycle #1: "Active")
    Server->>Roommate: Push Notification & In-App Invite Banner
    Note over Roommate: Roommate opens KhataCircle
    Roommate->>App: Views "Pending Invites" Card with group preview & members
    Roommate->>App: Taps "Accept"
    App->>Server: POST /invites/accept
    Server->>Creator: Real-time update: "Roommate joined Flat 402"
    Server-->>App: Member status toggles from "Pending" to "Active"
```

### Journey 3: Adding a Group Expense with Dynamic Splitting
**Goal:** User pays ₹2,400 for a weekend dinner where 1 out of 5 members did not attend.
1. Tap floating action button **+ Add Expense** inside group.
2. Enter ₹2,400 via specialized quick-numpad.
3. Enter title: "Dinner at Coastal Curry".
4. Payer defaults to "You (Krishna)"; editable in 1 tap to any active member.
5. In **"Who was involved?"**:
   - All 5 avatars are pre-checked by default.
   - User taps Member E's avatar $\to$ Member E is unchecked.
   - Dynamic real-time subtitle displays: *"Split across 4 people (₹600 / person)"*.
6. Attach receipt photo and geotag location in one tap.
7. Tap **Confirm Expense** $\to$ Immediate ledger breakdown update.

### Journey 4: The Signature "Zero" Cycle Closure
**Goal:** Month-end has arrived. The group wants to clear balances, archive the period, and start next month clean without seeing old ₹50 coffee transactions in their daily view.
```mermaid
sequenceDiagram
    autonumber
    actor Admin as Group Admin / Member
    participant UI as Group Screen
    participant Modal as "Zero Cycle" Modal
    participant Engine as Cycle Archival Service
    participant DB as Historical Archive

    Admin->>UI: Tap primary action button "ZERO / Close Cycle"
    UI->>Modal: Open Confirmation Dialog with Warning & Metrics
    Note over Modal: "You are closing Cycle #4 (Oct 2026)<br/>Total Spent: ₹38,450<br/>Pending settlements will be locked into audit."
    Modal->>Admin: Displays Settlement Roadmap (3 UPI actions needed)
    Admin->>Modal: Confirms with Biometric / Double-Tap "Confirm & Zero"
    Modal->>Engine: POST /cycles/{id}/zero
    Engine->>DB: Lock Cycle #4 as ARCHIVED
    Engine->>DB: Initialize Cycle #5 (Nov 2026, Active, ₹0.00 Spent)
    Engine-->>UI: Return Cycle #4 Audit Certificate (PDF / Shareable Card)
    UI->>Admin: Confetti & Haptic Feedback — Screen resets to Clean Slate (₹0.00)
```

---

## 4. Information Architecture (IA)

### 4.1 System IA Map

```mermaid
graph TD
    Root[KhataCircle Core]
    
    Root --> P[1. Personal Khata]
    Root --> G[2. Group Circles]
    Root --> H[3. Cycles & History]
    Root --> A[4. Activity & Settlements]
    Root --> U[5. Profile & Settings]

    P --> P1[Customer Directory List]
    P --> P2[Customer Ledger Detail]
    P2 --> P2a[Transaction Feed]
    P2 --> P2b[Maine Diye / Gave Flow]
    P2 --> P2c[Maine Liye / Got Flow]
    P2 --> P2d[Customer Statement Export PDF]

    G --> G1[Active Circles Hub]
    G --> G2[Group Workspace]
    G2 --> G2a[Live Expense Stream]
    G2 --> G2b[Balances Matrix & Who Owes Whom]
    G2 --> G2c[Add Expense Sheet]
    G2 --> G2d[Direct Settlement Trigger UPI]
    G2 --> G2e[ZERO / Cycle Close Trigger]
    G2 --> G2f[Group Member Management & Invites]

    H --> H1[Historical Cycles Timeline]
    H --> H2[Cycle Archive Detail]
    H2 --> H2a[Archived Expense List & Receipts]
    H2 --> H2b[Final Settlement Audit Ledger]
    H2 --> H2c[Export Period Summary]

    A --> A1[Pending Group Invites]
    A --> A2[Actionable Settlements Owed]
    A --> A3[Audit Notification Log]

    U --> U1[Linked Google Account]
    U --> U2[Personal UPI ID for Receiving]
    U --> U3[App Lock & Biometrics]
    U --> U4[Offline Cache & Backup]
```

### 4.2 Data Hierarchy & Relationships
- **Account / Identity Layer:** 1 User $\leftrightarrow$ 1 Google Auth Profile $\leftrightarrow$ 1 Default UPI VPA (`user@okhdfcbank`).
- **Workspace Layer (Mutually Exclusive Contexts):**
  - **Context A: Personal Ledger:** Independent of group structures. Owned exclusively by the user. Customer records are private to this device/account.
  - **Context B: Circles:** Shared multi-tenant state. Synchronized in real-time across invited Google accounts.
- **Temporal Layer:**
  - Each Group contains a sequential ordered linked list of **Cycles** (`Cycle 1 -> Cycle 2 -> ... -> Cycle N (Active)`).
  - Transactions belong strictly to an `ExpenseCycleID`. When a cycle is zeroed, transactions become read-only.

---

## 5. Navigation Structure & Ergonomics

### 5.1 Bottom Navigation Bar (Thumb-Driven Ergonomics)
Designed for single-handed mobile usage with high thumb accessibility:

| Tab Index | Tab Title | Icon | Purpose |
|:---|:---|:---|:---|
| **Tab 1** | **Personal** | `BookOpenCheck` | Customers, local store ledgers, credit/debit balances |
| **Tab 2** | **Circles** | `UsersRound` | Active groups, live expense streams, split settlements |
| **Center Action**| **+ Entry** | Floating `Plus` (Raised) | Quick transaction launcher: Personal Entry OR Group Split |
| **Tab 3** | **History** | `ArchiveClock` | Closed cycles, monthly summaries, audit trails, receipts |
| **Tab 4** | **You** | `ShieldCheck` / Avatar | UPI settings, invite notifications, security, data export |

### 5.2 Header Navigation Patterns
- **No nested hamburger menus:** Key contextual actions (Filter, Search, Export PDF) live in the sticky top bar.
- **Context Switcher Banner:** A subtle dual-pill header selector (`Personal (₹4,200)` vs `Groups (-₹1,150)`) at top of screen provides instant holistic awareness of total liquidity without digging into sub-screens.

---

## 6. Screen Inventory & Micro-Interactions

### Screen 1: Dashboard / Home (Personal Khata View)
- **Top Liquidity Strip:**
  - *You Will Receive:* ₹14,250 (Clear Emerald badge with upwards incoming arrow $\nearrow$).
  - *You Need to Pay:* ₹3,100 (Warm Ochre/Amber badge with downwards outgoing arrow $\swarrow$).
  - *Net Balance:* +₹11,150 (Emphasized display font, zero ambiguity).
- **Search & Filter Bar:** Instant fuzzy search by customer name, shop name, or phone number.
- **Customer List Item:**
  - Avatar with initials or profile picture.
  - Customer name & shop name tag (e.g. "Ramesh Sharma • Kirana").
  - Last activity timestamp (e.g., "Today, 3:15 PM").
  - Balance Pill: Right-aligned; dynamic color badge with explicit microcopy:
    - `"You'll Get ₹850"` (Safe Teal/Green)
    - `"You'll Give ₹200"` (Ochre/Amber)
    - `"Settled (₹0)"` (Neutral Grey)
- **Bottom Pinned Action:** Large dual sticky footer: `[+ Add Customer]` and quick `[Search by Shop]`.

### Screen 2: Customer Ledger Detail View
- **Header:** Customer Name, Shop/Business subtitle, Direct Call / WhatsApp reminder buttons.
- **Aggregate Balance Header Card:**
  - `Total Given`: ₹12,400 | `Total Received`: ₹8,200 | `Net Outstanding`: ₹4,200 (You'll Get).
- **Chronological Transaction Stream:**
  - Grouped by month/date dividers ("November 2026").
  - Left-hand / Right-hand visual separation (Chat-bubble inspired ledger metaphor, but strictly formatted for financial clarity).
  - Transaction Row attributes:
    - Date & Time (User-editable).
    - Note description ("Groceries & detergent").
    - Shop Name tag ("Gupta Bazaar").
    - Geolocation badge (e.g. "📍 Indiranagar, Bengaluru").
    - Receipt thumbnail (Tap to expand full screen).
- **Sticky Footer Action Bar (High affordance):**
  - Left Button (Warm Ochre): **Maine Diye (- Gave ₹)**
  - Right Button (Teal Green): **Maine Liye (+ Got ₹)**

### Screen 3: Transaction Entry Modal (Ultra-Fast Numpad Sheet)
- **Design Philosophy:** Avoid standard system keyboard popup which covers half the screen and takes 600ms to open. Use an embedded custom financial calculator numpad.
- **Elements:**
  - Big Currency Display: `₹ [   0.00 ]` with auto-scaling font size.
  - Date Picker Pill: Defaults to "Today, Now" (tap to select past date).
  - Optional Detail Expansion Row:
    - *Shop/Business Name* (Auto-suggests previous shops or nearby locations).
    - *Note / Voice Note* (Microphone button for Hindi/English speech-to-text).
    - *Add Receipt Camera / Gallery thumbnail button*.
    - *Location Pin* (One-tap current GPS fetch).
  - Big Confirm Action: `[ Save Transaction ]` (Haptic pulse upon commit).

### Screen 4: Circles Hub (Groups List)
- **Invites Alert Banner:** Highlighted if pending invites exist ("2 invitations waiting: Flat 402, Manali Trip").
- **Group Cards:**
  - Group Category icon (House, Airplane, Food, Project).
  - Active Cycle indicator: `Cycle #3 • Active since Nov 1`.
  - Member Avatars stack (`+3 others`).
  - Personal Status in Group:
    - `"You are owed ₹1,420"` (Emerald)
    - `"You owe ₹650"` (Amber)
    - `"All Settled Up"` (Slate)
- **Floating Action Button:** `[+ Create Group]`.

### Screen 5: Group Creation & Google Invite Screen
- **Input Fields:**
  - Group Name: (e.g. "Goa Roadtrip Nov").
  - Category selector chips: `Trip`, `Home`, `Food`, `Office`, `Event`.
- **Google Account Invites Section:**
  - Text box: "Enter friend's Gmail address".
  - Auto-complete integration from device contacts.
  - Invited Members Preview Table:
    - `avatar | email@gmail.com | Status: [Pending ⏳ / Accepted ✅]`
- **Invite Notification Mechanism:**
  - Dispatches deep-linked invitation email and push notification.

### Screen 6: Group Expense Workspace (Active Cycle)
- **Top Hero Card: Cycle Status**
  - Cycle Title: `Cycle #2: November 2026`.
  - Total Group Spend: `₹34,800`.
  - Your Contribution: `₹12,000` | Your Share: `₹8,500` | Your Net: `+₹3,500 (To Receive)`.
- **Primary CTA Bar:**
  - Button 1: `[ + Add Group Expense ]` (Primary brand color).
  - Button 2: `[ ZERO / Close Cycle ]` (Distinctive outlined obsidian badge with cycle icon).
- **Tab Bar inside Group:**
  - `Expenses` (Chronological feed with who paid and member splits).
  - `Balances & Settlement` (Matrix of who owes whom with one-tap UPI buttons).
  - `Members` (Status of active/invited members).

### Screen 7: Add Group Expense Screen
- **Amount & Title:** Large input + Title ("Dinner at Fisherman's Wharf").
- **Payer Selector:** Dropdown/Chip bar defaulting to creator/logged-in user. Tap to change payer.
- **Split Inclusions (The Member Checklist):**
  - Section Header: *"Who was in on this?"*
  - Select All / Unselect All shortcut toggle.
  - Grid/List of Member Cards:
    - Checkbox (Checked by default for every active group member).
    - Member Name + Avatar.
    - Computed Share Preview: Automatically updates in real-time as users are ticked/unticked:
      $$\text{Share per person} = \frac{\text{Total Amount}}{\text{Count of Ticked Members}}$$
- **Context Meta:** Shop name, Date, Location pin, Receipt photo attachment.

### Screen 8: Group Balances & Smart Settlement Screen
- **Net Balances List:** Each member's net position in current cycle.
- **Optimized Settlement Action Cards (Smart Routes):**
  - Card format:
    ```
    [Member A]  -------- ₹600 -------->  [Krishna (You)]
    Status: Unsettled
    [ Pay via UPI ]  [ Mark as Paid Cash ]
    ```
  - Tapping **Pay via UPI** triggers an `upi://pay` intent with pre-filled VPA, amount, and reference note (`KhataCircle-Goa-Cycle2`).

### Screen 9: The "ZERO" Cycle Closure Modal & Flow
- **Trigger:** Tapping **ZERO** button from Group Workspace.
- **Stage 1: Pre-Closure Audit Modal:**
  - Heading: *"Close Current Expense Cycle?"*
  - Body:
    > "You are about to close **Cycle #2 (November 2026)**.
    > - Current balances will be archived permanently.
    > - Outstanding settlements will be recorded in the cycle audit report.
    > - A fresh cycle (**Cycle #3**) will immediately begin with ₹0.00 balances.
    > - None of your transactions or receipts will ever be deleted."
- **Stage 2: Outstanding Balance Warning (if debts exist):**
  - Shows quick summary: *"₹1,200 in pending settlements remain across 2 members."*
  - Option A: `[ Settle First via UPI ]`
  - Option B: `[ Close Cycle & Carry Forward / Archive as Outstanding ]`
- **Stage 3: Commitment:**
  - Slide-to-confirm or explicit two-step confirmation.
  - Micro-animation: Cycle lock icon clicks shut, generating stamp: `ARCHIVED & ZEROED`.

### Screen 10: Permanent History & Cycle Archives
- **Archive Catalog Screen:**
  - Visual timeline of past cycles:
    - `Cycle #2 (Oct 2026) • ₹28,400 Spent • 14 Expenses • Closed on Oct 31`
    - `Cycle #1 (Sep 2026) • ₹19,200 Spent • 9 Expenses • Closed on Sep 30`
- **Cycle Archive Detail Screen (Read-Only Certified View):**
  - Complete list of all expenses with exact receipts, notes, and locations.
  - Individual contribution vs Individual share breakdown table.
  - Final settlement status (Who paid whom, transaction reference IDs).
  - Export Options: `[ Download Audit PDF ]` | `[ Share WhatsApp Summary ]`.

---

## 7. UX Principles & Original Visual Language

### 7.1 UX Principles
1. **Zero Cognitive Delay:** Inputting an expense must never exceed 3 taps or 8 seconds.
2. **Deterministic Financial Math:** Every split must account for every single rupee and paisa. Never round down into a void.
3. **Clarity Over Metaphor:** Replace cryptic accounting terms with conversational Indian English / Hinglish context ("You will get" / "You will pay" / "Maine Diye" / "Maine Liye").
4. **Permanent Audit Integrity:** Financial data is never hard-deleted. "Zeroing" archives state with cryptographic timestamping; historical records remain immutable.
5. **Calm, Ad-Free Respect:** No loan banner ads, no insurance popups, no scratch-cards, no gamified casino spinners. The app projects Swiss bank precision combined with Indian hospitality.

### 7.2 The Anti-Khatabook, Anti-Splitwise Design System: "Circle Trust"

#### Avoiding Competitor Pitfalls:
- **No Inverted Red/Green Chaos:** Khatabook uses glaring crimson red for customers who owe money, which causes psychological stress and anxiety. Splitwise uses a jarring neon mint green and harsh orange.
- **KhataCircle Palette Tokens:**
  - **Primary Background:** `#0B0F17` (Deep Obsidian Slate) in Dark Mode / `#F8FAFC` (Pure Alabaster) in Light Mode.
  - **Brand Accent:** `#3B82F6` (Electric Cobalt) — Represents balance, technology, and neutrality.
  - **Positive Asset (You will receive):** `#059669` (Deep Jade Emerald) — Calm, clear, positive asset badge.
  - **Liability (You need to pay):** `#D97706` (Warm Ochre Amber) — Cautionary yet respectable; avoid panic-inducing blood red.
  - **Neutral / Settled:** `#64748B` (Cool Slate).
  - **Surface Elevation:** Subtle translucent cards with `#1E293B` borders (`rgba(255, 255, 255, 0.06)`).

```mermaid
graph TD
    subgraph Color Psychology
        A[Jade Emerald: You Will Receive]:::emerald
        B[Warm Ochre: You Need to Pay]:::ochre
        C[Cobalt Blue: Brand Action & Zero Engine]:::cobalt
        D[Obsidian Slate: Calm Financial Ground]:::obsidian
    end
    classDef emerald fill:#059669,stroke:#047857,stroke-width:2px,color:#fff;
    classDef ochre fill:#D97706,stroke:#B45309,stroke-width:2px,color:#fff;
    classDef cobalt fill:#2563EB,stroke:#1D4ED8,stroke-width:2px,color:#fff;
    classDef obsidian fill:#0F172A,stroke:#334155,stroke-width:2px,color:#fff;
```

#### Typography System:
- **Headings & Financial Displays:** `Plus Jakarta Sans` or `Inter Display` with tabular numerals (`tnum`, `zero`) so numbers align vertically in ledger streams.
- **Body & Microcopy:** `Inter` (optimal legibility at 12px–14px on OLED screens).
- **Vernacular Support:** Native support for Devanagari numerals and localized scripts.

---

## 8. Component Specifications & Requirements

### Component 1: `FastNumpadSheet`
- **Props:** `initialValue`, `currencySymbol`, `onConfirm`, `onDismiss`.
- **Requirements:**
  - Custom grid layout (3x4 buttons: `1-9`, `.`, `0`, `⌫`).
  - Haptic feedback pattern: `LightImpact` on digits, `MediumImpact` on backspace, `HeavyImpact` on confirm.
  - Integrated math capability: Supports inline addition (e.g. typing `500 + 250` computes `750` before entry).

### Component 2: `ParticipantSplitSelector`
- **Props:** `members: Member[]`, `totalAmount: number`, `selectedIds: Set<string>`, `onChange`.
- **Requirements:**
  - Visual avatar chip with tick icon.
  - Real-time sub-label under each avatar showing calculated individual share: `₹(total / count)`.
  - Tap toggles active state. If user attempts to untick all members, prevent action and display toast: *"At least one member must be selected"*.

### Component 3: `ZeroCycleModal`
- **Props:** `cycle: ExpenseCycle`, `unsettledBalances: SettlementMap`, `onConfirmZero`.
- **Requirements:**
  - Two-stage progressive disclosure to avoid accidental clicks.
  - Explicit bullet-point breakdown of what "Zeroing" means.
  - Slide-to-confirm swipe gesture (mimicking enterprise-level banking authorizations).

### Component 4: `SettlementCardWithUPI`
- **Props:** `payer: Member`, `payee: Member`, `amount: number`, `payeeUpiId: string`.
- **Requirements:**
  - Displays direction arrow: `Payer` $\longrightarrow$ `Payee`.
  - If the logged-in user is the Payer, render primary `[Pay ₹X via UPI]` button.
  - Launches deep link: `upi://pay?pa={payeeUpiId}&pn={payeeName}&am={amount}&cu=INR&tn=KhataCircle`.
  - Manual "Mark as Paid" action with receipt upload option for cash or bank transfers.

---

## 9. Critical Edge Cases & Failure Recovery

| Edge Case | Failure Mode / Risk | KhataCircle Architectural Solution |
|:---|:---|:---|
| **Uneven Penny / Paisa Split** | Splitting ₹1,000 across 3 members = ₹333.333... Ledger loses ₹0.01. | Split engine allocates ₹333.34 to the payer (or first participant) and ₹333.33 to the remaining two. Checksum validation ensures $\sum \text{Shares} \equiv \text{Total Amount}$ always. |
| **Zeroing with Unsettled Debts** | Group admin triggers "Zero" before members have completed UPI settlements. | The cycle allows closing, but records the debt state into an **Archived Liability Matrix**. The admin can choose: (1) Archive as unpaid audit record, or (2) Carry forward pending balance into Cycle N+1 as an opening balance adjustment. |
| **Offline Mode in Remote Areas** | User pays a highway dhaba with no cellular reception. | Local-first architecture (SQLite/WatermelonDB). Transaction is written locally with UUID, timestamp, and queued sync status. When connectivity returns, client syncs via idempotent reconciliation. |
| **Member Leaves or Rejects Invite** | A member is invited, expenses are logged against them, but they reject the group invite. | Expenses cannot be assigned to an unaccepted member. Unaccepted invites exist in a `PendingInvite` state. If expenses must be logged before someone joins, they can be logged against a "Guest Profile" which can be merged into the Google Account upon acceptance. |
| **Mid-Cycle Member Joins** | Roommate joins flat halfway through the month. | The new member only participates in expenses created after their acceptance timestamp, unless explicitly selected for retroactive splits. Their starting net balance for the cycle is ₹0.00. |
| **Receipt Image Loss / Bandwidth Constraint** | Heavy 10MB camera photo upload fails over slow 2G/3G network. | Client performs client-side WebP compression (max 1200px width, ~150KB) before uploading to S3/Cloud Storage, storing locally in cache first. |

---

## 10. Scope & Delivery Roadmap

### 10.1 Minimum Viable Product (MVP) Scope — Phase 1
- **Personal Khata:**
  - Customer directory (Add, Edit, View, Search).
  - "Maine Diye" / "Maine Liye" logging.
  - Amount, editable date, note, shop name, location string, receipt photo.
  - Real-time customer balance calculations (Receive, Pay, Net).
- **Group Mode:**
  - Group creation with category.
  - Google email invitations with Accept / Reject status flow.
  - Equal split calculator with default all-selected and toggle untick.
  - Automatic balance updates per member.
- **Cycle Engine & Zero:**
  - Current cycle dashboard (Total spent, your paid, your share, net balance).
  - Basic greedy settlement suggestions (who pays whom).
  - The **"Zero" Cycle Closure** modal and state transition.
- **Permanent History:**
  - Archived cycles catalog.
  - Historical cycle view with list of expenses, notes, locations, and receipts.
- **Platform:** Mobile-first responsive web / PWA + Android APK.

### 10.2 Phase 2 Scope (Immediate Follow-Up)
- One-tap UPI deep linking (`upi://pay` protocol).
- WhatsApp automated transaction summary generation (client-side text template).
- PDF statement export for customer ledgers and closed group cycles.
- Offline-first bidirectional sync with conflict resolution.

### 10.3 Phase 3 Scope (Differentiators & Future Horizon)
- **Smart SMS / Notification Transaction Assist:** Auto-detect debit SMS with user consent to prompt 1-tap ledger filing.
- **OCR Smart Bill Scanner:** Auto-extract line items and amounts from restaurant receipts.
- **Multi-Currency Trips:** Real-time forex conversion for international travel groups.
- **Voice Khata:** Speak in Hindi, Tamil, Telugu, Marathi, or English to record an entry ("Ramesh ko paanso rupaye diye groceries ke liye").

---

## 11. Competitive Differentiation Audit

| Dimension | Khatabook / OkCredit | Splitwise | KhataCircle (Our Innovation) |
|:---|:---|:---|:---|
| **Core Paradigm** | 1-on-1 vendor ledger only. No group split capabilities. | Group split only. No personal 1-on-1 vendor customer ledger. | **Unified Dual-Core:** Switch seamlessly between Personal Khata and Group Circles in one app. |
| **Debt Lifecycle** | Perpetual customer balance. | Infinite debt drag. Balances pile up for 3 years unless artificially wiped. | **"Zero" Cycle Engine:** Discrete, clean monthly/trip cycles with immutable historical archiving. |
| **Visual Aesthetics** | Cluttered, low-trust, loan ad banners, gambling/lottery spinners. | Dated Web 2.0 aesthetics, paywalled basic charts, aggressive subscription prompts. | **"Circle Trust" System:** Ad-free, obsidian/alabaster palette, Jade & Ochre cognitive color coding. |
| **Data Entry Speed** | Multi-step form with delayed virtual keyboard. | Clunky multi-screen flow (8–12 seconds). | **Lightning 10-Second Flow:** Built-in financial numpad, auto-geolocation, pre-checked member chips. |
| **Payment Rails** | Proprietary payment gateway hurdles. | Requires manual third-party recording; disconnected from regional rails. | **Native UPI Deep-Linking:** Direct app-to-app UPI transfer (`BHIM`, `GPay`, `PhonePe`, `Paytm`) with auto-reconciliation. |
| **Privacy & Spam** | Aggressive unsolicited SMS sent to contacts without consent. | Excessive marketing emails. | **Zero Spam Policy:** No unsolicited SMS to your customers or friends. Clear Google invite consent. |

---

## 12. Verification & Usability Testing Protocol
1. **Numpad Speed Benchmark:** Target $< 5$ seconds from app launch to completed personal ledger entry.
2. **Split Accuracy Check:** Unit test suite verifying 1,000 randomized split simulations across $2 \le N \le 50$ members with random paisa remainders; error rate strictly $0.00\%$.
3. **Cognitive Walkthrough with First-Time Indian Users:** Validate that "Jade Emerald = You'll Get" and "Warm Ochre = You'll Pay" is correctly understood by 100% of test cohort without reading help docs.
4. **Cycle Closure Audit Verification:** Ensure that triggering "Zero" never causes data loss in past periods and generates a verifiable, exportable record.
