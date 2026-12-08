import { expect, test } from 'claude-code/testing'

import type { Level, Role } from '../types'
import { modelFor, parseVerdict } from './company'

const pick = (o: { role: Role; level?: Level; failures?: number; max?: boolean; fableRefused?: boolean }) =>
  modelFor({ level: 'normal', failures: 0, max: false, fableRefused: false, ...o })

test('each failure climbs one step up to the role ceiling', async () => {
  expect(pick({ role: 'testador' })).toMatchObject({ model: 'haiku' })
  expect(pick({ role: 'testador', failures: 1 })).toMatchObject({ model: 'sonnet' })
  expect(pick({ role: 'testador', failures: 2 })).toHaveProperty('stop')
  expect(pick({ role: 'desenvolvedor', level: 'dificil' })).toMatchObject({ model: 'opus' })
  expect(pick({ role: 'desenvolvedor', failures: 2 })).toHaveProperty('stop')
})

test('fable is only the last step, only with max, only above opus', async () => {
  expect(pick({ role: 'testador', failures: 2, max: true })).toHaveProperty('stop')
  expect(pick({ role: 'desenvolvedor', failures: 2, max: true })).toMatchObject({ model: 'fable' })
  expect(pick({ role: 'arquiteto', max: true })).toMatchObject({ model: 'opus' })
  expect(pick({ role: 'desenvolvedor', failures: 2, max: true, fableRefused: true })).toMatchObject({ model: 'opus' })
  expect(pick({ role: 'desenvolvedor', failures: 3, max: true, fableRefused: true })).toHaveProperty('stop')
})

test('the last verdict wins and silence is not approval', async () => {
  expect(parseVerdict('ok\nVEREDITO: aprovado')).toBe('aprovado')
  expect(parseVerdict('VEREDITO: aprovado\n...\nVEREDITO: reprovado')).toBe('reprovado')
  expect(parseVerdict('parece bom')).toBe('reprovado')
})
