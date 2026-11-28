/**
 * KhataCircle — Recurring Expense Engine
 * Automatically checks and logs scheduled group expenses (Rent, Wi-Fi, Maid, Newspaper) on due date
 */

import { RecurringExpenseRepository } from '../repositories/RecurringExpenseRepository';
import { ExpenseRepository } from '../repositories/ExpenseRepository';
import { GroupRepository } from '../repositories/GroupRepository';
import { NotificationService } from './NotificationService';
import { GroupExpense, RecurringExpense, GroupMember } from '../types/index';
import { dataEventHub } from '../core/DataEventHub';

export class RecurringExpenseEngine {
  constructor(
    private recurringRepo: RecurringExpenseRepository,
    private expenseRepo: ExpenseRepository,
    private groupRepo: GroupRepository,
    private notificationService?: NotificationService
  ) {}

  /**
   * Scan active recurring bills and auto-log any that are due for the current month
   */
  async checkAndProcessRecurringExpenses(
    groupId?: string,
    referenceDate: Date = new Date()
  ): Promise<GroupExpense[]> {
    const activeBills: RecurringExpense[] = groupId
      ? (await this.recurringRepo.getRecurringExpenses(groupId)).filter((b) => b.isActive)
      : await this.recurringRepo.getAllActiveRecurringExpenses();

    const currentYear = referenceDate.getFullYear();
    const currentMonthNum = referenceDate.getMonth() + 1;
    const currentMonthStr = `${currentYear}-${String(currentMonthNum).padStart(2, '0')}`;
    const todayDay = referenceDate.getDate();

    const loggedExpenses: GroupExpense[] = [];

    for (const bill of activeBills) {
      // 1. Skip if already processed for this month
      if (bill.lastProcessedMonth === currentMonthStr) {
        continue;
      }

      // 2. Only process if today's day of month is on or after the scheduled bill day
      if (todayDay >= bill.dayOfMonth) {
        try {
          const expense = await this.logSingleRecurringBill(bill, currentMonthStr, referenceDate);
          if (expense) {
            loggedExpenses.push(expense);
          }
        } catch (err) {
          console.warn(`[RecurringExpenseEngine] Failed to auto-log bill "${bill.title}":`, err);
        }
      }
    }

    if (loggedExpenses.length > 0 && groupId) {
      const cycleId = loggedExpenses[0]?.cycleId;
      dataEventHub.emit('expenses:changed', { groupId, cycleId });
    }

    return loggedExpenses;
  }

  /**
   * Manually trigger logging for a specific recurring bill immediately
   */
  async triggerManualLog(
    recurringExpenseId: string,
    referenceDate: Date = new Date()
  ): Promise<GroupExpense> {
    const bill = await this.recurringRepo.getRecurringExpenseById(recurringExpenseId);
    if (!bill) {
      throw new Error(`Recurring expense ${recurringExpenseId} not found`);
    }

    const currentYear = referenceDate.getFullYear();
    const currentMonthNum = referenceDate.getMonth() + 1;
    const currentMonthStr = `${currentYear}-${String(currentMonthNum).padStart(2, '0')}`;

    const expense = await this.logSingleRecurringBill(bill, currentMonthStr, referenceDate);
    if (!expense) {
      throw new Error(`Failed to log recurring expense for ${bill.title}`);
    }

    dataEventHub.emit('expenses:changed', { groupId: bill.groupId, cycleId: expense.cycleId });
    return expense;
  }

  private async logSingleRecurringBill(
    bill: RecurringExpense,
    currentMonthStr: string,
    referenceDate: Date
  ): Promise<GroupExpense | null> {
    // 1. Ensure group has an active cycle
    const cycle = await this.groupRepo.getActiveCycle(bill.groupId);
    if (!cycle) {
      return null;
    }

    // 2. Resolve members participating in this circle
    const members = await this.groupRepo.getMembers(bill.groupId);
    const activeMembers = members.filter((m: GroupMember) => m.status === 'accepted' || m.status === 'invited');

    const participantProfileIds: string[] = [];
    for (const m of activeMembers) {
      const pid = m.profileId || m.userId || m.id;
      if (pid && !participantProfileIds.includes(pid)) {
        participantProfileIds.push(pid);
      }
    }

    // If payer is not in list, ensure payer is included
    if (!participantProfileIds.includes(bill.payerProfileId)) {
      participantProfileIds.push(bill.payerProfileId);
    }

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthName = monthNames[referenceDate.getMonth()];
    const description = `${bill.title} (${monthName} ${referenceDate.getFullYear()})`;

    // 3. Create expense in the active cycle
    const { expense } = await this.expenseRepo.createExpense({
      cycleId: cycle.id,
      payerProfileId: bill.payerProfileId,
      totalAmount: bill.amount,
      description,
      expenseDate: referenceDate.toISOString(),
      splitType: bill.splitType,
      category: bill.category,
      participantProfileIds: participantProfileIds.length > 0 ? participantProfileIds : [bill.payerProfileId],
    });

    // 4. Update bill record with processed state
    await this.recurringRepo.markProcessed(bill.id, currentMonthStr, expense.id);

    // 5. In-app notification
    if (this.notificationService) {
      try {
        await this.notificationService.createNotification({
          userId: bill.payerProfileId,
          type: 'new_group_expense',
          title: '🔄 Recurring Bill Auto-Logged',
          message: `${description} for ₹${bill.amount.toLocaleString('en-IN')} was auto-logged in ${cycle.cycleTitle}.`,
          data: { groupId: bill.groupId, cycleId: cycle.id, expenseId: expense.id },
        });
      } catch {
        // notification optional
      }
    }

    return expense;
  }
}
