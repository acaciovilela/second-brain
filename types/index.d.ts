export type Role = 'planejador' | 'pesquisador' | 'arquiteto' | 'designer' | 'desenvolvedor' | 'testador' | 'revisor' | 'documentador'
export type Level = 'simples' | 'normal' | 'dificil'
export type Model = 'haiku' | 'sonnet' | 'opus' | 'fable'
export type Sector = 'plano' | 'desenho' | 'construcao' | 'verificacao' | 'entrega'
export type Verdict = 'aprovado' | 'reprovado'

/**
 * `hint` tells this plan's agents apart from older ones with the same number.
 * `commit` marks delivered work: the run list is lost with the session, history is not.
 */
export type Task = {
  n: number
  name: string
  area: string
  deps: number[]
  makes: string
  hint: string
  commit?: string
  phase: number
  role?: Role
  level: Level
  skills: string[]
}

export type Phase = { n: number; name: string }
/** How many pauses the user released, per phase (`n:name`). */
export type Release = Record<string, 0 | 1 | 2 | 3>
/** `manual`: the company waits for the coordinator to delegate instead of starting the plan's tasks itself. */
export type Mode = { active: 'off' | 'once' | 'session'; max: boolean; direct: boolean; manual?: boolean }
export type Plan = { project: string; phases: Phase[]; tasks: Task[] }

/** One execution of an agent on a task. */
export type Run = {
  id: string
  task: number
  /** Which task of which plan: numbers repeat between plans. */
  key: string
  phase: number
  role?: Role
  model: string
  /** Why this model. */
  reason: string
  status: 'running' | 'done' | 'failed'
  verdict?: Verdict
  activity: string
  calls: number
  tokens: number
  seconds: number
  startedAt: number
  endedAt?: number
  /** The person stopped it: not a failure of the work. */
  aborted?: boolean
  /** The API broke the turn (rate limit, overload): not the work failing. */
  apiError?: boolean
  skills: string[]
}

export type Entry = { at: number; kind: 'start' | 'done' | 'fail' | 'info'; text: string }
/** What is kept per project folder, across sessions. */
export type Saved = { project: string; runs: Run[]; activity: Entry[]; notes: Record<string, string>; release: Release }

declare module 'claude-code' {
  interface PluginState {
    'second-brain': {
      agents: Shaped<Run[]>
      notes: Shaped<Record<string, string>>
      plan: Shaped<Plan>
      mode: Mode
      release: Release
      activity: Entry[]
    }
  }
}
