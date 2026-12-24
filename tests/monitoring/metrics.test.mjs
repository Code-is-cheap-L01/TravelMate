import test from 'node:test'
import assert from 'node:assert/strict'
import { track, setMonitoringSink, reportFailure, apiOperation } from '../../src/monitoring/metrics.ts'

test('monitoring is silent without consent, drops personal fields and tolerates SDK failures', async () => {
  const events = []
  const errors = []
  setMonitoringSink()
  track('expense_saved', { duration_ms: 100 })
  setMonitoringSink({ event: async (name, props) => { events.push({ name, props }) }, error: code => errors.push(code) })
  track('expense_saved', { duration_ms: 8200, within_10_seconds: 1,
    title: 'private', amount: 500000, latitude: 11.94, token: 'secret', memberId: 'private' })
  assert.deepEqual(events, [{ name: 'expense_saved', props: { duration_ms: 8200, within_10_seconds: 1 } }])
  track('api_request_completed', { duration_ms: NaN, operation: 'https://private/trip?id=secret' })
  assert.deepEqual(events[1].props, {})
  reportFailure('SYNC_FAILED')
  assert.deepEqual(errors, ['SYNC_FAILED'])
  setMonitoringSink({ event: async () => { throw Error('offline') }, error: () => { throw Error('sdk') } })
  assert.doesNotThrow(() => { track('expense_form_opened'); reportFailure('SYNC_FAILED') })
  await new Promise(resolve => setImmediate(resolve))
  setMonitoringSink()
  track('expense_form_opened')
  assert.equal(events.length, 2)
})

test('API categories remove identifiers, query strings and invite codes', () => {
  assert.equal(apiOperation('/v1/trips/private-uuid/expenses?token=secret'), 'v1_trips_id_expenses')
  assert.equal(apiOperation('/invites/SECRET123/join'), 'invites_id_join')
})
