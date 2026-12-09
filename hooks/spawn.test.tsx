import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

const PLAN = JSON.stringify({
  phases: [{ n: 1, name: 'Login' }],
  tasks: [
    { n: 1, name: 'API', role: 'desenvolvedor', hint: 'api', skills: ['tdd'] },
    { n: 2, name: 'Revisão', role: 'revisor', deps: [1], hint: 'review' },
  ],
})

type On = Parameters<TestBody>[1]
type Seen = { model?: string; prompt: string }

const session = (on: On, plan = PLAN) => {
  const spawned: Seen[] = []
  const calls = { list: 0 }
  on('session.cwd', () => ({ value: '/p' }))
  on('fs.read', () => ({ value: plan }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('agent.list', () => {
    calls.list += 1

    return { value: [] }
  })
  on('agent.register', (_, e) => ({ value: { agent: `second-brain:${e.name}` } }))
  on('agent.spawn', (_, e) => {
    spawned.push({ model: e.model, prompt: e.prompt })

    return { model: e.model ?? 'x', agentId: `a${spawned.length}` }
  })
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('tool.call', () => ({ result: 'ok' }) as never)

  return { spawned, calls }
}

const spawn = (role: string, description: string, extra = {}) =>
  ({ subagentType: `second-brain:${role}`, description, prompt: 'faça', ...extra }) as never
const command = (args: string) => ({ command: 'core-brain', args, origin: { kind: 'composer' } }) as never
const finish = (agentId: string, answer: string, reason = 'answer') => ({ agentId, reason, answer, durationMs: 1000 }) as never

test('off, a company agent passes untouched', async ($, on) => {
  const { spawned } = session(on)
  await $.agent.spawn(spawn('desenvolvedor', 'T1 api'))
  expect(spawned).toEqual([{ model: undefined, prompt: 'faça' }])
})

test('on, a sector waits for its release, then runs on the chosen model with the task skills', async ($, on) => {
  const { spawned } = session(on)
  await $.command.run(command('init --manual'))

  expect((await $.agent.spawn(spawn('desenvolvedor', 'T1 api'))).deny).toContain('Construção')
  expect((await $.agent.spawn(spawn('desenvolvedor', 'T1 api', { resume: { agentId: 'z' } }))).deny).toContain('Construção')
  expect(spawned).toEqual([])

  await $.command.run(command('segue'))
  await $.agent.spawn(spawn('desenvolvedor', 'T1 api', { model: 'opus' }))
  expect(spawned[0]?.model).toBe('sonnet')
  expect(spawned[0]?.prompt).toContain('tdd')

  await $.agent.spawn({ subagentType: 'Explore', description: 'procurar', prompt: 'x' } as never)
  expect(spawned[1]).toEqual({ model: undefined, prompt: 'x' })
})

test('a rejection climbs one model, and failing at the ceiling stops', async ($, on) => {
  const { spawned } = session(on)
  await $.command.run(command('init --manual'))
  await $.command.run(command('segue'))
  await $.agent.spawn(spawn('desenvolvedor', 'T1 api'))
  await $.turn.complete(finish('a1', 'feito'))
  await $.command.run(command('segue'))
  await $.agent.spawn(spawn('revisor', 'T2 review'))
  await $.turn.complete(finish('a2', 'falta validar\nVEREDITO: reprovado'))

  await $.agent.spawn(spawn('desenvolvedor', 'T1 api'))
  expect(spawned[2]?.model).toBe('opus')
  await $.turn.complete(finish('a3', '', 'refusal'))
  expect((await $.agent.spawn(spawn('desenvolvedor', 'T1 api'))).deny).toContain('modelo mais alto')
})

test('a fable the account refuses is retried on opus', async ($, on) => {
  const { spawned } = session(on)
  await $.command.run(command('init --max --manual'))
  await $.command.run(command('segue'))
  for (const id of ['a1', 'a2']) {
    await $.agent.spawn(spawn('desenvolvedor', 'T1 api'))
    await $.turn.complete(finish(id, '', 'refusal'))
  }
  await $.agent.spawn(spawn('desenvolvedor', 'T1 api'))
  expect(spawned[2]?.model).toBe('fable')
  await $.turn.complete(finish('a3', '', 'error'))
  await $.agent.spawn(spawn('desenvolvedor', 'T1 api'))
  expect(spawned[3]?.model).toBe('opus')
})

test('an agent outside the plan is looked up only once', async ($, on) => {
  const { calls } = session(on)
  await $.command.run(command('init --manual'))
  await $.command.run(command('segue'))
  const before = calls.list
  for (let i = 0; i < 3; i++) await $.tool.call({ tool: 'Read', file_path: '/a', agentId: 'fora' } as never)
  expect(calls.list - before).toBe(1)
})

const TWO = JSON.stringify({
  phases: [{ n: 1, name: 'Base' }, { n: 2, name: 'Portal' }],
  tasks: [
    { n: 1, name: 'Guia', role: 'documentador', phase: 1, hint: 'doc' },
    { n: 2, name: 'Tela', role: 'desenvolvedor', phase: 2, hint: 'ui' },
  ],
})

test('work left in an earlier phase does not lock a later one', async ($, on) => {
  const { spawned } = session(on, TWO)
  await $.command.run(command('init --manual'))
  expect((await $.agent.spawn(spawn('desenvolvedor', 'T2 ui'))).deny).toContain('fase 2')
  await $.command.run(command('segue'))
  await $.agent.spawn(spawn('desenvolvedor', 'T2 ui'))
  expect(spawned.length).toBe(1)
})

test('once an unfinished phase is fully released, "segue" moves on to the next', async ($, on) => {
  session(on, TWO)
  await $.command.run(command('init --manual'))
  for (let i = 0; i < 3; i++) await $.command.run(command('segue'))
  expect((await $.command.run(command('segue'))).text).toContain('Fase 2')
})

test('an agent the person interrupts does not climb a model', async ($, on) => {
  const { spawned } = session(on)
  await $.command.run(command('init --manual'))
  await $.command.run(command('segue'))
  for (const id of ['a1', 'a2']) {
    await $.agent.spawn(spawn('desenvolvedor', 'T1 api'))
    await $.turn.complete(finish(id, '', 'aborted'))
  }
  await $.agent.spawn(spawn('desenvolvedor', 'T1 api'))
  expect(spawned.map(s => s.model)).toEqual(['sonnet', 'sonnet', 'sonnet'])
})

test('an API error does not climb a model', async ($, on) => {
  const { spawned } = session(on)
  await $.command.run(command('init --manual'))
  await $.command.run(command('segue'))
  for (const id of ['a1', 'a2']) {
    await $.agent.spawn(spawn('desenvolvedor', 'T1 api'))
    await $.turn.complete(finish(id, '', 'error'))
  }
  await $.agent.spawn(spawn('desenvolvedor', 'T1 api'))
  expect(spawned.map(s => s.model)).toEqual(['sonnet', 'sonnet', 'sonnet'])
})
