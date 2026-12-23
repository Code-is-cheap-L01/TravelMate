import type { ExpenseInput, LiveStopLink, LocalExpense, QueueItem } from './localModels'
import type { Trip } from '../../models'
import { generateId } from "./utils/id";
import { saveExpenseWithQueue } from "./storage/database";

// Live Trip uses local stop IDs, not the server's activity IDs.
export async function recordExpense(
  tripId: Trip['id'],
  payload: ExpenseInput,
  liveStop: LiveStopLink | null = null,
) {
  const nowMs = Date.now();
  const expenseId = generateId("exp");
  const mutationId = generateId("mut");

  const newExpense: LocalExpense = {
    id: expenseId,
    tripId,
    activityId: liveStop ? null : payload.activityId,
    activityName: payload.activityName,
    title: payload.title,
    amountVnd: payload.amountVnd,
    payerMemberId: payload.payerMemberId,
    splits: payload.splits,
    entryDurationMs: payload.entryDurationMs,
    syncStatus: "pending",
    occurredAt: new Date(nowMs).toISOString(),
  };

  const queueItem: QueueItem = {
    mutationId,
    entityType: "expense",
    entityId: expenseId,
    operation: "create",
    payload: newExpense,
    baseVersion: null,
    status: "pending",
    retryCount: 0,
    nextRetryAtMs: 0,
    lastError: null,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };

  await saveExpenseWithQueue(newExpense, payload.splits, queueItem, liveStop);
  return { newExpense, queueItem };
}
