import { expect, test } from 'claude-code/testing'

import { parseCommand } from './command'

test('options count only at the start of the arguments', async () => {
  expect(parseCommand('')).toEqual({ kind: 'usage' })
  expect(parseCommand('init')).toEqual({ kind: 'init', max: false, direct: false })
  expect(parseCommand('init --max')).toEqual({ kind: 'init', max: true, direct: false })
  expect(parseCommand('off')).toEqual({ kind: 'off' })
  expect(parseCommand('segue')).toEqual({ kind: 'release' })
  expect(parseCommand('--max --direto criar login')).toEqual({ kind: 'once', request: 'criar login', max: true, direct: true })
  expect(parseCommand('explique a flag --max')).toEqual({ kind: 'once', request: 'explique a flag --max', max: false, direct: false })
})
