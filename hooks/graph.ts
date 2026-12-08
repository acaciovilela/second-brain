import type { Run, Task } from '../types'
import { agentsOf, statusOf } from './plan'

export const W = 760
type Status = 'pending' | 'running' | 'done' | 'failed' | 'rework'
export const NEON: Record<Status, string> = { pending: '#4b5a7a', running: '#ffcf33', done: '#2dfcae', failed: '#ff3d6e', rework: '#ff3d6e' }
export const STATE: Record<Status, string> = { pending: 'na fila', running: 'em execução', done: 'entregue', failed: 'falhou', rework: 'retrabalho' }
export const MODEL_COLOR: Record<string, string> = { haiku: '#22f0ff', sonnet: '#5b8cff', opus: '#d15bff' }

const ACCENTS = ['#22f0ff', '#ff4fd8', '#a6ff4d', '#ffcf33', '#5b8cff']
const COLUMNS = 4
const ROW = 150

type Pod = { x: number; y: number; accent: string }

/** One zone per area, stacked under the command row, four pods to a line. */
const layout = (tasks: Task[]) => {
  const pods = new Map<number, Pod>()
  const zones: { name: string; y: number; h: number; color: string }[] = []
  let top = 244
  ;[...new Set(tasks.map(t => t.area))].forEach((name, i) => {
    const mine = tasks.filter(t => t.area === name)
    const color = ACCENTS[i % ACCENTS.length]!
    mine.forEach((task, k) => pods.set(task.n, { x: 107 + (k % COLUMNS) * 182, y: top + 90 + Math.floor(k / COLUMNS) * ROW, accent: color }))
    const h = 34 + Math.ceil(mine.length / COLUMNS) * ROW
    zones.push({ name, y: top, h, color })
    top += h + 14
  })

  return { pods, zones, height: Math.max(244, top) }
}

export const heightOf = (tasks: Task[]) => layout(tasks).height

