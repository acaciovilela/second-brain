import { expect, test } from 'claude-code/testing'

import type { Run, Saved } from '../types'
import { readPlan } from './plan'
import { merge, metrics } from './records'

const run = (id: string, model: string, tokens: number, extra: Partial<Run> = {}): Run => ({
  id, task: 1, key: '1:A:', phase: 1, model, reason: '', status: 'done', activity: '', calls: 1, tokens, seconds: 0, startedAt: 1, skills: [], ...extra,
})
const saved = (extra: Partial<Saved> = {}): Saved => ({ project: 'p', runs: [], activity: [], notes: {}, release: {}, ...extra })

test('two sessions on one project keep each other work', async () => {
  const out = merge(saved({ runs: [run('a', 'haiku', 1)], release: { '1:L': 2 } }), saved({ runs: [run('b', 'haiku', 1)], release: { '1:L': 1 } }))
  expect(out.runs.map(r => r.id)).toEqual(['a', 'b'])
  expect(out.release).toEqual({ '1:L': 2 })
})

test('a run finished by its own session is not overwritten by a stale copy', async () => {
  const done = run('a', 'haiku', 5, { endedAt: 9 })
  const stale = run('a', 'haiku', 0, { status: 'failed' })
  expect(merge(saved({ runs: [done] }), saved({ runs: [stale] })).runs).toEqual([done])
})

test('another project discards what was stored', async () => {
  expect(merge(saved({ project: 'old', runs: [run('a', 'haiku', 1)] }), saved()).runs).toEqual([])
})

test('only the 100 most recent events are kept', async () => {
  const activity = Array.from({ length: 150 }, (_, at) => ({ at, kind: 'info' as const, text: `e${at}` }))
  const out = merge(saved({ activity }), saved({ activity: activity.slice(-10) }))
  expect(out.activity.length).toBe(100)
  expect(out.activity[0]?.at).toBe(50)
})

test('cheap share counts haiku and sonnet tokens', async () => {
  const plan = readPlan('{"tasks":[{"n":1,"name":"A"}]}')!
  const runs = [run('a', 'haiku', 30_000), run('b', 'claude-sonnet-5-5', 50_000), run('c', 'opus', 20_000)]
  const out = metrics(plan, runs, 120_001)
  expect(out.cheapShare).toBe(0.8)
  expect(out.byPhase).toEqual({ 1: 100_000 })
  expect(metrics(plan, [], 0).cheapShare).toBe(0)
})
