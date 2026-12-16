# Reserva de Emergência, Caixinhas e Movimentações

## Como usar e conferir

1. Inicie a aplicação (`npm run dev` ou `npm run build && npm run start`) e acesse `/metas`.
2. Crie uma reserva de emergência vinculada a meses de custo fixo ou uma caixinha com valor fixo via interface ou API:

   ```bash
   curl -s -X POST http://localhost:3000/api/goals \
     -H 'Content-Type: application/json' \
     -d '{"name":"Reserva de Emergência","kind":"emergency_fund","target_mode":"months_of_fixed_expenses","target_months":6}'
   ```

   Resultado esperado: HTTP `201` com `item.effective_target_cents` calculado a partir do custo fixo mensal ativo em BRL (ou `0` com `months_covered: null` quando não houver despesas fixas ativas).

3. Registre um aporte (`deposit`) e depois tente um resgate (`withdraw`) acima do saldo:

   ```bash
   curl -s -X POST http://localhost:3000/api/goals/1/transactions \
     -H 'Content-Type: application/json' \
     -d '{"type":"deposit","amount_cents":50000,"occurred_on":"2026-03-10","note":"Aporte inicial"}'

   curl -s -X POST http://localhost:3000/api/goals/1/transactions \
     -H 'Content-Type: application/json' \
     -d '{"type":"withdraw","amount_cents":60000,"occurred_on":"2026-03-11"}'
   ```

   Resultado esperado: o aporte retorna HTTP `201` e atualiza o saldo para `50000` (`R$ 500,00`); o resgate excedente retorna HTTP `400` com `"Saldo insuficiente na caixinha."` sem alterar o saldo.

4. Consulte o extrato em `GET /api/goals/1/transactions` (ordenado por `occurred_on DESC, created_at DESC`) e exclua lançamentos em `DELETE /api/goals/[id]/transactions/[txId]`.

## Regras de cálculo e decisões

- **Saldo calculado exclusivamente do extrato**: `current_balance_cents` nunca é armazenado em coluna denormalizada; deriva sempre de `SUM(deposit) - SUM(withdraw)` em `goal_transactions`.
- **Meta dinâmica em meses de custo fixo**: quando `target_mode === 'months_of_fixed_expenses'`, `effective_target_cents = Math.round(target_months * monthlyFixedTotalBrlCents)`. Alterações em `/despesas` (nova despesa, pausa, exclusão ou câmbio) refletem imediatamente em `/metas`.
- **Consistência transacional (`BEGIN IMMEDIATE ... COMMIT`)**: registro de `withdraw` e remoção de `deposit` validam dentro de transação SQLite que o saldo resultante permanece `>= 0`.
- **Módulo de domínio puro (`src/lib/goals.ts`)**: funções de saldo, meta efetiva, progresso percentual e cobertura em meses permanecem isoladas de `node:sqlite` para reutilização no cliente e no Dashboard (`/`).
- **Alternância de `target_mode` no `PATCH /api/goals/[id]`**: ao trocar entre `fixed_amount` e `months_of_fixed_expenses`, o campo oposto é limpo para `null` (reforçado por `CHECK` na tabela `goals`).

## Casos de borda conhecidos

- **Custo fixo mensal igual a zero (`monthlyFixedTotalBrlCents === 0`)**: caixinhas em `months_of_fixed_expenses` retornam `effective_target_cents = 0`, `progress_percent = 0` e `months_covered = null` (sem `NaN` ou divisão por zero), e a interface orienta cadastrar despesas em `/despesas`.
- **Exclusão de aporte já consumido por resgate**: tentar remover via `DELETE /api/goals/[id]/transactions/[txId]` um aporte cujo valor é necessário para cobrir resgates já registrados retorna HTTP `400` explicando a dependência e preserva o saldo.
- **Exclusão de caixinha em cascata**: `DELETE /api/goals/[id]` remove automaticamente todas as movimentações associadas via `ON DELETE CASCADE` (com `PRAGMA foreign_keys = ON`).
