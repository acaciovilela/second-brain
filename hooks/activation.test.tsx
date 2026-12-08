import { expect, test } from 'claude-code/testing'

const PLAN = JSON.stringify({ phases: [{ n: 1, name: 'Login' }], tasks: [{ n: 1, name: 'API', role: 'desenvolvedor' }] })

const run = (args: string) => ({ command: 'core-brain', args }) as never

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

test('/core-brain segue releases', async ($, on) => {
  on('session.cwd', () => ({ value: '/p' }))
  on('fs.read', () => ({ value: PLAN }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('agent.list', () => ({ value: [] }))
  on('agent.register', (_, e) => ({ value: { agent: `second-brain:${e.name}` } }))

  await $.command.run(run('init'))
  expect((await $.command.run(run('segue'))).text).toContain('Fase 1')
})
