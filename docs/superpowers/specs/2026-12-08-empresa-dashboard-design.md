# Segundo cérebro como empresa: desenho

Data: 2026-12-08. Tamanho: projeto.

## Intenção

O mod passa a funcionar como uma empresa com equipe fixa. Em cada projeto, cada setor faz a sua parte. O trabalho é delegado ao modelo mais barato capaz de cada tarefa, para não gastar modelo forte com o que haiku ou sonnet resolvem. Um dashboard mostra, só para observação, o que está sendo feito e por onde o trabalho está passando.

## Objetivos

- Equipe fixa de 8 agentes registrados pelo mod.
- Escolha de modelo por cargo e dificuldade, com subida de degrau em caso de falha.
- Fable só com `--max`.
- A empresa só age quando chamada por `/core-brain`.
- Plano vivo, em fases, criado e atualizado dentro do projeto, com pausas para o usuário.
- Cada tarefa pode usar skills instaladas.
- Dashboard em tela cheia, sem rolagem, no estilo neon atual.
- Animação ligada ao estado real: só há fluxo onde há trabalho passando.

## Não objetivos

- O dashboard não recebe ações.
- Projetos não criam nem alteram cargos. Contratar é mudar o código do mod.
- Publicação no diretório de plugins (licença, ícone, remoto) fica para depois.

## Seria uma falha

- Delegar tudo ao modelo mais forte.
- Animação decorativa que não corresponde ao que acontece.
- Dashboard simplório ou espremido.

## Caminhos considerados

| | Como escolhe o modelo | Troca |
|---|---|---|
| A | Fixo por cargo | Previsível, mas erra o custo em tarefas fáceis e difíceis |
| **B (escolhido)** | Faixa por cargo, definida pela dificuldade da tarefa | Previsível e sem custo extra por decisão |
| C | Um haiku classifica cada delegação | Julga melhor, mas gasta tokens e varia |

## Acionamento

| Comando | Efeito |
|---|---|
| `/core-brain init` | Liga a empresa na sessão inteira |
| `/core-brain <pedido>` | Usa a empresa só naquele pedido, até terminar |
| `/core-brain off` | Desliga; plano e painel ficam |
| `/brain` | Só abre o painel |

- `--max` acompanha `init` ou o pedido e vale enquanto a empresa estiver ligada por ele.
- Sessão nova começa desligada. Com `init`, retoma o plano do projeto de onde parou.
- Ter um plano no projeto não liga nada. Desligada, o mod não delega, não muda modelo, não altera o prompt e não recusa agentes.

## Equipe

| Cargo (`second-brain:<id>`) | Faz | simples | normal | difícil / teto |
|---|---|---|---|---|
| `planejador` | Quebra o pedido em etapas e tarefas, grava o plano | sonnet | sonnet | opus |
| `pesquisador` | Lê código e documentação | haiku | haiku | sonnet |
| `arquiteto` | Estrutura e contratos | opus | opus | opus |
| `designer` | Telas e experiência | sonnet | sonnet | opus |
| `desenvolvedor` | Implementa e corrige | sonnet | sonnet | opus |
| `testador` | Escreve e roda testes | haiku | haiku | sonnet |
| `revisor` | Qualidade e segurança | sonnet | sonnet | opus |
| `documentador` | README, notas, texto de commit | haiku | haiku | sonnet |

As faixas (padrão → teto) foram aprovadas. A divisão entre as colunas simples, normal e difícil é decisão do construtor registrada acima.

### Regras de modelo

- A sessão principal coordena e continua no modelo que o usuário escolheu.
- O mod define o modelo só dos agentes da empresa, no `agent.spawn`, mesmo que a chamada peça outro. Outros agentes passam intactos.
- Falha ou reprovação: a próxima execução da mesma tarefa sobe um degrau (haiku → sonnet → opus), até o teto do cargo. Falhou no teto: a coordenação para e avisa o usuário.
- Reprovação: o revisor e o testador terminam a resposta com `VEREDITO: aprovado` ou `VEREDITO: reprovado`. Sem veredito, conta como não aprovado.
- `--max` acrescenta fable como degrau acima do opus, nos cargos cujo teto é opus. Fable nunca é o modelo inicial. Se a conta recusar, volta para opus e registra na atividade.
- Cada escolha fica registrada com o motivo (cargo, dificuldade, número de tentativas).

