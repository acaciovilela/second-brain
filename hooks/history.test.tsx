import { expect, test } from 'claude-code/testing'

import type { Saved } from '../types'

const PLAN = JSON.stringify({ project: 'loja', tasks: [{ n: 1, name: 'API', role: 'desenvolvedor', hint: 'api' }] })

test('runs, memory and releases are stored per project', async ($, on) => {
  const store = new Map<string, unknown>([['notes:/p', { '1:API': 'memória antiga' }]])
  on('session.cwd', () => ({ value: '/p' }))
  on('fs.read', () => ({ value: PLAN }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('agent.list', () => ({ value: [] }))
  on('agent.register', (_, e) => ({ value: { agent: `second-brain:${e.name}` } }))
  on('store.get', (_, e) => ({ value: store.get(e.key) as never }))
  on('store.set', (_, e) => {
    store.set(e.key, e.value)

    return { value: undefined }
  })
  on('agent.spawn', () => ({ model: 'sonnet', agentId: 'a1' }))
  on('turn.complete', (_, e) => ({ text: e.answer }))

  await $.command.run({ command: 'core-brain', args: 'init' } as never)
  await $.command.run({ command: 'core-brain', args: 'segue', origin: { kind: 'composer' } } as never)
  await $.agent.spawn({ subagentType: 'second-brain:desenvolvedor', description: 'T1 api', prompt: 'x' } as never)
  await $.turn.complete({ agentId: 'a1', reason: 'answer', answer: 'feito', durationMs: 1000 } as never)

  const kept = store.get('company:/p') as Saved
  expect(kept.project).toBe('loja')
  expect(kept.runs.map(r => r.status)).toEqual(['done'])
  expect(kept.release).toEqual({ '1:Plano': 1 })
  expect(kept.notes).toEqual({ '1:API': 'feito' })
  expect(kept.activity.map(a => a.kind)).toEqual(['info', 'start', 'done'])
})

test('a new session brings back the history, and what was left running is not running', async ($, on) => {
  const old: Saved = {
    project: 'loja',
    runs: [{ id: 'z', task: 1, key: '1:API:api', phase: 1, model: 'sonnet', reason: '', status: 'running', activity: '', calls: 3, tokens: 9, seconds: 1, startedAt: 1, skills: [] }],
    activity: [],
    notes: { '1:API': 'o que ficou' },
    release: {},
  }
  on('session.cwd', () => ({ value: '/p' }))
  on('fs.read', () => ({ value: PLAN }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('agent.list', () => ({ value: [] }))
  on('command.register', () => ({ value: { command: 'brain' } }))
  on('store.get', () => ({ value: old as never }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/p', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({
    plugin: 'second-brain', component: 'Pane', requestId: 'second-brain', surface: 'terminal',
    props: { title: 'x', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
  })
  expect(await ui.find({ type: 'Text', text: /o que ficou/ })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /Agentes \(/ }))?.text).toBe('Agentes (0 em execução)')
  await ui.unmount()
})
