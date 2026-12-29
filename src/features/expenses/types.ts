import type { Allocation, Expense } from '../../models'

export type ExpenseInput = Pick<Expense, 'title' | 'amountVnd' | 'payerMemberId'> & {
  activityId: string | null
  activityName: string
  splits: Allocation[]
  entryDurationMs: number
}
