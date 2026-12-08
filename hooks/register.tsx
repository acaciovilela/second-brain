import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Entry, Mode, Role, Run, Saved } from '../types'
import { USAGE, parseCommand } from './command'
import { ROLES, modelFor, parseVerdict } from './company'
import { advance, allowed, isRelease, phaseKey } from './gates'
import { W, graph, heightOf } from './graph'
import { PANEL_W, noteKey, panel } from './panel'
import { EMPTY_PLAN, OLD_PLAN_FILE, PLAN_FILE, currentPhase, failuresOf, isRefused, isVerifier, keyOf, parse, readPlan, statusOf } from './plan'
import { merge } from './records'
import { agentSpec, coordination } from './roles'

const PANE = 'second-brain'
const FULL = { id: PANE, title: 'Segundo cérebro', placement: 'full', closeOnEscape: true } as const
const agents = atom({ plugin: 'second-brain', key: 'agents' } as const, [] as Run[], { shape: 'agents-4' })
const notes = atom({ plugin: 'second-brain', key: 'notes' } as const, {} as Record<string, string>, { shape: 'notes-2' })
const picked = atom({ plugin: 'second-brain', key: 'picked' } as const, '1')

const plan = atom({ plugin: 'second-brain', key: 'plan' } as const, EMPTY_PLAN, { shape: 'plan-2' })

const OFF: Mode = { active: 'off', max: false, direct: false }
const mode = atom({ plugin: 'second-brain', key: 'mode' } as const, OFF)
const release = atom({ plugin: 'second-brain', key: 'release' } as const, {})
const activity = atom({ plugin: 'second-brain', key: 'activity' } as const, [] as Entry[])
/** Handles of the agent types registered now. A reload drops both, so `session.start` hires again. */
let staff: { dispose?: () => unknown }[] = []
/** Agents already looked up and found to be none of the plan's. */
const strangers = new Set<string>()
/** Who may release a pause: the person, never an agent, a notification or a plugin. */
const PERSON = ['composer', 'sdk', 'bridge']

const DOCK = { id: PANE, title: 'Segundo cérebro', columns: 120 } as const
const EMPTY = `Sem tarefas neste projeto. Use /core-brain <pedido> ou peça "registre o plano no segundo cérebro" (grava ${PLAN_FILE}).`

const companyKey = async ($: EngineInterface) => `company:${await $.session.cwd()}`

/** Keeps this project's history. A store that fails must not stop the gate or the work. */
const save = async ($: EngineInterface) => {
  try {
    const { project, tasks } = await read($, plan)
    if (!tasks.length) return
    const key = await companyKey($)
    const keys = new Set(tasks.map(keyOf))
    const merged = merge((await $.store.get(key)) as Saved | undefined, {
      project,
      runs: (await read($, agents)).filter(a => keys.has(a.key)),
      activity: await read($, activity),
      notes: await read($, notes),
      release: await read($, release),
    })
    const names = new Set(tasks.map(noteKey))
    await $.store.set(key, { ...merged, notes: Object.fromEntries(Object.entries(merged.notes).filter(([name]) => names.has(name))) })
  } catch {
    await $.ui.log('second-brain: o histórico do projeto não foi salvo')
  }
}

/** Brings back what earlier sessions left in this project. */
const restore = async ($: EngineInterface) => {
  try {
    const { project } = await read($, plan)
    const stored = (await $.store.get(await companyKey($))) as Saved | undefined
    if (!stored) {
      // Memory kept before the company existed.
      const old = await $.store.get(`notes:${await $.session.cwd()}`)
      if (old && typeof old === 'object') await update($, notes, now => ({ ...(old as Record<string, string>), ...now }))

      return
    }
    if (stored.project !== project) return
    // Whatever was running ended with its session.
    const runs = stored.runs.map(r => (r.status === 'running' ? { ...r, status: 'failed' as const, activity: 'interrompida' } : r))
    await update($, agents, list => [...runs.filter(r => !list.some(a => a.id === r.id)), ...list])
    await update($, notes, now => ({ ...stored.notes, ...now }))
    await update($, release, now => ({ ...stored.release, ...now }))
    await update($, activity, now => [...stored.activity, ...now])
  } catch {
    await $.ui.log('second-brain: o histórico do projeto não foi lido')
  }
}

const record = async ($: EngineInterface, kind: Entry['kind'], text: string) => {
  await update($, activity, list => [...list, { at: Date.now(), kind, text }].slice(-100))
  await save($)
}

/** Re-reads the project's plan. A missing file is an empty plan; the pane opens when one first appears. */
const load = async ($: EngineInterface) => {
  const before = await read($, plan)
  let next = EMPTY_PLAN
  try {
    // A file caught half-written keeps the last good plan.
    const cwd = await $.session.cwd()
    const source = await $.fs.read(`${cwd}/${PLAN_FILE}`).catch(() => $.fs.read(`${cwd}/${OLD_PLAN_FILE}`))
    next = readPlan(source) ?? before
  } catch {
    // No plan here.
  }
  if (JSON.stringify(before) !== JSON.stringify(next)) await update($, plan, () => next)
  if (before.tasks.length && next.tasks.length && before.project !== next.project) {
    // A new project does not inherit releases or history.
    await update($, release, () => ({}))
    await update($, activity, () => [])
  }
  if (!before.tasks.length && next.tasks.length) {
    await restore($)
    void $.ui.open(DOCK)
  }

  return next
}

