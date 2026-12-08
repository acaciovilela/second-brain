# Empresa e dashboard: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformar o mod numa empresa de 8 agentes acionada por `/core-brain`, com plano em fases, pausas garantidas, escolha de modelo e o dashboard aprovado.

**Architecture:** Regras puras (cargos, plano, pausas, comando, registros) em módulos sem `$`, testadas isoladamente. `register.tsx` só liga eventos a essas regras. O desenho vira funções puras por bloco, cada bloco um `Svg` próprio.

**Tech Stack:** Claude Code mod (TypeScript/TSX, `claude plugin test`), SVG com SMIL, sem dependências.

**Spec:** [2026-12-08-empresa-dashboard-design.md](../specs/2026-12-08-empresa-dashboard-design.md) · mockup: [2026-12-08-dashboard-mockup.html](../specs/2026-12-08-dashboard-mockup.html)

**Partes:** 0 (sondagem), 1 (empresa, Tasks 1 a 6, utilizável com o painel atual), 2 (dashboard, Tasks 7 a 9). Parar para o usuário testar ao fim de cada parte.

## Global Constraints

- Claude Code **2.1.335 ou mais novo**. O `claude` do terminal é 2.1.332: use `CC="$HOME/Library/Application Support/Claude/claude-code/2.1.335/9ad37478a307/claude.app/Contents/MacOS/claude"`.
- Verificação de toda task: `"$CC" plugin test .` sem falhas e `"$CC" plugin validate .` sem erros `TS`.
- Trabalhar num worktree. `~/.claude/skills/second-brain` aponta para a pasta principal, então mudanças nela entram em toda sessão nova. Testar no app com `--plugin-dir <worktree>`.
- Desligada, a empresa não delega, não muda modelo, não altera o prompt e não recusa agentes.
- Fable só com `--max`, nunca como modelo inicial.
- Textos da interface em português. Texto no desenho com 11px no mínimo. Cada `Svg` com até 131072 caracteres.
- Sem dependências novas.
- Commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Plano com JSON pela metade durante a escrita: o painel mantém o último plano válido (Task 2).
2. "segue" vindo de notificação ou de outro agente: não libera nada (Task 4).
3. Modelo renomeia ou reordena fases: uma fase nova não herda a liberação de outra (Task 3).
4. Agente retomado (`resume`) de setor não liberado: também é recusado (Task 5).
5. Duas sessões no mesmo projeto: salvar não apaga execuções gravadas pela outra (Task 6).

## Decisões que detalham o documento

- A liberação das pausas fica no `$.store`, não no arquivo do plano, para o modelo não poder liberar a si mesmo.
- Libera quem envia exatamente "segue", ou `/core-brain segue`. (Revisto: as outras palavras respondiam a outras perguntas e liberavam sem querer.)
- `pesquisador` pode agir durante o planejamento (só lê).
- Rejeição de uma tarefa de verificação vale para as dependências dela. A tarefa rejeitada fica no estado `rework`.
- A ação atual (muda a cada ferramenta) aparece na segunda coluna, não nos cartões da empresa, para não reiniciar a animação.

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `types/index.d.ts` | Tipos e estado |
| `hooks/company.ts` (novo) | Cargos, setores, escolha de modelo, veredito |
| `hooks/roles.ts` (novo) | Prompts dos 8 agentes e da coordenação |
| `hooks/plan.ts` | Leitura do plano, fases, status |
| `hooks/gates.ts` (novo) | Pausas |
| `hooks/command.ts` (novo) | Argumentos do `/core-brain` |
| `hooks/records.ts` (novo) | Execuções, atividade, indicadores, persistência |
| `hooks/register.tsx` | Eventos |
| `hooks/draw/{svg,header,floor,flow,side,layout}.ts` (novos) | Dashboard; substituem `graph.ts` e `panel.ts` |
| `skills/plano/SKILL.md` | Formato do plano |

---

### Task 0: Sondagem no app (descartável)

