const { sanitizeTransferNote } = require("./format");

// Tinh so du rong (Net Balance) cua tung thanh vien:
//   netBalanceVnd = tong tien da tra - tong tien phan duoc chia
//   > 0: Chu no (duoc nhan lai tien)
//   < 0: Con no (can chuyen tien di)
// Giu nguyen lich su cua thanh vien da roi nhom (isActive = false) de khong mat no.
function calculateNetBalances(members, expenses) {
  const map = new Map();

  for (const m of members || []) {
    map.set(m.id, {
      memberId: m.id,
      name: m.name,
      isActive: m.isActive !== false && m.is_active !== 0,
      bankBin: m.bankBin || m.bank_bin || "",
      bankShortName: m.bankShortName || m.bank_short_name || "",
      accountNumber: m.accountNumber || m.account_number || "",
      accountName: m.accountName || m.account_name || m.name,
      totalPaidVnd: 0,
      totalOwedVnd: 0,
      netBalanceVnd: 0,
    });
  }

  for (const exp of expenses || []) {
    if (exp.isDeleted || exp.is_deleted) continue;

    const amount = Number(exp.amountVnd ?? exp.amount_vnd);
    const payerId = exp.payerMemberId ?? exp.payer_member_id;
    const splits = exp.splits || [];

    if (!Number.isInteger(amount) || amount <= 0) {
      throw new Error(
        `Khoan chi "${exp.title || exp.id}" co so tien khong hop le.`,
      );
    }
    if (!map.has(payerId)) {
      throw new Error(
        `Khong tim thay nguoi tra "${payerId}" trong danh sach thanh vien.`,
      );
    }

    const splitSum = splits.reduce(
      (acc, s) => acc + Number(s.amountVnd ?? s.amount_vnd),
      0,
    );
    if (splitSum !== amount) {
      throw new Error(
        `Khoan chi "${exp.title || exp.id}" lech tien chia: tong chia=${splitSum}, so tien=${amount}.`,
      );
    }

    map.get(payerId).totalPaidVnd += amount;

    for (const s of splits) {
      const mid = s.memberId ?? s.member_id;
      const share = Number(s.amountVnd ?? s.amount_vnd);
      if (!map.has(mid)) {
        throw new Error(
          `Khong tim thay thanh vien "${mid}" trong danh sach thanh vien.`,
        );
      }
      if (!Number.isInteger(share) || share < 0) {
        throw new Error(`Phan chia cho "${mid}" phai la so nguyen khong am.`);
      }
      map.get(mid).totalOwedVnd += share;
    }
  }

  const balances = Array.from(map.values()).map((row) => ({
    ...row,
    netBalanceVnd: row.totalPaidVnd - row.totalOwedVnd,
  }));

  balances.sort((a, b) =>
    a.memberId < b.memberId ? -1 : a.memberId > b.memberId ? 1 : 0,
  );

  const totalNet = balances.reduce((acc, b) => acc + b.netBalanceVnd, 0);
  if (totalNet !== 0) {
    throw new Error(
      `Bat bien cong no bi sai: tong so du rong=${totalNet} (phai bang 0).`,
    );
  }

  return balances;
}

// Dem so cap no tho (truoc khi bu tru) de so sanh hieu qua thuat toan
function countNaiveTransfers(expenses) {
  const pairSet = new Set();
  for (const exp of expenses || []) {
    if (exp.isDeleted || exp.is_deleted) continue;
    const payerId = exp.payerMemberId ?? exp.payer_member_id;
    for (const s of exp.splits || []) {
      const mid = s.memberId ?? s.member_id;
      const share = Number(s.amountVnd ?? s.amount_vnd);
      if (mid !== payerId && share > 0) {
        pairSet.add(`${mid}->${payerId}`);
      }
    }
  }
  return pairSet.size;
}

// Thuat toan Greedy Debt Settlement xac dinh (Deterministic):
// - Moi buoc ghep nguoi no nhieu nhat (debtor) voi nguoi duoc nhan nhieu nhat (creditor)
// - Tie-break theo memberId tang dan de ket qua luon on dinh tren moi thiet bi
// - Chuyen min(|no|, nhan) -> it nhat 1 ben ve 0 -> toi da (N - 1) giao dich
// Luu y: Greedy giam rat manh so giao dich va chay O(N^2 log N), nhung khong cam ket
// luon dat so giao dich toi thieu toan cuc trong moi truong hop dac biet.
function settleDebtsGreedy(netBalances, tripCode = "TRAVELMATE") {
  const creditors = [];
  const debtors = [];

  for (const b of netBalances || []) {
    const net = Number(b.netBalanceVnd);
    if (net > 0) {
      creditors.push({ ...b, remaining: net });
    } else if (net < 0) {
      debtors.push({ ...b, remaining: Math.abs(net) });
    }
  }

  const transfers = [];
  const cmpId = (a, b) =>
    a.memberId < b.memberId ? -1 : a.memberId > b.memberId ? 1 : 0;

  let step = 1;
  while (creditors.length > 0 && debtors.length > 0) {
    // Luon chon nguoi duoc nhan nhieu nhat & nguoi no nhieu nhat
    creditors.sort((a, b) => b.remaining - a.remaining || cmpId(a, b));
    debtors.sort((a, b) => b.remaining - a.remaining || cmpId(a, b));

    const creditor = creditors[0];
    const debtor = debtors[0];
    const amountVnd = Math.min(debtor.remaining, creditor.remaining);

    if (amountVnd > 0) {
      const description = sanitizeTransferNote(
        `${tripCode} ${debtor.name} tra ${creditor.name}`,
        25,
      );

      transfers.push({
        id: `tx-${step}-${debtor.memberId}-${creditor.memberId}`,
        fromMemberId: debtor.memberId,
        fromName: debtor.name,
        toMemberId: creditor.memberId,
        toName: creditor.name,
        toBankBin: creditor.bankBin || "",
        toBankShortName: creditor.bankShortName || "",
        toAccountNumber: creditor.accountNumber || "",
        toAccountName: creditor.accountName || creditor.name,
        amountVnd,
        description,
      });
      step++;
    }

    debtor.remaining -= amountVnd;
    creditor.remaining -= amountVnd;

    if (debtor.remaining === 0) debtors.shift();
    if (creditor.remaining === 0) creditors.shift();
  }

  return transfers;
}

function buildSettlementSummary(members, expenses, tripCode = "TRAVELMATE") {
  const balances = calculateNetBalances(members, expenses);
  const transfers = settleDebtsGreedy(balances, tripCode);
  const naiveTransferCount = countNaiveTransfers(expenses);
  const optimizedTransferCount = transfers.length;
  const totalTransferVnd = transfers.reduce((acc, t) => acc + t.amountVnd, 0);
  const totalPositiveVnd = balances
    .filter((b) => b.netBalanceVnd > 0)
    .reduce((acc, b) => acc + b.netBalanceVnd, 0);

  return {
    balances,
    transfers,
    stats: {
      naiveTransferCount,
      optimizedTransferCount,
      savedCount: Math.max(0, naiveTransferCount - optimizedTransferCount),
      totalTransferVnd,
      isBalanced: totalTransferVnd === totalPositiveVnd,
      totalExpenseVnd: (expenses || [])
        .filter((e) => !e.isDeleted && !e.is_deleted)
        .reduce((acc, e) => acc + Number(e.amountVnd ?? e.amount_vnd), 0),
    },
  };
}

module.exports = {
  calculateNetBalances,
  settleDebtsGreedy,
  countNaiveTransfers,
  buildSettlementSummary,
};
