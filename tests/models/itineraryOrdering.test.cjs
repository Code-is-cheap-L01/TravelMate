const test = require("node:test");
const assert = require("node:assert/strict");

let mod;
test.before(async () => {
  mod = await import("../../src/features/trips/itineraryValidation.ts");
});

test("sortStopsChronologically: them diem 09:00 sau 12:00 thi 09:00 tu xep len truoc", () => {
  const stops = [
    {
      id: "stop-coffee",
      name: "Uống cà phê",
      position: 0,
      scheduledAt: "2026-11-20T12:00:00+07:00",
    },
    {
      id: "stop-unscheduled",
      name: "Dạo chợ đêm",
      position: 1,
      scheduledAt: null,
    },
    {
      id: "stop-breakfast",
      name: "Đi ăn sáng",
      position: 2,
      scheduledAt: "2026-11-20T09:00:00+07:00",
    },
  ];

  const sorted = mod.sortStopsChronologically(stops);
  assert.deepEqual(
    sorted.map((s) => ({ id: s.id, position: s.position })),
    [
      { id: "stop-breakfast", position: 0 },
      { id: "stop-coffee", position: 1 },
      { id: "stop-unscheduled", position: 2 },
    ],
  );
});

test("moveStopInList: keo-tha doi vi tri chinh xac va khong lam thay doi mang goc", () => {
  const original = ["A", "B", "C", "D"];

  const movedUp = mod.moveStopInList(original, 3, 0);
  assert.deepEqual(movedUp, ["D", "A", "B", "C"]);
  assert.deepEqual(original, ["A", "B", "C", "D"]);

  const movedDown = mod.moveStopInList(original, 0, 2);
  assert.deepEqual(movedDown, ["B", "C", "A", "D"]);

  // Chi so ngoai bien hoac trung nhau tra lai ban sao giu nguyen thu tu
  assert.deepEqual(mod.moveStopInList(original, 1, 1), original);
  assert.deepEqual(mod.moveStopInList(original, -1, 2), original);
});

test("findTimeConflictStop: canh bao trung gio cung ngay va bo qua chinh diem dang sua", () => {
  const stops = [
    {
      id: "s1",
      day: 1,
      name: "Nhận phòng khách sạn",
      scheduledAt: "2026-11-20T09:00:00+07:00",
    },
    {
      id: "s2",
      day: 1,
      name: "Tiệm cà phê Túi Mơ To",
      scheduledAt: "2026-11-20T10:30:00+07:00",
    },
    {
      id: "s3",
      day: 2,
      name: "Hồ Xuân Hương",
      scheduledAt: "2026-11-21T09:00:00+07:00",
    },
  ];

  // Them diem moi trung 09:00 ngay 1 -> phat hien trung voi s1
  const conflict = mod.findTimeConflictStop(
    stops,
    1,
    "09:00",
    "Asia/Ho_Chi_Minh",
  );
  assert.equal(conflict?.id, "s1");

  // Dang sua chinh s1 -> khong tu canh bao trung voi chinh no
  const selfEdit = mod.findTimeConflictStop(
    stops,
    1,
    "09:00",
    "Asia/Ho_Chi_Minh",
    "s1",
  );
  assert.equal(selfEdit, null);

  // Ngay 2 luc 10:30 khong trung voi s2 o ngay 1
  const diffDay = mod.findTimeConflictStop(
    stops,
    2,
    "10:30",
    "Asia/Ho_Chi_Minh",
  );
  assert.equal(diffDay, null);
});
