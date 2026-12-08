# Segundo cérebro

Mod do Claude Code: uma empresa de 8 agentes acionada por `/core-brain`, e um painel com as tarefas do projeto, os agentes e a memória por tarefa. Desligada, o mod só observa: não altera modelo nem prompt.

Instalação: o link `~/.claude/skills/second-brain` aponta para esta pasta, e o mod carrega em toda sessão nova (com o volume montado).

## Empresa

| Comando | Efeito |
|---|---|
| `/core-brain init` | Liga a empresa na sessão inteira |
| `/core-brain <pedido>` | Usa a empresa só naquele pedido, até terminar |
| `/core-brain segue` | Libera a próxima pausa (ou envie só "segue") |
| `/core-brain off` | Desliga; plano e painel ficam |
| `/core-brain` | Mostra o estado e os comandos |

Opções no começo do pedido ou depois de `init`: `--max` permite fable como último degrau; `--direto` verifica sem pausa depois de construir.

Cargos: planejador, pesquisador, arquiteto, designer, desenvolvedor, testador, revisor e documentador. O mod escolhe o modelo pelo cargo e pela dificuldade da tarefa e sobe um degrau a cada falha ou reprovação. Cada fase para depois de planejar, construir, verificar e entregar.

O histórico (execuções, memória e liberações) fica por pasta de projeto e volta na sessão seguinte.

## Uso do painel

Em qualquer projeto, peça "registre o plano no segundo cérebro". Isso grava `.second-brain/plan.json` (formato em `skills/plano/SKILL.md`) e o painel abre sozinho ao fim do turno. `/brain` abre em tela cheia. Sem o arquivo, nada aparece.

## Desenvolvimento

    claude plugin validate .
    claude plugin test .

- `hooks/company.ts`, `hooks/roles.ts`: cargos, escolha de modelo e prompts
- `hooks/gates.ts`, `hooks/command.ts`: pausas e `/core-brain`
- `hooks/plan.ts`: leitura do plano e status das tarefas
- `hooks/records.ts`: histórico por projeto e indicadores
- `hooks/draw/`: o dashboard (topo, empresa, fluxo, coluna lateral e tamanhos)
- `hooks/register.tsx`: eventos
