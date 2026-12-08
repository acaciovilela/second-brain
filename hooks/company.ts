import type { Level, Model, Role, Sector, Verdict } from '../types'

type Info = { title: string; sector: Sector; models: Record<Level, Model>; readOnly: boolean }

const role = (title: string, sector: Sector, simples: Model, normal: Model, dificil: Model, readOnly = false): Info => ({
  title,
  sector,
  models: { simples, normal, dificil },
  readOnly,
})

/** The fixed staff, in the order work flows. `dificil` is also the ceiling. Hiring is adding a line. */
export const ROLES: Record<Role, Info> = {
  planejador: role('Planejador', 'plano', 'sonnet', 'sonnet', 'opus'),
  pesquisador: role('Pesquisador', 'desenho', 'haiku', 'haiku', 'sonnet', true),
  arquiteto: role('Arquiteto', 'desenho', 'opus', 'opus', 'opus'),
  designer: role('Designer', 'desenho', 'sonnet', 'sonnet', 'opus'),
  desenvolvedor: role('Desenvolvedor', 'construcao', 'sonnet', 'sonnet', 'opus'),
  testador: role('Testador', 'verificacao', 'haiku', 'haiku', 'sonnet'),
  revisor: role('Revisor', 'verificacao', 'sonnet', 'sonnet', 'opus', true),
  documentador: role('Documentador', 'entrega', 'haiku', 'haiku', 'sonnet'),
}

const LADDER: Model[] = ['haiku', 'sonnet', 'opus']

/** The cheapest model for the task; each failure climbs one step, never past the role's ceiling. */
export const modelFor = (o: { role: Role; level: Level; failures: number; max: boolean; fableRefused: boolean }): { model: Model; reason: string } | { stop: string } => {
  const info = ROLES[o.role]
  const ceiling = info.models.dificil
  // With --max, roles that reach opus get one more step. A refused fable is retried once on opus.
  const steps: Model[] = [...LADDER.slice(0, LADDER.indexOf(ceiling) + 1)]
  if (o.max && ceiling === 'opus') steps.push(o.fableRefused ? 'opus' : 'fable')
  const model = steps[LADDER.indexOf(info.models[o.level]) + o.failures]
  if (!model) return { stop: `${info.title}: a tarefa falhou no modelo mais alto permitido (${steps.at(-1)}). Pare e avise o usuário.` }

  return { model, reason: `${info.title}, tarefa ${o.level}, tentativa ${o.failures + 1}` }
}

/** The last verdict in the answer; without one the work is not approved. */
export const parseVerdict = (answer: string): Verdict => {
  const last = [...answer.matchAll(/VEREDITO:\s*(aprovado|reprovado)/gi)].at(-1)

  return last?.[1]?.toLowerCase() === 'aprovado' ? 'aprovado' : 'reprovado'
}
