import type { Mode, Role } from '../types'
import { ROLES } from './company'
import { OLD_PLAN_FILE, PLAN_FILE } from './plan'

const VERDICT = 'Termine a resposta com uma linha `VEREDITO: aprovado` ou `VEREDITO: reprovado`. Sem essa linha o trabalho conta como reprovado.'

/** What each role does and how it answers. The description is what the coordinator reads to delegate. */
const BRIEFS: Record<Role, { does: string; how: string }> = {
  planejador: {
    does: 'Quebra o pedido em fases e tarefas e grava o plano do projeto.',
    how: [
      `Grave ${PLAN_FILE} no formato da skill second-brain:plano e um documento legível em docs/planos/<data>-<assunto>.md com fases, tarefas, responsáveis e skills.`,
      `Crie junto, se faltar, .second-brain/.gitignore com o conteúdo "*". Se só existir ${OLD_PLAN_FILE}, leve o conteúdo dele para ${PLAN_FILE}.`,
      'Pedido novo acrescenta fases; nunca apague as anteriores, a menos que o usuário tenha pedido um projeto novo.',
      'Cada tarefa tem um cargo, uma dificuldade e no máximo duas skills instaladas, nenhuma que precise conversar com o usuário.',
      'Não implemente. Responda com um resumo curto das fases e tarefas.',
    ].join(' '),
  },
  pesquisador: { does: 'Lê código e documentação e responde o que foi perguntado.', how: 'Não altere arquivos. Responda com os fatos encontrados e onde estão (arquivo e linha).' },
  arquiteto: { does: 'Define estrutura, contratos e decisões técnicas.', how: 'Responda com as decisões, as interfaces e o porquê, curto o bastante para o desenvolvedor seguir.' },
  designer: { does: 'Desenha telas, textos e experiência de uso.', how: 'Responda com o que foi definido e os arquivos tocados.' },
  desenvolvedor: { does: 'Implementa e corrige código.', how: 'Faça só o que a tarefa pede, rode o que prova que funciona e responda com os arquivos alterados e o resultado.' },
  testador: { does: 'Escreve e roda testes.', how: `Responda com o que foi testado e as falhas, com a saída. ${VERDICT}` },
  revisor: { does: 'Revisa qualidade e segurança sem alterar arquivos.', how: `Responda com os problemas por gravidade, cada um com arquivo e linha. ${VERDICT}` },
  documentador: { does: 'Escreve README, notas e texto de commit.', how: 'Responda com os arquivos alterados. Não faça commit sem o usuário pedir.' },
}

export const agentSpec = (role: Role) => ({
  name: role,
  description: `${ROLES[role].title} da empresa: ${BRIEFS[role].does}`,
  prompt: `Você é o ${ROLES[role].title} de uma equipe de software. ${BRIEFS[role].does}\nQuando o pedido indicar skills, use-as com a ferramenta Skill antes de começar.\n${BRIEFS[role].how}`,
  model: ROLES[role].models.normal,
  ...(ROLES[role].readOnly ? { disallowedTools: ['Write', 'Edit', 'NotebookEdit'] } : {}),
})

/** Added to the system prompt while the company is on. It depends on the mode only, so the cache holds. */
export const coordination = (mode: Mode) =>
  [
    '# Empresa (second-brain)',
    'Você coordena uma equipe fixa. Delegue com a ferramenta de agentes, usando os tipos:',
    ...(Object.keys(ROLES) as Role[]).map(role => `- second-brain:${role}: ${BRIEFS[role].does}`),
    'Triagem: cada agente começa do zero e custa. Responda perguntas e faça ajustes pequenos você mesmo; delegue trabalho de várias etapas, leitura ampla ou o que um agente barato faz bem. Não escolha modelo: o mod escolhe.',
    `Trabalho novo começa pelo planejador, que grava ${PLAN_FILE}. A descrição de cada agente começa por "T<n>" (o número da tarefa) e inclui o hint.`,
    ...(mode.manual
      ? ['Rode em paralelo as tarefas sem dependência entre si. Skills que precisam conversar com o usuário ficam com você.']
      : [
          'Depois que o planejador grava o plano, a empresa trabalha sozinha: o mod dispara ao mesmo tempo todas as tarefas livres, entrega cada tarefa pronta ao testador e ao revisor, e devolve ao desenvolvedor o que for reprovado. Não despache tarefas do plano (o mod recusa as repetidas).',
          'Seu papel: mandar planejar, atender pedidos pequenos e, em cada pausa, resumir ao usuário. Avisos que começam com "[empresa]" vêm do mod: resuma-os ao usuário e espere o "segue". Skills que precisam conversar com o usuário ficam com você.',
        ]),
    mode.direct
      ? 'Pausas: depois de planejar, depois de verificar e depois de entregar cada fase.'
      : 'Pausas: depois de planejar, depois de construir, depois de verificar e depois de entregar cada fase.',
    'Em cada pausa, pare, resuma o que foi feito e espere o usuário responder "segue". O mod recusa a delegação de um setor não liberado; não tente contornar nem faça você mesmo o trabalho dele.',
    'Reprovação ou falha: mande a mesma tarefa de volta ao desenvolvedor. Se o mod recusar por falha no modelo mais alto, pare e avise o usuário.',
    `Ao entregar uma tarefa, grave o hash do commit em "commit" no ${PLAN_FILE}, quando houver commit.`,
  ].join('\n')
