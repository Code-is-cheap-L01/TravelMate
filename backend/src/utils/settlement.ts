import crypto from 'node:crypto';

export interface AllocationEntry {
  memberId: string;
  amountVnd: number;
}

export interface ExpenseForSettlement {
  payerMemberId: string;
  amountVnd: number;
  allocations: AllocationEntry[];
}

export interface MemberBalance {
  memberId: string;
  netBalanceVnd: number;
}

export interface SuggestedTransfer {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  amountVnd: number;
  description: string;
}

/**
 * Splits integer VND amount equally among sorted active member UUIDs.
 * Remainder (1 VND each) is distributed in ascending member UUID order.
 */
export function computeEqualVndSplit(
  amountVnd: number,
  memberIds: string[]
): AllocationEntry[] {
  if (!Number.isSafeInteger(amountVnd) || amountVnd <= 0) {
    throw new Error('amountVnd must be a positive safe integer');
  }
  if (memberIds.length === 0) {
    throw new Error('memberIds must be non-empty');
  }

  const normalized = memberIds.map((id) => id.toLowerCase());
  const unique = new Set(normalized);
  if (unique.size !== normalized.length) {
    throw new Error('memberIds must not contain duplicates');
  }

  const sorted = [...normalized].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const base = Math.floor(amountVnd / sorted.length);
  const remainder = amountVnd % sorted.length;

  return sorted.map((memberId, index) => ({
    memberId,
    amountVnd: index < remainder ? base + 1 : base,
  }));
}

/**
 * Computes net balances (paid - allocated) and deterministic greedy settlement transfers.
 * Debtors and creditors are sorted by member UUID ascending per docs/api_document.md §7.
 */
export function computeTripSettlement(
  tripName: string,
  memberIds: string[],
  expenses: ExpenseForSettlement[]
): { balances: MemberBalance[]; transfers: SuggestedTransfer[] } {
  const balanceMap = new Map<string, number>();

  for (const id of memberIds) {
    balanceMap.set(id.toLowerCase(), 0);
  }

  for (const exp of expenses) {
    const payer = exp.payerMemberId.toLowerCase();
    balanceMap.set(payer, (balanceMap.get(payer) ?? 0) + exp.amountVnd);

    for (const alloc of exp.allocations) {
      const m = alloc.memberId.toLowerCase();
      balanceMap.set(m, (balanceMap.get(m) ?? 0) - alloc.amountVnd);
    }
  }

  const sortedMembers = [...balanceMap.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const balances: MemberBalance[] = sortedMembers.map((memberId) => ({
    memberId,
    netBalanceVnd: balanceMap.get(memberId) ?? 0,
  }));

  const debtors = balances
    .filter((b) => b.netBalanceVnd < 0)
    .map((b) => ({ memberId: b.memberId, remaining: -b.netBalanceVnd }));

  const creditors = balances
    .filter((b) => b.netBalanceVnd > 0)
    .map((b) => ({ memberId: b.memberId, remaining: b.netBalanceVnd }));

  const transfers: SuggestedTransfer[] = [];
  const description = `TravelMate ${tripName}`.slice(0, 80);

  let dIdx = 0;
  let cIdx = 0;
  while (dIdx < debtors.length && cIdx < creditors.length) {
    const debtor = debtors[dIdx];
    const creditor = creditors[cIdx];
    const amount = Math.min(debtor.remaining, creditor.remaining);

    if (amount > 0) {
      transfers.push({
        id: deterministicTransferId(debtor.memberId, creditor.memberId, amount),
        fromMemberId: debtor.memberId,
        toMemberId: creditor.memberId,
        amountVnd: amount,
        description,
      });
    }

    debtor.remaining -= amount;
    creditor.remaining -= amount;

    if (debtor.remaining === 0) dIdx++;
    if (creditor.remaining === 0) cIdx++;
  }

  return { balances, transfers };
}

function deterministicTransferId(fromId: string, toId: string, amountVnd: number): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${fromId}:${toId}:${amountVnd}`)
    .digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}
