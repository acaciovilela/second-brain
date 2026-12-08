import { expect, test } from 'claude-code/testing'

const PLAN = JSON.stringify({ tasks: [{ n: 1, name: 'Consultas', role: 'desenvolvedor', hint: 'api' }] })

const pane = (surface: 'desktop' | 'terminal', bodyColumns: number, bodyRows: number, placement: 'full' | 'dock') =>
  ({
    plugin: 'second-brain', component: 'Pane', requestId: 'second-brain', surface,
    props: { title: 'x', isFocused: false, bodyColumns, placement, scroll: { offset: 0, bodyRows }, view: {} },
  }) as const

test('full screen draws four blocks, a narrow pane three, the terminal speaks in text', async ($, on) => {
  on('session.cwd', () => ({ value: '/p' }))
  on('fs.read', () => ({ value: PLAN }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('agent.list', () => ({ value: [] }))
  on('command.register', () => ({ value: { command: 'brain' } }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.spawn', () => ({ model: 'x', agentId: 'a1' }))
  await $.session.start({ cwd: '/p', surface: 'desktop', isInteractive: true })

  const full = await $.ui.mount(pane('desktop', 180, 50, 'full'))
  expect((await full.findAll({ type: 'Svg' })).length).toBe(4)
  expect(await full.find({ type: 'Button' })).toBe(undefined)
  await full.unmount()

  const narrow = await $.ui.mount(pane('desktop', 80, 30, 'dock'))
  expect((await narrow.findAll({ type: 'Svg' })).length).toBe(3)
  expect(await narrow.find({ type: 'Button' })).toBeDefined()
  await narrow.unmount()

  await $.agent.spawn({ subagentType: 'general-purpose', description: 'T1 api', prompt: 'x' } as never)
  const text = await $.ui.mount(pane('terminal', 80, 30, 'dock'))
  expect(await text.find({ type: 'Text', text: /Fase 1 de 1/ })).toBeDefined()
  expect(await text.find({ type: 'Text', text: /Desenvolvedor/ })).toBeDefined()
  expect(await text.find({ type: 'Text', text: /T1 Consultas/ })).toBeDefined()
  await text.unmount()
})
