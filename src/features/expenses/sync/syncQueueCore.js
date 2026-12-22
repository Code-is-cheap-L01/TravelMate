// Bo may hang doi dong bo nen (Background Sync Queue) thuan JS.
// - Tach rieng storage adapter de dung chung cho ca SQLite (tren app) lan RAM (trong test).
// - Ho tro Idempotency (chong trung bang mutationId), Exponential Backoff khi loi mang/5xx,
//   va khong xoa am tham cac muc bi conflict (409) hoac failed (400/422).

const MAX_BACKOFF_MS = 60000;
const BASE_BACKOFF_MS = 1000;

function getBackoffMs(retryCount) {
  const n = Math.max(1, Number(retryCount) || 1);
  return Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, n - 1));
}

function isRetryableStatus(httpStatus) {
  if (httpStatus === 0 || httpStatus === undefined || httpStatus === null)
    return true;
  return httpStatus === 408 || httpStatus === 429 || httpStatus >= 500;
}

// Storage gia lap trong RAM (dung cho automated test)
function createMemorySyncStorage(initialItems = []) {
  const store = new Map();
  for (const item of initialItems) {
    store.set(item.mutationId, { ...item });
  }
  return {
    async list() {
      return Array.from(store.values()).sort(
        (a, b) => a.createdAtMs - b.createdAtMs || (a.seq || 0) - (b.seq || 0),
      );
    },
    async getById(mutationId) {
      const found = store.get(mutationId);
      return found ? { ...found } : null;
    },
    async upsert(item) {
      store.set(item.mutationId, { ...item });
    },
    async snapshot() {
      return Array.from(store.values()).map((x) => ({ ...x }));
    },
  };
}

// Server gia lap ho tro Idempotency (chong gui trung mutationId) + bat loi thu nghiem
function createMockServerAdapter(options = {}) {
  const appliedMutations = new Set(options.appliedMutationIds || []);
  const records = new Map();
  let mode = options.mode || "ok"; // 'ok' | 'network_500' | 'conflict_409' | 'validation_422'
  let callCount = 0;

  return {
    setMode(nextMode) {
      mode = nextMode;
    },
    getMode() {
      return mode;
    },
    getAppliedCount() {
      return appliedMutations.size;
    },
    getCallCount() {
      return callCount;
    },
    hasApplied(mutationId) {
      return appliedMutations.has(mutationId);
    },
    getRecords() {
      return Array.from(records.values());
    },
    async pushMutation(item) {
      callCount++;

      // Mo phong loi mang / server 500 (co the retry)
      if (mode === "network_500") {
        return {
          ok: false,
          httpStatus: 503,
          code: "SERVICE_UNAVAILABLE",
          message: "Mat ket noi server tam thoi (gia lap loi 503).",
        };
      }

      // Mo phong xung dot phien ban 409 (can nguoi dung chon cach xu ly)
      if (mode === "conflict_409") {
        return {
          ok: false,
          httpStatus: 409,
          code: "VERSION_CONFLICT",
          message: "Ban ghi nay da duoc thanh vien khac sua truoc do.",
          serverEntity: {
            version: (item.baseVersion || 1) + 1,
          },
        };
      }

      // Mo phong loi du lieu khong hop le 422 (khong tu retry)
      if (mode === "validation_422") {
        return {
          ok: false,
          httpStatus: 422,
          code: "VALIDATION_ERROR",
          message: "Du lieu gui len khong hop le.",
        };
      }

      // Idempotency: neu mutationId nay da xu ly roi thi KHONG ghi them ban trung
      if (appliedMutations.has(item.mutationId)) {
        return {
          ok: true,
          status: "duplicate",
          serverVersion: (item.baseVersion || 0) + 1,
        };
      }

      appliedMutations.add(item.mutationId);
      records.set(item.entityId, {
        entityType: item.entityType,
        entityId: item.entityId,
        operation: item.operation,
        payload: item.payload,
        version: (item.baseVersion || 0) + 1,
      });

      return {
        ok: true,
        status: "applied",
        serverVersion: (item.baseVersion || 0) + 1,
      };
    },
  };
}

// Adapter goi HTTP that khi nhom co backend (dung bien EXPO_PUBLIC_SYNC_API_URL)
function createHttpServerAdapter(baseUrl, getAccessToken) {
  return {
    async pushMutation(item) {
      const headers = {
        Accept: "application/json",
        "Content-Type": "application/json",
        "Idempotency-Key": item.mutationId,
      };
      const token = getAccessToken ? await getAccessToken() : null;
      if (token) headers.Authorization = `Bearer ${token}`;

      try {
        const res = await fetch(`${baseUrl.replace(/\/$/, "")}/sync`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            mutations: [
              {
                clientMutationId: item.mutationId,
                entityType: item.entityType,
                entityId: item.entityId,
                operation: item.operation,
                baseVersion: item.baseVersion ?? null,
                payload: item.payload,
              },
            ],
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return {
            ok: false,
            httpStatus: res.status,
            code: data?.error?.code || "HTTP_ERROR",
            message: data?.error?.message || `HTTP ${res.status}`,
          };
        }

        const first = data?.results?.[0];
        if (
          !first ||
          first.status === "applied" ||
          first.status === "duplicate"
        ) {
          return {
            ok: true,
            status: first?.status || "applied",
            serverVersion: first?.version || 1,
          };
        }

        return {
          ok: false,
          httpStatus: first.status === "conflict" ? 409 : 422,
          code: first?.error?.code || first.status.toUpperCase(),
          message: first?.error?.message || "Khong the dong bo mutation.",
          serverEntity: first.currentEntity || null,
        };
      } catch (err) {
        return {
          ok: false,
          httpStatus: 0,
          code: "NETWORK_ERROR",
          message: err?.message || "Khong co ket noi mang.",
        };
      }
    },
  };
}