**Files:** Create: `docs/superpowers/plans/2026-12-08-sondagem.md`. A sonda fica no scratchpad, fora do repositório.

**Produces:** respostas que as Tasks 4, 5 e 9 usam.

- [ ] **Step 1:** Criar o worktree (superpowers:using-git-worktrees), levando a correção ainda não commitada de agentes por plano, e commitá-la: `fix: plano novo não herda agentes do anterior`.
- [ ] **Step 2:** Com um mod sonda (skill `plugin-authoring`), responder, cada item com a evidência observada:
  1. `$.prompt.submit` chamado dentro de `command.run` inicia um turno? Os tipos registrados no mesmo comando já estão disponíveis nele?
  2. Qual `origin.kind` chega em `prompt.submit` quando o usuário digita no app desktop, no terminal e pelo celular?
  3. `next({ ...e, model })` em `agent.spawn` troca o modelo de um tipo registrado pelo próprio mod?
  4. Como a recusa de `fable` aparece (`{ deny }`, exceção, `turn.complete` com erro)?
  5. Um subagente vê a lista de skills e consegue chamar a ferramenta `Skill`?
  6. Na tela cheia, quatro `Svg` lado a lado e empilhados cabem sem rolagem? Qual a razão real de pixels por coluna e por linha?
- [ ] **Step 3:** Se 1, 3 ou 5 for "não", **parar** e levar ao usuário antes de seguir. Commit: `docs: sondagem da API`.

---

## Parte 1: empresa

### Task 1: Cargos e escolha de modelo

**Files:** Create: `hooks/company.ts`, `hooks/company.test.ts`. Modify: `types/index.d.ts`.

**Produces** (tipos em `types/index.d.ts`):

```ts
type Role = 'planejador'|'pesquisador'|'arquiteto'|'designer'|'desenvolvedor'|'testador'|'revisor'|'documentador'
type Level = 'simples'|'normal'|'dificil'
type Model = 'haiku'|'sonnet'|'opus'|'fable'
type Sector = 'plano'|'desenho'|'construcao'|'verificacao'|'entrega'
type Verdict = 'aprovado'|'reprovado'
```

Em `company.ts`:
- `ROLES: Record<Role, { title: string; sector: Sector; models: Record<Level, Model>; readOnly: boolean }>`
- `modelFor(o: { role: Role; level: Level; failures: number; max: boolean; fableRefused: boolean }): { model: Model; reason: string } | { stop: string }`
- `parseVerdict(answer: string): Verdict`

Tabela (simples / normal / dificil, o dificil é o teto): planejador sonnet/sonnet/opus; pesquisador haiku/haiku/sonnet; arquiteto opus/opus/opus; designer sonnet/sonnet/opus; desenvolvedor sonnet/sonnet/opus; testador haiku/haiku/sonnet; revisor sonnet/sonnet/opus; documentador haiku/haiku/sonnet. `readOnly`: pesquisador e revisor.

Cada falha sobe um degrau em haiku → sonnet → opus até o teto. Com `max`, cargos de teto opus ganham fable depois do opus. Passou do último degrau: `{ stop }`. Com `fableRefused`, o degrau fable vira opus uma vez e depois `{ stop }`.

- [ ] **Step 1:** Testes:

```ts
const pick = (o) => modelFor({ level: 'normal', failures: 0, max: false, fableRefused: false, ...o })
expect(pick({ role: 'testador' })).toMatchObject({ model: 'haiku' })
expect(pick({ role: 'testador', failures: 1 })).toMatchObject({ model: 'sonnet' })
expect(pick({ role: 'testador', failures: 2 })).toHaveProperty('stop')
expect(pick({ role: 'testador', failures: 2, max: true })).toHaveProperty('stop')
expect(pick({ role: 'desenvolvedor', failures: 2 })).toHaveProperty('stop')
expect(pick({ role: 'desenvolvedor', failures: 2, max: true })).toMatchObject({ model: 'fable' })
expect(pick({ role: 'arquiteto', max: true })).toMatchObject({ model: 'opus' })
expect(parseVerdict('ok\nVEREDITO: aprovado')).toBe('aprovado')
expect(parseVerdict('VEREDITO: aprovado\n...\nVEREDITO: reprovado')).toBe('reprovado')
expect(parseVerdict('parece bom')).toBe('reprovado')
```

