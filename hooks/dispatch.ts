import type { Plan, Release, Role, Run, Task } from '../types'
import { allowed } from './gates'
import { CHECKS, agentsOf, approvals, isVerifier, keyOf, lastBuild, noteKey, statusOf } from './plan'

/** Agents working at once: more would only fight over the same files and the same account. */
export const CAP = 8
/** A checker that failed this often on one build is not asked again. */
const TRIES = 2

export type Job = { task: Task; role: Role; kind: 'build' | 'check' | 'rework' }

const overlaps = (a: string, b: string) => !!a && !!b && (a.startsWith(b) || b.startsWith(a))

/** Everything the plan could start now, each with whether a pause lets it. In the order it should start. */
const candidates = (plan: Plan, runs: Run[], release: Release, direct: boolean) => {
  const status = (task: Task) => statusOf(task, runs, plan.tasks)
  const built = (task: Task) => ['review', 'done'].includes(status(task))
  const running = runs.filter(r => r.status === 'running')
  const busy = new Set(running.filter(r => !isVerifier(r.role)).map(r => r.key))
  const claims = plan.tasks.filter(t => busy.has(keyOf(t))).map(t => t.makes)
  const checks: Job[] = []
  const redo: Job[] = []
  const fresh: Job[] = []
  const early = new Set<number>()
  // A phase starts only when the ones before it are delivered.
  const open = plan.phases.filter((phase, i) => plan.phases.slice(0, i).every(before => plan.tasks.filter(t => t.phase === before.n).every(t => status(t) === 'done'))).map(p => p.n)
  const phaseOf = (task: Task) => plan.phases.find(p => p.n === task.phase)!

  for (const task of plan.tasks) {
    if (!task.role || !open.includes(task.phase)) continue
    const state = status(task)
    if (state === 'running') continue
    if (state === 'review' && !isVerifier(task.role)) {
      const approved = approvals(task, runs, plan.tasks)
      const build = lastBuild(task, runs)
      for (const role of CHECKS) {
        // A planned verification task of that role is a task like any other.
        const planned = plan.tasks.some(t => t.role === role && t.deps.includes(task.n))
        const tries = agentsOf(task, runs).filter(a => a.role === role && a.startedAt > (build?.startedAt ?? 0)).length
        const reading = agentsOf(task, runs).some(a => a.role === role && a.status === 'running')
        if (!approved.has(role) && !planned && !reading && tries < TRIES) checks.push({ task, role, kind: 'check' })
      }
      continue
    }
    const last = ownLast(task, runs)
    const redoes = state === 'rework' || (state === 'failed' && !last?.aborted)
    if (!redoes && state !== 'pending') continue
    if (!task.deps.every(d => built(plan.tasks.find(x => x.n === d)!))) continue
    if (claims.some(c => overlaps(c, task.makes)) || [...early].some(n => overlaps(plan.tasks.find(x => x.n === n)!.makes, task.makes))) continue
    early.add(task.n)
    ;(redoes ? redo : fresh).push({ task, role: task.role, kind: redoes ? 'rework' : 'build' })
  }

  return [...checks, ...redo, ...fresh].map(job => ({ job, ok: allowed(job.role, phaseOf(job.task), release, direct).ok }))
}

const ownLast = (task: Task, runs: Run[]) => agentsOf(task, runs).filter(a => isVerifier(task.role) || !isVerifier(a.role)).at(-1)

/** What to start now: all that is ready and allowed, as many as the cap leaves room for. */
export const jobs = (plan: Plan, runs: Run[], release: Release, direct: boolean, cap = CAP): Job[] => {
  const room = Math.max(0, cap - runs.filter(r => r.status === 'running').length)

  return candidates(plan, runs, release, direct).filter(c => c.ok).map(c => c.job).slice(0, room)
}

/** What would be ready if the person had released the next pause. */
export const held = (plan: Plan, runs: Run[], release: Release, direct: boolean): Job[] =>
  candidates(plan, runs, release, direct).filter(c => !c.ok).map(c => c.job)

const short = (text: string | undefined, max = 600) => (text ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

/** What the agent is told: its task, what came before it, and what the checkers said. */
export const brief = (job: Job, plan: Plan, notes: Record<string, string>) => {
  const { task } = job
  const where = [task.makes && `Arquivos: ${task.makes}.`, task.area && task.area !== 'tarefas' && `Área: ${task.area}.`].filter(Boolean).join(' ')
  const before = task.deps
    .map(n => plan.tasks.find(t => t.n === n))
    .flatMap(dep => (dep && notes[noteKey(dep)] ? [`- T${dep.n} ${dep.name}: ${short(notes[noteKey(dep)])}`] : []))
  const context = before.length ? `\n\nO que as tarefas anteriores entregaram:\n${before.join('\n')}` : ''
  if (job.kind === 'check') {
    return `Confira o que a tarefa T${task.n} "${task.name}" entregou. ${where}\nO desenvolvedor respondeu: ${short(notes[noteKey(task)]) || '(sem resposta)'}\nO trabalho está no repositório (git status e git diff).${context}`
  }
  const said = CHECKS.flatMap(role => (notes[checkKey(task, role)] ? [`- ${role}: ${short(notes[checkKey(task, role)])}`] : []))
  const again = job.kind === 'rework' && said.length ? `\n\nA conferência reprovou o trabalho anterior; corrija:\n${said.join('\n')}` : ''

  return `${task.name}. ${where}${context}${again}`.trim()
}

/** What a checker answered about a task, kept apart from the builder's own note. */
export const checkKey = (task: Task, role: Role) => `${noteKey(task)}|${role}`
