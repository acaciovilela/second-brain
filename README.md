# 🧠 Segundo cérebro

**Uma empresa de 8 agentes dentro do Claude Code, com um painel que mostra quem está trabalhando em quê.**

Você pede, a empresa planeja, desenha, constrói, verifica e entrega, parando entre as etapas para você testar. Cada tarefa vai para o modelo mais barato capaz de fazê-la.

![Dashboard do Segundo cérebro](docs/dashboard.png)

<sub>Imagem com dados de exemplo.</sub>

## ✨ O que ele faz

- **Equipe fixa** de 8 cargos, cada um com seu papel.
- **Modelo certo por tarefa:** haiku e sonnet primeiro, opus quando precisa. Sobe um degrau só após recusa do modelo ou reprovação; erro de API (limite, sobrecarga) ou interrupção sua não sobem.
- **A empresa trabalha sozinha:** depois do `segue`, o mod dispara de uma vez todas as tarefas livres do plano (até 8 agentes), entrega cada tarefa pronta ao testador e ao revisor e devolve ao desenvolvedor o que for reprovado. Uma tarefa só conta como entregue depois de aprovada pelos dois.
- **Pausas por etapa:** nada avança sem o seu `segue`.
- **Plano vivo** no próprio projeto, em fases.
- **Memória por projeto:** execuções, notas e liberações voltam na sessão seguinte.
- **Dashboard animado:** a animação segue o trabalho real. É só para observar.
- **Quieto por padrão:** sem `/core-brain`, não altera modelo nem prompt.

## 📦 Instalação

Num Claude Code de terminal, digite:

```
/plugin install second-brain --marketplace acaciovilela/second-brain
```

Responda `y` para adicionar o marketplace e escolha o escopo:

| Escopo | Onde o mod vale |
|---|---|
| **user** | Em todos os seus projetos (recomendado) |
| **project** | Neste projeto, para quem clonar |
| **local** | Neste projeto, só para você |

Depois abra uma sessão nova.

**Requisitos:** uma versão do Claude Code com suporte a mods (testado na 2.1.335). O dashboard gráfico aparece no app desktop; no terminal o painel é em texto.

## 🚀 Começando

```
/core-brain criar a tela de login com testes
```

1. O planejador grava o plano em `.second-brain/plan.json`.
2. A empresa para. Leia o resumo e responda `segue`.
3. Repita a cada pausa até a entrega.

Use `/brain` para abrir o painel em tela cheia.

## ⌨️ Comandos

| Comando | Efeito |
|---|---|
| `/core-brain <pedido>` | Usa a empresa só naquele pedido, até terminar |
| `/core-brain init` | Liga a empresa na sessão inteira |
| `/core-brain segue` | Libera a próxima pausa (ou envie só `segue`) |
| `/core-brain off` | Desliga; plano e painel ficam |
| `/core-brain` | Mostra o estado e os comandos |
| `/brain` | Abre o painel |

| Opção | Efeito |
|---|---|
| `--max` | Permite fable como último degrau, se a conta suportar |
| `--direto` | Verifica sem pausar depois de construir |
| `--manual` | A empresa não despacha sozinha; o modelo principal delega, um agente por vez |

As opções vêm no começo do pedido ou depois de `init`:

```
/core-brain --direto corrigir o cálculo das faturas
```

## 🏢 A equipe

| Cargo | Etapa | Simples / normal | Difícil |
|---|---|---|---|
| Planejador | Plano | sonnet | opus |
| Pesquisador (só lê) | Desenho | haiku | sonnet |
| Arquiteto | Desenho | opus | opus |
| Designer | Desenho | sonnet | opus |
| Desenvolvedor | Construção | sonnet | opus |
| Testador | Verificação | haiku | sonnet |
| Revisor (só lê) | Verificação | sonnet | opus |
| Documentador | Entrega | haiku | sonnet |

A coluna **Difícil** é também o teto do cargo. Falhando no teto, a empresa para e avisa.

## ⏸️ Fluxo e pausas

```
Plano ─⏸─ Desenho + Construção ─⏸─ Verificação ─⏸─ Entrega ─⏸─ próxima fase
```

Com `--direto`, a pausa entre construção e verificação some. Só você libera uma pausa: agentes, notificações, plugins e agendamentos não conseguem.

## 🗂️ Só o painel

Sem acionar a empresa, peça em qualquer projeto: *"registre o plano no segundo cérebro"*. O formato está em [skills/plano/SKILL.md](skills/plano/SKILL.md).

## 💰 Custo

Cada agente começa do zero e gasta tokens. Em tarefa pequena, trabalhar direto sai mais barato: num teste com duas tarefas, a empresa custou cerca de US$ 0,91. Use-a em trabalho de várias etapas.

## 🛠️ Desenvolvimento

```bash
claude plugin validate .
```

```bash
claude plugin test .
```

Para rodar a partir da pasta, sem instalar:

```bash
claude --plugin-dir .
```

| Arquivo | Responsabilidade |
|---|---|
| `hooks/register.tsx` | Eventos |
| `hooks/company.ts`, `hooks/roles.ts` | Cargos, escolha de modelo e prompts |
| `hooks/gates.ts`, `hooks/command.ts` | Pausas e `/core-brain` |
| `hooks/plan.ts` | Leitura do plano e status das tarefas |
| `hooks/records.ts` | Histórico por projeto e indicadores |
| `hooks/draw/` | Dashboard |
