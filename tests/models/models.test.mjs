import test from 'node:test'
import { SEED_TRIP, SEED_ACTIVITIES, SEED_EXPENSES, SEED_MEMBERS } from '../../src/features/expenses/storage/seedData.ts'
import assert from 'node:assert/strict'
import { mapDemoTrip } from '../../src/features/home/demoTrip.ts'
import { sample } from '../../src/features/live-trip/model.ts'
import { restoreItinerary } from '../../src/features/trips/restoreItinerary.ts'
import { DEMO_TRIP_ID } from '../../src/features/trips/demoTrip.ts'

test('legacy stops keep the run key, status and order when tripId is added', () => {
  const current = sample()
  current[0].status = 'completed'
  const legacy = current.map(({ tripId, ...rest }) => rest)
  assert.equal(current[0].tripId, DEMO_TRIP_ID)
  assert.deepEqual(restoreItinerary(JSON.stringify(legacy)), current)
})

test('a stored trip ID is never reassigned to the sample ledger', () => {
  const stops = sample().map(stop => ({ ...stop, tripId: 'other' }))
  assert.deepEqual(restoreItinerary(JSON.stringify(stops)), stops)
})

test('demo fields are normalized without inventing a schedule or changing VND amounts', () => {
  const data = mapDemoTrip({
    trip: { id: 'trip' },
    members: [{ id: 'a', displayName: 'An', isOwner: true }, { id: 'b', displayName: 'Ba', isOwner: false }],
    stops: [{ id: 's', dayNumber: 2, position: 0, scheduledAt: null, name: 'Stop', status: 'planned' }],
    expenses: [{ amountVnd: 10001, allocations: [{ memberId: 'a', amountVnd: 10001 }] }],
  })
  assert.deepEqual(data.members.map(m => m.role), ['owner', 'member'])
  assert.equal(data.stops[0].day, 2)
  assert.equal(data.stops[0].scheduledAt, null)
  assert.equal(data.stops[0].position, 0)
  assert.equal(data.expenses[0].allocations[0].amountVnd, 10001)
})

test('local ledger references valid members and activities in the same sample trip', () => {
  const members = new Set(SEED_MEMBERS.map(m => m.id))
  assert.equal(SEED_TRIP.id, sample()[0].tripId)
  for (const activity of SEED_ACTIVITIES) {
    assert.equal(activity.tripId, SEED_TRIP.id)
    assert.ok(activity.version > 0)
  }
  for (const expense of SEED_EXPENSES) {
    assert.equal(expense.tripId, SEED_TRIP.id)
    assert.ok(members.has(expense.payerMemberId))
    if (expense.activityId) assert.ok(SEED_ACTIVITIES.some(a => a.id === expense.activityId))
    assert.ok(expense.splits.every(split => members.has(split.memberId)))
    assert.equal(expense.splits.reduce((sum, split) => sum + split.amountVnd, 0), expense.amountVnd)
  }
})
