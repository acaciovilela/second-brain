import { expect, test } from 'claude-code/testing'

const PLAN = JSON.stringify({ phases: [{ n: 1, name: 'Login' }], tasks: [{ n: 1, name: 'API', role: 'desenvolvedor' }] })

const run = (args: string, kind = 'composer') => ({ command: 'core-brain', args, origin: { kind } }) as never

test('off, the company neither hires nor touches the prompt; init does both and off undoes the prompt', async ($, on) => {
  const hired: string[] = []
  on('session.cwd', () => ({ value: '/p' }))
  on('fs.read', () => ({ value: PLAN }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('agent.list', () => ({ value: [] }))
  on('agent.register', (_, e) => {
    hired.push(e.name)

    return { value: { agent: `second-brain:${e.name}` } }
  })
  on('prompt.compose', () => ({ sections: [{ id: 'intro', text: 'x', scope: 'shared' }] }))
  const ids = async () => (await $.prompt.compose({ model: 'm', promptModel: 'm', surfaces: [], tools: [], outputStyle: null, traits: [] })).sections.map(s => s.id)

  expect(await ids()).toEqual(['intro'])
  expect(hired).toEqual([])

  await $.command.run(run('init'))
  expect(hired.length).toBe(8)
  expect(await ids()).toEqual(['intro', 'second-brain:coordenacao'])

  await $.command.run(run('off'))
  expect(await ids()).toEqual(['intro'])
})

for (const [kind, released] of [['composer', true], ['sdk', true], ['bridge', true], ['task-notification', false], ['peer', false], ['plugin', false]] as const) {
  test(`"segue" from ${kind} ${released ? 'releases' : 'does not release'} the current phase`, async ($, on) => {
    on('session.cwd', () => ({ value: '/p' }))
    on('fs.read', () => ({ value: PLAN }))
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('agent.list', () => ({ value: [] }))
    on('agent.register', (_, e) => ({ value: { agent: `second-brain:${e.name}` } }))
    on('prompt.submit', (_, e) => ({ text: e.text }))

    await $.command.run(run('init'))
    await $.prompt.submit({ text: 'segue', origin: { kind } } as never)
    // Without arguments the command reports where things stand.
    const status = await $.command.run(run(''))
    expect(status.text?.includes('liberação 1')).toBe(released)
  })
}

for (const [kind, released] of [['composer', true], ['sdk', true], ['bridge', true], ['plugin', false], ['scheduled-trigger', false], ['unclassified', false]] as const) {
  test(`/core-brain segue from ${kind} ${released ? 'releases' : 'does not release'}`, async ($, on) => {
    on('session.cwd', () => ({ value: '/p' }))
    on('fs.read', () => ({ value: PLAN }))
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('agent.list', () => ({ value: [] }))
    on('agent.register', (_, e) => ({ value: { agent: `second-brain:${e.name}` } }))

    await $.command.run(run('init'))
    await $.command.run(run('segue', kind))
    expect((await $.command.run(run(''))).text?.includes('liberação 1')).toBe(released)
  })
}

test('a fully released phase says there is nothing left to release', async ($, on) => {
  on('session.cwd', () => ({ value: '/p' }))
  on('fs.read', () => ({ value: PLAN }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('agent.list', () => ({ value: [] }))
  on('agent.register', (_, e) => ({ value: { agent: `second-brain:${e.name}` } }))

  await $.command.run(run('init'))
  for (let i = 0; i < 3; i++) await $.command.run(run('segue'))
  expect((await $.command.run(run('segue'))).text).toContain('nada a liberar')
})
