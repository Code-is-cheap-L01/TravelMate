const test = require('node:test');
const assert = require('node:assert/strict');
const { splitEquallyVnd } = require('../../src/features/expenses/utils/splitExpense');
const {
  calculateNetBalances,
  settleDebtsGreedy,
  buildSettlementSummary,
} = require('../../src/features/expenses/utils/debtSettlement');

const MEMBERS = [
  { id: 'm-a', name: 'An', isActive: true, bankBin: '970436', accountNumber: '0123456789' },
  { id: 'm-b', name: 'Binh', isActive: true, bankBin: '970422', accountNumber: '0987654321' },
  { id: 'm-c', name: 'Chi', isActive: true, bankBin: '970407', accountNumber: '1903456789' },
  { id: 'm-d', name: 'Dung', isActive: true, bankBin: '970416', accountNumber: '246813579' },
];

test('splitEquallyVnd: chia 100.000đ cho 3 nguoi cong +1đ du cho ID dau tien', () => {
  const splits = splitEquallyVnd(100000, ['m-c', 'm-a', 'm-b']);
  assert.deepEqual(splits, [
    { memberId: 'm-a', amountVnd: 33334 },
    { memberId: 'm-b', amountVnd: 33333 },
    { memberId: 'm-c', amountVnd: 33333 },
  ]);
  const total = splits.reduce((s, x) => s + x.amountVnd, 0);
  assert.equal(total, 100000);
});

test('splitEquallyVnd: tu choi so tien <= 0 hoac danh sach rong', () => {
  assert.throws(() => splitEquallyVnd(0, ['m-a']));
  assert.throws(() => splitEquallyVnd(-50000, ['m-a']));
  assert.throws(() => splitEquallyVnd(100000, []));
  assert.throws(() => splitEquallyVnd(100000, ['m-a', 'm-a']));
});

test('debtSettlement: tong so du rong luon bang 0 va rut gon giao dich cheo', () => {
  const expenses = [
    {
      id: 'e1',
      title: 'Bua sang',
      amountVnd: 200000,
      payerMemberId: 'm-a',
      splits: splitEquallyVnd(200000, ['m-a', 'm-b', 'm-c', 'm-d']),
    },
    {
      id: 'e2',
      title: 'Ca phe',
      amountVnd: 160000,
      payerMemberId: 'm-b',
      splits: splitEquallyVnd(160000, ['m-a', 'm-b', 'm-c', 'm-d']),
    },
    {
      id: 'e3',
      title: 'Com nieu',
      amountVnd: 480000,
      payerMemberId: 'm-c',
      splits: splitEquallyVnd(480000, ['m-a', 'm-b', 'm-c', 'm-d']),
    },
  ];

  const summary = buildSettlementSummary(MEMBERS, expenses, 'DALAT');
  const netSum = summary.balances.reduce((s, b) => s + b.netBalanceVnd, 0);
  assert.equal(netSum, 0);
  assert.equal(summary.stats.isBalanced, true);
  // N = 4 nguoi => toi da 3 giao dich
  assert.ok(summary.transfers.length <= 3);

  // Mo phong thuc hien het cac chuyen khoan => tat ca ve 0đ
  const after = new Map(summary.balances.map((b) => [b.memberId, b.netBalanceVnd]));
  for (const tx of summary.transfers) {
    after.set(tx.fromMemberId, after.get(tx.fromMemberId) + tx.amountVnd);
    after.set(tx.toMemberId, after.get(tx.toMemberId) - tx.amountVnd);
  }
  for (const val of after.values()) {
    assert.equal(val, 0);
  }
});

test('debtSettlement: chuoi no vong tron A->B->C->A tu triet tieu con 0 giao dich', () => {
  const trio = MEMBERS.slice(0, 3);
  const expenses = [
    { id: 'e1', title: '1', amountVnd: 100000, payerMemberId: 'm-a', splits: [{ memberId: 'm-b', amountVnd: 100000 }] },
    { id: 'e2', title: '2', amountVnd: 100000, payerMemberId: 'm-b', splits: [{ memberId: 'm-c', amountVnd: 100000 }] },
    { id: 'e3', title: '3', amountVnd: 100000, payerMemberId: 'm-c', splits: [{ memberId: 'm-a', amountVnd: 100000 }] },
  ];

  const summary = buildSettlementSummary(trio, expenses);
  assert.equal(summary.transfers.length, 0);
});

test('debtSettlement: nguoi tra khong nam trong danh sach chia van tinh dung', () => {
  const expenses = [
    {
      id: 'e1',
      title: 'Tra ho',
      amountVnd: 100000,
      payerMemberId: 'm-a',
      splits: splitEquallyVnd(100000, ['m-b', 'm-c']),
    },
  ];
  const balances = calculateNetBalances(MEMBERS.slice(0, 3), expenses);
  const tx = settleDebtsGreedy(balances);
  assert.equal(tx.length, 2);
  assert.equal(balances.find((b) => b.memberId === 'm-a').netBalanceVnd, 100000);
});

test('debtSettlement: thanh vien inactive (da roi nhom) van giu nguyen cong no lich su', () => {
  const membersWithInactive = [
    { id: 'm-a', name: 'An', isActive: true },
    { id: 'm-b', name: 'Binh', isActive: false },
  ];
  const expenses = [
    {
      id: 'e1',
      title: 'Ve xe',
      amountVnd: 100000,
      payerMemberId: 'm-a',
      splits: splitEquallyVnd(100000, ['m-a', 'm-b']),
    },
  ];
  const summary = buildSettlementSummary(membersWithInactive, expenses);
  assert.equal(summary.transfers.length, 1);
  assert.equal(summary.transfers[0].fromMemberId, 'm-b');
  assert.equal(summary.transfers[0].toMemberId, 'm-a');
  assert.equal(summary.transfers[0].amountVnd, 50000);
});
