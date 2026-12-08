# Segundo cérebro

Mod do Claude Code: painel com as tarefas do projeto, os agentes em execução e a memória deixada por tarefa. Só observa: não altera modelo nem prompt.

Instalação: o link `~/.claude/skills/second-brain` aponta para esta pasta, e o mod carrega em toda sessão nova (com o volume montado).

## Uso

Em qualquer projeto, peça "registre o plano no segundo cérebro". Isso grava `.claude/second-brain.json` (formato em `skills/plano/SKILL.md`) e o painel abre sozinho ao fim do turno. `/brain` abre em tela cheia. Sem o arquivo, nada aparece.

## Desenvolvimento

    claude plugin validate .
    claude plugin test .

- `hooks/plan.ts`: leitura do plano e status das tarefas
- `hooks/graph.ts`: desenho principal
- `hooks/panel.ts`: coluna lateral
- `hooks/register.tsx`: eventos
