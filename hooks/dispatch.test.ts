import { expect, test } from 'claude-code/testing'

import type { Role, Run, Task } from '../types'
import { held, jobs } from './dispatch'
import { keyOf, readPlan } from './plan'

const plan = (tasks: object[], phases = [{ n: 1, name: 'Obra' }]) => readPlan(JSON.stringify({ phases, tasks }))!
const run = (task: Task, role: Role, status: Run['status'], startedAt: number, extra: Partial<Run> = {}): Run => ({
  id: `r${task.n}${role}${startedAt}`, task: task.n, key: keyOf(task), phase: task.phase, role, model: 'sonnet', reason: 'x', status,
  activity: '', calls: 0, tokens: 0, seconds: 0, startedAt, skills: [], ...extra,
})
const open = { '1:Obra': 3 as const }
const names = (list: { task: Task; role: Role }[]) => list.map(j => `${j.role}:T${j.task.n}`)

test('every ready task starts at once, up to the cap, and a dependent waits for its parent', async () => {
  const p = plan([
    { n: 1, name: 'A', role: 'desenvolvedor' },
    { n: 2, name: 'B', role: 'desenvolvedor' },
    { n: 3, name: 'C', role: 'desenvolvedor', deps: [1] },
    { n: 4, name: 'D', role: 'designer' },
    { n: 5, name: 'E', role: 'desenvolvedor' },
  ])
  const alone = plan([{ n: 1, name: 'A', role: 'desenvolvedor' }, { n: 3, name: 'C', role: 'desenvolvedor', deps: [1] }])
  expect(names(jobs(p, [], open, false))).toEqual(['desenvolvedor:T1', 'desenvolvedor:T2', 'designer:T4', 'desenvolvedor:T5'])
  expect(names(jobs(p, [], open, false, 3))).toEqual(['desenvolvedor:T1', 'desenvolvedor:T2', 'designer:T4'])
  // T1 is built: its child starts without waiting for the checks.
  expect(names(jobs(alone, [run(alone.tasks[0]!, 'desenvolvedor', 'done', 1)], open, false)).includes('desenvolvedor:T3')).toBe(true)
})

test('a built task goes to the tester and the reviewer together, before new work', async () => {
  const p = plan([{ n: 1, name: 'A', role: 'desenvolvedor' }, { n: 2, name: 'B', role: 'desenvolvedor' }])
  const [a] = p.tasks as [Task]
  expect(names(jobs(p, [run(a, 'desenvolvedor', 'done', 1)], open, false))).toEqual(['testador:T1', 'revisor:T1', 'desenvolvedor:T2'])
  expect(names(jobs(p, [run(a, 'desenvolvedor', 'done', 1), run(a, 'testador', 'running', 2)], open, false))).toEqual(['revisor:T1', 'desenvolvedor:T2'])
})

test('a rejected task is sent back to the developer', async () => {
  const p = plan([{ n: 1, name: 'A', role: 'desenvolvedor' }])
  const [a] = p.tasks as [Task]
  const runs = [run(a, 'desenvolvedor', 'done', 1), run(a, 'testador', 'done', 2, { verdict: 'aprovado' }), run(a, 'revisor', 'done', 3, { verdict: 'reprovado' })]
  expect(names(jobs(p, runs, open, false))).toEqual(['desenvolvedor:T1'])
})

test('nothing starts behind a pause, and the held work is reported', async () => {
  const p = plan([{ n: 1, name: 'A', role: 'desenvolvedor' }])
  expect(jobs(p, [], {}, false)).toEqual([])
  expect(names(held(p, [], {}, false))).toEqual(['desenvolvedor:T1'])
  const [a] = p.tasks as [Task]
  const built = [run(a, 'desenvolvedor', 'done', 1)]
  // Construction released, verification not yet.
  expect(jobs(p, built, { '1:Obra': 1 }, false)).toEqual([])
  expect(names(held(p, built, { '1:Obra': 1 }, false))).toEqual(['testador:T1', 'revisor:T1'])
  expect(names(jobs(p, built, { '1:Obra': 1 }, true))).toEqual(['testador:T1', 'revisor:T1'])
})

test('tasks that touch the same files do not run together', async () => {
  const p = plan([{ n: 1, name: 'A', role: 'desenvolvedor', makes: 'src/auth/' }, { n: 2, name: 'B', role: 'desenvolvedor', makes: 'src/auth/login.ts' }, { n: 3, name: 'C', role: 'desenvolvedor', makes: 'src/ui/' }])
  expect(names(jobs(p, [], open, false))).toEqual(['desenvolvedor:T1', 'desenvolvedor:T3'])
})

test('a later phase waits for the earlier one to be delivered', async () => {
  const p = plan([{ n: 1, name: 'A', role: 'pesquisador', phase: 1 }, { n: 2, name: 'B', role: 'pesquisador', phase: 2 }], [{ n: 1, name: 'Obra' }, { n: 2, name: 'Depois' }])
  expect(names(jobs(p, [], {}, false))).toEqual(['pesquisador:T1'])
})

test('an interrupted task is not restarted by itself, and running agents take cap slots', async () => {
  const p = plan([{ n: 1, name: 'A', role: 'desenvolvedor' }, { n: 2, name: 'B', role: 'desenvolvedor' }, { n: 3, name: 'C', role: 'designer' }, { n: 4, name: 'D', role: 'pesquisador' }])
  const [a, b] = p.tasks as [Task, Task]
  const runs = [run(a, 'desenvolvedor', 'failed', 1, { aborted: true, endedAt: 2 }), run(b, 'desenvolvedor', 'running', 1)]
  expect(names(jobs(p, runs, open, false))).toEqual(['designer:T3', 'pesquisador:T4'])
})
