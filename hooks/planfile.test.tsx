import { expect, test } from 'claude-code/testing'

import { agentSpec, coordination } from './roles'

const PANE = {
  plugin: 'second-brain', component: 'Pane', requestId: 'second-brain', surface: 'terminal',
  props: { title: 'x', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

test('the plan is written outside the protected .claude folder', async () => {
  const text = agentSpec('planejador').prompt + coordination({ active: 'session', max: false, direct: false })
  expect(text).toContain('.second-brain/plan.json')
})

test('a plan left at the old path is still read', async ($, on) => {
  on('session.cwd', () => ({ value: '/p' }))
  on('fs.read', (_, e) => {
    if (!e.path.endsWith('.claude/second-brain.json')) throw new Error('ENOENT')

    return { value: '{"tasks":[{"n":1,"name":"Antiga"}]}' }
  })
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('agent.list', () => ({ value: [] }))
  on('command.register', () => ({ value: { command: 'brain' } }))
  on('store.get', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/p', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Text', text: /Antiga/ })).toBeDefined()
  await ui.unmount()
})

test('without a plan the refusal says the plan is missing, not to answer "segue"', async ($, on) => {
  on('session.cwd', () => ({ value: '/p' }))
  on('fs.read', () => {
    throw new Error('ENOENT')
  })
  on('agent.register', (_, e) => ({ value: { agent: `second-brain:${e.name}` } }))
  on('agent.spawn', () => ({ model: 'x', agentId: 'a1' }))

  await $.command.run({ command: 'core-brain', args: 'init' } as never)
  const out = await $.agent.spawn({ subagentType: 'second-brain:desenvolvedor', description: 'T1 x', prompt: 'x' } as never)
  expect(out.deny).toContain('.second-brain/plan.json')
  expect(out.deny?.includes('responder "segue"')).toBe(false)
})
