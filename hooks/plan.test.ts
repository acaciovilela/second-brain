import { expect, test } from 'claude-code/testing'

import type { Role, Run, Task, Verdict } from '../types'
import { currentPhase, failuresOf, keyOf, readPlan, statusOf } from './plan'

const PLAN = readPlan(
  JSON.stringify({
    phases: [{ n: 1, name: 'Login' }, { n: 2, name: 'Faturas' }],
    tasks: [
      { n: 1, name: 'API', phase: 1, role: 'desenvolvedor', commit: 'abc' },
      { n: 2, name: 'Revisão', phase: 1, role: 'revisor', deps: [1], commit: 'def' },
      { n: 3, name: 'Lista', phase: 2, role: 'desenvolvedor' },
    ],
  }),
)!
const [api, review] = PLAN.tasks as [Task, Task, Task]

const run = (task: Task, role: Role, status: Run['status'], startedAt: number, verdict?: Verdict): Run => ({
  id: `r${startedAt}`, task: task.n, key: keyOf(task), phase: task.phase, role, model: 'sonnet', reason: '', status,
  activity: '', calls: 0, tokens: 0, seconds: 0, startedAt, skills: [], ...(verdict ? { verdict } : {}),
})

test('half-written json is not an empty plan', async () => {
  expect(readPlan('{"tasks":[')).toBe(undefined)
})

test('an old plan becomes a single phase and bad fields are dropped', async () => {
  const plan = readPlan('{"tasks":[{"n":1,"name":"A","level":"x","role":"chefe","skills":["a","b","c"]}]}')!
  expect(plan.phases).toEqual([{ n: 1, name: 'Plano' }])
  expect(plan.tasks[0]).toMatchObject({ phase: 1, level: 'normal', skills: ['a', 'b'] })
  expect(plan.tasks[0]!.role).toBe(undefined)
})

test('a rejection sends the reviewed task back to rework until it is built again', async () => {
  const rejected = run(review, 'revisor', 'done', 2, 'reprovado')
  expect(statusOf(api, [rejected], PLAN.tasks)).toBe('rework')
  expect(failuresOf(api, [rejected], PLAN.tasks)).toBe(1)
  const fixed = run(api, 'desenvolvedor', 'done', 3)
  expect(statusOf(api, [rejected, fixed], PLAN.tasks)).toBe('done')
})

test('the current phase is the first one with work left', async () => {
  expect(currentPhase(PLAN, [])?.n).toBe(2)
})