export const esc = (value: string) => value.replace(/[<>&"]/g, ' ')

const text = (x: number, y: number, value: string, size: number, fill: string, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" ${extra}>${esc(value)}</text>`

const anim = (attribute: string, values: string, dur: number, begin = 0) =>
  `<animate attributeName="${attribute}" values="${values}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>`

const move = (type: string, values: string, dur: number, begin = 0) =>
  `<animateTransform attributeName="transform" type="${type}" values="${values}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>`

/** One icon per kind of work, drawn around (0,0) and animated only while it runs. */
const ICONS: Record<number, (c: string, live: boolean) => string> = {
  // Booking: calendar whose slots get taken one by one.
  1: (c, live) => {
    const slots = [0, 1, 2, 3, 4, 5]
      .map(i => `<rect x="${-15 + (i % 3) * 11}" y="${-4 + Math.floor(i / 3) * 10}" width="8" height="7" rx="1.5" fill="${c}" opacity="0.25">${live ? anim('opacity', '0.15;1;0.15', 1.8, i * 0.3) : ''}</rect>`)
      .join('')

    return `<rect x="-20" y="-15" width="40" height="34" rx="5" fill="none" stroke="${c}" stroke-width="2"/><path d="M-20 -8H20M-10 -20v9M10 -20v9" stroke="${c}" stroke-width="2"/>${slots}`
  },
  // Proposals: a card waiting for the confirmation tick.
  2: (c, live) =>
    `<rect x="-17" y="-18" width="34" height="38" rx="5" fill="none" stroke="${c}" stroke-width="2"/><path d="M-10 -9h20M-10 -2h13" stroke="${c}" stroke-width="2" opacity="0.7"/><path d="M-9 10l6 6 12-13" fill="none" stroke="${c}" stroke-width="3" stroke-dasharray="28">${live ? anim('stroke-dashoffset', '28;0;0;28', 2) : ''}</path>`,
  // Tools: two meshed gears.
  3: (c, live) => {
    const gear = (x: number, y: number, r: number, dir: number) =>
      `<g transform="translate(${x} ${y})"><g><circle r="${r}" fill="none" stroke="${c}" stroke-width="5" stroke-dasharray="${(r * Math.PI) / 8} ${(r * Math.PI) / 8}"/><circle r="${r - 4}" fill="none" stroke="${c}" stroke-width="2"/>${live ? move('rotate', `0;${360 * dir}`, r / 3.5) : ''}</g></g>`

    return gear(-7, -3, 13, 1) + gear(13, 10, 9, -1)
  },
  // App card: a phone receiving a card from below.
  4: (c, live) =>
    `<rect x="-13" y="-22" width="26" height="44" rx="6" fill="none" stroke="${c}" stroke-width="2"/><path d="M-4 -18h8M-5 17h10" stroke="${c}" stroke-width="2"/><g>${live ? move('translate', '0 14;0 0;0 0;0 14', 2.4) : ''}<rect x="-9" y="-8" width="18" height="15" rx="3" fill="${c}" opacity="0.35"/><path d="M-5 -3h10M-5 2h6" stroke="${c}" stroke-width="1.8"/></g>`,
  // Review: a lens sweeping over lines of code.
  5: (c, live) =>
    `<path d="M-19 -14h24M-19 -6h34M-19 2h20M-19 10h30" stroke="${c}" stroke-width="2" opacity="0.45"/><g>${live ? move('translate', '-8 -8;12 -2;-4 8;-8 -8', 3.2) : ''}<circle r="10" fill="#0b1020" fill-opacity="0.6" stroke="${c}" stroke-width="2.5"/><path d="M7 7l9 9" stroke="${c}" stroke-width="4" stroke-linecap="round"/></g>`,
}

/** The icon follows the area's wording; anything else gets the card. */
export const icon = (area: string, color: string, live: boolean) => {
  const kind = /back|api|tool|infra|dados/i.test(area) ? 3 : /front|app|tela|ui|mobile/i.test(area) ? 4 : /qual|review|revis|test/i.test(area) ? 5 : /plan|agenda|doc/i.test(area) ? 1 : 2

  return ICONS[kind]!(color, live)
}

/** The agent: a small droid whose visor carries the model colour. */
const droid = (x: number, y: number, color: string, live: boolean) =>
  `<g transform="translate(${x} ${y})"><g>${live ? move('translate', '0 0;0 -4;0 0', 1.2) : move('translate', '0 0;0 -1.5;0 0', 4)}<path d="M0 -15v-6" stroke="${color}" stroke-width="1.5"/><circle cy="-23" r="2.5" fill="${color}">${live ? anim('opacity', '1;0.2;1', 0.6) : ''}</circle><rect x="-13" y="-15" width="26" height="20" rx="8" fill="#161d33" stroke="${color}" stroke-width="1.8"/><rect x="-8" y="-9" width="16" height="6" rx="3" fill="${color}" filter="url(#glow)">${live ? anim('width', '16;6;16', 1.4) : ''}</rect><path d="M-9 9h18l3 9h-24z" fill="#161d33" stroke="${color}" stroke-width="1.8"/></g></g>`

const zone = (x: number, y: number, w: number, h: number, name: string, c: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${c}" fill-opacity="0.05" stroke="${c}" stroke-opacity="0.35"/><path d="M${x} ${y + 28}V${y + 14}Q${x} ${y} ${x + 14} ${y}H${x + 28}M${x + w - 28} ${y + h}H${x + w - 14}Q${x + w} ${y + h} ${x + w} ${y + h - 14}V${y + h - 28}" fill="none" stroke="${c}" stroke-width="2.5" filter="url(#glow)"/><text x="${x + 16}" y="${y + 22}" font-size="12" font-weight="600" fill="${c}">${esc(name)}</text>`

const conduit = (a: Pod, b: Pod) => {
  // Same line: dip under both pods. Otherwise leave one edge and enter the facing one.
  if (a.y === b.y) return `M${a.x + 26} ${a.y + 34}C${a.x + 26} ${a.y + 98} ${b.x - 26} ${b.y + 98} ${b.x - 26} ${b.y + 34}`
  const from = b.y > a.y ? a.y + 34 : a.y - 56
  const to = b.y > a.y ? b.y - 56 : b.y + 34
  const middle = (from + to) / 2

  return `M${a.x} ${from}C${a.x} ${middle} ${b.x} ${middle} ${b.x} ${to}`
}

export const graph = (tasks: Task[], agents: Run[], notes = 0) => {
  const { pods: spots, zones: areas, height: H } = layout(tasks)
  const links = tasks.flatMap(task =>
    task.deps.map(dep => {
      const source = tasks.find(t => t.n === dep)!
      const path = conduit(spots.get(dep)!, spots.get(task.n)!)
      const live = statusOf(task, agents, tasks) === 'running'
      const fed = statusOf(source, agents, tasks) === 'done'
      const color = live ? NEON.running : fed ? NEON.done : '#2a3556'
      // Data only travels from work already delivered.
      const packets = live
        ? [0, 0.7, 1.4]
            .map(begin => `<circle r="3.5" fill="#fff" filter="url(#glow)" opacity="0"><set attributeName="opacity" to="1" begin="${begin}s"/><animateMotion path="${path}" dur="2.1s" begin="${begin}s" repeatCount="indefinite"/></circle>`)
            .join('')
        : ''

      return `<path d="${path}" fill="none" stroke="${color}" stroke-width="6" opacity="0.14"/><path d="${path}" fill="none" stroke="${color}" stroke-width="1.6"${fed ? '' : ' stroke-dasharray="3 6"'}>${live ? anim('stroke-width', '1.6;3;1.6', 1.4) : ''}</path>${packets}`
    }),
  )

  const pods = tasks.map(task => {
    const { x, y, accent } = spots.get(task.n)!
    const status = statusOf(task, agents, tasks)
    const live = status === 'running'
    const mine = agentsOf(task, agents)
    const worker = mine.filter(a => a.status === 'running').at(-1) ?? mine.at(-1)
    const model = worker ? (MODEL_COLOR[worker.model] ?? '#9fb0d6') : '#4b5a7a'
    const color = NEON[status]
    const scan = live
      ? `<rect x="${x - 58}" width="116" height="2" fill="${color}" opacity="0.6">${anim('y', `${y - 52};${y + 20};${y - 52}`, 2.6)}</rect>`
      : ''
    const progress = live
      ? `<rect y="${y + 26}" width="32" height="3" rx="1.5" fill="${color}">${anim('x', `${x - 52};${x + 20};${x - 52}`, 1.8)}</rect>`
      : status === 'pending'
        ? ''
        : `<rect x="${x - 52}" y="${y + 26}" width="104" height="3" rx="1.5" fill="${color}"/>`
    const tag = worker
      ? `<rect x="${x - 34}" y="${y + 56}" width="68" height="16" rx="8" fill="${model}" fill-opacity="0.18" stroke="${model}"/>${text(x, y + 68, worker.model, 10, model)}`
      : text(x, y + 68, 'sem agente', 10, '#6c7a9c')
    const check = status === 'done'
      ? `<circle cx="${x + 54}" cy="${y - 50}" r="9" fill="#0b1020" stroke="${color}" stroke-width="2"/><path d="M${x + 50} ${y - 50}l3 3 6-6" stroke="${color}" stroke-width="2" fill="none"/>`
      : status === 'failed' || status === 'rework'
        ? `<circle cx="${x + 54}" cy="${y - 50}" r="9" fill="${color}">${anim('opacity', '1;0.3;1', 0.8)}</circle><path d="M${x + 50} ${y - 54}l8 8M${x + 58} ${y - 54}l-8 8" stroke="#0b1020" stroke-width="2"/>`
        : ''

    return `<g><title>T${task.n} ${esc(task.name)}: ${esc(task.makes)} (${STATE[status]})</title><rect x="${x - 62}" y="${y - 56}" width="124" height="90" rx="12" fill="#0f1630" stroke="${color}" stroke-width="${live ? 2 : 1.2}"${live ? ' filter="url(#glow)"' : ''}/>${scan}<ellipse cx="${x - 22}" cy="${y + 16}" rx="20" ry="4" fill="${accent}" opacity="0.25"/>${worker ? droid(x - 28, y - 6, model, live) : `<circle cx="${x - 28}" cy="${y - 10}" r="14" fill="none" stroke="#4b5a7a" stroke-dasharray="3 4"/>`}<g transform="translate(${x + 24} ${y - 14})" opacity="${status === 'pending' ? 0.45 : 1}">${icon(task.area, color, live)}</g>${progress}${text(x, y + 49, task.name.length > 24 ? `${task.name.slice(0, 23)}…` : task.name, 12, '#eaf0ff', 'font-weight="600"')}${tag}${check}</g>`
  })

  const done = tasks.filter(t => statusOf(t, agents, tasks) === 'done').length
  const busy = agents.filter(a => a.status === 'running').length
  const ring = 2 * Math.PI * 34

  // Coordination: the core that hands out work, with one satellite per task.
  const satellites = tasks.map((task, i) => {
    const angle = (i / tasks.length) * 2 * Math.PI

    return `<circle cx="${Math.round(48 * Math.cos(angle))}" cy="${Math.round(48 * Math.sin(angle))}" r="3.5" fill="${NEON[statusOf(task, agents, tasks)]}"/>`
  }).join('')
  const core = `<g><title>Coordenação: distribui e confere as tarefas</title><g transform="translate(101 138)"><circle r="48" fill="none" stroke="#7c5cff" stroke-opacity="0.35" stroke-dasharray="2 6"/><g>${move('rotate', '0;360', busy ? 14 : 40)}${satellites}</g><circle r="34" fill="#0f1630" stroke="#2a3556" stroke-width="5"/><circle r="34" fill="none" stroke="${NEON.done}" stroke-width="5" stroke-dasharray="${(done / (tasks.length || 1)) * ring} ${ring}" transform="rotate(-90)" filter="url(#glow)"/>${text(0, 3, `${done}/${tasks.length}`, 18, '#eaf0ff', 'font-weight="700"')}${text(0, 17, 'prontas', 9, '#8fa0c8')}</g>${text(101, 205, 'Coordenação', 12, '#eaf0ff', 'font-weight="600"')}</g>`

  // Memory vault: server blades that blink for what has been learned.
  const blades = [0, 1, 2, 3]
    .map(i => `<rect x="526" y="${330 + i * 24}" width="90" height="18" rx="4" fill="#0f1630" stroke="#7c5cff"/><path d="M552 ${339 + i * 24}h54" stroke="#2a3556" stroke-width="3"/><circle cx="538" cy="${339 + i * 24}" r="3" fill="${i < notes ? '#2dfcae' : '#4b5a7a'}">${i < notes ? anim('opacity', '1;0.3;1', 2, i * 0.4) : ''}</circle>`)
    .join('')
  const energy = `<g transform="translate(674 366)"><circle r="26" fill="none" stroke="#7c5cff" stroke-opacity="0.3" stroke-width="2"/><circle r="26" fill="none" stroke="#7c5cff" stroke-width="2.5" stroke-dasharray="30 134">${move('rotate', '0;360', 5)}</circle><path d="M3 -15l-11 18h7l-3 12 11-18h-7z" fill="#ffcf33" filter="url(#glow)">${anim('opacity', '1;0.55;1', 2.5)}</path></g>`
  const vault = `<g transform="translate(-143 -250)">${blades}${text(571, 446, `${notes} memórias`, 11, '#c3ceea')}${energy}${text(674, 446, 'energia', 11, '#c3ceea')}</g>`

  const legend = Object.entries(MODEL_COLOR)
    .map(([name, color], i) => `<circle cx="${556 + i * 70}" cy="25" r="5" fill="${color}" filter="url(#glow)"/><text x="${567 + i * 70}" y="29" font-size="11" fill="#c3ceea">${name}</text>`)
    .join('')

  const defs = `<defs><filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter><pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#1a2340" stroke-width="1"/></pattern></defs>`

  const zones = [
    zone(16, 48, 170, 182, 'Comando', '#7c5cff'),
    zone(198, 48, 546, 182, 'Cofre de memória', '#7c5cff'),
    ...areas.map(a => zone(16, a.y, 728, a.h, a.name, a.color)),
  ].join('')

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="ui-sans-serif,system-ui">${defs}<rect width="${W}" height="${H}" rx="14" fill="#070b18"/><rect width="${W}" height="${H}" rx="14" fill="url(#grid)"/><text x="16" y="30" font-size="14" font-weight="700" fill="#eaf0ff">Escritório · <tspan fill="${busy ? NEON.running : NEON.done}">${busy} em execução</tspan></text>${legend}${zones}${links.join('')}${core}${pods.join('')}${vault}</svg>`
}
