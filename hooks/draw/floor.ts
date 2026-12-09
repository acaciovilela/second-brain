import type { Plan, Role, Run, Task } from '../../types'
import { ROLES } from '../company'
import { agentsOf, currentPhase, isVerifier, keyOf, statusOf } from '../plan'
import { BOLD, ICON, INK, MID, MUTED, NEON, SEMI, VIOLET, anim, box, clip, dot, droid, fits, modelColor, sheet, t, wire, worker, zone } from './svg'
import type { Size, State } from './svg'

const STAFF = Object.keys(ROLES) as Role[]

/**
 * The company: eight desks, snaking left to right and back. Nothing here changes on every
 * tool call, so the animation keeps its rhythm. `onlyActive` is the narrow pane's version.
 */
export const floor = (plan: Plan, runs: Run[], size: Size, onlyActive = false) => {
  const phase = (currentPhase(plan, runs) ?? plan.phases.at(-1))?.n
  const tasks = plan.tasks.filter(task => task.phase === phase)
  const taskOf = (run: Run) => plan.tasks.find(task => keyOf(task) === run.key)
  const status = (task: Task) => statusOf(task, runs, plan.tasks)

  const desks = STAFF.map(role => {
    const mine = runs.filter(r => r.role === role && r.phase === phase)
    const run = worker(mine)
    const owned = tasks.filter(task => task.role === role)
    const queued = owned.filter(task => status(task) === 'pending')
    const task = run ? taskOf(run) : queued[0] ?? owned.at(-1)
    const working = mine.filter(r => r.status === 'running').length
    const others = working || mine.length
    const state: State = run?.status === 'running' ? 'running' : run?.verdict === 'reprovado' || run?.status === 'failed' ? 'failed' : run || (owned.length && owned.every(x => status(x) === 'done')) ? 'done' : 'pending'
    const waits = task?.deps.filter(d => plan.tasks.some(x => x.n === d && status(x) !== 'done')) ?? []
    const doing =
      state === 'running' ? (working > 1 ? `${working} tarefas em paralelo` : 'trabalhando')
      : run?.verdict === 'reprovado' ? 'reprovou'
      : run?.verdict === 'aprovado' ? 'aprovou'
      : state === 'failed' ? 'falhou'
      : state === 'done' ? 'entregou'
      : !owned.length ? 'sem tarefa'
      : waits.length ? `aguarda ${waits.map(d => `T${d}`).join(', ')}`
      : `na fila: ${queued.length}`
    const model = run?.model ?? ROLES[role].models[task?.level ?? 'normal']

    return { role, run, task, state, doing, model, extra: others > 1 ? others - 1 : 0, isFree: !run && !owned.length }
  })

  const shown = onlyActive ? desks.filter(d => d.state === 'running') : desks
  const { width: W, height: H } = size
  let s = zone(0, 0, W, H, onlyActive ? 'Trabalhando agora' : 'Empresa · quem trabalha agora', VIOLET)
  if (!shown.length) return sheet(size, s + t(W / 2, H / 2 + 8, 'Ninguém trabalhando agora', 12, MUTED, MID))

  const perRow = onlyActive ? Math.max(1, Math.min(shown.length, Math.floor(W / 170))) : 4
  const rows = Math.ceil(shown.length / perRow)
  const inner = W - 48
  const room = H - 40 - 16
  const CW = Math.min(184, (inner - (perRow - 1) * 16) / perRow)
  const CG = perRow > 1 ? Math.min(136, (inner - perRow * CW) / (perRow - 1)) : 0
  const CH = Math.max(96, Math.min(144, (room - (rows - 1) * 24) / rows))
  const RG = rows > 1 ? Math.max(16, Math.min(104, (room - rows * CH) / (rows - 1))) : 0
  const left = (W - perRow * CW - (perRow - 1) * CG) / 2
  const top = 40 + Math.max(0, (room - rows * CH - (rows - 1) * RG) / 2)
  // Every other row runs right to left, so the work snakes through the company.
  const at = (i: number) => {
    const row = Math.floor(i / perRow)
    const column = row % 2 ? perRow - 1 - (i % perRow) : i % perRow

    return { row, x: left + column * (CW + CG), y: top + row * (CH + RG) }
  }

  if (!onlyActive) {
    const link = (a: number, b: number, state: 'pending' | 'running' | 'done') => {
      const p = at(a)
      const q = at(b)
      if (p.row === q.row) {
        const y = p.y + CH / 2
        if (Math.abs(a - b) === 1) return wire(q.x > p.x ? `M${p.x + CW} ${y}H${q.x}` : `M${p.x} ${y}H${q.x + CW}`, state)
        // Not neighbours: arc over the desks between them.
        const edge = p.row ? p.y + CH : p.y
        const bend = p.row ? edge + 20 : edge - 20

        return wire(`M${p.x + CW / 2} ${edge}C${p.x + CW / 2} ${bend} ${q.x + CW / 2} ${bend} ${q.x + CW / 2} ${edge}`, state)
      }
      const down = q.y > p.y
      const from = { x: p.x + CW / 2, y: down ? p.y + CH : p.y }
      const to = { x: q.x + CW / 2 + (p.x === q.x ? 0 : p.x < q.x ? -24 : 24), y: down ? q.y : q.y + CH }
      const lean = down ? RG * 0.8 : -RG * 0.8

      return wire(`M${from.x} ${from.y}C${from.x} ${from.y + lean} ${to.x} ${to.y - lean} ${to.x} ${to.y}`, state)
    }
    // Who hands work to whom, read from the dependencies between their tasks.
    const handoffs = new Map<string, 'running' | 'done'>()
    for (const task of tasks) {
      for (const dep of task.deps) {
        const source = plan.tasks.find(x => x.n === dep)
        if (!task.role || !source?.role || source.role === task.role || status(source) !== 'done') continue
        const key = `${STAFF.indexOf(source.role)}-${STAFF.indexOf(task.role)}`
        if (status(task) === 'running') handoffs.set(key, 'running')
        else if (status(task) === 'done' && !handoffs.has(key)) handoffs.set(key, 'done')
      }
    }
    // Checks the plan does not list: a built task goes from its builder to the tester and the reviewer, and back when rejected.
    for (const task of tasks) {
      if (!task.role || isVerifier(task.role)) continue
      for (const run of agentsOf(task, runs).filter(r => isVerifier(r.role))) {
        const a = STAFF.indexOf(task.role)
        const b = STAFF.indexOf(run.role!)
        const lit = run.status === 'running' ? 'running' : 'done'
        if (run.status === 'running' || run.status === 'done') handoffs.set(`${a}-${b}`, handoffs.get(`${a}-${b}`) === 'running' ? 'running' : lit)
        if (run.verdict === 'reprovado' && status(task) === 'running') handoffs.set(`${b}-${a}`, 'running')
      }
    }
    for (let i = 0; i < STAFF.length - 1; i++) if (!handoffs.has(`${i}-${i + 1}`)) s += link(i, i + 1, 'pending')
    // Lit ones last, so they stay on top.
    for (const [key, state] of [...handoffs].sort((a, b) => Number(a[1] === 'running') - Number(b[1] === 'running'))) {
      const [a, b] = key.split('-').map(Number)
      s += link(a!, b!, state)
    }
  }

  shown.forEach((desk, i) => {
    const { x, y } = at(i)
    const live = desk.state === 'running'
    const color = NEON[desk.state]
    const art = CH - 68
    const k = Math.min(1.15, Math.max(0.5, art / 60))
    const cy = y + 28 + art / 2
    const model = modelColor(desk.model)
    const label = desk.isFree ? 'livre' : desk.task ? `T${desk.task.n} ${desk.task.name}` : `T${desk.run?.task}`
    let card = box(x, y, CW, CH, color, live)
    if (live) card += `<rect x="${x + 8}" width="${CW - 16}" height="2" fill="${color}" opacity="0.5">${anim('y', `${y + 8};${y + CH - 44};${y + 8}`, 2.6)}</rect>`
    card += t(x + 12, y + 20, clip(ROLES[desk.role].title, fits(CW - 52)), 12, INK, BOLD) + dot(x + CW - 14, y + 16, model, 4)
    if (desk.extra) card += t(x + CW - 24, y + 20, `+${desk.extra}`, 11, color, 'text-anchor="end"')
    card += `<g transform="translate(${x + CW * 0.3} ${cy + 4 * k}) scale(${k})">${droid(model, live)}</g>`
    card += `<g transform="translate(${x + CW * 0.68} ${cy}) scale(${k * 0.9})" opacity="${desk.state === 'pending' ? 0.45 : 1}">${ICON[desk.role](color, live)}</g>`
    card += t(x + CW / 2, y + CH - 28, clip(label, fits(CW - 16)), 12, INK, `${MID} ${SEMI}`) + t(x + CW / 2, y + CH - 12, clip(desk.doing, fits(CW - 16, 11)), 11, live || desk.state === 'failed' ? color : MUTED, MID)
    s += desk.isFree ? `<g opacity="0.5">${card}</g>` : card
  })

  return sheet(size, s)
}