- [ ] **Step 2:** Rodar; falha por módulo ausente.
- [ ] **Step 3:** Implementar. `reason` em português: cargo, dificuldade e tentativa.
- [ ] **Step 4:** Rodar; passa. **Step 5:** Commit `feat: cargos e escolha de modelo`.

### Task 2: Plano em fases

**Files:** Modify: `hooks/plan.ts`, `types/index.d.ts`, `skills/plano/SKILL.md`, `hooks/register.tsx`. Test: `hooks/plan.test.ts`.

**Consumes:** `Role`, `Level`, `ROLES`.

**Produces:**
```ts
type Phase = { n: number; name: string }
type Task = /* campos atuais */ & { phase: number; role?: Role; level: Level; skills: string[] }
type Plan = { project: string; phases: Phase[]; tasks: Task[] }
readPlan(source: string): Plan | undefined          // undefined = JSON inválido
currentPhase(plan: Plan, runs: Run[]): Phase | undefined  // primeira com tarefa não entregue
statusOf(task: Task, runs: Run[], tasks: Task[]): 'pending'|'running'|'done'|'failed'|'rework'
failuresOf(task: Task, runs: Run[], tasks: Task[]): number
keyOf(task: Task): string                            // já existe
```
`Run` substitui `Agent`: campos atuais com `kind` removido, mais `phase: number; role?: Role; reason: string; verdict?: Verdict; startedAt: number; endedAt?: number; skills: string[]`; `status: 'running'|'done'|'failed'`.

Regras: até 24 tarefas **por fase**; no máximo 2 skills; `level` inválido vira `normal`; `role` inválido é descartado; plano sem `phases` vira `[{ n: 1, name: 'Plano' }]`; sem `project`, usa `''`. `statusOf`: há run ativa → `running`; senão, última verificação que atinge a tarefa é `reprovado` sem run posterior concluída de quem implementa → `rework` (vence o `commit`); senão `commit` → `done`; senão última run. Uma run de testador ou revisor numa tarefa cujo `role` é de verificação atinge as dependências dela; em outra tarefa, atinge a própria.

- [ ] **Step 1:** Testes:

```ts
test('json pela metade não é plano vazio', () => expect(readPlan('{"tasks":[')).toBe(undefined))
test('plano antigo vira uma fase', () => {
  const p = readPlan('{"tasks":[{"n":1,"name":"A","level":"x","role":"chefe","skills":["a","b","c"]}]}')!
  expect(p.phases).toEqual([{ n: 1, name: 'Plano' }])
  expect(p.tasks[0]).toMatchObject({ phase: 1, level: 'normal', skills: ['a', 'b'] })
  expect(p.tasks[0]!.role).toBe(undefined)
})
```
E mais, com plano `T1 desenvolvedor` (com `commit`) e `T2 revisor, deps [1]`: run do revisor em T2 com `reprovado` → `statusOf(T1)` é `rework` e `failuresOf(T1)` é 1; run posterior `done` do desenvolvedor em T1 → `done`. Duas fases, a primeira toda entregue → `currentPhase` é a segunda.

- [ ] **Step 2:** Rodar; falha.
- [ ] **Step 3:** Implementar. Em `register.tsx`, `load` mantém o último plano válido quando `readPlan` devolve `undefined` e o arquivo existe; arquivo ausente continua sendo plano vazio. Adaptar `graph.ts` e `panel.ts` ao `Run` com o mínimo de mudança (eles saem na Parte 2). Atualizar `SKILL.md` com `project`, `phases`, `phase`, `role`, `level`, `skills`, sem os prefixos `R`/`F`.
- [ ] **Step 4:** Rodar; passa. **Step 5:** Commit `feat: plano em fases`.

