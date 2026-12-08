import { expect, test } from 'claude-code/testing'

import { advance, allowed, isRelease } from './gates'

const p = { n: 1, name: 'Login' }

test('each release opens the next sector of that phase only', async () => {
  expect(allowed('planejador', p, {}, false).ok).toBe(true)
  expect(allowed('desenvolvedor', p, {}, false).ok).toBe(false)
  const one = advance({}, p)
  expect(allowed('desenvolvedor', p, one, false).ok).toBe(true)
  expect(allowed('testador', p, one, false).ok).toBe(false)
  expect(allowed('testador', p, one, true).ok).toBe(true)
  expect(allowed('desenvolvedor', { n: 1, name: 'Faturas' }, one, false).ok).toBe(false)
  expect(advance(advance(advance(one, p), p), p)['1:Login']).toBe(3)
})

test('only a bare release word releases', async () => {
  expect(isRelease(' Segue. ')).toBe(true)
  // Everyday answers to some other question must not open a pause.
  for (const reply of ['Aprovado', 'aprovo', 'continua', 'pode continuar', 'pode seguir', 'seguir']) expect(isRelease(reply)).toBe(false)
  expect(isRelease('segue, mas troca o banco')).toBe(false)
})