## Plano e fluxo

Ao ser acionada para um trabalho novo, a empresa cria o plano no projeto pelo Planejador:

- `.claude/second-brain.json`: dados que alimentam o painel (arquivo local, fora de commits).
- `docs/planos/<data>-<assunto>.md`: documento legível com fases, tarefas, responsáveis, modelos e skills. Entra em commit só se o usuário pedir.

### Dois níveis

- **Fases do projeto** (ex.: "login", "faturas"): podem ser criadas, ajustadas ou reordenadas ao longo do trabalho. As concluídas ficam no histórico.
- **Setores dentro da fase**, derivados do cargo: Plano (planejador), Desenho (pesquisador, arquiteto, designer), Construção (desenvolvedor), Verificação (testador, revisor), Entrega (documentador).

Um pedido novo acrescenta fases ao plano existente. O plano só é substituído quando o usuário pedir um projeto novo.

### Tarefas

- O arquivo tem `phases` (número e nome; a liberação fica no `$.store`) e cada tarefa ganha `phase`, `role` (um dos 8), `level` (`simples`, `normal`, `dificil`; ausente = `normal`) e `skills`. Os campos atuais continuam valendo.
- A numeração das tarefas é única no plano inteiro, e dependências podem apontar para fases anteriores.
- A descrição do agente começa com `T<n>`, que liga a execução à tarefa. O cargo vem do tipo do agente; os prefixos `R` e `F` deixam de ser necessários.
- Verificação reprovada devolve a tarefa a "em andamento" e conta como retrabalho.
- Plano antigo, sem fases ou `role`, abre como uma fase só, com tarefas sem funcionário.
- O limite passa a ser 24 tarefas por fase.

### Pausas

Cada fase segue: planejar → **pausa** → construir → **pausa** → verificar → **pausa** → corrigir (se preciso) e entregar → **pausa** antes da próxima fase.

- Em cada pausa a coordenação resume o que foi feito e espera o usuário: seguir, ajustar ou mudar o rumo.
- Quem garante a pausa é o mod: ele guarda o que está liberado e recusa (`{ deny }`) a delegação de um setor ainda não liberado, com o motivo.
- A liberação vem só de uma mensagem do usuário, nunca de uma resposta de agente.
- `--direto` junta construção e verificação sem pausa entre elas.

### Triagem

Delegar custa: cada agente começa do zero. A coordenação responde perguntas e faz ajustes pequenos ela mesma, e delega só o que compensa (trabalho de várias etapas, leitura ampla ou tarefa que um modelo mais barato faz bem). A coordenação roda no modelo da sessão; o mod não o troca.

### Skills por tarefa

- O Planejador escolhe entre as skills instaladas, no máximo duas por tarefa, e as registra no plano.
- O funcionário recebe a instrução de usá-las; o painel mostra quais está usando.
- Skills que precisam conversar com o usuário (ex.: brainstorming) ficam com a coordenação.

### Instruções à coordenação

Com a empresa ligada, uma seção curta acrescentada ao prompt de sistema (`prompt.compose`) define quem faz o quê, triagem, paralelismo, pausas, skills e atualização do plano e do `commit`. Ligar e desligar muda o prompt uma vez, o que invalida o cache naquele turno.

## Dados

Persistidos por pasta de projeto em `$.store`: execuções (cargo, tarefa, modelo, motivo, estado, ações, tokens, início, fim, fase, skills), atividade (últimos 100 eventos), memória por tarefa e liberações de fase. Fases concluídas guardam o resumo e o consumo; um projeto novo descarta tudo do anterior. A identidade da tarefa continua sendo número, nome e `hint`.

