import { generateId } from "./utils/id";
import { saveExpenseWithQueue } from "./storage/database";

// Live Trip uses local stop IDs, not the server's activity IDs.
/**
 * @param {string} tripId
 * @param {{ activityId: string | null, activityName: string, title: string, amountVnd: number,
 *   payerMemberId: string, splits: { memberId: string, amountVnd: number }[], entryDurationMs: number }} payload
 * @param {{ tripKey: string, stopId: string } | null} [liveStop]
 */
export async function recordExpense(tripId, payload, liveStop = null) {
  const nowMs = Date.now();
  const expenseId = generateId("exp");
  const mutationId = generateId("mut");

  const newExpense = {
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

  const queueItem = {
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
