import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Role, Run } from '../types'
import { ROLES } from './company'
import { W, graph, heightOf } from './graph'
import { PANEL_W, noteKey, panel } from './panel'
import { EMPTY_PLAN, PLAN_FILE, isVerifier, keyOf, parse, readPlan, statusOf } from './plan'

const PANE = 'second-brain'
const FULL = { id: PANE, title: 'Segundo cérebro', placement: 'full', closeOnEscape: true } as const
const agents = atom({ plugin: 'second-brain', key: 'agents' } as const, [] as Run[], { shape: 'agents-4' })
const notes = atom({ plugin: 'second-brain', key: 'notes' } as const, {} as Record<string, string>, { shape: 'notes-2' })
const picked = atom({ plugin: 'second-brain', key: 'picked' } as const, '1')

const plan = atom({ plugin: 'second-brain', key: 'plan' } as const, EMPTY_PLAN, { shape: 'plan-2' })

const DOCK = { id: PANE, title: 'Segundo cérebro', columns: 120 } as const
const EMPTY = `Sem tarefas neste projeto. Peça ao Claude: "registre o plano no segundo cérebro" (grava ${PLAN_FILE}).`

const notesKey = async ($: EngineInterface) => `notes:${await $.session.cwd()}`

/** Re-reads the project's plan. A missing file is an empty plan; the pane opens when one first appears. */
const load = async ($: EngineInterface) => {
  const before = await read($, plan)
  let next = EMPTY_PLAN
  try {
    // A file caught half-written keeps the last good plan.
    next = readPlan(await $.fs.read(`${await $.session.cwd()}/${PLAN_FILE}`)) ?? before
  } catch {
    // No plan here.
  }
  if (JSON.stringify(before) !== JSON.stringify(next)) await update($, plan, () => next)
  if (!before.tasks.length && next.tasks.length) void $.ui.open(DOCK)

  return next
}

const roleOf = (type: string | undefined): Role | undefined => {
  const name = type?.replace(/^second-brain:/, '') ?? ''

  return name !== type && Object.hasOwn(ROLES, name) ? (name as Role) : undefined
}
const MARK = { running: '●', done: '✓', failed: '✗', rework: '↻' }

