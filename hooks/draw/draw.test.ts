import { expect, test } from 'claude-code/testing'

import type { Mode, Plan, Run, Task } from '../../types'
import { keyOf, readPlan } from '../plan'
import { metrics } from '../records'
import { floor } from './floor'
import { flow } from './flow'
import { header } from './header'
import { layout } from './layout'
import { side } from './side'

const plan = readPlan(
  JSON.stringify({
    project: 'Loja <x>',
    phases: [{ n: 1, name: 'Login & "senha"' }],
    tasks: [
      { n: 1, name: 'API <b>', role: 'desenvolvedor', commit: 'abc' },
      { n: 2, name: 'Testes', role: 'testador', deps: [1] },
    ],
  }),
)!
const [api, tests] = plan.tasks as [Task, Task]
const run = (task: Task, extra: Partial<Run> = {}): Run => ({
  id: `r${task.n}`, task: task.n, key: keyOf(task), phase: 1, role: task.role, model: 'haiku', reason: '', status: 'running',
  activity: 'Bash npm test', calls: 1, tokens: 10, seconds: 0, startedAt: 1, skills: ['tdd'], ...extra,
})
const busy = [run(api, { status: 'done', endedAt: 2, model: 'sonnet' }), run(tests)]
const ON: Mode = { active: 'session', max: false, direct: false }
const WIDE = { width: 1050, height: 420 }

const all = (p: Plan, runs: Run[]) => [
  header(p, metrics(p, runs, 3), runs, {}, ON, { width: 1400, height: 124 }),
  floor(p, runs, WIDE),
  flow(p, runs, { width: 1050, height: 220 }),
  side(p, runs, [{ at: 1, kind: 'info', text: 'um <evento>' }], { '1:API <b>': 'nota <i>' }, {}, ON, { width: 330, height: 700 }),
]

test('names never reach the drawing raw, and no text is under 11px', async () => {
  for (const { source } of all(plan, busy)) {
    expect(source.includes('<b>')).toBe(false)
    expect(source.includes('<x>')).toBe(false)
    expect(source.includes('<evento>')).toBe(false)
    expect(source.includes('"senha"')).toBe(false)
    for (const [, size] of source.matchAll(/font-size="([\d.]+)"/g)) expect(Number(size) >= 11).toBe(true)
  }
})

test('the company shows all eight roles and does not change on every tool call', async () => {
  const drawn = floor(plan, busy, WIDE).source
  for (const title of ['Planejador', 'Pesquisador', 'Arquiteto', 'Designer', 'Desenvolvedor', 'Testador', 'Revisor', 'Documentador']) {
    expect(drawn.includes(title)).toBe(true)
  }
  expect(floor(plan, busy.map(r => ({ ...r, activity: 'outra', calls: 99, tokens: 999 })), WIDE).source).toBe(drawn)
})

test('data only flows while someone is working', async () => {
  expect(floor(plan, busy, WIDE).source.includes('animateMotion')).toBe(true)
  const idle = busy.map(r => ({ ...r, status: 'done' as const }))
  for (const { source } of all(plan, idle)) expect(source.includes('animateMotion')).toBe(false)
})

test('a narrow header keeps the first numbers, not the last', async () => {
  const drawn = (width: number) => header(plan, metrics(plan, busy, 3), busy, {}, ON, { width, height: 124 }).source
  expect(drawn(640).includes('agentes ativos')).toBe(true)
  expect(drawn(640).includes('tokens no projeto')).toBe(true)
  expect(drawn(640).includes('retrabalho')).toBe(false)
  expect(drawn(1400).includes('retrabalho')).toBe(true)
})

test('a locked sector waits for the person', async () => {
  const fresh = readPlan('{"tasks":[{"n":1,"name":"A","role":"desenvolvedor"}]}')!
  const drawn = (release: Record<string, 1>) => header(fresh, metrics(fresh, [], 0), [], release, ON, { width: 1400, height: 124 }).source
  expect(drawn({}).includes('aguardando você')).toBe(true)
  expect(drawn({ '1:Plano': 1 }).includes('aguardando você')).toBe(false)
})

test('a full phase stays within the size limit, even in one column', async () => {
  const tasks = Array.from({ length: 24 }, (_, i) => ({ n: i + 1, name: `Tarefa número ${i + 1} com nome longo`, role: 'desenvolvedor' }))
  const big = readPlan(JSON.stringify({ tasks }))!
  const runs = big.tasks.map(t => run(t))
  for (const { source } of all(big, runs)) expect(source.length < 131072).toBe(true)
  expect(flow(big, runs, { width: 1050, height: 220 }).source.includes('mais ')).toBe(true)
})

test('a short side column shows fewer items', async () => {
  const activity = Array.from({ length: 6 }, (_, at) => ({ at, kind: 'info' as const, text: `evento ${at}` }))
  const count = (height: number) => side(plan, busy, activity, {}, {}, ON, { width: 330, height }).source.split('evento ').length
  expect(count(340) < count(900)).toBe(true)
})

test('a large pane gets the full dashboard, which fits its height', async () => {
  const full = layout(180, 50)
  expect(full.kind).toBe('full')
  expect(full.header.height + full.floor.height + full.flow.height <= (50 * 18) / full.scale).toBe(true)
  expect(layout(80, 30).kind).toBe('narrow')
})
