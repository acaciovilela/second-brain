import { expect, test } from 'claude-code/testing'

import { parseCommand } from './command'

test('options count only at the start of the arguments', async () => {
  expect(parseCommand('')).toEqual({ kind: 'usage' })
  expect(parseCommand('init')).toEqual({ kind: 'init', max: false, direct: false, manual: false })
  expect(parseCommand('init --max')).toEqual({ kind: 'init', max: true, direct: false, manual: false })
  expect(parseCommand('init --manual')).toEqual({ kind: 'init', max: false, direct: false, manual: true })
  expect(parseCommand('off')).toEqual({ kind: 'off' })
  expect(parseCommand('segue')).toEqual({ kind: 'release' })
  expect(parseCommand('--max --direto criar login')).toEqual({ kind: 'once', request: 'criar login', max: true, direct: true, manual: false })
  expect(parseCommand('explique a flag --max')).toEqual({ kind: 'once', request: 'explique a flag --max', max: false, direct: false, manual: false })
})
