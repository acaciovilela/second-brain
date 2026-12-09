import type { Level, Phase, Plan, Role, Run, Task } from '../types'
import { ROLES } from './company'

/** Per project: each folder a session runs in keeps its own plan. */
export const PLAN_FILE = '.second-brain/plan.json'
/** Where it used to live: still read. Claude Code guards writes under `.claude/`, which stopped the planner. */
export const OLD_PLAN_FILE = '.claude/second-brain.json'
/** Per phase. */
const LIMIT = 24
const LEVELS: Level[] = ['simples', 'normal', 'dificil']

export const EMPTY_PLAN: Plan = { project: '', phases: [], tasks: [] }

const str = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback)
const index = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

/** The file is written by hand or by a model: keep only what can be drawn. `undefined` is not JSON (yet). */
export const readPlan = (source: string): Plan | undefined => {
  let raw: { project?: unknown; phases?: unknown; tasks?: unknown } | null
  try {
    raw = JSON.parse(source)
  } catch {
    return undefined
  }
  const names = new Map<number, string>()
  for (const one of list(raw?.phases) as (Partial<Phase> | null)[]) {
    if (index(one?.n) && str(one?.name)) names.set(one.n, str(one.name).slice(0, 40))
  }
  const first = names.keys().next().value ?? 1
  const tasks = new Map<number, Task>()
  for (const one of list(raw?.tasks) as (Record<string, unknown> | null)[]) {
    if (!one || !index(one.n) || !str(one.name)) continue
    const role = str(one.role)
    tasks.set(one.n, {
      n: one.n,
      name: str(one.name).slice(0, 40),
      area: str(one.area, 'tarefas').slice(0, 40) || 'tarefas',
      deps: list(one.deps).filter((d): d is number => typeof d === 'number'),
      makes: str(one.makes).slice(0, 80),
      hint: str(one.hint),
      ...(str(one.commit) ? { commit: str(one.commit) } : {}),
      phase: index(one.phase) ? one.phase : first,
      ...(Object.hasOwn(ROLES, role) ? { role: role as Role } : {}),
      level: LEVELS.includes(one.level as Level) ? (one.level as Level) : 'normal',
      skills: list(one.skills).filter((s): s is string => typeof s === 'string' && s !== '').slice(0, 2),
    })
  }
  const count = new Map<number, number>()
  const kept = [...tasks.values()].filter(task => {
    count.set(task.phase, (count.get(task.phase) ?? 0) + 1)

    return count.get(task.phase)! <= LIMIT
  })
  for (const task of kept) if (!names.has(task.phase)) names.set(task.phase, names.size ? `Fase ${task.phase}` : 'Plano')

  return {
    project: str(raw?.project).slice(0, 60),
    phases: [...names].map(([n, name]) => ({ n, name })),
    tasks: kept.map(task => ({ ...task, deps: task.deps.filter(d => d !== task.n && kept.some(t => t.n === d)) })),
  }
}

/** "T3 …" binds a run to task 3. */
export const parse = (description: string, tasks: Task[]) => {
  const found = /^T(\d+)\b/.exec(description)

  return found ? tasks.find(one => one.n === Number(found[1])) : undefined
}

export const keyOf = (task: Task) => `${task.n}:${task.name}:${task.hint}`
/** Numbers repeat between plans, so memory is kept under number and name. */
export const noteKey = (task: Task) => `${task.n}:${task.name}`

/** The runs that worked on this task, not on an earlier plan's task with the same number. */
export const agentsOf = (task: Task, runs: Run[]) => runs.filter(a => a.key === keyOf(task))

export const isVerifier = (role: Role | undefined) => role !== undefined && ROLES[role].sector === 'verificacao'

/** A verification task judges what it depends on; a verifier sent to any other task judges that one. */
const judged = (run: Run, tasks: Task[]) => {
  const task = tasks.find(one => keyOf(one) === run.key)
  if (!task) return []
  if (!isVerifier(task.role) || !task.deps.length) return [task.n]

  return task.deps
}

const verdictsOn = (task: Task, runs: Run[], tasks: Task[]) =>
  runs.filter(a => a.verdict && judged(a, tasks).includes(task.n)).sort((a, b) => a.startedAt - b.startedAt)

/** Every built task is checked by both before it counts as delivered. */
export const CHECKS: Role[] = ['testador', 'revisor']

/** Own runs: a verification task's own, or the builds of any other task (its checkers are not its builders). */
const ownRuns = (task: Task, runs: Run[]) => agentsOf(task, runs).filter(a => isVerifier(task.role) || !isVerifier(a.role))

/** The last finished build of a task: what the checkers' verdicts must be newer than. */
export const lastBuild = (task: Task, runs: Run[]) => ownRuns(task, runs).filter(a => a.status === 'done').at(-1)

/** Who approved the last build. */
export const approvals = (task: Task, runs: Run[], tasks: Task[]) => {
  const built = lastBuild(task, runs)

  return new Set(verdictsOn(task, runs, tasks).filter(a => a.verdict === 'aprovado' && a.role && (!built || a.startedAt > built.startedAt)).map(a => a.role!))
}

export const statusOf = (task: Task, runs: Run[], tasks: Task[]) => {
  const mine = agentsOf(task, runs)
  const own = ownRuns(task, runs)
  if (own.some(a => a.status === 'running')) return 'running'
  // A checker is reading what was built.
  if (mine.some(a => a.status === 'running')) return 'review'
  const last = verdictsOn(task, runs, tasks).at(-1)
  const rebuilt = last && mine.some(a => !isVerifier(a.role) && a.status === 'done' && a.startedAt > last.startedAt)
  if (last?.verdict === 'reprovado' && !rebuilt) return 'rework'
  if (task.commit) return 'done'
  const latest = own.at(-1)
  // Company work is built, then checked; the rest of the runs are the person's own business.
  if (latest?.status === 'done' && latest.reason && !isVerifier(task.role)) {
    const approved = approvals(task, runs, tasks)

    return CHECKS.every(role => approved.has(role)) ? 'done' : 'review'
  }

  return latest ? latest.status : 'pending'
}

/** A fable run that failed before doing anything: the account said no, the work did not fail. */
export const isRefused = (run: Run) => run.status === 'failed' && !run.aborted && run.endedAt !== undefined && run.model === 'fable' && run.calls === 0

/** What makes the next attempt climb a model. */
export const failuresOf = (task: Task, runs: Run[], tasks: Task[]) =>
  agentsOf(task, runs).filter(a => a.status === 'failed' && !a.aborted && !a.apiError && a.endedAt !== undefined && !isRefused(a)).length +
  verdictsOn(task, runs, tasks).filter(a => a.verdict === 'reprovado').length

/** Where someone is working; with nobody working, the first phase still open. */
export const currentPhase = (plan: Plan, runs: Run[]) => {
  const having = (match: (status: ReturnType<typeof statusOf>) => boolean) =>
    plan.phases.find(phase => plan.tasks.some(t => t.phase === phase.n && match(statusOf(t, runs, plan.tasks))))

  return having(status => status === 'running') ?? having(status => status !== 'done')
}