### Task 3: Pausas

**Files:** Create: `hooks/gates.ts`, `hooks/gates.test.ts`.

**Consumes:** `Role`, `Phase`.

**Produces:**
```ts
type Release = Record<string, 0|1|2|3>               // chave `${n}:${name}`
allowed(role: Role, phase: Phase, release: Release, direct: boolean): { ok: true } | { ok: false; why: string }
advance(release: Release, phase: Phase): Release
isRelease(text: string): boolean
```
Nível mínimo: planejador e pesquisador 0; arquiteto, designer, desenvolvedor 1; testador e revisor 2 (1 com `direct`); documentador 3. `why` diz o setor e pede que a coordenação pare e espere o usuário.

- [ ] **Step 1:** Testes:

```ts
const p = { n: 1, name: 'Login' }
expect(allowed('desenvolvedor', p, {}, false).ok).toBe(false)
const one = advance({}, p)
expect(allowed('desenvolvedor', p, one, false).ok).toBe(true)
expect(allowed('testador', p, one, false).ok).toBe(false)
expect(allowed('testador', p, one, true).ok).toBe(true)
expect(allowed('desenvolvedor', { n: 1, name: 'Faturas' }, one, false).ok).toBe(false)
expect(advance(advance(advance(one, p), p), p)['1:Login']).toBe(3)
expect(isRelease(' Pode seguir. ')).toBe(true)
expect(isRelease('segue, mas troca o banco')).toBe(false)
```

- [ ] **Step 2:** Falha. **Step 3:** Implementar. **Step 4:** Passa. **Step 5:** Commit `feat: pausas por setor`.

### Task 4: `/core-brain` e acionamento

**Files:** Create: `hooks/command.ts`, `hooks/command.test.ts`, `hooks/roles.ts`, `hooks/activation.test.tsx`. Modify: `hooks/register.tsx`, `types/index.d.ts`.

**Consumes:** Tasks 1 a 3; respostas 1 e 2 da sondagem.

**Produces:**
```ts
type Mode = { active: 'off'|'once'|'session'; max: boolean; direct: boolean }
parseCommand(args: string):
  | { kind: 'init'; max: boolean; direct: boolean }
  | { kind: 'once'; request: string; max: boolean; direct: boolean }
  | { kind: 'off' } | { kind: 'release' } | { kind: 'usage' }
agentSpec(role: Role): AgentSpec            // roles.ts; nome = role
coordination(mode: Mode, state: string): string
```
Estado novo: atoms `mode` e `release`. `--max` e `--direto` só contam como opções no começo dos argumentos.

Prompts: cada um diz o que o cargo faz, que usa as skills indicadas e o formato da resposta. `testador` e `revisor` terminam com `VEREDITO: aprovado|reprovado`. `planejador` grava `.claude/second-brain.json` e `docs/planos/<data>-<assunto>.md`, acrescenta fases sem apagar as anteriores, escolhe no máximo 2 skills e nenhuma que precise falar com o usuário. `readOnly` → `disallowedTools: ['Write','Edit','NotebookEdit']`. `coordination` cobre: quem faz o quê, triagem (resolver sozinho o que é pequeno), `T<n>` na descrição, paralelismo, parar em cada pausa e resumir, atualizar `commit`.

- [ ] **Step 1:** Testes de `parseCommand`: `''`→usage; `'init'`; `'init --max'`; `'off'`; `'segue'`→release; `'--max --direto criar login'`→once com `request: 'criar login'`, ambas opções; `'explique a flag --max'`→once com `max: false`.
- [ ] **Step 2:** Testes de evento: sem ativar, `prompt.compose` devolve as seções intactas e `agent.register` não é chamado; após `/core-brain init`, 8 registros e uma seção `{ id: 'second-brain', scope: 'session' }`; após `off`, os 8 `dispose` e a seção some; `prompt.submit` com texto "segue" e `origin.kind` de usuário (os da sondagem) avança a fase atual; com `task-notification` ou `coordinator`, não avança; `/core-brain segue` avança.
- [ ] **Step 3:** Falha. **Step 4:** Implementar. Registrar os agentes só ao ligar e fazer `dispose` ao desligar. `once` registra e envia o pedido por `$.prompt.submit`; volta a `off` no `turn.complete` principal quando todas as tarefas estiverem `done`. `/brain` continua só abrindo o painel.
- [ ] **Step 5:** Passa. Commit `feat: comando core-brain`.

