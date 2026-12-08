import type { Agent, Task } from '../types'
import { MODEL_COLOR, NEON, STATE, esc, icon } from './graph'
import { keyOf, statusOf } from './plan'

export const PANEL_W = 420
/** Numbers repeat between plans, so memory is kept under number and name. */
export const noteKey = (task: Task) => `${task.n}:${task.name}`
const ROLE = { T: 'implementa', R: 'revisa', F: 'corrige' }
const AGENT = { running: 'running', done: 'done', failed: 'failed' } as const

const label = (x: number, y: number, value: string, size: number, fill: string, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${esc(value)}</text>`

const clip = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1)}…` : value)

const wrap = (value: string, max: number, lines: number) => {
  const out: string[] = ['']
  for (const word of value.replace(/[#*`_|]/g, ' ').split(/\s+/).filter(Boolean)) {
    const last = out[out.length - 1]!
    if (!last) out[out.length - 1] = clip(word, max)
    else if (last.length + word.length < max) out[out.length - 1] = `${last} ${word}`
    else out.push(clip(word, max))
  }

  return out.length > lines ? [...out.slice(0, lines - 1), `${out[lines - 1]}…`] : out
}

const heading = (y: number, title: string, aside: string, color: string) =>
  `<rect x="14" y="${y - 11}" width="3" height="14" rx="1.5" fill="${color}"/>${label(24, y, title, 13, '#eaf0ff', 'font-weight="700"')}${label(406, y, aside, 11, color, 'text-anchor="end"')}`

const card = (y: number, h: number, color: string, isLive: boolean) =>
  `<rect x="14" y="${y}" width="392" height="${h}" rx="10" fill="#0f1630" stroke="${color}" stroke-opacity="${isLive ? 1 : 0.35}">${isLive ? '<animate attributeName="stroke-opacity" values="1;0.35;1" dur="1.6s" repeatCount="indefinite"/>' : ''}</rect>`

/** A drawing reloads whenever its source changes, so each block is its own image. */
const sheet = (parts: string[], height: number) => ({
  height,
  source: `<svg xmlns="http://www.w3.org/2000/svg" width="${PANEL_W}" height="${height}" viewBox="0 0 ${PANEL_W} ${height}" font-family="ui-sans-serif,system-ui"><rect width="${PANEL_W}" height="${height}" rx="14" fill="#070b18"/>${parts.join('')}</svg>`,
})

/** The side column: task cards, agent cards and what the picked task left in memory.
 *  Nothing that changes on every tool call is drawn here. */
export const panel = (tasks: Task[], agents: Agent[], picked: number, notes: Record<string, string>) => {
  let parts: string[] = []
  const done = tasks.filter(t => statusOf(t, agents) === 'done').length
  let y = 30

  parts.push(heading(y, 'Tarefas', `${done} de ${tasks.length} prontas`, NEON.done))
  y += 12
  parts.push(`<rect x="14" y="${y}" width="392" height="6" rx="3" fill="#1a2340"/><rect x="14" y="${y}" width="${(392 * done) / (tasks.length || 1)}" height="6" rx="3" fill="${NEON.done}"/>`)
  y += 16

  for (const task of tasks) {
    const status = statusOf(task, agents)
    const color = NEON[status]
    const isLive = status === 'running'
    const needs = task.deps.length ? `depende de ${task.deps.map(d => `T${d}`).join(', ')}` : 'sem dependências'
    parts.push(
      `${card(y, 46, color, isLive)}<g transform="translate(38 ${y + 23}) scale(0.62)">${icon(task.area, color, isLive)}</g>${label(62, y + 20, `T${task.n}  ${task.name}`, 13, '#eaf0ff', 'font-weight="600"')}${label(62, y + 36, needs, 10, '#7b8ab0')}<rect x="314" y="${y + 13}" width="80" height="20" rx="10" fill="${color}" fill-opacity="0.16" stroke="${color}" stroke-opacity="0.7"/>${label(354, y + 27, STATE[status], 10, status === 'pending' ? '#9fb0d6' : color, 'text-anchor="middle"')}`,
    )
    y += 52
  }

  const taskSheet = sheet(parts, y + 8)
  parts = []
  const busy = agents.filter(a => a.status === 'running').length
  y = 28
  parts.push(heading(y, 'Agentes', `${busy} em execução`, busy ? NEON.running : '#7b8ab0'))
  y += 12
  // Running first, then the most recent.
  const rows = [...agents].reverse().sort((a, b) => Number(b.status === 'running') - Number(a.status === 'running')).slice(0, 8)
  if (!rows.length) {
    parts.push(`${card(y, 40, '#4b5a7a', false)}${label(210, y + 24, 'Nenhum agente iniciado', 11, '#7b8ab0', 'text-anchor="middle"')}`)
    y += 46
  }
  for (const agent of rows) {
    const color = NEON[AGENT[agent.status]]
    const model = MODEL_COLOR[agent.model] ?? '#9fb0d6'
    const isLive = agent.status === 'running'
    const spent = isLive ? 'em andamento' : `${Math.round(agent.tokens / 1000)}k tokens · ${agent.seconds}s`
    const pulse = isLive ? '<animate attributeName="r" values="4;6.5;4" dur="1.2s" repeatCount="indefinite"/>' : ''
    parts.push(
      `${card(y, 46, color, isLive)}<rect x="24" y="${y + 12}" width="28" height="24" rx="9" fill="#161d33" stroke="${model}" stroke-width="1.6"/><rect x="30" y="${y + 20}" width="16" height="6" rx="3" fill="${model}"/><path d="M38 ${y + 12}v-5" stroke="${model}" stroke-width="1.5"/>${label(62, y + 19, `${agent.kind}${agent.task} · ${/qual|revis|review/i.test(tasks.find(t => keyOf(t) === agent.key)?.area ?? '') && agent.kind === 'T' ? ROLE.R : ROLE[agent.kind]}`, 12, '#eaf0ff', 'font-weight="600"')}<rect x="164" y="${y + 8}" width="56" height="15" rx="7.5" fill="${model}" fill-opacity="0.18" stroke="${model}" stroke-opacity="0.8"/>${label(192, y + 19, agent.model, 10, model, 'text-anchor="middle"')}<circle cx="390" cy="${y + 16}" r="4" fill="${color}">${pulse}</circle>${label(62, y + 36, spent, 10, '#9fb0d6')}`,
    )
    y += 52
  }

  const agentSheet = sheet(parts, y + 8)
  parts = []
  const task = tasks.find(t => t.n === picked) ?? tasks[0]!
  const lines = wrap(notes[noteKey(task)] ?? 'Ainda sem memória desta tarefa.', 62, 7)
  y = 28
  parts.push(heading(y, `Memória · T${task.n} ${task.name}`, `${Object.keys(notes).length} guardadas`, '#7c5cff'))
  y += 12
  const height = 38 + lines.length * 16
  parts.push(`${card(y, height, '#7c5cff', false)}${label(26, y + 20, clip(task.makes, 58), 10, '#22f0ff', 'font-family="ui-monospace,monospace"')}${lines.map((line, i) => label(26, y + 40 + i * 16, line, 11, '#c3ceea')).join('')}`)
  y += height + 16

  return { tasks: taskSheet, agents: agentSheet, memory: sheet(parts, y) }
}
