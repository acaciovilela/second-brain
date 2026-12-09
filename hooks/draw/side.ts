import type { Entry, Mode, Plan, Release, Run, Sector } from '../../types'
import { ROLES } from '../company'
import { phaseKey } from '../gates'
import { currentPhase, noteKey, statusOf } from '../plan'
import { BOLD, CYAN, END, INK, LILAC, MUTED, NEON, SEMI, SOFT, VIOLET, anim, box, clip, dot, droid, fits, modelColor, sheet, t, zone } from './svg'
import type { Size } from './svg'

const SECTOR: Record<Sector, string> = { plano: 'plano', desenho: 'desenho', construcao: 'construção', verificacao: 'verificação', entrega: 'entrega' }
const KIND: Record<Entry['kind'], string> = { start: NEON.running, done: NEON.done, fail: NEON.failed, info: LILAC }

const clock = (at: number) => new Date(at).toTimeString().slice(0, 5)

/** The side column: what runs now, what comes next, what happened and what was learned. */
export const side = (plan: Plan, runs: Run[], activity: Entry[], notes: Record<string, string>, release: Release, mode: Mode, size: Size) => {
  const { width: W, height: H } = size
  const L = 16
  const R = W - 16
  const room = W - 32
  const G = H >= 800 ? 28 : 16
  const bottom = H - 12
  const phase = currentPhase(plan, runs) ?? plan.phases.at(-1)
  const tasks = plan.tasks.filter(task => task.phase === phase?.n)
  const status = (n: number) => statusOf(plan.tasks.find(x => x.n === n)!, runs, plan.tasks)
  const isOn = mode.active !== 'off'
  let s = zone(0, 0, W, H, '', VIOLET)
  let y = 28
  s += `<circle cx="${L + 4}" cy="${y - 4}" r="4.5" fill="${isOn ? NEON.done : NEON.pending}" filter="url(#glow)">${isOn ? anim('opacity', '1;0.4;1', 2) : ''}</circle>`
  s += t(L + 18, y, isOn ? 'Empresa ligada' : 'Empresa desligada', 12, INK, SEMI)
  const flags = [mode.active === 'once' ? 'este pedido' : isOn ? 'sessão' : '', mode.max ? '--max' : '', mode.direct ? '--direto' : ''].filter(Boolean).join(' · ')
  const level = phase ? release[phaseKey(phase)] ?? 0 : 0
  s += t(R, y, flags, 11, MUTED, END)
  if (isOn && phase) s += t(L + 18, y + 17, `fase ${phase.n}: ${level} de 3 pausas liberadas`, 11, MUTED)
  y += isOn ? 44 : 28

  const head = (title: string, aside: string, color: string) => {
    s += t(L, y, title, 13, INK, BOLD) + t(R, y, aside, 11, color, END)
    y += 12
  }
  const item = (color: string, title: string, detail: string, dim = false) => {
    y += 12
    s += dot(L + 4, y - 4, color, 4) + t(L + 18, y, clip(title, fits(room - 24 - detail.length * 6)), 12, dim ? MUTED : INK) + t(R, y, detail, 11, MUTED, END)
    y += 10
  }
  /** A section only when its heading and one row fit above what is reserved below it. */
  const section = <T>(title: string, aside: string, color: string, rows: T[], draw: (row: T) => void, most: number, reserve = 0) => {
    const fit = Math.max(0, Math.min(most, rows.length, Math.floor((bottom - reserve - y - G - 12) / 22)))
    if (!fit) return
    y += G
    head(title, aside, color)
    rows.slice(0, fit).forEach(draw)
  }

  const running = runs.filter(r => r.status === 'running')
  head('Em execução', `${running.length} ${running.length === 1 ? 'agente' : 'agentes'}`, running.length ? NEON.running : MUTED)
  const cards = Math.max(1, Math.floor((bottom - y - 180) / 86))
  for (const run of running.slice(0, cards)) {
    const color = modelColor(run.model)
    s += box(L, y, room, 78, NEON.running, true) + `<g transform="translate(${L + 24} ${y + 40}) scale(0.9)">${droid(color, true)}</g>`
    const chars = fits(room - 56, 11)
    s += t(L + 48, y + 19, clip(`${run.role ? ROLES[run.role].title : 'agente'} · T${run.task}`, fits(room - 56)), 12, INK, BOLD)
    s += t(L + 48, y + 36, clip(`${run.model} · ${run.calls} ações${run.tokens ? ` · ${Math.round(run.tokens / 1000)}k` : ''}`, chars), 11, color)
    s += t(L + 48, y + 52, clip(run.activity, chars), 11, SOFT, 'font-family="ui-monospace,monospace"')
    s += t(L + 48, y + 68, clip(run.skills.length ? `skill: ${run.skills.join(', ')}` : run.reason, chars), 11, LILAC)
    y += 86
  }
  if (running.length > cards) item(NEON.running, `mais ${running.length - cards} em execução`, '')
  if (!running.length) item(NEON.pending, 'Nenhum agente trabalhando', '', true)

  const open = tasks.filter(task => status(task.n) !== 'done')
  const current = open.find(task => task.role)?.role
  const sector = current ? ROLES[current].sector : undefined
  const inSector = tasks.filter(task => task.role && ROLES[task.role].sector === sector)
  if (sector) {
    section(`Setor: ${SECTOR[sector]}`, `${inSector.filter(x => status(x.n) === 'done' || status(x.n) === 'review').length} de ${inSector.length}`, NEON.done, inSector, task => {
      item(NEON[status(task.n)], `T${task.n} ${task.name}`, task.commit?.slice(0, 7) ?? (status(task.n) === 'rework' ? 'retrabalho' : status(task.n) === 'review' ? 'em conferência' : ''))
    }, 3)
  }
  const next = open.filter(task => status(task.n) === 'pending' && !inSector.includes(task))
  section('Próximas', `${next.length} na fila`, MUTED, next, task => {
    const waits = task.deps.filter(d => status(d) !== 'done')
    item(NEON.pending, `T${task.n} ${task.name}`, waits.length ? `espera ${waits.map(d => `T${d}`).join(', ')}` : '', true)
  }, 2)

  const events = [...activity].reverse()
  const memories = plan.tasks.filter(task => notes[noteKey(task)] !== undefined).sort((a, b) => b.n - a.n)
  // Activity gives way first, keeping room for at least one memory.
  section('Atividade', 'recente', CYAN, events, e => item(KIND[e.kind], e.text, clock(e.at)), 5, memories.length ? G + 34 : 0)
  section('Cofre de memória', `${memories.length} ${memories.length === 1 ? 'memória' : 'memórias'}`, LILAC, memories, task => {
    item(VIOLET, `T${task.n}: ${notes[noteKey(task)]!.replace(/[#*`_|\s]+/g, ' ').trim()}`, '')
  }, 5)

  return sheet(size, s)
}