### Task 5: Delegação controlada

**Files:** Modify: `hooks/register.tsx`. Test: `hooks/spawn.test.tsx`.

**Consumes:** `modelFor`, `allowed`, `failuresOf`, `currentPhase`, `Mode`; respostas 3 e 4 da sondagem.

Em `agent.spawn`, só para `subagentType` `second-brain:<role>` e com a empresa ligada: acha a tarefa por `T<n>`; fase = a da tarefa, ou a atual; se `allowed` recusar, ou `modelFor` devolver `stop`, responde `{ deny }`; senão `next({ ...e, model })` e acrescenta ao prompt as skills da tarefa. Planejador sem tarefa passa com `level: 'normal'`. Em `turn.complete`, run de testador ou revisor recebe `verdict`. `.catch` em `agent.spawn` e `tool.call`: o de `agent.spawn` **recusa** se a empresa estiver ligada (falha não pode furar a pausa) e segue se desligada. `adopt` não relista para um `agentId` já visto e descartado.

- [ ] **Step 1:** Testes: desligada, spawn de `second-brain:desenvolvedor` passa sem `model`; ligada e sem liberação, `deny` e nenhuma run; liberada, `model: 'sonnet'`; com `resume` e sem liberação, `deny`; após uma reprovação, `opus`; agente `Explore` passa intacto; três ações de um agente fora do plano chamam `agent.list` uma vez.
- [ ] **Step 2:** Falha. **Step 3:** Implementar, incluindo a volta para opus na recusa de fable conforme a sondagem, com evento na atividade. **Step 4:** Passa. **Step 5:** Commit `feat: delegação com pausas e modelo`.

### Task 6: Registros e persistência

**Files:** Create: `hooks/records.ts`, `hooks/records.test.ts`. Modify: `hooks/register.tsx`, `README.md`.

**Produces:**
```ts
type Entry = { at: number; kind: 'start'|'done'|'fail'|'info'; text: string }
type Saved = { project: string; runs: Run[]; activity: Entry[]; notes: Record<string,string>; release: Release }
merge(stored: Saved | undefined, now: Saved): Saved
metrics(plan: Plan, runs: Run[], now: number): {
  phase: number; phases: number; done: number; total: number; active: number
  tokens: number; cheapShare: number; byModel: Record<Model, number>; rework: number; minutes: number
  byPhase: Record<number, number> }
```
Chave `company:<cwd>`. `merge`: projeto diferente → vence `now`; senão união de runs por `id` (a de `now` vence), atividade sem duplicatas cortada em 100, maior nível de liberação por fase, e só memórias de tarefas presentes. Run `running` carregada de sessão anterior vira `failed`. `cheapShare` = tokens haiku+sonnet / total, 0 quando total 0.

- [ ] **Step 1:** Testes: união de duas sessões mantém as duas runs; projeto diferente descarta; 150 eventos → 100 mais recentes; `metrics` com 30k haiku, 50k sonnet, 20k opus → `cheapShare` 0.8; sem tokens → 0.
- [ ] **Step 2:** Falha. **Step 3:** Implementar; `session.start` carrega e cada mudança de run ou liberação salva (ler, `merge`, gravar). Substitui a chave antiga `notes:<cwd>`, lendo-a uma vez. README com os comandos.
- [ ] **Step 4:** Passa. **Step 5:** Commit `feat: histórico por projeto`.

**Parar: o usuário testa a empresa num projeto pequeno.**

---

## Parte 2: dashboard