O painel não gasta tokens: é desenhado por código.

Indicadores do topo: fase atual, tarefas prontas, agentes ativos, tokens, percentual de tokens em haiku e sonnet, retrabalhos, tempo decorrido. O consumo também é registrado por fase, para comparar custos.

## Dashboard

Referência visual aprovada: [2026-12-08-dashboard-mockup.html](2026-12-08-dashboard-mockup.html) (dados fictícios, com fase, pausa, empresa ligada e skills).

- **Topo:** anel de progresso, "fase N de M", indicadores e legenda de modelos, sem caixa.
- **Setores:** cinco blocos ligados, da fase atual; luz só entre os que estão em andamento. Em pausa, o setor seguinte mostra "aguardando você".
- **Empresa (destaque):** 8 cartões em serpentina, com robô, ícone, tarefa, estado e ponto da cor do modelo. A ação atual aparece na segunda coluna. A linha entre dois funcionários acende quando quem recebe está trabalhando com a entrega do outro (dependência entre as tarefas).
- **Fluxo das tarefas:** grafo de dependências da fase atual, em colunas por profundidade. Redesenha quando a fase muda; fases anteriores aparecem na atividade e na memória.
- **Segunda coluna:** em execução, setor atual, próximas, atividade, cofre de memória.
- **Espaçamento:** escala 4/8/12/16/24/32; texto de 11px no mínimo.
- **Quando não cabe:** a atividade e depois a memória mostram menos itens. No grafo, colunas já entregues se resumem a um nó com a contagem.
- **Sem plano:** mensagem explicando `/core-brain`. O painel indica se a empresa está ligada.
- **Funcionário sem tarefa:** cartão apagado com "livre". Com várias execuções do mesmo cargo, o cartão mostra a mais recente e "+N".

### Superfícies

- Desktop, tela cheia (`/brain`): dashboard completo.
- Painel estreito (menos de 1100×680): setores, quem está trabalhando e a segunda coluna, empilhados. *Proposta, ainda não confirmada.*
- Terminal: versão em texto com fases, equipe e tarefas.

## Restrições técnicas

- Claude Code 2.1.335 ou mais novo (`placement: 'full'`).
- SVG sem script e sem cliques, até 131.072 caracteres por bloco.
- Um desenho reinicia a animação quando o conteúdo muda: topo, etapas, empresa, grafo e coluna são blocos separados, e o que muda a cada ferramenta (ação atual, contagem) não pode reiniciar a empresa a todo instante.
- O tamanho disponível vem em células (`bodyColumns`, `scroll.bodyRows`), convertidas para pixels por aproximação. Caber sem rolagem precisa ser conferido no app real.

## A confirmar no primeiro passo da implementação

1. Como a recusa de fable pela conta chega ao mod.
2. Se `agent.spawn` permite trocar o modelo de um agente registrado pelo próprio mod.
3. Se os blocos separados cabem lado a lado na tela cheia sem rolagem.
4. Se os subagentes enxergam e conseguem chamar as skills instaladas, e como o Planejador obtém a lista delas.
5. Como distinguir a liberação do usuário de outras entradas (`prompt.submit`).

## Robustez incluída

`.catch` nos hooks `agent.spawn` e `tool.call`; não relistar agentes a cada ação de um agente fora do plano; limpeza de memória de planos antigos.

## Testes

Ligar, desligar e uso único; mod inerte quando desligado; recusa de delegação sem liberação; fases e plano antigo; escolha e subida de modelo por cargo e nível; `--max` ligado e desligado; veredito do revisor; persistência entre sessões; desenho sem texto fora das caixas e abaixo do teto de caracteres; os testes atuais continuam passando.

## Fica a critério do construtor

Textos dos prompts dos 8 agentes, ferramentas liberadas a cada um (pesquisador e revisor sem escrita), divisão dos arquivos de desenho e formato exato dos registros no `$.store`.
