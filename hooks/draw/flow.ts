import type { Phase, Plan, Run, Task } from '../../types'
import { ROLES } from '../company'
import { agentsOf, currentPhase, statusOf } from '../plan'
import { CYAN, INK, MID, MUTED, NEON, SEMI, anim, box, clip, dot, fits, modelColor, sheet, t, wire, worker, zone } from './svg'
import type { Size, State } from './svg'

type Node = { ids: number[]; title: string; detail: string; state: State; color: string }

const DETAIL: Partial<Record<State, string>> = { rework: 'retrabalho', review: 'em conferência' }

/**
 * The whole plan, phase by phase, left to right. The phase being worked on is opened into
 * its tasks and the dependencies between them; the others are a column of dots, one per task.
 */
export const flow = (plan: Plan, runs: Run[], size: Size) => {
  const current = currentPhase(plan, runs) ?? plan.phases.at(-1)
  const { width: W, height: H } = size
  const status = (task: Task) => statusOf(task, runs, plan.tasks)
  let s = zone(0, 0, W, H, `Plano · ${plan.phases.length} ${plan.phases.length === 1 ? 'fase' : 'fases'} · ${plan.tasks.length} tarefas`, CYAN)
  if (!current || !plan.tasks.length) return sheet(size, s + t(W / 2, H / 2 + 8, 'Sem tarefas', 12, MUTED, MID))

  const gap = W < 800 ? 10 : 16
  const others = plan.phases.length - 1
  const side = others ? Math.max(56, Math.min(132, (W - 24 - 380 - others * gap) / others)) : 0
  const room = W - 24 - others * (side + gap)
  const top = 36
  const space = H - top - 12
  let x = 12

  const phaseTasks = (phase: Phase) => plan.tasks.filter(task => task.phase === phase.n)
  const tone = (tasks: Task[]): State => {
    const states = tasks.map(status)
    if (states.some(x => x === 'running' || x === 'rework')) return 'running'
    if (states.some(x => x === 'review')) return 'review'

    return states.length && states.every(x => x === 'done') ? 'done' : 'pending'
  }

  plan.phases.forEach((phase, index) => {
    const tasks = phaseTasks(phase)
    const open = phase === current
    const w = open ? room : side
    const state = tone(tasks)
    const done = tasks.filter(task => status(task) === 'done').length
    const frame = open ? CYAN : NEON[state]
    s += `<rect x="${x}" y="${top - 4}" width="${w}" height="${space + 8}" rx="10" fill="${frame}" fill-opacity="${open ? 0.06 : 0.03}" stroke="${frame}" stroke-opacity="${open ? 0.7 : 0.3}"/>`
    s += t(x + 8, top + 12, clip(`${index + 1} ${phase.name}`, fits(w - 16, 11)), 11, open ? INK : MUTED, SEMI)
    s += t(x + 8, top + 27, `${done}/${tasks.length}`, 11, NEON[state === 'pending' ? 'pending' : state])
    if (index) s += wire(`M${x - gap} ${top + 8}H${x}`, state === 'running' ? 'running' : state === 'done' ? 'done' : 'pending')

    if (!open) {
      // One dot per task: the colour says where it stands.
      const step = 15
      const perRow = Math.max(1, Math.floor((w - 16) / step))
      tasks.forEach((task, i) => {
        const cx = x + 14 + (i % perRow) * step
        const cy = top + 46 + Math.floor(i / perRow) * step
        if (cy > top + space - 4) return
        const state = status(task)
        s += `<circle cx="${cx}" cy="${cy}" r="4.5" fill="${NEON[state]}" fill-opacity="${state === 'pending' ? 0.35 : 1}"${state === 'pending' ? '' : ' filter="url(#glow)"'}>${state === 'running' || state === 'review' ? anim('r', '3.5;6;3.5', 1.2) : ''}</circle>`
      })
    } else s += detail(tasks, x + 8, top + 36, room - 16, space - 36)
    x += w + gap
  })

  /** The open phase: its tasks in columns by depth, joined by what each one needs. */
  function detail(tasks: Task[], left: number, y0: number, w: number, h: number) {
    let out = ''
    const depths = new Map<number, number>()
    const depth = (task: Task, seen: Set<number>): number => {
      const known = depths.get(task.n)
      if (known !== undefined) return known
      // A cycle in a hand-written plan must not recurse forever.
      if (seen.has(task.n)) return 0
      seen.add(task.n)
      const parents = tasks.filter(x => task.deps.includes(x.n))
      const value = parents.length ? 1 + Math.max(...parents.map(x => depth(x, seen))) : 0
      depths.set(task.n, value)

      return value
    }
    const node = (task: Task): Node => {
      const run = worker(agentsOf(task, runs))
      const model = run?.model ?? (task.role ? ROLES[task.role].models[task.level] : '')

      return { ids: [task.n], title: `T${task.n} ${task.name}`, detail: DETAIL[status(task)] ?? model, state: status(task), color: modelColor(model) }
    }
    let columns: Node[][] = []
    for (const task of tasks) (columns[depth(task, new Set())] ??= []).push(node(task))
    columns = columns.filter(Boolean)

    const gapFor = () => (w < 520 ? 12 : Math.min(40, Math.max(18, w * 0.05)))
    const widthFor = (n: number) => (w - (n - 1) * gapFor()) / n
    let folded = 0
    while (columns.length - folded > 1 && widthFor(columns.length - folded + (folded ? 1 : 0)) < 124 && columns[folded]!.every(x => x.state === 'done')) folded++
    if (folded > 0) {
      const done = columns.slice(0, folded).flat()
      columns = [[{ ids: done.flatMap(x => x.ids), title: `${done.length} entregues`, detail: 'anteriores', state: 'done', color: NEON.done }], ...columns.slice(folded)]
    }

    const most = Math.max(1, Math.floor(h / 24))
    columns = columns.map(column => {
      if (column.length <= most) return column
      // Keep what is happening in sight; the rest is counted.
      const order = [...column].sort((a, b) => Number(a.state !== 'running' && a.state !== 'review') - Number(b.state !== 'running' && b.state !== 'review'))
      const kept = order.slice(0, most - 1)
      const rest = order.slice(most - 1)

      return [...kept, { ids: rest.flatMap(x => x.ids), title: `mais ${rest.length} tarefas`, detail: '', state: rest.every(x => x.state === 'done') ? 'done' : 'pending', color: MUTED }]
    })

    const g = gapFor()
    const NW = widthFor(columns.length)
    const tallest = Math.max(...columns.map(c => c.length))
    const slot = h / tallest
    const NH = Math.max(18, Math.min(52, slot - 6))
    const spots = new Map<number, { x: number; y: number; node: Node }>()
    columns.forEach((column, c) => {
      column.forEach((item, r) => {
        const spot = { x: left + c * (NW + g), y: y0 + r * slot + ((tallest - column.length) * slot) / 2 + (slot - NH) / 2, node: item }
        for (const id of item.ids) spots.set(id, spot)
      })
    })

    const edges = new Set<string>()
    for (const task of tasks) {
      for (const dep of task.deps) {
        const a = spots.get(dep)
        const b = spots.get(task.n)
        if (!a || !b || a === b) continue
        const lit = b.node.state === 'running' || b.node.state === 'review' ? 'running' : a.node.state === 'done' && b.node.state === 'done' ? 'done' : 'pending'
        const from = { x: a.x + NW, y: a.y + NH / 2 }
        const to = { x: b.x, y: b.y + NH / 2 }
        const path = `M${from.x} ${from.y}C${from.x + g} ${from.y} ${to.x - g} ${to.y} ${to.x} ${to.y}`
        if (!edges.has(path)) out += wire(path, lit)
        edges.add(path)
      }
    }
    for (const { x: nx, y: ny, node: item } of new Set(spots.values())) {
      const chars = fits(NW - 30)
      const live = item.state === 'running' || item.state === 'review'
      out += box(nx, ny, NW, NH, NEON[item.state], live) + dot(nx + 12, ny + NH / 2, item.color)
      out +=
        NH >= 40
          ? t(nx + 24, ny + NH / 2 - 3, clip(item.title, chars), 12, INK, SEMI) + t(nx + 24, ny + NH / 2 + 13, item.detail, 11, item.state === 'rework' || item.state === 'review' ? NEON[item.state] : item.color)
          : t(nx + 24, ny + NH / 2 + 4, clip(item.title, fits(NW - 30, 11)), 11, INK, SEMI)
    }

    return out
  }

  return sheet(size, s)
}
