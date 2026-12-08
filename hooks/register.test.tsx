import { expect, test } from 'claude-code/testing'

import { graph } from './graph'
import { parse, readPlan, statusOf } from './plan'

const PLAN = JSON.stringify({
  tasks: [
    { n: 1, name: 'Consultas', area: 'backend', hint: 'fiscal tools', commit: 'abc1234' },
    { n: 2, name: 'Tela <fiscal>', area: 'frontend', deps: [1, 9] },
  ],
})
const PANE = {
  plugin: 'second-brain',
  component: 'Pane',
  requestId: 'second-brain',
  props: { title: 'x', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

test('the plan file keeps only what can be drawn', async () => {
  expect(readPlan('not json')).toBe(undefined)
  expect(readPlan('{"tasks":[{"name":"sem n"},null]}')?.tasks).toEqual([])
  const { tasks } = readPlan(PLAN)!
  expect(tasks[1]?.deps).toEqual([1])
  expect(parse('T2 tela', tasks)?.n).toBe(2)
  expect(parse('T7 nada', tasks)).toBe(undefined)
  expect(graph(tasks, []).includes('<fiscal>')).toBe(false)
})

test('a committed task stays delivered without any agent; a running agent wins', async () => {
  const { tasks } = readPlan(PLAN)!
  const [first, second] = tasks
  expect(statusOf(first!, [], tasks)).toBe('done')
  expect(statusOf(second!, [], tasks)).toBe('pending')
  const busy = { id: 'a', task: 1, key: '1:Consultas:fiscal tools', phase: 1, model: 'x', reason: '', status: 'running' as const, activity: '', calls: 0, tokens: 0, seconds: 0, startedAt: 1, skills: [] }
  expect(statusOf(first!, [busy], tasks)).toBe('running')
})

for (const hasPlan of [true, false]) {
  test(`session start ${hasPlan ? 'opens the pane for a plan' : 'stays quiet without one'}`, async ($, on) => {
    let opened = 0
    on('command.register', () => ({ value: { command: 'brain' } }))
    on('session.cwd', () => ({ value: '/p' }))
    on('store.get', () => ({ value: undefined }))
    on('agent.list', () => ({ value: [] }))
    on('fs.read', () => {
      if (!hasPlan) throw new Error('ENOENT')

      return { value: PLAN }
    })
    on('ui.open', () => {
      opened += 1

      return { value: { isPlaced: true } }
    })
    on('session.start', (_, e) => ({ cwd: e.cwd }))

    await $.session.start({ cwd: '/p', surface: 'desktop', isInteractive: true })
    expect(opened).toBe(hasPlan ? 1 : 0)

    for (const surface of ['desktop', 'terminal'] as const) {
      const ui = await $.ui.mount({ ...PANE, surface })
      if (!hasPlan) expect((await ui.find({ type: 'Text' }))?.text).toContain('Sem tarefas')
      else if (surface === 'desktop') expect(await ui.find({ type: 'Svg' })).toBeDefined()
      else expect((await ui.find({ type: 'Text', text: /Tarefas \(/ }))?.text).toBe('Tarefas (1/2)')
      await ui.unmount()
    }
  })
}

test('a new plan does not inherit agents from the one it replaced', async ($, on) => {
  const planOf = (name: string, hint: string) => JSON.stringify({ tasks: [{ n: 1, name, hint }] })
  let source = planOf('Antiga', 'old')
  on('session.cwd', () => ({ value: '/p' }))
  on('fs.read', () => ({ value: source }))
  on('agent.list', () => ({ value: [] }))
  on('store.set', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('agent.spawn', () => ({ model: 'x', agentId: 'a1' }))
  on('turn.complete', (_, e) => ({ text: e.answer }))

  // Only the fields the mod reads.
  await $.agent.spawn({ description: 'T1 old', prompt: 'x' } as never)
  source = planOf('Nova', 'new')
  // The old agent finishes after the plan was replaced.
  await $.turn.complete({ agentId: 'a1', reason: 'answer', answer: 'resultado antigo', durationMs: 1000 } as never)

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /Tarefas \(/ }))?.text).toBe('Tarefas (0/1)')
  expect(await ui.find({ type: 'Text', text: /resultado antigo/ })).toBe(undefined)
  await ui.unmount()
})
