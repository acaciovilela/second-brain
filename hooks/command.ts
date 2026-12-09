import { isRelease } from './gates'

export const USAGE = [
  '/core-brain init — liga a empresa nesta sessão',
  '/core-brain <pedido> — usa a empresa só neste pedido',
  '/core-brain segue — libera a próxima pausa',
  '/core-brain off — desliga',
  'Opções no começo: --max (permite fable como último degrau), --direto (verifica sem pausa), --manual (a empresa não despacha sozinha).',
].join('\n')

/** `--max`, `--direto` and `--manual` are options only at the start: later they are part of the request. */
export const parseCommand = (args: string) => {
  let rest = args.trim()
  const flags = { max: false, direct: false, manual: false }
  const takeFlags = () => {
    for (;;) {
      const found = /^--(max|direto|manual)(\s+|$)/.exec(rest)
      if (!found) return
      flags[found[1] === 'direto' ? 'direct' : (found[1] as 'max' | 'manual')] = true
      rest = rest.slice(found[0].length)
    }
  }
  takeFlags()
  const init = /^init(\s+|$)/.exec(rest)
  if (init) {
    const before = rest
    rest = rest.slice(init[0].length)
    takeFlags()
    if (!rest) return { kind: 'init', ...flags } as const
    rest = before
  }
  if (rest === 'off') return { kind: 'off' } as const
  if (isRelease(rest)) return { kind: 'release' } as const
  if (!rest) return { kind: 'usage' } as const

  return { kind: 'once', request: rest, ...flags } as const
}
