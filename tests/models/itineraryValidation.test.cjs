const test = require("node:test");
const assert = require("node:assert/strict");

let mod;
test.before(async () => {
  mod = await import("../../src/features/trips/itineraryValidation.ts");
});

test("validateDisplayName: chap nhan ten hop le va trim khoang trang", () => {
  const ok = mod.validateDisplayName("  Minh Anh  ");
  assert.equal(ok.valid, true);
  assert.equal(ok.value, "Minh Anh");
});

test("validateDisplayName: tu choi ten rong hoac vuot qua 40 ky tu", () => {
  assert.equal(mod.validateDisplayName("   ").valid, false);
  assert.equal(mod.validateDisplayName("A".repeat(41)).valid, false);
});

test("validateTripInput: chap nhan chuyen di hop le va chuan hoa du lieu", () => {
  const res = mod.validateTripInput({
    name: "  Đà Lạt mùa hoa  ",
    startDate: "2026-12-20",
    endDate: "2026-12-23",
    timeZone: "Asia/Ho_Chi_Minh",
  });
  assert.equal(res.valid, true);
  assert.equal(res.normalized.name, "Đà Lạt mùa hoa");
  assert.equal(
    mod.getTripTotalDays(res.normalized.startDate, res.normalized.endDate),
    4,
  );
});

test("validateTripInput: tu choi ten rong, ngay sai dinh dang hoac ngay ve truoc ngay di", () => {
  const emptyName = mod.validateTripInput({
    name: "   ",
    startDate: "2026-12-20",
    endDate: "2026-12-22",
    timeZone: "Asia/Ho_Chi_Minh",
  });
  assert.equal(emptyName.valid, false);
  assert.ok(emptyName.errors.name);

  const reverseDate = mod.validateTripInput({
    name: "Đà Nẵng",
    startDate: "2026-12-25",
    endDate: "2026-12-22",
    timeZone: "Asia/Ho_Chi_Minh",
  });
  assert.equal(reverseDate.valid, false);
  assert.ok(reverseDate.errors.endDate);

  const invalidCalendar = mod.validateTripInput({
    name: "Đà Nẵng",
    startDate: "2026-02-30",
    endDate: "2026-03-02",
    timeZone: "Asia/Ho_Chi_Minh",
  });
  assert.equal(invalidCalendar.valid, false);
  assert.ok(invalidCalendar.errors.startDate);
});

test("ngay lich trinh: tinh dung ngay tung Day, thu tieng Viet va phan loai giai doan", () => {
  assert.equal(mod.getDateForTripDay("2026-11-20", 1), "2026-11-20");
  assert.equal(mod.getDateForTripDay("2026-11-20", 3), "2026-11-22");
  assert.equal(mod.getVietnameseWeekday("2026-11-20"), "Thứ Sáu");
  assert.equal(
    mod.formatTripDateRange("2026-11-20", "2026-11-23"),
    "20/11 – 23/11/2026",
  );
  assert.equal(mod.getTripPhase("2020-01-01", "2020-01-03"), "past");
  assert.equal(mod.getTripPhase("2099-01-01", "2099-01-03"), "upcoming");
});

test("validateStopInput: chap nhan diem dung hop le va gan dung ngay + gio", () => {
  const res = mod.validateStopInput(
    {
      name: "  Tiệm cà phê Túi Mơ To  ",
      note: "Chọn bàn ngoài trời",
      day: 2,
      timeText: "09:30",
      latitudeText: "",
      longitudeText: "",
      status: "planned",
    },
    "2026-11-20",
    4,
    "Asia/Ho_Chi_Minh",
  );
  assert.equal(res.valid, true);
  assert.equal(res.normalized.name, "Tiệm cà phê Túi Mơ To");
  assert.equal(res.normalized.day, 2);
  assert.equal(res.normalized.scheduledAt, "2026-11-21T09:30:00+07:00");
  assert.equal(res.normalized.location, null);
});

test("validateStopInput: tu choi ten rong, day vuot khoang, gio sai hoac toa do khong hop le", () => {
  const badDayAndTime = mod.validateStopInput(
    {
      name: "",
      note: "",
      day: 5,
      timeText: "25:99",
      latitudeText: "11.94",
      longitudeText: "",
      status: "planned",
    },
    "2026-11-20",
    3,
    "Asia/Ho_Chi_Minh",
  );
  assert.equal(badDayAndTime.valid, false);
  assert.ok(badDayAndTime.errors.name);
  assert.ok(badDayAndTime.errors.day);
  assert.ok(badDayAndTime.errors.timeText);
  assert.ok(badDayAndTime.errors.longitudeText);

  const outOfRangeCoord = mod.validateStopInput(
    {
      name: "Hồ Xuân Hương",
      note: "",
      day: 1,
      timeText: "08:00",
      latitudeText: "120",
      longitudeText: "108.45",
      status: "planned",
    },
    "2026-11-20",
    3,
    "Asia/Ho_Chi_Minh",
  );
  assert.equal(outOfRangeCoord.valid, false);
  assert.ok(outOfRangeCoord.errors.latitudeText);
});

test("Deep Link & ma moi: tao link dung chuan, trich xuat ma va tu choi ma loi", () => {
  const code = "AbC123_xYz987654";
  const link = mod.buildInviteDeepLink(code);
  assert.equal(link, "travelmate://join?code=AbC123_xYz987654");

  assert.equal(mod.extractInviteCode(link), code);
  assert.equal(
    mod.extractInviteCode("https://travelmate.app/join?inviteCode=AbC123_xYz987654"),
    code,
  );
  assert.equal(mod.extractInviteCode("  travelmate://join/AbC123_xYz987654  "), code);

  assert.equal(mod.validateInviteCodeInput(link).valid, true);
  assert.equal(mod.validateInviteCodeInput("").valid, false);
  assert.equal(mod.validateInviteCodeInput("123").valid, false);
  assert.equal(mod.validateInviteCodeInput("abc def ghi").valid, false);
});