function createSyncQueueEngine({ storage, onStatusChange }) {
  let flushing = false;
  let seqCounter = 0;

  async function enqueue({
    mutationId,
    entityType,
    entityId,
    operation,
    payload,
    baseVersion = null,
    nowMs = Date.now(),
  }) {
    const existing = await storage.getById(mutationId);
    if (existing) return existing;

    const item = {
      mutationId,
      entityType,
      entityId,
      operation,
      payload,
      baseVersion,
      status: "pending", // 'pending' | 'syncing' | 'synced' | 'conflict' | 'failed' | 'resolved_discarded'
      retryCount: 0,
      nextRetryAtMs: 0,
      lastError: null,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      seq: ++seqCounter,
    };

    await storage.upsert(item);
    return item;
  }

  async function flush({
    isOnline,
    serverAdapter,
    nowMs = Date.now(),
    ignoreBackoff = false,
  }) {
    if (flushing) {
      return {
        skipped: true,
        reason: "busy",
        processed: 0,
        synced: 0,
        failed: 0,
        conflicts: 0,
      };
    }
    if (!isOnline) {
      return {
        skipped: true,
        reason: "offline",
        processed: 0,
        synced: 0,
        failed: 0,
        conflicts: 0,
      };
    }

    flushing = true;
    const summary = {
      skipped: false,
      processed: 0,
      synced: 0,
      retried: 0,
      failed: 0,
      conflicts: 0,
      details: [],
    };

    try {
      const items = await storage.list();
      for (const item of items) {
        if (item.status !== "pending") continue;
        if (!ignoreBackoff && item.nextRetryAtMs && item.nextRetryAtMs > nowMs)
          continue;

        summary.processed++;

        const syncingItem = { ...item, status: "syncing", updatedAtMs: nowMs };
        await storage.upsert(syncingItem);

        const res = await serverAdapter.pushMutation(syncingItem);

        if (res.ok) {
          const doneItem = {
            ...syncingItem,
            status: "synced",
            lastError: null,
            nextRetryAtMs: 0,
            updatedAtMs: nowMs,
          };
          await storage.upsert(doneItem);
          if (onStatusChange) await onStatusChange(doneItem);
          summary.synced++;
          summary.details.push({
            mutationId: item.mutationId,
            status: "synced",
            serverStatus: res.status,
          });
        } else if (res.httpStatus === 409) {
          const conflictItem = {
            ...syncingItem,
            status: "conflict",
            lastError: res.message || "VERSION_CONFLICT",
            updatedAtMs: nowMs,
          };
          await storage.upsert(conflictItem);
          if (onStatusChange) await onStatusChange(conflictItem);
          summary.conflicts++;
          summary.details.push({
            mutationId: item.mutationId,
            status: "conflict",
          });
        } else if (isRetryableStatus(res.httpStatus)) {
          const nextRetryCount = (item.retryCount || 0) + 1;
          const waitMs = getBackoffMs(nextRetryCount);
          const pendingAgain = {
            ...syncingItem,
            status: "pending",
            retryCount: nextRetryCount,
            nextRetryAtMs: nowMs + waitMs,
            lastError: `${res.message || "Loi mang"} (thu lai sau ${Math.round(waitMs / 1000)}s)`,
            updatedAtMs: nowMs,
          };
          await storage.upsert(pendingAgain);
          if (onStatusChange) await onStatusChange(pendingAgain);
          summary.retried++;
          summary.details.push({
            mutationId: item.mutationId,
            status: "pending",
            waitMs,
          });
        } else {
          const failedItem = {
            ...syncingItem,
            status: "failed",
            lastError: res.message || "VALIDATION_ERROR",
            updatedAtMs: nowMs,
          };
          await storage.upsert(failedItem);
          if (onStatusChange) await onStatusChange(failedItem);
          summary.failed++;
          summary.details.push({
            mutationId: item.mutationId,
            status: "failed",
          });
        }
      }
      return summary;
    } finally {
      flushing = false;
    }
  }

  async function retryNow(mutationId, nowMs = Date.now()) {
    const item = await storage.getById(mutationId);
    if (!item) return null;
    if (item.status === "synced") return item;
    const resetItem = {
      ...item,
      status: "pending",
      nextRetryAtMs: 0,
      updatedAtMs: nowMs,
    };
    await storage.upsert(resetItem);
    if (onStatusChange) await onStatusChange(resetItem);
    return resetItem;
  }

  async function resolveConflict(mutationId, strategy, nowMs = Date.now()) {
    const item = await storage.getById(mutationId);
    if (!item) return null;
    if (strategy === "keep_server") {
      const discarded = {
        ...item,
        status: "resolved_discarded",
        lastError: "Da bo thay doi cuc bo, giu ban tren server.",
        updatedAtMs: nowMs,
      };
      await storage.upsert(discarded);
      if (onStatusChange) await onStatusChange(discarded);
      return discarded;
    }
    // retry_overwrite: dua ve pending voi baseVersion moi de thu gui lai
    const requeued = {
      ...item,
      status: "pending",
      baseVersion: (item.baseVersion || 1) + 1,
      nextRetryAtMs: 0,
      lastError: null,
      updatedAtMs: nowMs,
    };
    await storage.upsert(requeued);
    if (onStatusChange) await onStatusChange(requeued);
    return requeued;
  }

  async function listQueue() {
    return storage.list();
  }

  return {
    enqueue,
    flush,
    retryNow,
    resolveConflict,
    listQueue,
  };
}

module.exports = {
  getBackoffMs,
  isRetryableStatus,
  createMemorySyncStorage,
  createMockServerAdapter,
  createHttpServerAdapter,
  createSyncQueueEngine,
};
