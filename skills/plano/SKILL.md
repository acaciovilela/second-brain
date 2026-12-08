---
name: plano
description: Registrar ou atualizar as tarefas no painel "segundo cérebro". Use quando o usuário pedir para acompanhar um plano no painel, ou quando o projeto já tiver .claude/second-brain.json e uma tarefa for entregue.
---

Escreva `.claude/second-brain.json` na pasta onde a sessão roda:

```json
{
  "project": "Área do cliente",
  "phases": [{ "n": 1, "name": "Login" }],
  "tasks": [
    { "n": 1, "name": "API de sessão", "phase": 1, "role": "desenvolvedor", "level": "normal", "area": "backend", "deps": [], "makes": "src/auth/", "hint": "auth api", "skills": [] },
    { "n": 2, "name": "Revisão do login", "phase": 1, "role": "revisor", "level": "simples", "deps": [1], "hint": "auth review", "commit": "50ba7d4b" }
  ]
}
```

- `n` (inteiro, único no plano inteiro) e `name` são obrigatórios. Até 24 tarefas por fase.
- `role`: planejador, pesquisador, arquiteto, designer, desenvolvedor, testador, revisor ou documentador.
- `level`: simples, normal ou dificil. `skills`: no máximo duas, e nenhuma que precise falar com o usuário.
- A tarefa de testador ou revisor julga as tarefas em `deps`.
- Descreva cada agente começando por `T<n>` e incluindo o `hint`, ex.: "T1 auth api".
- Ao entregar uma tarefa, grave o hash do commit em `commit`: é o que a marca como pronta depois que a sessão acaba.
- Pedido novo acrescenta fases; o plano só é substituído num projeto novo. O arquivo é local: não o inclua em commits sem o usuário pedir.
