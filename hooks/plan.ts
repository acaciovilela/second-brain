import type { Agent, Task } from '../types'

/** Per project: each folder a session runs in keeps its own plan. */
export const PLAN_FILE = '.claude/second-brain.json'
const LIMIT = 24

const str = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback)

/** The file is written by hand or by a model: keep only what can be drawn. */
export const readPlan = (source: string): Task[] => {
  let raw: unknown
  try {
    raw = JSON.parse(source)
  } catch {
    return []
  }
  const list = (raw as { tasks?: unknown } | null)?.tasks
  if (!Array.isArray(list)) return []
  const tasks = new Map<number, Task>()
  for (const one of list) {
    const n = (one as Partial<Task> | null)?.n
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || !str(one.name)) continue
    tasks.set(n, {
      n,
      name: str(one.name).slice(0, 40),
      area: str(one.area, 'tarefas').slice(0, 40) || 'tarefas',
      deps: Array.isArray(one.deps) ? one.deps.filter((d: unknown) => typeof d === 'number') : [],
      makes: str(one.makes).slice(0, 80),
      hint: str(one.hint),
      ...(str(one.commit) ? { commit: str(one.commit) } : {}),
    })
  }
  const kept = [...tasks.values()].slice(0, LIMIT)

  return kept.map(task => ({ ...task, deps: task.deps.filter(d => d !== task.n && kept.some(t => t.n === d)) }))
}

/** "T3 loop" implements, "R3 …" reviews, "F3 …" fixes. */
export const parse = (description: string, tasks: Task[]) => {
  const found = /^([TRF])(\d+)\b/.exec(description)
  if (!found) return undefined
  const task = tasks.find(one => one.n === Number(found[2]))

  return task && { kind: found[1] as Agent['kind'], task }
}

export const keyOf = (task: Task) => `${task.n}:${task.name}:${task.hint}`

/** The agents that worked on this task, not on an earlier plan's task with the same number. */
export const agentsOf = (task: Task, agents: Agent[]) => agents.filter(a => a.key === keyOf(task))

export const statusOf = (task: Task, agents: Agent[]) => {
  const mine = agentsOf(task, agents)
  if (mine.some(a => a.status === 'running')) return 'running'
  if (task.commit) return 'done'
  const last = mine.filter(a => a.kind !== 'R').at(-1)

  return last ? last.status : 'pending'
}
