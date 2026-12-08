import type { Entry, Model, Plan, Release, Run, Saved } from '../types'
import { currentPhase, statusOf } from './plan'

const RUNS = 300
const EVENTS = 100
const MODELS: Model[] = ['haiku', 'sonnet', 'opus', 'fable']

/** What is stored plus what this session has: another session on the same project loses nothing. */
export const merge = (stored: Saved | undefined, now: Saved): Saved => {
  if (!stored || stored.project !== now.project) return { ...now, activity: now.activity.slice(-EVENTS) }

  const runs = new Map(stored.runs.map(run => [run.id, run]))
  for (const run of now.runs) {
    // A copy loaded while the other session was still working must not undo its ending.
    if (runs.get(run.id)?.endedAt !== undefined && run.endedAt === undefined) continue
    runs.set(run.id, run)
  }
  const activity = new Map<string, Entry>([...stored.activity, ...now.activity].map(e => [`${e.at}:${e.text}`, e]))
  const release: Release = { ...stored.release }
  for (const [phase, level] of Object.entries(now.release)) if (level >= (release[phase] ?? 0)) release[phase] = level

  return {
    project: now.project,
    runs: [...runs.values()].sort((a, b) => a.startedAt - b.startedAt).slice(-RUNS),
    activity: [...activity.values()].sort((a, b) => a.at - b.at).slice(-EVENTS),
    notes: { ...stored.notes, ...now.notes },
    release,
  }
}

export const metrics = (plan: Plan, runs: Run[], now: number) => {
  const byModel: Record<Model, number> = { haiku: 0, sonnet: 0, opus: 0, fable: 0 }
  const byPhase: Record<number, number> = {}
  let tokens = 0
  for (const run of runs) {
    tokens += run.tokens
    byPhase[run.phase] = (byPhase[run.phase] ?? 0) + run.tokens
    const model = MODELS.find(m => run.model.includes(m))
    if (model) byModel[model] += run.tokens
  }
  const active = runs.filter(r => r.status === 'running').length
  const start = Math.min(...runs.map(r => r.startedAt))
  const end = active ? now : Math.max(...runs.map(r => r.endedAt ?? r.startedAt))

  return {
    phase: (currentPhase(plan, runs) ?? plan.phases.at(-1))?.n ?? 0,
    phases: plan.phases.length,
    done: plan.tasks.filter(t => statusOf(t, runs, plan.tasks) === 'done').length,
    total: plan.tasks.length,
    active,
    tokens,
    cheapShare: tokens ? (byModel.haiku + byModel.sonnet) / tokens : 0,
    byModel,
    rework: runs.filter(r => r.verdict === 'reprovado').length,
    minutes: runs.length ? Math.round((end - start) / 60_000) : 0,
    byPhase,
  }
}
