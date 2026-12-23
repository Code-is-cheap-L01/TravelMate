const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const crypto = require("node:crypto");
const { generateQRMatrix } = require("../src/utils/qrMatrix");

let validation;
let RealtimeHub;

test.before(async () => {
  validation = await import("../src/utils/itineraryValidation.ts");
  const rt = await import("../backend/src/realtime.ts");
  RealtimeHub = rt.RealtimeHub;
});

function createWsClient(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue = [];
    const waiters = [];

    ws.onmessage = (event) => {
      const parsed = JSON.parse(String(event.data));
      if (waiters.length > 0) {
        waiters.shift()(parsed);
      } else {
        queue.push(parsed);
      }
    };

    const nextMessage = (timeoutMs = 3000) => {
      if (queue.length > 0) return Promise.resolve(queue.shift());
      return new Promise((res, rej) => {
        const timer = setTimeout(
          () => rej(new Error("Timeout waiting for WebSocket event")),
          timeoutMs,
        );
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

// Harness HTTP + WebSocket mo phong chinh xac hop dong API Module 1 trong RAM
// de kiem thu tron ven luong UI/API/Realtime 2 thiet bi ma khong can ket noi DB ngoai.
async function startModule1FlowHarness() {
  const users = new Map(); // token -> { userId, displayName }
  const trips = new Map(); // tripId -> trip
  const membersByTrip = new Map(); // tripId -> Map<userId, member>
  const invites = new Map(); // code -> { id, tripId, usedByUserId, revoked }
  const stopsByTrip = new Map(); // tripId -> stop[]

  const canReadTrip = async (userId, tripId) => {
    const map = membersByTrip.get(tripId);
    const m = map?.get(userId);
    return Boolean(m && m.status === "active");
  };

  const hub = new RealtimeHub(canReadTrip);

  function readJson(req) {
    return new Promise((resolve) => {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", () => {
        try {
          resolve(body ? JSON.parse(body) : {});
        } catch {
          resolve({});
        }
      });
    });
  }

  function sendJson(res, status, data) {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(status === 204 ? undefined : JSON.stringify(data));
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const pathname = url.pathname;
    const method = req.method;
    const body = method === "GET" || method === "DELETE" ? {} : await readJson(req);

    // 1. POST /v1/auth/guest
    if (method === "POST" && pathname === "/v1/auth/guest") {
      const check = validation.validateDisplayName(body.displayName || "");
      if (!check.valid) {
        return sendJson(res, 422, { error: { code: "VALIDATION_ERROR", message: check.error } });
      }
      const userId = crypto.randomUUID();
      const accessToken = crypto.randomBytes(16).toString("hex");
      users.set(accessToken, { userId, displayName: check.value });
      return sendJson(res, 201, {
        accessToken,
        refreshToken: crypto.randomBytes(16).toString("hex"),
        user: { id: userId, displayName: check.value, isGuest: true },
      });
    }

    // Auth check for remaining endpoints
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    const caller = users.get(token);
    if (!caller) {
      return sendJson(res, 401, { error: { code: "UNAUTHENTICATED", message: "Chua dang nhap." } });
    }

    // 2. POST /v1/realtime-ticket
    if (method === "POST" && pathname === "/v1/realtime-ticket") {
      return sendJson(res, 201, hub.issueTicket(caller.userId));
    }

    // 3. POST /v1/trips
    if (method === "POST" && pathname === "/v1/trips") {
      const check = validation.validateTripInput({
        name: body.name || "",
        startDate: body.startDate || "",
        endDate: body.endDate || "",
        timeZone: body.timeZone || "Asia/Ho_Chi_Minh",
      });
      if (!check.valid) {
        return sendJson(res, 422, { error: { code: "VALIDATION_ERROR", fields: check.errors } });
      }
      const tripId = body.id || crypto.randomUUID();
      const ownerMemberId = crypto.randomUUID();
      const trip = {
        id: tripId,
        ...check.normalized,
        ownerMemberId,
        version: 1,
        myRole: "owner",
      };
      trips.set(tripId, trip);
      const mMap = new Map();
      mMap.set(caller.userId, {
        id: ownerMemberId,
        tripId,
        userId: caller.userId,
        displayName: caller.displayName,
        role: "owner",
        status: "active",
        version: 1,
      });
      membersByTrip.set(tripId, mMap);
      stopsByTrip.set(tripId, []);
      return sendJson(res, 201, trip);
    }

    // 4. POST /v1/trips/:tripId/invites
    const inviteMatch = /^\/v1\/trips\/([^/]+)\/invites$/.exec(pathname);
    if (method === "POST" && inviteMatch) {
      const tripId = inviteMatch[1];
      const member = membersByTrip.get(tripId)?.get(caller.userId);
      if (!member || member.status !== "active") {
        return sendJson(res, 404, { error: { code: "NOT_FOUND" } });
      }
      if (member.role !== "owner") {
        return sendJson(res, 403, { error: { code: "FORBIDDEN", message: "Chi truong doan duoc tao ma moi." } });
      }
      const inviteCode = crypto.randomBytes(12).toString("base64url");
      const invite = { id: crypto.randomUUID(), tripId, inviteCode, usedByUserId: null, revoked: false };
      invites.set(inviteCode, invite);
      return sendJson(res, 201, {
        id: invite.id,
        tripId,
        inviteCode,
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        maxUses: 1,
      });
    }

    // 5. POST /v1/invites/accept
    if (method === "POST" && pathname === "/v1/invites/accept") {
      const invite = invites.get(body.inviteCode);
      if (!invite) {
        return sendJson(res, 404, { error: { code: "INVITE_NOT_FOUND" } });
      }
      if (invite.revoked) {
        return sendJson(res, 410, { error: { code: "INVITE_UNAVAILABLE" } });
      }
      if (invite.usedByUserId && invite.usedByUserId !== caller.userId) {
        return sendJson(res, 409, { error: { code: "INVITE_ALREADY_USED" } });
      }
      invite.usedByUserId = caller.userId;
      const mMap = membersByTrip.get(invite.tripId);
      const newMember = {
        id: crypto.randomUUID(),
        tripId: invite.tripId,
        userId: caller.userId,
        displayName: caller.displayName,
        role: "member",
        status: "active",
        version: 1,
      };
      mMap.set(caller.userId, newMember);
      hub.broadcastEntityChanged({
        eventId: crypto.randomUUID(),
        tripId: invite.tripId,
        cursor: "1",
        entityType: "tripMember",
        entityId: newMember.id,
        operation: "upsert",
        version: 1,
        updatedAt: new Date().toISOString(),
      });
      return sendJson(res, 201, newMember);
    }

    // 6. DELETE /v1/trips/:tripId/members/me
    const leaveMatch = /^\/v1\/trips\/([^/]+)\/members\/me$/.exec(pathname);
    if (method === "DELETE" && leaveMatch) {
      const tripId = leaveMatch[1];
      const member = membersByTrip.get(tripId)?.get(caller.userId);
      if (!member || member.status !== "active") {
        return sendJson(res, 404, { error: { code: "NOT_FOUND" } });
      }
      if (member.role === "owner") {
        return sendJson(res, 409, { error: { code: "OWNER_TRANSFER_REQUIRED" } });
      }
      member.status = "inactive";
      hub.revokeTripAccess(tripId, caller.userId);
      return sendJson(res, 204, null);
    }

    // 7. POST /v1/trips/:tripId/stops (auto sort theo gio)
    const stopsMatch = /^\/v1\/trips\/([^/]+)\/stops$/.exec(pathname);
    if (method === "POST" && stopsMatch) {
      const tripId = stopsMatch[1];
      if (!(await canReadTrip(caller.userId, tripId))) {
        return sendJson(res, 404, { error: { code: "NOT_FOUND" } });
      }
      const list = stopsByTrip.get(tripId);
      const dayStops = list.filter((s) => s.day === body.day);
      const newStop = {
        id: body.id || crypto.randomUUID(),
        tripId,
        day: body.day,
        position: dayStops.length,
        name: body.name,
        note: body.note || "",
        scheduledAt: body.scheduledAt || null,
        status: body.status || "planned",
        version: 1,
      };
      const otherDays = list.filter((s) => s.day !== body.day);
      const sortedDay = newStop.scheduledAt
        ? validation.sortStopsChronologically([...dayStops, newStop])
        : [...dayStops, newStop];
      stopsByTrip.set(tripId, [...otherDays, ...sortedDay]);

      hub.broadcastEntityChanged({
        eventId: crypto.randomUUID(),
        tripId,
        cursor: String(Date.now()),
        entityType: "itineraryStop",
        entityId: newStop.id,
        operation: "upsert",
        version: 1,
        updatedAt: new Date().toISOString(),
      });
      return sendJson(res, 201, sortedDay.find((s) => s.id === newStop.id));
    }

    // 8. GET /v1/trips/:tripId/stops
    if (method === "GET" && stopsMatch) {
      const tripId = stopsMatch[1];
      if (!(await canReadTrip(caller.userId, tripId))) {
        return sendJson(res, 404, { error: { code: "NOT_FOUND" } });
      }
      const items = [...(stopsByTrip.get(tripId) || [])].sort(
        (a, b) => a.day - b.day || a.position - b.position,
      );
      return sendJson(res, 200, { items, nextCursor: null });
    }

    // 9. POST /v1/trips/:tripId/stops:reorder (kiem tra baseVersion -> 409 conflict)
    const reorderMatch = /^\/v1\/trips\/([^/]+)\/stops:reorder$/.exec(pathname);
    if (method === "POST" && reorderMatch) {
      const tripId = reorderMatch[1];
      if (!(await canReadTrip(caller.userId, tripId))) {
        return sendJson(res, 404, { error: { code: "NOT_FOUND" } });
      }
      const list = stopsByTrip.get(tripId);
      const dayStops = list.filter((s) => s.day === body.day);
      const byId = new Map(dayStops.map((s) => [s.id, s]));

      for (const item of body.items || []) {
        const current = byId.get(item.stopId);
        if (!current || current.version !== item.baseVersion) {
          return sendJson(res, 409, {
            error: {
              code: "VERSION_CONFLICT",
              message: "Thu tu diem dung da bi thay doi boi thanh vien khac.",
            },
          });
        }
      }

      const updatedDay = body.items.map((item) => {
        const current = byId.get(item.stopId);
        return { ...current, position: item.position, version: current.version + 1 };
      });
      const otherDays = list.filter((s) => s.day !== body.day);
      stopsByTrip.set(tripId, [...otherDays, ...updatedDay]);

      hub.broadcastEntityChanged({
        eventId: crypto.randomUUID(),
        tripId,
        cursor: String(Date.now()),
        entityType: "itineraryStop",
        entityId: updatedDay[0].id,
        operation: "upsert",
        version: updatedDay[0].version,
        updatedAt: new Date().toISOString(),
      });
      return sendJson(res, 200, {
        day: body.day,
        items: updatedDay.map((s) => ({
          id: s.id,
          position: s.position,
          version: s.version,
        })),
      });
    }

    return sendJson(res, 404, { error: { code: "NOT_FOUND" } });
  });

  hub.attach(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  return {
    baseUrl: `http://127.0.0.1:${port}/v1`,
    wsUrl: `ws://127.0.0.1:${port}/v1/realtime`,
    close: async () => {
      hub.close();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

test("UI Flow 1: Guest tao chuyen -> tao QR & Deep Link -> Thanh vien 2 tham gia -> chan ma da dung", async () => {
  const env = await startModule1FlowHarness();
  try {
    // May 1: Tao phien khach An
    const an = await fetch(`${env.baseUrl}/auth/guest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId: "iphone-an", displayName: "An" }),
    }).then((r) => r.json());
    assert.equal(an.user.displayName, "An");

    // May 1: Tao chuyen di Da Lat 4 ngay
    const trip = await fetch(`${env.baseUrl}/trips`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${an.accessToken}`,
      },
      body: JSON.stringify({
        name: "Đà Lạt mùa hoa",
        startDate: "2026-11-20",
        endDate: "2026-11-23",
        timeZone: "Asia/Ho_Chi_Minh",
      }),
    }).then((r) => r.json());
    assert.equal(trip.name, "Đà Lạt mùa hoa");
    assert.equal(trip.myRole, "owner");

    // May 1: Tao ma moi -> sinh Deep Link & ma QR
    const invite = await fetch(`${env.baseUrl}/trips/${trip.id}/invites`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${an.accessToken}`,
      },
      body: "{}",
    }).then((r) => r.json());
    const deepLink = validation.buildInviteDeepLink(invite.inviteCode);
    const qr = generateQRMatrix(deepLink);
    assert.ok(qr.size >= 21);

    // May 2: Tao phien khach Binh & tham gia bang Deep Link
    const binh = await fetch(`${env.baseUrl}/auth/guest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId: "iphone-binh", displayName: "Bình" }),
    }).then((r) => r.json());

    const parsedCode = validation.extractInviteCode(deepLink);
    const joinRes = await fetch(`${env.baseUrl}/invites/accept`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${binh.accessToken}`,
      },
      body: JSON.stringify({ inviteCode: parsedCode }),
    });
    assert.equal(joinRes.status, 201);
    const memberBinh = await joinRes.json();
    assert.equal(memberBinh.tripId, trip.id);
    assert.equal(memberBinh.role, "member");

    // May 3 thu dung lai ma moi da su dung -> 409 INVITE_ALREADY_USED
    const chi = await fetch(`${env.baseUrl}/auth/guest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId: "iphone-chi", displayName: "Chi" }),
    }).then((r) => r.json());

    const reuseRes = await fetch(`${env.baseUrl}/invites/accept`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${chi.accessToken}`,
      },
      body: JSON.stringify({ inviteCode: parsedCode }),
    });
    assert.equal(reuseRes.status, 409);
  } finally {
    await env.close();
  }
});

test("UI Flow 2: Them 12:00 roi 09:00 tu xep dung gio, keo-tha reorder va dong bo Realtime sang May 2", async () => {
  const env = await startModule1FlowHarness();
  try {
    const an = await fetch(`${env.baseUrl}/auth/guest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId: "d1", displayName: "An" }),
    }).then((r) => r.json());
    const binh = await fetch(`${env.baseUrl}/auth/guest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId: "d2", displayName: "Bình" }),
    }).then((r) => r.json());

    const trip = await fetch(`${env.baseUrl}/trips`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${an.accessToken}`,
      },
      body: JSON.stringify({
        name: "Đà Lạt 3 ngày",
        startDate: "2026-11-20",
        endDate: "2026-11-22",
      }),
    }).then((r) => r.json());

    const inv = await fetch(`${env.baseUrl}/trips/${trip.id}/invites`, {
      method: "POST",
      headers: { Authorization: `Bearer ${an.accessToken}` },
    }).then((r) => r.json());

    await fetch(`${env.baseUrl}/invites/accept`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${binh.accessToken}`,
      },
      body: JSON.stringify({ inviteCode: inv.inviteCode }),
    });

    // May 2 ket noi WebSocket Realtime va theo doi chuyen di
    const ticketRes = await fetch(`${env.baseUrl}/realtime-ticket`, {
      method: "POST",
      headers: { Authorization: `Bearer ${binh.accessToken}` },
    }).then((r) => r.json());

    const wsBinh = await createWsClient(env.wsUrl);
    wsBinh.ws.send(JSON.stringify({ type: "authenticate", ticket: ticketRes.ticket }));
    assert.equal((await wsBinh.nextMessage()).type, "authenticated");
    wsBinh.ws.send(JSON.stringify({ type: "subscribe", tripId: trip.id }));
    assert.equal((await wsBinh.nextMessage()).type, "subscribed");

    // May 1 them Uong ca phe luc 12:00 -> May 2 nhan event ngay
    await fetch(`${env.baseUrl}/trips/${trip.id}/stops`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${an.accessToken}`,
      },
      body: JSON.stringify({
        day: 1,
        name: "Uống cà phê",
        scheduledAt: "2026-11-20T12:00:00+07:00",
      }),
    });
    const ev1 = await wsBinh.nextMessage();
    assert.equal(ev1.type, "entity_changed");
    assert.equal(ev1.entityType, "itineraryStop");

    // May 1 them tiep Di an sang luc 09:00 -> tu xep len truoc 12:00
    await fetch(`${env.baseUrl}/trips/${trip.id}/stops`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${an.accessToken}`,
      },
      body: JSON.stringify({
        day: 1,
        name: "Đi ăn sáng",
        scheduledAt: "2026-11-20T09:00:00+07:00",
      }),
    });
    assert.equal((await wsBinh.nextMessage()).type, "entity_changed");

    // May 2 keo danh sach moi -> xac nhan 09:00 o truoc 12:00
    const list1 = await fetch(`${env.baseUrl}/trips/${trip.id}/stops`, {
      headers: { Authorization: `Bearer ${binh.accessToken}` },
    }).then((r) => r.json());
    assert.deepEqual(
      list1.items.map((s) => s.name),
      ["Đi ăn sáng", "Uống cà phê"],
    );

    // Kiem tra phat hien trung gio 09:00
    assert.equal(
      validation.findTimeConflictStop(list1.items, 1, "09:00")?.name,
      "Đi ăn sáng",
    );

    // May 1 keo-tha doi vi tri thu cong (dua Uong ca phe len truoc)
    const dragged = validation.moveStopInList(list1.items, 1, 0);
    const reorderRes = await fetch(`${env.baseUrl}/trips/${trip.id}/stops:reorder`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${an.accessToken}`,
      },
      body: JSON.stringify({
        day: 1,
        items: dragged.map((s, idx) => ({
          stopId: s.id,
          position: idx,
          baseVersion: s.version,
        })),
      }),
    });
    assert.equal(reorderRes.status, 200);
    assert.equal((await wsBinh.nextMessage()).type, "entity_changed");

    // May 2 gui reorder bang version cu -> nhan 409 VERSION_CONFLICT
    const staleReorder = await fetch(`${env.baseUrl}/trips/${trip.id}/stops:reorder`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${binh.accessToken}`,
      },
      body: JSON.stringify({
        day: 1,
        items: list1.items.map((s, idx) => ({
          stopId: s.id,
          position: idx,
          baseVersion: s.version, // version cu (1) trong khi server da len 2
        })),
      }),
    });
    assert.equal(staleReorder.status, 409);

    // Phan quyen: Thanh vien Binh khong duoc tao ma moi (403 FORBIDDEN)
    const forbiddenInvite = await fetch(`${env.baseUrl}/trips/${trip.id}/invites`, {
      method: "POST",
      headers: { Authorization: `Bearer ${binh.accessToken}` },
    });
    assert.equal(forbiddenInvite.status, 403);

    // Binh roi chuyen -> WebSocket nhan access_revoked ngay lap tuc
    const leaveRes = await fetch(`${env.baseUrl}/trips/${trip.id}/members/me`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${binh.accessToken}` },
    });
    assert.equal(leaveRes.status, 204);
    const revokedEv = await wsBinh.nextMessage();
    assert.equal(revokedEv.type, "access_revoked");

    wsBinh.ws.close();
  } finally {
    await env.close();
  }
});
