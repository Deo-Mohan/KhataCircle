/**
 * KhataCircle — AnimatedNumber Interpolation & Group Active Cycle Summary Tests
 */

import { describe, it, expect } from 'vitest';
import { easeOutCubic, interpolateAnimatedValue } from '../src/utils/numberAnimation';
import { formatCurrency, toPaise, toRupees } from '../src/utils/money';
import { KhataCircleApp } from '../src/core/KhataCircleApp';
import { MemoryDatabaseAdapter } from '../src/database/MemoryDatabaseAdapter';

describe('AnimatedNumber & Tab Transition Calculations', () => {
  it('smoothly eases values upward from 0 to exact target currency amount', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    // Ease-out progresses more than 50% by midpoint t=0.5
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);

    const start = interpolateAnimatedValue(0, 14250.5, 0);
    const quarter = interpolateAnimatedValue(0, 14250.5, 0.25);
    const half = interpolateAnimatedValue(0, 14250.5, 0.5);
    const end = interpolateAnimatedValue(0, 14250.5, 1);

    expect(start).toBe(0);
    expect(quarter).toBeGreaterThan(start);
    expect(half).toBeGreaterThan(quarter);
    expect(end).toBe(14250.5);
    expect(formatCurrency(end)).toBe('₹14,250.50');
  });

  it('aggregates active cycle spending across groups without floating-point drift', async () => {
    const db = new MemoryDatabaseAdapter();
    const app = new KhataCircleApp();
    await app.initialize({ dbAdapter: db });

    const profile = await app.profileRepo.createOfflineProfile('Krishna Mohan');
    const { group: g1, initialCycle: c1 } = await app.groupRepo.createGroup({
      title: 'Flat 402',
      category: 'flatmates',
      creatorProfileId: profile.id,
    });
    const { group: g2, initialCycle: c2 } = await app.groupRepo.createGroup({
      title: 'Goa Trip',
      category: 'trip',
      creatorProfileId: profile.id,
    });

    await app.expenseRepo.createExpense({
      cycleId: c1.id,
      payerProfileId: profile.id,
      totalAmount: 1250.75,
      description: 'Groceries',
      participantProfileIds: [profile.id],
    });
    await app.expenseRepo.createExpense({
      cycleId: c2.id,
      payerProfileId: profile.id,
      totalAmount: 3400.25,
      description: 'Cab Booking',
      participantProfileIds: [profile.id],
    });

    const groups = await app.groupRepo.getGroups(profile.id);
    expect(groups).toHaveLength(2);

    let totalPaise = 0;
    const perGroup: Record<string, number> = {};
    for (const g of groups) {
      const activeCycle = await app.groupRepo.getActiveCycle(g.id);
      const exps = activeCycle
        ? await app.expenseRepo.getExpensesByCycle(activeCycle.id, false)
        : [];
      const sumPaise = exps.reduce((acc, e) => acc + toPaise(e.totalAmount || 0), 0);
      perGroup[g.id] = toRupees(sumPaise);
      totalPaise += sumPaise;
    }

    expect(perGroup[g1.id]).toBe(1250.75);
    expect(perGroup[g2.id]).toBe(3400.25);
    expect(toRupees(totalPaise)).toBe(4651);
  });
});