const hire = async ($: EngineInterface) => {
  if (staff.length) return
  for (const role of Object.keys(ROLES) as Role[]) staff.push(await $.agent.register(agentSpec(role)))
}

const dismiss = async ($: EngineInterface) => {
  await update($, mode, () => OFF)
  for (const one of staff) await one.dispose?.()
  staff = []
}

/** The phase a release applies to: the first with work left, else the last. */
const phaseNow = async ($: EngineInterface) => {
  const now = await load($)

  return currentPhase(now, await read($, agents)) ?? now.phases.at(-1)
}

const releaseNext = async ($: EngineInterface) => {
  const phase = await phaseNow($)
  if (!phase) return 'Não há plano para liberar.'
  await update($, release, now => advance(now, phase))
  await record($, 'info', `Fase ${phase.n}: pausa liberada`)

  return `Fase ${phase.n} (${phase.name}): próxima pausa liberada.`
}

const report = async ($: EngineInterface) => {
  const { active, max, direct } = await read($, mode)
  const state = active === 'off' ? 'desligada' : `ligada (${active === 'once' ? 'só este pedido' : 'sessão'}${max ? ', --max' : ''}${direct ? ', --direto' : ''})`
  const phase = await phaseNow($)
  const at = phase ? ` · fase ${phase.n} (${phase.name}), liberação ${(await read($, release))[phaseKey(phase)] ?? 0}` : ''

  return `Empresa ${state}${at}\n${USAGE}`
}

/** A command hook cannot submit: it holds the turn the prompt would wait for. Send once it has returned. */
const send = async ($: EngineInterface, text: string) => {
  try {
    await $.clock.sleep(50)
    await $.prompt.submit({ text, asUser: true })
  } catch {
    await $.ui.toast('A empresa está ligada, mas o pedido não foi enviado. Envie-o como mensagem.')
  }
}