/** Adopts agents the spawn hook never saw (started before the mod loaded). */
const adopt = async ($: EngineInterface) => {
  const { tasks } = await read($, plan)
  if (!tasks.length) return
  const known = new Set((await read($, agents)).map(a => a.id))
  const found: Run[] = (await $.agent.list()).flatMap(info => {
    const task = parse(info.description, tasks)
    if (!task || known.has(info.id) || !info.description.includes(task.hint)) return []
    const status = info.status === 'completed' || info.status === 'idle' ? 'done' : info.status === 'failed' || info.status === 'killed' ? 'failed' : 'running'

    const run: Run = { id: info.id, task: task.n, key: keyOf(task), phase: task.phase, ...(task.role ? { role: task.role } : {}), model: 'padrão', reason: '', status, activity: 'em andamento', calls: 0, tokens: 0, seconds: 0, startedAt: Date.now(), skills: task.skills }

    return [run]
  })
  if (found.length) await update($, agents, list => [...list, ...found.filter(f => !list.some(a => a.id === f.id))])
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'brain', description: 'Abrir o painel do segundo cérebro' })
    // Memory outlives the session: what earlier agents learned in this project comes back.
    const kept = await $.store.get(await notesKey($))
    if (kept && typeof kept === 'object') {
      await update($, notes, now => ({ ...(kept as Record<string, string>), ...now }))
    }
    await load($)
    await adopt($)

    return next(e)
  })

  on('command.run', { command: 'brain' }, async $ => {
    const { tasks } = await load($)
    if (!tasks.length) return { text: EMPTY }
    await adopt($)
    await $.ui.open(FULL)

    return { text: 'Painel aberto em tela cheia (Esc fecha).' }
  })

  on('agent.spawn', async ($, e, next) => {
    // The plan may have been written earlier in this same turn.
    const task = /^T\d/.test(e.description) ? parse(e.description, (await load($)).tasks) : undefined
    if (!task || e.resume) return next(e)

    // Observes only: the caller chooses the model and writes the prompt.
    const model = e.model ?? 'padrão'
    const started = await next(e)
    const id = started.agentId
    if (id !== undefined) {
      const role = roleOf(e.subagentType) ?? task.role
      const agent: Run = { id, task: task.n, key: keyOf(task), phase: task.phase, ...(role ? { role } : {}), model, reason: '', status: 'running', activity: 'iniciando', calls: 0, tokens: 0, seconds: 0, startedAt: Date.now(), skills: task.skills }
      await update($, agents, list => [...list.filter(a => a.id !== id), agent])
    }

    return started
  })

  on('tool.call', async ($, e, next) => {
    const id = e.agentId
    if (id !== undefined) {
      if (!(await read($, agents)).some(a => a.id === id)) await adopt($)
      const input = e as { file_path?: string; description?: string; command?: string }
      const target = input.file_path?.split('/').slice(-2).join('/') ?? input.description ?? input.command ?? ''
      await update($, agents, list =>
        list.map(a => (a.id === id ? { ...a, status: 'running' as const, calls: a.calls + 1, activity: `${e.tool} ${target}`.slice(0, 70) } : a)),
      )
    }

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const id = e.agentId
    await load($)
    if (id !== undefined) await adopt($)
    const mine = id === undefined ? undefined : (await read($, agents)).find(a => a.id === id)
    if (mine) {
      const status = e.reason === 'answer' ? ('done' as const) : ('failed' as const)
      const spent = (e.usage?.input_tokens ?? 0) + (e.usage?.output_tokens ?? 0)
      await update($, agents, list =>
        list.map(a => (a.id === id ? { ...a, status, activity: e.reason, tokens: a.tokens + spent, seconds: a.seconds + Math.round(e.durationMs / 1000) } : a)),
      )
      if (status === 'done' && !isVerifier(mine.role)) {
        const task = (await read($, plan)).tasks.find(t => keyOf(t) === mine.key)
        if (task) {
          await update($, notes, now => ({ ...now, [noteKey(task)]: e.answer.slice(0, 900) }))
          await $.store.set(await notesKey($), await read($, notes))
        }
      }
    }

    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const list = await read($, agents)
    const memory = await read($, notes)
    const choice = await read($, picked)
    const { tasks } = await read($, plan)
    const rows = [...list].reverse().slice(0, 14)
    const table = $.ui.resolve(e)
    const { Box, Text, Button } = table
    if (!tasks.length) return <Text dimColor>{EMPTY}</Text>
    const task = tasks.find(t => String(t.n) === choice) ?? tasks[0]!
    const H = heightOf(tasks)
    // Full screen or a wide pane: graph on the left, tasks and agents on the right.
    const { bodyColumns, placement, scroll } = e.props
    const isSplit = placement === 'full' || bodyColumns >= 120
    const side = Math.max(46, Math.round(bodyColumns * 0.34))
    // CSS pixels: fill the graph's column, never taller than the window when split.
    const wide = Math.max(320, (isSplit ? bodyColumns - side - 2 : bodyColumns) * 8)
    const width = Math.round(isSplit ? Math.min(wide, Math.max(W, (scroll.bodyRows * 18 * W) / H)) : wide)
    const taskList = (
      <Box flexDirection="column">
        <Text bold>
          Tarefas ({tasks.filter(t => statusOf(t, list, tasks) === 'done').length}/{tasks.length})
        </Text>
        {tasks.map(t => {
          const status = statusOf(t, list, tasks)

          return (
            <Text dimColor={status === 'pending'}>
              {status === 'pending' ? '○' : MARK[status]} T{t.n} {t.name}
            </Text>
          )
        })}
      </Box>
    )
    const summary = `Agentes (${list.filter(a => a.status === 'running').length} em execução)`
    const column = panel(tasks, list, task.n, memory)
    const columnWidth = Math.round(Math.max(320, (isSplit ? side : bodyColumns) * 8))
    return (
      <Box flexDirection={isSplit ? 'row' : 'column'} gap={isSplit ? 2 : 1}>
        <Box flexDirection="column" gap={1}>
          {placement !== 'full' && 'Svg' in table && <Button key="full" label="Tela cheia" onPress={() => $.ui.open(FULL)} />}
          {'Svg' in table && (
            <table.Svg source={graph(tasks, list, Object.keys(memory).length)} alt="Planta do escritório com as tarefas e os agentes" width={width} height={Math.round((width * H) / W)} isInteractive />
          )}
        </Box>
        <Box flexDirection="column" gap={1} width={isSplit ? side : undefined}>
          {'Select' in table && (
            <table.Select
              key="task"
              label="Memória da tarefa"
              value={String(task.n)}
              options={tasks.map(t => ({ value: String(t.n), label: `T${t.n} ${t.name}` }))}
              onSelect={value => update($, picked, () => value)}
            />
          )}
          {e.surface !== 'terminal' && 'Svg' in table ? (
            <Box flexDirection="column" gap={1}>
              {[column.tasks, column.agents].map(part => (
                <table.Svg source={part.source} alt={summary} width={columnWidth} height={Math.round((columnWidth * part.height) / PANEL_W)} />
              ))}
              {list.filter(a => a.status === 'running').map(a => (
                <Text dimColor>
                  ● T{a.task} · {a.calls} ações · {a.activity}
                </Text>
              ))}
              <table.Svg source={column.memory.source} alt="Memória da tarefa" width={columnWidth} height={Math.round((columnWidth * column.memory.height) / PANEL_W)} />
            </Box>
          ) : (
            <Box flexDirection="column" gap={1}>
              {taskList}
              <Box flexDirection="column">
                <Text bold>{summary}</Text>
                {rows.map(a => (
                  <Text dimColor={a.status === 'done'}>
                    {MARK[a.status]} T{a.task} {a.role ? ROLES[a.role].title : 'agente'} · {a.model} · {a.calls} ações · {a.activity}
                  </Text>
                ))}
              </Box>
              <Text>{memory[noteKey(task)] ?? 'Sem memória ainda.'}</Text>
            </Box>
          )}
        </Box>
      </Box>
    )
  })
}
