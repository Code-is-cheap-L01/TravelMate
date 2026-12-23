import type { LocalTrip, LocalActivity, LocalMember, LocalExpense } from '../localModels'
import { DEMO_TRIP_ID } from "../../trips/demoTrip.ts";

const SEED_TRIP: LocalTrip = {
  id: DEMO_TRIP_ID,
  name: "Đà Lạt 3 ngày 2 đêm",
  tripCode: "DALAT26",
  dateRange: "20/12 – 22/12/2026",
};

// Luu y: So tai khoan duoi day la du lieu mau de demo.
// Nguoi dung co the bam "Sua STK" ngay trong hop VietQR de nhap STK that va quet thu!
const SEED_MEMBERS: LocalMember[] = [
  {
    id: "m-an",
    name: "An",
    isActive: true,
    bankBin: "970436",
    bankShortName: "VCB",
    accountNumber: "0123456789",
    accountName: "NGUYEN VAN AN",
  },
  {
    id: "m-binh",
    name: "Bình",
    isActive: true,
    bankBin: "970422",
    bankShortName: "MB",
    accountNumber: "0987654321",
    accountName: "TRAN THI BINH",
  },
  {
    id: "m-chi",
    name: "Chi",
    isActive: true,
    bankBin: "970407",
    bankShortName: "TCB",
    accountNumber: "19034567891011",
    accountName: "LE MINH CHI",
  },
  {
    id: "m-dung",
    name: "Dũng",
    isActive: true,
    bankBin: "970416",
    bankShortName: "ACB",
    accountNumber: "246813579",
    accountName: "PHAM QUOC DUNG",
  },
];

const SEED_ACTIVITIES: LocalActivity[] = [
  {
    id: "stop-1",
    tripId: SEED_TRIP.id,
    version: 1,
    dayNumber: 1,
    position: 0,
    name: "Bánh mì xíu mại Hoàng Diệu",
    timeLabel: "08:00",
    locationNote: "26 Hoàng Diệu, P.5, Đà Lạt",
    status: "completed",
  },
  {
    id: "stop-2",
    tripId: SEED_TRIP.id,
    version: 1,
    dayNumber: 1,
    position: 1,
    name: "Cà phê Tùng",
    timeLabel: "10:00",
    locationNote: "6 Khu Hòa Bình, Đà Lạt",
    status: "completed",
  },
  {
    id: "stop-3",
    tripId: SEED_TRIP.id,
    version: 1,
    dayNumber: 1,
    position: 2,
    name: "Cơm niêu Thuận Kiều",
    timeLabel: "12:30",
    locationNote: "Trung tâm Đà Lạt",
    status: "in_progress",
  },
  {
    id: "stop-4",
    tripId: SEED_TRIP.id,
    version: 1,
    dayNumber: 1,
    position: 3,
    name: "Hồ Xuân Hương & Đạp vịt",
    timeLabel: "15:30",
    locationNote: "Đường Trần Quốc Toản",
    status: "planned",
  },
  {
    id: "stop-5",
    tripId: SEED_TRIP.id,
    version: 1,
    dayNumber: 2,
    position: 0,
    name: "Lẩu gà lá é Tao Ngộ",
    timeLabel: "18:30",
    locationNote: "5 Đường 3 Tháng 4, Đà Lạt",
    status: "planned",
  },
];

// Du lieu mau 3 khoan chi chong cheo de thay ngay thuat toan bu tru cong no khi mo app
const SEED_EXPENSES: LocalExpense[] = [
  {
    id: "exp-seed-1",
    tripId: SEED_TRIP.id,
    activityId: "stop-1",
    activityName: "Bánh mì xíu mại Hoàng Diệu",
    title: "Bánh mì xíu mại Hoàng Diệu",
    amountVnd: 200000,
    payerMemberId: "m-an",
    splits: [
      { memberId: "m-an", amountVnd: 50000 },
      { memberId: "m-binh", amountVnd: 50000 },
      { memberId: "m-chi", amountVnd: 50000 },
      { memberId: "m-dung", amountVnd: 50000 },
    ],
    entryDurationMs: 3200,
    syncStatus: "synced",
    occurredAt: "2026-12-20T01:35:00.000Z",
  },
  {
    id: "exp-seed-2",
    tripId: SEED_TRIP.id,
    activityId: "stop-2",
    activityName: "Cà phê Tùng",
    title: "Cà phê Tùng",
    amountVnd: 160000,
    payerMemberId: "m-binh",
    splits: [
      { memberId: "m-an", amountVnd: 40000 },
      { memberId: "m-binh", amountVnd: 40000 },
      { memberId: "m-chi", amountVnd: 40000 },
      { memberId: "m-dung", amountVnd: 40000 },
    ],
    entryDurationMs: 4100,
    syncStatus: "synced",
    occurredAt: "2026-12-20T03:20:00.000Z",
  },
  {
    id: "exp-seed-3",
    tripId: SEED_TRIP.id,
    activityId: "stop-3",
    activityName: "Cơm niêu Thuận Kiều",
    title: "Cơm niêu Thuận Kiều",
    amountVnd: 480000,
    payerMemberId: "m-chi",
    splits: [
      { memberId: "m-an", amountVnd: 120000 },
      { memberId: "m-binh", amountVnd: 120000 },
      { memberId: "m-chi", amountVnd: 120000 },
      { memberId: "m-dung", amountVnd: 120000 },
    ],
    entryDurationMs: 2800,
    syncStatus: "synced",
    occurredAt: "2026-12-20T06:00:00.000Z",
  },
];

export {
  SEED_TRIP,
  SEED_MEMBERS,
  SEED_ACTIVITIES,
  SEED_EXPENSES,
};
