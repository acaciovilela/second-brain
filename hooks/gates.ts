import type { Phase, Release, Role, Sector } from '../types'
import { ROLES } from './company'

/** The releases a role waits for within a phase; the researcher only reads, so it never waits. */
const NEEDS: Record<Role, 0 | 1 | 2 | 3> = {
  planejador: 0,
  pesquisador: 0,
  arquiteto: 1,
  designer: 1,
  desenvolvedor: 1,
  testador: 2,
  revisor: 2,
  documentador: 3,
}

export const SECTORS: Record<Sector, string> = {
  plano: 'Plano',
  desenho: 'Desenho',
  construcao: 'Construção',
  verificacao: 'Verificação',
  entrega: 'Entrega',
}

/** By number and name: a renamed or reordered phase does not inherit another's release. */
export const phaseKey = (phase: Phase) => `${phase.n}:${phase.name}`

export const allowed = (role: Role, phase: Phase, release: Release, direct: boolean) => {
  const needs = direct && NEEDS[role] === 2 ? 1 : NEEDS[role]
  if ((release[phaseKey(phase)] ?? 0) >= needs) return { ok: true } as const

  return {
    ok: false,
    why: `O setor ${SECTORS[ROLES[role].sector]} da fase ${phase.n} (${phase.name}) ainda não foi liberado. Pare, resuma o que foi feito e espere o usuário responder "segue".`,
  } as const
}

export const advance = (release: Release, phase: Phase): Release => ({
  ...release,
  [phaseKey(phase)]: Math.min(3, (release[phaseKey(phase)] ?? 0) + 1) as 1 | 2 | 3,
})

/** One word only, the one the company asks for: "aprovado" or "continua" usually answer something else. */
export const isRelease = (text: string) => text.trim().toLowerCase().replace(/[.!]+$/, '') === 'segue'