Referência de geometria, cores e animação: o mockup aprovado (o script dele contém o desenho). Portar, trocando os dados fictícios pelos parâmetros.

### Task 7: Blocos do desenho

**Files:** Create: `hooks/draw/{svg,header,floor,flow,side}.ts`, `hooks/draw/draw.test.ts`.

**Produces:**
```ts
type Drawing = { source: string; width: number; height: number }
header(plan: Plan, m: Metrics, runs: Run[], size: Size): Drawing   // topo + setores
floor(plan: Plan, runs: Run[], size: Size): Drawing                // empresa
flow(plan: Plan, runs: Run[], size: Size): Drawing                 // grafo da fase atual
side(plan: Plan, runs: Run[], activity: Entry[], notes: Record<string,string>, release: Release, mode: Mode, size: Size): Drawing
type Size = { width: number; height: number }
```
`Metrics` é o retorno de `metrics`. `svg.ts` leva `droid`, `icon`, `zone`, `esc`, `wire`, cores. Cartão sem tarefa: "livre", apagado; várias runs do cargo: a mais recente e "+N". Linha entre funcionários acende só quando quem recebe está ativo numa tarefa que depende de uma entregue pelo outro. Setor travado mostra "aguardando você". `floor` não inclui ação nem contagem de chamadas. `flow` resume colunas entregues num nó com contagem quando não cabem. `side` mostra menos atividade e depois menos memória quando falta altura, e indica empresa ligada ou desligada.

- [ ] **Step 1:** Testes: nomes com `<>&"` não aparecem crus; `floor` tem os 8 títulos; mudar só `activity`/`calls` de uma run não altera `floor(...).source`; sem run ativa, nenhum bloco contém `animateMotion`; com 24 tarefas na fase, cada `source.length < 131072`; todo `font-size` ≥ 11; `side` com altura 500 tem menos itens que com 900.
- [ ] **Step 2:** Falha. **Step 3:** Implementar. **Step 4:** Passa. **Step 5:** Commit `feat: blocos do dashboard`.

### Task 8: Layout, painel e terminal

**Files:** Create: `hooks/draw/layout.ts`. Modify: `hooks/register.tsx`, `hooks/register.test.tsx`. Delete: `hooks/graph.ts`, `hooks/panel.ts`.

**Consumes:** Task 7; resposta 6 da sondagem.

**Produces:** `layout(columns: number, rows: number): { kind: 'full'|'narrow'; header: Size; floor: Size; flow: Size; side: Size }`, com as razões de pixel medidas na sondagem. `full` a partir de 1100×680 px: coluna lateral entre 288 e 360, margens 16, empresa com 64% da altura útil. `narrow`: header, só os cartões ativos e side, empilhados.

- [ ] **Step 1:** Testes: `layout` grande é `full` e as alturas de header+floor+flow cabem na altura; pequeno é `narrow`; montagem desktop tem 4 `Svg`; montagem terminal mostra "Fase 1 de 1", os cargos ativos e as tarefas; sem plano, a mensagem cita `/core-brain`.
- [ ] **Step 2:** Falha. **Step 3:** Implementar; remover o `Select` de memória e o botão antigos que não existem no desenho, mantendo "Tela cheia" fora do modo full. **Step 4:** Passa. **Step 5:** Commit `feat: dashboard no painel`.

### Task 9: Conferência no app

**Files:** Modify: `README.md`, `.claude-plugin/plugin.json` (versão `0.3.0`), o que a conferência apontar.

- [ ] **Step 1:** `"$CC" plugin test .` e `validate`: sem falhas nem erros `TS`.
- [ ] **Step 2:** No app, com `--plugin-dir`, rodar um pedido de duas fases com `/core-brain`: pausas recusam a delegação antes do "segue", modelos conforme a tabela, animação só onde há trabalho, tela cheia sem rolagem. Registrar capturas e o consumo por fase.
- [ ] **Step 3:** Corrigir o que aparecer, com teste. Commit `chore: versão 0.3.0`.

**Parar: o usuário avalia antes de juntar na `main`.**
