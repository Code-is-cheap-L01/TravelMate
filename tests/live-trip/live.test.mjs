import { sample, advance } from '../fixtures/legacy/itinerary.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { itinerary, parseRoute } from '../../src/features/live-trip/map/routing.ts'
import dalat from '../fixtures/legacy/dalat-route.json' with { type: 'json' }

test('sample route and Google Maps preserve itinerary order', () => {
  const plan = itinerary(sample())
  assert.equal(plan.key, dalat.key)
  const params = new URL(plan.url).searchParams
  assert.equal(params.get('origin'), '11.9416,108.4383')
  assert.equal(params.get('waypoints'), '11.9464,108.4805|11.9358,108.4308')
  assert.equal(params.get('destination'), '11.9389,108.4453')
  assert.equal(params.get('travelmode'), 'driving')
})
test('skip unlocated and skipped stops, require at least two locations', () => {
  const list = sample()
  list[1].status = 'skipped'
  list[2].location = null
  assert.equal(itinerary(list).key, '108.4383,11.9416;108.4453,11.9389')
  assert.equal(itinerary(list.slice(0, 3)), null)
})
test('OSRM geometry converts longitude first and rejects malformed results', () => {
  const data = {
    code: 'Ok',
    routes: [
      {
        distance: 200,
        duration: 44,
        geometry: {
          coordinates: [
            [108, 11],
            [109, 12],
          ],
        },
      },
    ],
  }
  assert.deepEqual(parseRoute('route', data).path, [
    [11, 108],
    [12, 109],
  ])
  assert.throws(() => parseRoute('route', { code: 'NoRoute' }))
  data.routes[0].geometry.coordinates[0] = [108, 91]
  assert.throws(() => parseRoute('route', data))
})
import {
  tripCosts,
  meters,
  detect,
  valid,
  legs,
  checkAccess,
  navigate,
  reminders,
  transition,
} from '../../src/features/live-trip/model.ts'
test('trip totals group multiple drafts, including legacy drafts, with zero for omitted stops', () => {
  const list = sample(new Date('2026-12-17T00:00:00Z'))
  list[2].status = 'skipped'
  const draft = { stopId: list[0].id, amount: 50000, createdAt: '2026-12-17T01:00:00Z' }
  const { rows, total } = tripCosts(list, [
    draft,
    { ...draft, amount: 75000, tripKey: list[0].createdAt },
    { ...draft, stopId: list[1].id },
    { ...draft, stopId: 'unrelated' },
  ])
  assert.deepEqual(
    rows.map((r) => r.amount),
    [125000, 50000, 0, 0],
  )
  assert.equal(rows[0].count, 2)
  assert.equal(total, 175000)
})
test('reset reuses point IDs without carrying forward earlier expenses', () => {
  const old = sample(new Date('2026-12-17T00:00:00Z'))
  const fresh = sample(new Date('2026-12-17T04:00:00Z'))
  const draft = { stopId: old[0].id, amount: 50000, createdAt: '2026-12-17T01:00:00Z' }
  assert.equal(tripCosts(fresh, [draft, { ...draft, tripKey: old[0].createdAt }]).total, 0)
})
test('background events ignore initial exit and duplicate arrivals', () => {
  assert.equal(transition(null, false), null)
  assert.equal(transition('outside', true), 'inside')
  assert.equal(transition('inside', true), null)
  assert.equal(transition('inside', false), 'left')
  assert.equal(transition('left', false), null)
})
const stops = sample(new Date('2026-12-20T00:00:00Z'))
const origin = { latitude: 0, longitude: 0 }
test('Haversine in meters and symmetry', () => {
  const b = { ...origin, longitude: 1 }
  assert.equal(meters(origin, origin), 0)
  assert.equal(Math.round(meters(origin, b)), 111195)
  assert.equal(meters(origin, b), meters(b, origin))
})
test('missing and invalid coordinates', () => {
  for (const p of [
    null,
    { latitude: 90, longitude: 181 },
    { latitude: NaN, longitude: 0 },
    { latitude: -91, longitude: 0 },
  ])
    assert.equal(valid(p), false)
  assert.ok(valid(origin))
})
test('arrival, hysteresis, exit and return', () => {
  let zone = 'unknown'
  const states = [300, 100, 120, 149, 150, 230, 90].map((d) => (zone = detect(zone, d, 20)))
  assert.deepEqual(states, ['outside', 'inside', 'inside', 'inside', 'left', 'left', 'inside'])
})
test('no false exits from inaccurate or missing GPS', () => {
  for (const a of [null, 51, NaN, -1]) assert.equal(detect('inside', 200, a), 'inside')
  assert.equal(detect('unknown', 500, 20), 'outside')
})
test('manual selection keeps one active stop and preserves unfinished stops', () => {
  const result = advance(stops, stops[2].id, 'in_progress')
  assert.equal(legs(result).current.id, stops[2].id)
  assert.equal(legs(result).next.id, stops[0].id)
  assert.equal(result.filter((s) => s.status === 'in_progress').length, 1)
})
test('complete and skip through end of trip', () => {
  const rest = advance(stops, stops[0].id, 'completed')
  assert.equal(legs(rest).target.id, stops[1].id)
  assert.equal(legs(rest.map((s) => ({ ...s, status: 'skipped' }))).target, undefined)
})
test('schedule only upcoming pending stops ten minutes early', () => {
  const planned = reminders(
    advance(stops, stops[2].id, 'skipped'),
    Date.parse('2026-12-20T02:00:00Z'),
  )
  assert.equal(planned.length, 2)
  assert.equal(planned[0].date.toISOString(), '2026-12-20T03:20:00.000Z')
})
test('native Maps, browser fallback and no coordinates', async () => {
  const calls = []
  assert.ok(
    await navigate(origin, async (url) => {
      calls.push(url)
      if (calls.length === 1) throw Error()
    }),
  )
  assert.deepEqual(calls, [
    'google.navigation:q=0,0',
    'https://www.google.com/maps/dir/?api=1&destination=0,0',
  ])
  assert.equal(await navigate(null, async () => calls.push('invalid')), false)
  assert.equal(calls.length, 2)
  assert.equal(
    await navigate(origin, async () => {
      throw Error()
    }),
    false,
  )
})
for (const [name, granted, canAskAgain, ask, result, enabled, expected] of [
  ['no prompt on mount', false, true, false, true, true, 'ask'],
  ['declined', false, true, true, false, true, 'ask'],
  ['permanent denial', false, false, true, true, true, 'blocked'],
  ['prompt accepted', false, true, true, true, true, 'ready'],
  ['GPS disabled', true, true, true, true, false, 'disabled'],
  ['restored via settings', true, true, false, false, true, 'ready'],
]) {
  test(name, async () => {
    let count = 0
    assert.equal(
      await checkAccess(
        {
          read: async () => ({ granted, canAskAgain }),
          request: async () => {
            count++
            return { granted: result, canAskAgain }
          },
          enabled: async () => enabled,
        },
        ask,
      ),
      expected,
    )
    assert.equal(count, Number(ask && canAskAgain && !granted))
  })
}
test('native permission failure stays manual', async () =>
  assert.equal(
    await checkAccess({
      read: async () => {
        throw Error()
      },
    }),
    'error',
  ))
