# Documentação do projeto

Use este índice para ligar guias de uso, decisões e casos de borda do projeto. Em cada guia, indique como começar e como conferir o resultado.

## Guias

- [Setup local, SQLite (`node:sqlite`) e PWA](setup.md) — pré-requisitos, variáveis de ambiente, migrations, instalação PWA e decisões arquiteturais.
- [Despesas fixas, assinaturas e conversão de moeda](expenses.md) — endpoints REST, fórmulas de equivalência mensal, câmbio local e regras de vencimento.
- [Reserva de emergência, caixinhas e movimentações](goals.md) — schema `goals`/`goal_transactions`, cálculo dinâmico por meses de custo fixo, aportes/resgates e casos de borda.
- [Painel principal (Dashboard)](dashboard.md) — renda líquida e margem livre, consolidação de custo fixo, vencimentos em 7/30 dias, termômetro da reserva e `force-dynamic`.
- [CI de Pull Requests, cobertura e smoke HTTP](ci.md) — os 3 jobs paralelos (`lint-typecheck`, `test-coverage`, `build-smoke`), thresholds Vitest (`>= 80%`) e `scripts/smoke-server.mjs`.
- [Build standalone, GitHub Releases e `systemd --user`](release.md) — empacotamento `.tar.gz`, `SHA256SUMS.txt`, workflow de release, atualização segura do SQLite e serviço local no notebook Linux.
