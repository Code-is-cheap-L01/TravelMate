import type { Expense, Member } from '../models'
import { tripPath, type Client, type Page, type Pagination } from './client.ts'

type CreateExpense = Pick<Expense, 'id' | 'stopId' | 'title' | 'amountVnd' | 'payerMemberId' | 'occurredAt'> & {
  split: { mode: 'equal'; memberIds: Member['id'][] }
}

export function expensesApi(request: Client) {
  const path = (trip: string) => tripPath(trip) + '/expenses'
  return {
    list: (trip: string, query?: Pagination) => request<Page<Expense>>(path(trip), { query }),
    get: (trip: string, id: string) => request<Expense>(path(trip) + '/' + encodeURIComponent(id)),
    create: (trip: string, body: CreateExpense, key: string) =>
      request<Expense>(path(trip), { method: 'POST', body, key }),
    update: (expense: Expense, body: Partial<Pick<Expense, 'title' | 'amountVnd'>>, key: string) =>
      request<Expense>(path(expense.tripId) + '/' + encodeURIComponent(expense.id),
        { method: 'PATCH', body, key, version: expense.version }),
    remove: (expense: Expense, key: string) =>
      request<void>(path(expense.tripId) + '/' + encodeURIComponent(expense.id),
        { method: 'DELETE', key, version: expense.version }),
  }
}
