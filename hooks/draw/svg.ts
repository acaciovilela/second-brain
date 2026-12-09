import type { Role, Run } from '../../types'

export type Size = { width: number; height: number }
export type Drawing = Size & { source: string }
/** `review`: built, with the tester and the reviewer reading it. */
export type State = 'pending' | 'running' | 'review' | 'done' | 'failed' | 'rework'

export const NEON: Record<State, string> = { pending: '#4b5a7a', running: '#ffcf33', review: '#22f0ff', done: '#2dfcae', failed: '#ff3d6e', rework: '#ff3d6e' }
export const MODEL_COLOR = { haiku: '#22f0ff', sonnet: '#5b8cff', opus: '#d15bff', fable: '#ff4fd8' }
export const INK = '#eaf0ff'
export const SOFT = '#c3ceea'
export const MUTED = '#8fa0c8'
export const VIOLET = '#7c5cff'
export const LILAC = '#c9b8ff'
export const CYAN = '#22f0ff'

export const modelColor = (model: string) => Object.entries(MODEL_COLOR).find(([name]) => model.includes(name))?.[1] ?? '#9fb0d6'

/** Names come from files and agents: nothing of theirs may read as markup. */
export const esc = (value: string) => value.replace(/[<>&"]/g, ' ')
export const clip = (value: string, max: number) => (value.length > max ? `${value.slice(0, Math.max(1, max - 1))}…` : value)
/** How many characters of this size fit in a width, roughly. */
export const fits = (width: number, size = 12) => Math.max(4, Math.floor(width / (size * 0.55)))

export const t = (x: number, y: number, value: string, size = 12, fill = SOFT, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${esc(value)}</text>`
export const MID = 'text-anchor="middle"'
export const END = 'text-anchor="end"'
export const BOLD = 'font-weight="700"'
export const SEMI = 'font-weight="600"'

export const anim = (attribute: string, values: string, dur: number, begin = 0) =>
  `<animate attributeName="${attribute}" values="${values}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>`
const move = (type: string, values: string, dur: number) =>
  `<animateTransform attributeName="transform" type="${type}" values="${values}" dur="${dur}s" repeatCount="indefinite"/>`

export const dot = (x: number, y: number, color: string, r = 4.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" filter="url(#glow)"/>`

export const box = (x: number, y: number, w: number, h: number, color: string, live = false) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#0f1630" stroke="${color}" stroke-opacity="${live ? 1 : 0.45}" stroke-width="${live ? 2 : 1.2}"${live ? ' filter="url(#glow)"' : ''}/>`

export const zone = (x: number, y: number, w: number, h: number, name: string, c: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${c}" fill-opacity="0.05" stroke="${c}" stroke-opacity="0.35"/><path d="M${x} ${y + 28}V${y + 14}Q${x} ${y} ${x + 14} ${y}H${x + 28}M${x + w - 28} ${y + h}H${x + w - 14}Q${x + w} ${y + h} ${x + w} ${y + h - 14}V${y + h - 28}" fill="none" stroke="${c}" stroke-width="2.5" filter="url(#glow)"/>${t(x + 16, y + 22, name, 12, c, SEMI)}`

/** A connection. Light travels along it only while the receiving end is working. */
export const wire = (d: string, state: 'pending' | 'running' | 'done') => {
  const c = state === 'running' ? NEON.running : state === 'done' ? NEON.done : '#3a4770'
  const flow =
    state === 'running'
      ? `<path d="${d}" fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="3" stroke-dasharray="8 14">${anim('stroke-dashoffset', '22;0', 0.7)}</path>` +
        [0, 0.45, 0.9]
          .map(b => `<circle r="5" fill="#fff" filter="url(#glow)" opacity="0"><set attributeName="opacity" to="1" begin="${b}s"/><animateMotion path="${d}" dur="1.35s" begin="${b}s" repeatCount="indefinite"/></circle>`)
          .join('')
      : ''

  return `<path d="${d}" fill="none" stroke="${c}" stroke-width="7" opacity="0.12"/><path d="${d}" fill="none" stroke="${c}" stroke-width="1.8"${state === 'pending' ? ' stroke-dasharray="3 6"' : ''}/>${flow}`
}

/** The agent: a small droid whose visor carries the model colour. Drawn around (0,0). */
export const droid = (color: string, live: boolean) =>
  `<g>${live ? move('translate', '0 0;0 -4;0 0', 1.2) : ''}<path d="M0 -15v-6" stroke="${color}" stroke-width="1.5"/><circle cy="-23" r="2.5" fill="${color}">${live ? anim('opacity', '1;0.2;1', 0.6) : ''}</circle><rect x="-13" y="-15" width="26" height="20" rx="8" fill="#161d33" stroke="${color}" stroke-width="1.8"/><rect x="-8" y="-9" width="16" height="6" rx="3" fill="${color}" filter="url(#glow)">${live ? anim('width', '16;6;16', 1.4) : ''}</rect><path d="M-9 9h18l3 9h-24z" fill="#161d33" stroke="${color}" stroke-width="1.8"/></g>`

type Icon = (c: string, live: boolean) => string
const calendar: Icon = (c, live) =>
  `<rect x="-20" y="-15" width="40" height="34" rx="5" fill="none" stroke="${c}" stroke-width="2"/><path d="M-20 -8H20M-10 -20v9M10 -20v9" stroke="${c}" stroke-width="2"/>${[0, 1, 2, 3, 4, 5]
    .map(i => `<rect x="${-15 + (i % 3) * 11}" y="${-4 + Math.floor(i / 3) * 10}" width="8" height="7" rx="1.5" fill="${c}" opacity="0.3">${live ? anim('opacity', '0.15;1;0.15', 1.8, i * 0.3) : ''}</rect>`)
    .join('')}`
const sheetIcon: Icon = (c, live) =>
  `<rect x="-17" y="-18" width="34" height="38" rx="5" fill="none" stroke="${c}" stroke-width="2"/><path d="M-10 -9h20M-10 -2h13" stroke="${c}" stroke-width="2" opacity="0.7"/><path d="M-9 10l6 6 12-13" fill="none" stroke="${c}" stroke-width="3" stroke-dasharray="28">${live ? anim('stroke-dashoffset', '28;0;0;28', 2) : ''}</path>`
const gears: Icon = (c, live) =>
  [[-7, -3, 13, 1], [13, 10, 9, -1]]
    .map(([x, y, r, dir]) => `<g transform="translate(${x} ${y})"><g><circle r="${r}" fill="none" stroke="${c}" stroke-width="5" stroke-dasharray="${(r! * Math.PI) / 8} ${(r! * Math.PI) / 8}"/><circle r="${r! - 4}" fill="none" stroke="${c}" stroke-width="2"/>${live ? move('rotate', `0;${360 * dir!}`, r! / 3.5) : ''}</g></g>`)
    .join('')
const phone: Icon = (c, live) =>
  `<rect x="-13" y="-22" width="26" height="44" rx="6" fill="none" stroke="${c}" stroke-width="2"/><path d="M-4 -18h8M-5 17h10" stroke="${c}" stroke-width="2"/><g>${live ? move('translate', '0 14;0 0;0 0;0 14', 2.4) : ''}<rect x="-9" y="-8" width="18" height="15" rx="3" fill="${c}" opacity="0.35"/><path d="M-5 -3h10M-5 2h6" stroke="${c}" stroke-width="1.8"/></g>`
const lens: Icon = (c, live) =>
  `<path d="M-19 -14h24M-19 -6h34M-19 2h20M-19 10h30" stroke="${c}" stroke-width="2" opacity="0.45"/><g>${live ? move('translate', '-8 -8;12 -2;-4 8;-8 -8', 3.2) : ''}<circle r="10" fill="#0b1020" fill-opacity="0.6" stroke="${c}" stroke-width="2.5"/><path d="M7 7l9 9" stroke="${c}" stroke-width="4" stroke-linecap="round"/></g>`

export const ICON: Record<Role, Icon> = {
  planejador: calendar,
  pesquisador: lens,
  arquiteto: gears,
  designer: phone,
  desenvolvedor: gears,
  testador: lens,
  revisor: lens,
  documentador: sheetIcon,
}

/** The latest run still working, else the latest. */
export const worker = (runs: Run[]) => runs.filter(r => r.status === 'running').at(-1) ?? runs.at(-1)

const DEFS = `<defs><filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter><pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#141c36"/></pattern></defs>`

/** One image per block: a drawing restarts its animation whenever its source changes. */
export const sheet = (size: Size, body: string): Drawing => {
  const width = Math.round(size.width)
  const height = Math.round(size.height)

  return {
    width,
    height,
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="ui-sans-serif,system-ui">${DEFS}<rect width="${width}" height="${height}" rx="14" fill="#070b18"/><rect width="${width}" height="${height}" rx="14" fill="url(#grid)"/>${body}</svg>`,
  }
}
