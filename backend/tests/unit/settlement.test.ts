import { describe, expect, it } from 'vitest';
import { computeEqualVndSplit, computeTripSettlement } from '../../src/utils/settlement.js';

describe('VND equal split & deterministic settlement', () => {
  const mA = '00000000-0000-4000-8000-000000000001';
  const mB = '00000000-0000-4000-8000-000000000002';
  const mC = '00000000-0000-4000-8000-000000000003';
  const mD = '00000000-0000-4000-8000-000000000004';

  it('distributes remainder 1 VND each in ascending member UUID order', () => {
    const allocs = computeEqualVndSplit(100000, [mC, mA, mB]);
    expect(allocs).toEqual([
      { memberId: mA, amountVnd: 33334 },
      { memberId: mB, amountVnd: 33333 },
      { memberId: mC, amountVnd: 33333 },
    ]);
    const total = allocs.reduce((sum, a) => sum + a.amountVnd, 0);
    expect(total).toBe(100000);
  });

  it('handles payer outside the split member list and maintains zero-sum balances', () => {
    const exp1Allocs = computeEqualVndSplit(90000, [mB, mC]);
    const { balances, transfers } = computeTripSettlement('Da Lat', [mA, mB, mC], [
      { payerMemberId: mA, amountVnd: 90000, allocations: exp1Allocs },
    ]);

    expect(balances).toEqual([
      { memberId: mA, netBalanceVnd: 90000 },
      { memberId: mB, netBalanceVnd: -45000 },
      { memberId: mC, netBalanceVnd: -45000 },
    ]);
    expect(balances.reduce((s, b) => s + b.netBalanceVnd, 0)).toBe(0);
    expect(transfers).toHaveLength(2);
    expect(transfers.map((t) => ({ from: t.fromMemberId, to: t.toMemberId, amt: t.amountVnd }))).toEqual([
      { from: mB, to: mA, amt: 45000 },
      { from: mC, to: mA, amt: 45000 },
    ]);
  });

  it('reduces multi-expense cross-debts and settles every member to 0', () => {
    const { balances, transfers } = computeTripSettlement('Vung Tau', [mA, mB, mC, mD], [
      { payerMemberId: mA, amountVnd: 400000, allocations: computeEqualVndSplit(400000, [mA, mB, mC, mD]) },
      { payerMemberId: mB, amountVnd: 200000, allocations: computeEqualVndSplit(200000, [mA, mB, mC, mD]) },
      { payerMemberId: mC, amountVnd: 100001, allocations: computeEqualVndSplit(100001, [mB, mC, mD]) },
    ]);

    expect(balances.reduce((s, b) => s + b.netBalanceVnd, 0)).toBe(0);

    // Apply all transfers to balances and confirm every member reaches exactly 0
    const after = new Map(balances.map((b) => [b.memberId, b.netBalanceVnd]));
    for (const t of transfers) {
      after.set(t.fromMemberId, (after.get(t.fromMemberId) ?? 0) + t.amountVnd);
      after.set(t.toMemberId, (after.get(t.toMemberId) ?? 0) - t.amountVnd);
    }
    for (const [, bal] of after) {
      expect(bal).toBe(0);
    }
  });

  it('returns empty transfers when all balances are already settled', () => {
    const { balances, transfers } = computeTripSettlement('Zero', [mA, mB], [
      { payerMemberId: mA, amountVnd: 100000, allocations: computeEqualVndSplit(100000, [mA, mB]) },
      { payerMemberId: mB, amountVnd: 100000, allocations: computeEqualVndSplit(100000, [mA, mB]) },
    ]);
    expect(balances).toEqual([
      { memberId: mA, netBalanceVnd: 0 },
      { memberId: mB, netBalanceVnd: 0 },
    ]);
    expect(transfers).toEqual([]);
  });
});