/** A company agent with the company on: refused behind a pause, else its model and the task's skills. */
const delegate = async ($: EngineInterface, role: Role, description: string, resumed: string | undefined): Promise<{ deny: string } | { model: string; reason: string; skills: string }> => {
  const now = await load($)
  const list = await read($, agents)
  const task = resumed === undefined ? parse(description, now.tasks) : now.tasks.find(t => keyOf(t) === list.find(a => a.id === resumed)?.key) ?? parse(description, now.tasks)
  const phase = now.phases.find(p => p.n === task?.phase) ?? currentPhase(now, list) ?? now.phases.at(-1) ?? { n: 1, name: 'sem plano' }
  const { max, direct } = await read($, mode)
  const gate = allowed(role, phase, await read($, release), direct)
  if (!gate.ok && !now.phases.length) {
    // "segue" releases a phase of the plan: with no plan it would only go in circles.
    return { deny: `Não há plano em ${PLAN_FILE}. Peça ao planejador para gravá-lo; se a gravação foi barrada, avise o usuário. Um "segue" agora não resolve.` }
  }
  if (!gate.ok) return { deny: gate.why }

  const choice = modelFor({
    role,
    level: task?.level ?? 'normal',
    failures: task ? failuresOf(task, list, now.tasks) : 0,
    max,
    fableRefused: list.some(isRefused),
  })
  if ('stop' in choice) return { deny: choice.stop }
  const skills = task?.skills.length ? `\n\nUse estas skills (ferramenta Skill): ${task.skills.join(', ')}.` : ''

  return { model: choice.model, reason: choice.reason, skills }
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
    await $.command.register({ name: 'core-brain', description: 'Acionar a empresa de agentes', argumentHint: 'init | <pedido> | segue | off' })
    if ((await read($, mode)).active !== 'off') {
      staff = []
      await hire($)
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

  on('command.run', { command: 'core-brain' }, async ($, e) => {
    const command = parseCommand(e.args)
    if (command.kind === 'usage') return { text: await report($) }
    if (command.kind === 'release') {
      return { text: (await read($, mode)).active === 'off' ? 'A empresa está desligada.' : await releaseNext($) }
    }
    if (command.kind === 'off') {
      await dismiss($)

      return { text: 'Empresa desligada. O plano e o painel ficam.' }
    }
    await hire($)
    const { max, direct } = command
    await update($, mode, () => ({ active: command.kind === 'init' ? 'session' as const : 'once' as const, max, direct }))
    if (command.kind === 'init') return { text: 'Empresa ligada nesta sessão.' }
    void send($, command.request)

    return { text: 'Empresa ligada para este pedido.' }
  })

  on('prompt.submit', async ($, e, next) => {
    const typed = !e.command && PERSON.includes(e.origin?.kind ?? '') && isRelease(e.text)
    if (typed && (await read($, mode)).active !== 'off') await releaseNext($)

    return next(e)
  })

  on('prompt.compose', async ($, e, next) => {
    const composed = await next(e)
    const now = await read($, mode)
    if (now.active === 'off') return composed

    return { sections: [...composed.sections, { id: 'second-brain:coordenacao', text: coordination(now), scope: 'session' as const }] }
  })

  on('agent.spawn', async ($, e, next) => {
    const company = roleOf(e.subagentType)
    const chosen = company && (await read($, mode)).active !== 'off' ? await delegate($, company, e.description, e.resume?.agentId) : undefined
    if (chosen && 'deny' in chosen) return chosen
    // A resumed agent can only be refused: it keeps its model and prompt.
    if (e.resume) return next(e)

    const input = chosen ? { ...e, model: chosen.model, prompt: `${e.prompt}${chosen.skills}` } : e
    // The plan may have been written earlier in this same turn.
    const task = /^T\d/.test(e.description) ? parse(e.description, (await load($)).tasks) : undefined
    if (!task) return next(input)

    // For everyone else it only observes: the caller chooses the model and writes the prompt.
    const model = chosen?.model ?? e.model ?? 'padrão'
    const started = await next(input)
    const id = started.agentId
    if (id !== undefined) {
      const role = company ?? task.role
      const agent: Run = { id, task: task.n, key: keyOf(task), phase: task.phase, ...(role ? { role } : {}), model, reason: chosen?.reason ?? '', status: 'running', activity: 'iniciando', calls: 0, tokens: 0, seconds: 0, startedAt: Date.now(), skills: task.skills }
      await update($, agents, list => [...list.filter(a => a.id !== id), agent])
      await record($, 'start', `T${task.n} ${role ? ROLES[role].title : 'agente'} começou (${model})`)
    }

    return started
  }).catch(async ($, e, next) => {
    // A failure must not open a pause: with the company on, its own agents are refused.
    if (next.called || !roleOf(e.subagentType) || (await read($, mode)).active === 'off') return next(e)

    return { deny: 'A empresa não conseguiu conferir a pausa e o modelo. Avise o usuário antes de tentar de novo.' }
  })

  on('tool.call', async ($, e, next) => {
    const id = e.agentId
    if (id !== undefined) {
      if (!strangers.has(id) && !(await read($, agents)).some(a => a.id === id)) {
        await adopt($)
        if (!(await read($, agents)).some(a => a.id === id)) strangers.add(id)
      }
      const input = e as { file_path?: string; description?: string; command?: string }
      const target = input.file_path?.split('/').slice(-2).join('/') ?? input.description ?? input.command ?? ''
      await update($, agents, list =>
        list.map(a => (a.id === id ? { ...a, status: 'running' as const, calls: a.calls + 1, activity: `${e.tool} ${target}`.slice(0, 70) } : a)),
      )
    }

    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const id = e.agentId
    await load($)
    if (id !== undefined) await adopt($)
    const mine = id === undefined ? undefined : (await read($, agents)).find(a => a.id === id)
    if (mine) {
      const status = e.reason === 'answer' ? ('done' as const) : ('failed' as const)
      const spent = (e.usage?.input_tokens ?? 0) + (e.usage?.output_tokens ?? 0)
      // Only company runs owe a verdict.
      const verdict = status === 'done' && mine.reason && isVerifier(mine.role) ? { verdict: parseVerdict(e.answer) } : {}
      const refused = status === 'failed' && isRefused({ ...mine, status, endedAt: Date.now() })
      const note = refused ? 'a conta recusou fable; a próxima tentativa usa opus' : e.reason
      if (refused) await $.ui.toast(`Segundo cérebro: ${note}.`)
      await update($, agents, list =>
        list.map(a => (a.id === id ? { ...a, ...verdict, status, activity: note, endedAt: Date.now(), tokens: a.tokens + spent, seconds: a.seconds + Math.round(e.durationMs / 1000) } : a)),
      )
      if (status === 'done' && !isVerifier(mine.role)) {
        const task = (await read($, plan)).tasks.find(t => keyOf(t) === mine.key)
        if (task) {
          await update($, notes, now => ({ ...now, [noteKey(task)]: e.answer.slice(0, 900) }))
        }
      }
      const outcome = 'verdict' in verdict ? verdict.verdict : status === 'done' ? 'entregue' : 'falhou'
      await record($, status === 'done' ? 'done' : 'fail', `T${mine.task} ${mine.role ? ROLES[mine.role].title : 'agente'}: ${refused ? note : outcome}`)
    }

    // A one-request company leaves when its plan is delivered and nobody is still working.
    if (id === undefined && (await read($, mode)).active === 'once') {
      const { tasks } = await read($, plan)
      const list = await read($, agents)
      const delivered = tasks.length > 0 && tasks.every(t => statusOf(t, list, tasks) === 'done')
      if (delivered && !(await $.agent.list()).some(a => a.status === 'running')) await dismiss($)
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
