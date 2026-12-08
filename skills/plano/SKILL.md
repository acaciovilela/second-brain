---
name: plano
description: Registrar ou atualizar as tarefas no painel "segundo cérebro". Use quando o usuário pedir para acompanhar um plano no painel, ou quando o projeto já tiver .claude/second-brain.json e uma tarefa for entregue.
---

Escreva `.claude/second-brain.json` na pasta onde a sessão roda:

```json
{
  "tasks": [
    { "n": 1, "name": "Consultas", "area": "backend", "deps": [], "makes": "app/tools/", "hint": "fiscal tools" },
    { "n": 2, "name": "Revisão", "area": "qualidade", "deps": [1], "makes": "diff completo", "hint": "fiscal review", "commit": "50ba7d4b" }
  ]
}
```

- `n` (inteiro) e `name` são obrigatórios; o resto é opcional. Até 24 tarefas.
- `area` agrupa as tarefas no desenho.
- Descreva cada agente começando por `T<n>` (implementa), `R<n>` (revisa) ou `F<n>` (corrige) e incluindo o `hint`, ex.: "T1 fiscal tools".
- Ao entregar uma tarefa, grave o hash do commit em `commit`: é o que a marca como pronta depois que a sessão acaba.
- Plano novo substitui o anterior. O arquivo é local: não o inclua em commits sem o usuário pedir.
