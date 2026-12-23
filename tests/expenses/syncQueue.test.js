const test = require("node:test");
const assert = require("node:assert/strict");
const {
  getBackoffMs,
  createMemorySyncStorage,
  createMockServerAdapter,
  createHttpServerAdapter,
  createSyncQueueEngine,
} = require("../../src/features/expenses/sync/syncQueueCore");

test("getBackoffMs: tang luy thua 1s, 2s, 4s, 8s va gioi han o 60s", () => {
  assert.equal(getBackoffMs(1), 1000);
  assert.equal(getBackoffMs(2), 2000);
  assert.equal(getBackoffMs(3), 4000);
  assert.equal(getBackoffMs(4), 8000);
  assert.equal(getBackoffMs(10), 60000);
});

test("syncQueue: khi offline luu pending, khi online tu dong day len server", async () => {
  const storage = createMemorySyncStorage();
  const server = createMockServerAdapter({ mode: "ok" });
  const engine = createSyncQueueEngine({ storage });

  await engine.enqueue({
    mutationId: "mut-1",
    entityType: "expense",
    entityId: "exp-1",
    operation: "create",
    payload: { title: "Com trua", amountVnd: 120000 },
    nowMs: 1000,
  });

  const offlineRes = await engine.flush({
    isOnline: false,
    serverAdapter: server,
    nowMs: 1500,
  });
  assert.equal(offlineRes.skipped, true);
  assert.equal(offlineRes.reason, "offline");
  assert.equal(server.getAppliedCount(), 0);

  const onlineRes = await engine.flush({
    isOnline: true,
    serverAdapter: server,
    nowMs: 2000,
  });
  assert.equal(onlineRes.synced, 1);
  assert.equal(server.getAppliedCount(), 1);
  const queueAfter = await engine.listQueue();
  assert.equal(queueAfter[0].status, "synced");
});

test("syncQueue: Idempotency - gui lap cung mutationId khong tao ban trung tren server", async () => {
  const storage = createMemorySyncStorage();
  const server = createMockServerAdapter({ mode: "ok" });
  const engine = createSyncQueueEngine({ storage });

  await engine.enqueue({
    mutationId: "mut-dup",
    entityType: "expense",
    entityId: "exp-dup",
    operation: "create",
    payload: { amountVnd: 50000 },
    nowMs: 1000,
  });

  await engine.flush({ isOnline: true, serverAdapter: server, nowMs: 1000 });
  // Gia lap mat ACK sau khi server da xu ly -> client van giu pending va gui lap cung mutationId
  const sentItem = await storage.getById("mut-dup");
  await storage.upsert({
    ...sentItem,
    status: "pending",
    nextRetryAtMs: 0,
    updatedAtMs: 2000,
  });
  const res2 = await engine.flush({
    isOnline: true,
    serverAdapter: server,
    nowMs: 2000,
  });

  assert.equal(res2.synced, 1);
  assert.equal(res2.details[0].serverStatus, "duplicate");
  assert.equal(server.getAppliedCount(), 1);
});

test("syncQueue: loi server 503 se tang retryCount va cho backoff truoc khi thu lai", async () => {
  const storage = createMemorySyncStorage();
  const server = createMockServerAdapter({ mode: "network_500" });
  const engine = createSyncQueueEngine({ storage });

  await engine.enqueue({
    mutationId: "mut-err",
    entityType: "expense",
    entityId: "exp-err",
    operation: "create",
    payload: { amountVnd: 90000 },
    nowMs: 1000,
  });

  const fail1 = await engine.flush({
    isOnline: true,
    serverAdapter: server,
    nowMs: 1000,
  });
  assert.equal(fail1.retried, 1);

  const itemAfterFail = (await engine.listQueue())[0];
  assert.equal(itemAfterFail.status, "pending");
  assert.equal(itemAfterFail.retryCount, 1);
  assert.equal(itemAfterFail.nextRetryAtMs, 2000);

  // Goi som khi chua het thoi gian backoff -> bo qua
  const early = await engine.flush({
    isOnline: true,
    serverAdapter: server,
    nowMs: 1500,
  });
  assert.equal(early.processed, 0);

  // Sau khi qua backoff & server het loi -> dong bo thanh cong
  server.setMode("ok");
  const ok = await engine.flush({
    isOnline: true,
    serverAdapter: server,
    nowMs: 2500,
  });
  assert.equal(ok.synced, 1);
});

test("syncQueue: xung dot 409 giu nguyen conflict de nguoi dung xu ly", async () => {
  const storage = createMemorySyncStorage();
  const server = createMockServerAdapter({ mode: "conflict_409" });
  const engine = createSyncQueueEngine({ storage });

  await engine.enqueue({
    mutationId: "mut-c1",
    entityType: "itineraryStop",
    entityId: "stop-1",
    operation: "update",
    baseVersion: 1,
    payload: { status: "completed" },
    nowMs: 1000,
  });

  const res = await engine.flush({
    isOnline: true,
    serverAdapter: server,
    nowMs: 1000,
  });
  assert.equal(res.conflicts, 1);
  assert.equal((await engine.listQueue())[0].status, "conflict");

  // Nguoi dung chon bo thay doi cuc bo, giu ban server
  await engine.resolveConflict("mut-c1", "keep_server", 2000);
  assert.equal((await engine.listQueue())[0].status, "resolved_discarded");
});

test("syncQueue: giu nguyen hang doi qua lan khoi dong lai app", async () => {
  const persisted = createMemorySyncStorage();
  const engine1 = createSyncQueueEngine({ storage: persisted });
  await engine1.enqueue({
    mutationId: "mut-restart",
    entityType: "expense",
    entityId: "exp-r",
    operation: "create",
    payload: { amountVnd: 75000 },
    nowMs: 1000,
  });

  // Gia lap tat app mo lai: tao engine moi doc tu cung storage
  const engine2 = createSyncQueueEngine({ storage: persisted });
  const list = await engine2.listQueue();
  assert.equal(list.length, 1);
  assert.equal(list[0].mutationId, "mut-restart");
  assert.equal(list[0].status, "pending");
});

test("HTTP sync requires an acknowledgement for the queued mutation", async () => {
  const item = { mutationId: "m1" };
  for (const results of [[], [{ clientMutationId: "m2", status: "applied" }]]) {
    const adapter = createHttpServerAdapter(async () => ({ results }));
    assert.equal((await adapter.pushMutation(item)).ok, false);
  }
  const adapter = createHttpServerAdapter(async () => ({
    results: [{ clientMutationId: "m1", status: "duplicate" }],
  }));
  assert.equal((await adapter.pushMutation(item)).ok, true);
});
