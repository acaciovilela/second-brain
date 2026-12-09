import type { Mode, Plan, Release, Run, Sector } from '../../types'
import { ROLES } from '../company'
import { allowed } from '../gates'
import { isVerifier, statusOf } from '../plan'
import type { metrics } from '../records'
import { BOLD, INK, LILAC, MID, MODEL_COLOR, MUTED, NEON, box, clip, dot, fits, sheet, t, wire } from './svg'
import type { Size } from './svg'

export type Metrics = ReturnType<typeof metrics>

const SECTORS: [Sector, string][] = [
  ['plano', 'Plano'],
  ['desenho', 'Desenho'],
  ['construcao', 'Construção'],
  ['verificacao', 'Verificação'],
  ['entrega', 'Entrega'],
]

const count = (n: number) => (n < 1000 ? String(n) : n < 1_000_000 ? `${Math.round(n / 1000)}k` : `${(n / 1_000_000).toFixed(1)}M`)
const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0)

/** Progress and numbers on top; below, the five sectors of the current phase. */
export const header = (plan: Plan, m: Metrics, runs: Run[], release: Release, mode: Mode, size: Size) => {
  const W = size.width
  const phase = plan.phases.find(p => p.n === m.phase)
  const ring = 2 * Math.PI * 22
  let s = `<g transform="translate(42 34)"><circle r="22" fill="none" stroke="#2a3556" stroke-width="5"/><circle r="22" fill="none" stroke="${NEON.done}" stroke-width="5" stroke-dasharray="${(m.done / (m.total || 1)) * ring} ${ring}" transform="rotate(-90)" filter="url(#glow)"/>${t(0, 5, `${m.done}/${m.total}`, 13, INK, `${MID} ${BOLD}`)}</g>`
  const kpis: [string, string, string][] = [
    [String(m.active), 'agentes ativos', m.active ? NEON.running : INK],
    [count(m.tokens), 'tokens no projeto', INK],
    [`${percent(m.byModel.haiku + m.byModel.sonnet, m.tokens)}%`, 'haiku e sonnet', MODEL_COLOR.haiku],
    [String(m.rework), 'retrabalho', m.rework ? NEON.failed : INK],
  ]
  // The model legend sits on the right; the numbers fill what is left, most important first.
  const right = W - 128
  const shown = Math.min(kpis.length, Math.max(0, Math.floor((right - 300) / 104)))
  const step = Math.min(168, (right - 300) / (shown || 1))
  const left = right - shown * step
  kpis.slice(0, shown).forEach(([value, label, color], i) => {
    s += t(left + i * step, 32, value, 22, color, BOLD) + t(left + i * step, 50, label, 11, MUTED)
  })
  s += t(80, 30, clip(plan.project || 'Projeto', Math.min(24, fits(left - 92, 18))), 18, INK, BOLD)
  s += t(80, 50, clip(`fase ${plan.phases.findIndex(p => p.n === m.phase) + 1} de ${m.phases}${phase ? ` · ${phase.name}` : ''} · ${m.minutes} min`, Math.min(40, fits(left - 92, 12))), 12, MUTED)
  const models = (['haiku', 'sonnet', 'opus', 'fable'] as const).filter(name => name !== 'fable' || m.byModel.fable)
  models.forEach((name, i) => {
    s += dot(W - 112, 14 + i * 15, MODEL_COLOR[name], 4) + t(W - 100, 18 + i * 15, `${name} ${percent(m.byModel[name], m.tokens)}%`, 11)
  })

  const gap = 32
  const width = (W - 32 - 4 * gap) / 5
  let waiting = false
  SECTORS.forEach(([sector, name], i) => {
    const inPhase = plan.tasks.filter(task => task.phase === m.phase && task.role)
    const mine = inPhase.filter(task => ROLES[task.role!].sector === sector)
    const states = mine.map(task => statusOf(task, runs, plan.tasks))
    // Construction counts what is built; verification counts what the tester and the reviewer approved.
    const checked = sector === 'verificacao' ? inPhase.filter(task => !isVerifier(task.role)).map(task => statusOf(task, runs, plan.tasks)) : []
    const done = sector === 'construcao' ? states.filter(x => x === 'done' || x === 'review').length : states.filter(x => x === 'done').length
    // The plan sector has no task of its own: the plan existing is its delivery.
    const planned = sector === 'plano' && !mine.length && plan.tasks.length > 0
    const verifying = sector === 'verificacao' && checked.length > 0 && checked.some(x => x === 'review' || x === 'done')
    const state =
      states.some(x => x === 'running' || x === 'rework') || (sector === 'verificacao' && checked.some(x => x === 'review')) ? 'running'
      : planned || (mine.length && done === mine.length && sector !== 'verificacao') || (verifying && checked.every(x => x === 'done') && states.every(x => x === 'done')) ? 'done'
      : 'pending'
    const locked =
      !waiting && mode.active !== 'off' && phase !== undefined && state === 'pending' && (mine.length ? mine.map(task => task.role!) : checked.some(x => x === 'review') ? (['testador'] as const) : []).some(role => !allowed(role, phase, release, mode.direct).ok)
    waiting ||= locked
    const detail = locked ? 'aguardando você' : planned ? 'plano pronto' : verifying ? `${checked.filter(x => x === 'done').length}/${checked.length} conferidas` : mine.length ? `${done}/${mine.length} tarefas` : 'sem tarefas'
    const x = 16 + i * (width + gap)
    if (i) s += wire(`M${x - gap} 92H${x}`, state)
    s += box(x, 72, width, 40, locked ? LILAC : NEON[state], state === 'running')
    s += t(x + width / 2, 89, name, 12, INK, `${MID} ${BOLD}`) + t(x + width / 2, 104, clip(detail, fits(width, 11)), 11, locked ? LILAC : state === 'pending' ? MUTED : NEON[state], MID)
  })

  return sheet(size, s)
}
