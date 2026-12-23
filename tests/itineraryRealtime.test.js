const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

let RealtimeHub;
test.before(async () => {
  const mod = await import("../backend/src/realtime.ts");
  RealtimeHub = mod.RealtimeHub;
});

function createWsClient(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue = [];
    const waiters = [];

    ws.onmessage = (event) => {
      const parsed = JSON.parse(String(event.data));
      if (waiters.length > 0) {
        const next = waiters.shift();
        next(parsed);
      } else {
        queue.push(parsed);
      }
    };

    const nextMessage = (timeoutMs = 3000) => {
      if (queue.length > 0) {
        return Promise.resolve(queue.shift());
      }
      return new Promise((res, rej) => {
        const timer = setTimeout(() => {
          rej(new Error("Timeout waiting for WebSocket message"));
        }, timeoutMs);
        waiters.push((msg) => {
          clearTimeout(timer);
          res(msg);
        });
      });
    };

    ws.onopen = () => resolve({ ws, nextMessage });
    ws.onerror = (err) => reject(err);
  });
}

async function startTestRealtimeServer(canReadTrip) {
  const hub = new RealtimeHub(canReadTrip);
  const server = http.createServer();
  hub.attach(server);

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const wsUrl = `ws://127.0.0.1:${address.port}/v1/realtime`;

  const close = async () => {
    hub.close();
    await new Promise((resolve) => server.close(resolve));
  };

  return { hub, wsUrl, close };
}

test("RealtimeHub: xac thuc ticket 1 lan va tu choi tai su dung ticket cu", async () => {
  const { hub, wsUrl, close } = await startTestRealtimeServer(async () => true);
  try {
    const { ticket } = hub.issueTicket("user-an");

    const c1 = await createWsClient(wsUrl);
    c1.ws.send(JSON.stringify({ type: "authenticate", ticket }));
    const authRes1 = await c1.nextMessage();
    assert.equal(authRes1.type, "authenticated");

    // Tai su dung cung ticket o ket noi thu 2 -> bi tu choi
    const c2 = await createWsClient(wsUrl);
    c2.ws.send(JSON.stringify({ type: "authenticate", ticket }));
    const authRes2 = await c2.nextMessage();
    assert.equal(authRes2.type, "error");
    assert.equal(authRes2.code, "INVALID_TICKET");

    c1.ws.close();
    c2.ws.close();
  } finally {
    await close();
  }
});

test("RealtimeHub: chan subscribe truoc khi xac thuc va kiem tra quyen doc chuyen di", async () => {
  const { hub, wsUrl, close } = await startTestRealtimeServer(
    async (userId, tripId) => userId === "user-an" && tripId === "trip-1",
  );
  try {
    const c1 = await createWsClient(wsUrl);
    // Chua authenticate ma subscribe -> bao loi UNAUTHENTICATED
    c1.ws.send(JSON.stringify({ type: "subscribe", tripId: "trip-1" }));
    const unauth = await c1.nextMessage();
    assert.equal(unauth.type, "error");
    assert.equal(unauth.code, "UNAUTHENTICATED");

    // Xac thuc user khong thuoc trip-1 -> bi tu choi access_revoked
    const { ticket } = hub.issueTicket("user-stranger");
    c1.ws.send(JSON.stringify({ type: "authenticate", ticket }));
    assert.equal((await c1.nextMessage()).type, "authenticated");

    c1.ws.send(JSON.stringify({ type: "subscribe", tripId: "trip-1" }));
    const revoked = await c1.nextMessage();
    assert.equal(revoked.type, "access_revoked");
    assert.equal(revoked.tripId, "trip-1");

    c1.ws.close();
  } finally {
    await close();
  }
});

test("RealtimeHub: dong bo entity_changed tuc thoi giua 2 thiet bi cung chuyen va thu hoi quyen", async () => {
  const { hub, wsUrl, close } = await startTestRealtimeServer(async () => true);
  try {
    const t1 = hub.issueTicket("user-an").ticket;
    const t2 = hub.issueTicket("user-binh").ticket;

    const device1 = await createWsClient(wsUrl);
    const device2 = await createWsClient(wsUrl);

    device1.ws.send(JSON.stringify({ type: "authenticate", ticket: t1 }));
    device2.ws.send(JSON.stringify({ type: "authenticate", ticket: t2 }));
    assert.equal((await device1.nextMessage()).type, "authenticated");
    assert.equal((await device2.nextMessage()).type, "authenticated");

    device1.ws.send(JSON.stringify({ type: "subscribe", tripId: "trip-dalat" }));
    device2.ws.send(JSON.stringify({ type: "subscribe", tripId: "trip-dalat" }));
    assert.equal((await device1.nextMessage()).type, "subscribed");
    assert.equal((await device2.nextMessage()).type, "subscribed");

    // Phat su kien thay doi lich trinh -> ca 2 may nhan tuc thoi
    hub.broadcastEntityChanged({
      eventId: "evt-1",
      tripId: "trip-dalat",
      cursor: "10",
      entityType: "itineraryStop",
      entityId: "stop-1",
      operation: "upsert",
      version: 2,
      updatedAt: "2026-12-23T10:00:00.000Z",
    });

    const [msg1, msg2] = await Promise.all([
      device1.nextMessage(),
      device2.nextMessage(),
    ]);
    assert.equal(msg1.type, "entity_changed");
    assert.equal(msg1.entityId, "stop-1");
    assert.equal(msg2.type, "entity_changed");
    assert.equal(msg2.entityId, "stop-1");

    // Test heartbeat ping -> pong
    device1.ws.send(JSON.stringify({ type: "ping" }));
    assert.equal((await device1.nextMessage()).type, "pong");

    // Thu hoi quyen cua user-binh -> device2 nhan access_revoked ngay lap tuc
    hub.revokeTripAccess("trip-dalat", "user-binh");
    const revokedMsg = await device2.nextMessage();
    assert.equal(revokedMsg.type, "access_revoked");
    assert.equal(revokedMsg.tripId, "trip-dalat");

    device1.ws.close();
    device2.ws.close();
  } finally {
    await close();
  }
});
