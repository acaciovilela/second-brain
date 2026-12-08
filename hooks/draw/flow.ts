import type { Plan, Run, Task } from '../../types'
import { ROLES } from '../company'
import { agentsOf, currentPhase, statusOf } from '../plan'
import { CYAN, INK, MID, MUTED, NEON, SEMI, box, clip, dot, fits, modelColor, sheet, t, wire, worker, zone } from './svg'
import type { Size, State } from './svg'

type Node = { ids: number[]; title: string; detail: string; state: State; color: string }

/** The current phase's tasks in columns by depth. Delivered columns fold into one when space runs out. */
export const flow = (plan: Plan, runs: Run[], size: Size) => {
  const phase = currentPhase(plan, runs) ?? plan.phases.at(-1)
  const tasks = plan.tasks.filter(task => task.phase === phase?.n)
  const { width: W, height: H } = size
  let s = zone(0, 0, W, H, phase ? `Fluxo das tarefas · fase ${phase.n}` : 'Fluxo das tarefas', CYAN)
  if (!tasks.length) return sheet(size, s + t(W / 2, H / 2 + 8, 'Sem tarefas nesta fase', 12, MUTED, MID))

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

    return { ids: [task.n], title: `T${task.n} ${task.name}`, detail: model, state: statusOf(task, runs, plan.tasks), color: modelColor(model) }
  }
  let columns: Node[][] = []
  for (const task of tasks) (columns[depth(task, new Set())] ??= []).push(node(task))
  columns = columns.filter(Boolean)

  const gapFor = () => (W < 800 ? 16 : Math.min(56, Math.max(24, W * 0.04)))
  const widthFor = (n: number) => (W - 48 - (n - 1) * gapFor()) / n
  let folded = 0
  while (columns.length - folded > 1 && widthFor(columns.length - folded + (folded ? 1 : 0)) < 136 && columns[folded]!.every(x => x.state === 'done')) folded++
  if (folded > 0) {
    const done = columns.slice(0, folded).flat()
    columns = [[{ ids: done.flatMap(x => x.ids), title: `${done.length} entregues`, detail: 'anteriores', state: 'done', color: NEON.done }], ...columns.slice(folded)]
  }

  const top = 36
  const space = H - top - 12
  const most = Math.max(1, Math.floor(space / 24))
  columns = columns.map(column => {
    if (column.length <= most) return column
    // Keep what is happening in sight; the rest is counted.
    const order = [...column].sort((a, b) => Number(a.state !== 'running') - Number(b.state !== 'running'))
    const kept = order.slice(0, most - 1)
    const rest = order.slice(most - 1)

    return [...kept, { ids: rest.flatMap(x => x.ids), title: `mais ${rest.length} tarefas`, detail: '', state: rest.every(x => x.state === 'done') ? 'done' : 'pending', color: MUTED }]
  })

  const gap = gapFor()
  const NW = widthFor(columns.length)
  const tallest = Math.max(...columns.map(c => c.length))
  const slot = space / tallest
  const NH = Math.max(18, Math.min(52, slot - 6))
  const spots = new Map<number, { x: number; y: number; node: Node }>()
  columns.forEach((column, c) => {
    column.forEach((item, r) => {
      const spot = { x: 24 + c * (NW + gap), y: top + r * slot + ((tallest - column.length) * slot) / 2 + (slot - NH) / 2, node: item }
      for (const id of item.ids) spots.set(id, spot)
    })
  })

  const edges = new Set<string>()
  for (const task of tasks) {
    for (const dep of task.deps) {
      const a = spots.get(dep)
      const b = spots.get(task.n)
      if (!a || !b || a === b) continue
      const state = b.node.state === 'running' ? 'running' : a.node.state === 'done' && b.node.state === 'done' ? 'done' : 'pending'
      const from = { x: a.x + NW, y: a.y + NH / 2 }
      const to = { x: b.x, y: b.y + NH / 2 }
      const path = `M${from.x} ${from.y}C${from.x + gap} ${from.y} ${to.x - gap} ${to.y} ${to.x} ${to.y}`
      if (!edges.has(path)) s += wire(path, state)
      edges.add(path)
    }
  }
  for (const { x, y, node: item } of new Set(spots.values())) {
    const chars = fits(NW - 30)
    s += box(x, y, NW, NH, NEON[item.state], item.state === 'running') + dot(x + 12, y + NH / 2, item.color)
    s +=
      NH >= 40
        ? t(x + 24, y + NH / 2 - 3, clip(item.title, chars), 12, INK, SEMI) + t(x + 24, y + NH / 2 + 13, item.state === 'rework' ? 'retrabalho' : item.detail, 11, item.state === 'rework' ? NEON.rework : item.color)
        : t(x + 24, y + NH / 2 + 4, clip(item.title, fits(NW - 30, 11)), 11, INK, SEMI)
  }

  return sheet(size, s)
}
