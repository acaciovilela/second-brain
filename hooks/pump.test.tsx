import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

const PLAN = JSON.stringify({
  phases: [{ n: 1, name: 'Obra' }],
  tasks: [
    { n: 1, name: 'API', role: 'desenvolvedor', hint: 'api' },
    { n: 2, name: 'Tela', role: 'desenvolvedor', hint: 'ui' },
    { n: 3, name: 'Rotas', role: 'desenvolvedor', hint: 'routes', deps: [1] },
  ],
})

type On = Parameters<TestBody>[1]
type Seen = { type?: string; description: string; model?: string; prompt: string }

const session = (on: On) => {
  const spawned: Seen[] = []
  const said: string[] = []
  on('session.cwd', () => ({ value: '/p' }))
  on('fs.read', () => ({ value: PLAN }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }) as never)
  on('store.get', () => ({ value: undefined }))
  on('clock.sleep', () => ({ value: undefined }))
  on('prompt.submit', (_, e) => {
    said.push(e.text)

    return { text: e.text }
  })
  on('agent.list', () => ({ value: [] }))
  on('agent.register', (_, e) => ({ value: { agent: `second-brain:${e.name}` } }))
  on('agent.spawn', (_, e) => {
    spawned.push({ type: e.subagentType ?? (e as { subagent_type?: string }).subagent_type, description: e.description, model: e.model, prompt: e.prompt })

    return { model: e.model ?? 'x', agentId: `a${spawned.length}` }
  })
  on('turn.complete', (_, e) => ({ text: e.answer }))

  return { spawned, said }
}

const command = (args: string) => ({ command: 'core-brain', args, origin: { kind: 'composer' } }) as never
const finish = (agentId: string, answer: string) => ({ agentId, reason: 'answer', answer, durationMs: 1000 }) as never
const PANE = { plugin: 'second-brain', component: 'Pane', requestId: 'second-brain', surface: 'terminal', props: { title: 'x', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} } } as never
const models = async ($: Parameters<TestBody>[0]) => {
  const ui = await $.ui.mount(PANE)
  const text = (await ui.findAll({ type: 'Text', text: /· (haiku|sonnet|opus) ·/ })).map(t => t.text)
  await ui.unmount()

  return text
}
const who = (list: Seen[]) => list.map(s => `${s.type?.replace('second-brain:', '')}:${s.description.split(' ')[0]}`)

test('after "segue" the company starts every free task at once, and a child waits for its parent', async ($, on) => {
  const { spawned } = session(on)
  await $.command.run(command('init'))
  expect(spawned).toEqual([])
  await $.command.run(command('segue'))
  expect(who(spawned)).toEqual(['desenvolvedor:T1', 'desenvolvedor:T2'])
  expect((await models($)).every(line => line.includes('sonnet'))).toBe(true)
})

test('a built task goes to the tester and the reviewer, once the pause lets it', async ($, on) => {
  const { spawned, said } = session(on)
  await $.command.run(command('init'))
  await $.command.run(command('segue'))
  await $.turn.complete(finish('a1', 'API pronta'))
  // T1 is built: its child starts at once, still within the released construction.
  expect(who(spawned).slice(2)).toEqual(['desenvolvedor:T3'])
  expect(spawned[2]?.prompt).toContain('API pronta')

  await $.turn.complete(finish('a2', 'Tela pronta'))
  await $.turn.complete(finish('a3', 'Rotas prontas'))
  // Verification is the next pause: nothing starts, the person is told.
  expect(spawned.length).toBe(3)
  expect(said.at(-1)).toContain('Verificação')

  await $.command.run(command('segue'))
  expect(who(spawned).slice(3).sort()).toEqual(['revisor:T1', 'revisor:T2', 'revisor:T3', 'testador:T1', 'testador:T2', 'testador:T3'])
})

test('a rejection sends the task back to the developer on a stronger model', async ($, on) => {
  const { spawned } = session(on)
  await $.command.run(command('init --direto'))
  await $.command.run(command('segue'))
  await $.turn.complete(finish('a1', 'API pronta'))
  // Without the verification pause, T1's checkers start as soon as it is built.
  expect(who(spawned).slice(2).sort()).toEqual(['desenvolvedor:T3', 'revisor:T1', 'testador:T1'])
  const id = (role: string) => `a${spawned.findIndex(s => s.type === `second-brain:${role}`) + 1}`
  await $.turn.complete(finish(id('testador'), 'tudo passa\nVEREDITO: aprovado'))
  await $.turn.complete(finish(id('revisor'), 'falta validar o token\nVEREDITO: reprovado'))
  const last = spawned.at(-1)!
  expect(who([last])).toEqual(['desenvolvedor:T1'])
  expect(last.prompt).toContain('falta validar o token')
  expect((await models($)).some(line => line.includes('T1 Desenvolvedor · opus'))).toBe(true)
})

test('the coordinator cannot start a task the company is already running', async ($, on) => {
  const { spawned } = session(on)
  await $.command.run(command('init'))
  await $.command.run(command('segue'))
  const count = spawned.length
  const result = await $.agent.spawn({ subagentType: 'second-brain:desenvolvedor', description: 'T1 api', prompt: 'faça' } as never)
  expect(result.deny).toContain('já está em execução')
  expect(spawned.length).toBe(count)
})

test('--manual keeps the coordinator in charge', async ($, on) => {
  const { spawned } = session(on)
  await $.command.run(command('init --manual'))
  await $.command.run(command('segue'))
  expect(spawned).toEqual([])
})
