# Despesas Fixas, Assinaturas e Conversão de Moeda

## Como usar e conferir

1. Inicie a aplicação (`npm run dev` ou `npm run build && npm run start`) e acesse `/despesas`.
2. Ajuste as taxas de câmbio locais (`1 USD` e `1 EUR` em BRL) no painel superior ou via API:

   ```bash
   curl -s -X PUT http://localhost:3000/api/settings/exchange-rates \
     -H 'Content-Type: application/json' \
     -d '{"USD": 5.80, "EUR": 6.20}'
   ```

   Resultado esperado: HTTP `200` com `{"USD":5.8,"EUR":6.2,"updated_at":"..."}`.

3. Cadastre uma despesa fixa mensal ou assinatura em moeda estrangeira via interface ou API:

   ```bash
   curl -s -X POST http://localhost:3000/api/fixed-expenses \
     -H 'Content-Type: application/json' \
     -d '{"name":"Cloud USD","amount_cents":2000,"currency":"USD","billing_cycle":"monthly","due_day":31}'
   ```

   Resultado esperado: HTTP `201` com `item.monthly_brl_cents` igual a `11600` (`R$ 116,00`) e `summary.total_monthly_brl_cents` atualizado.

4. Consulte a consolidação em `GET /api/fixed-expenses` e alterne status (`{"status":"paused"}`) em `PATCH /api/fixed-expenses/[id]` para confirmar que despesas pausadas continuam listadas, mas deixam de compor `total_monthly_brl_cents` e `total_annual_brl_cents`.

## Regras de cálculo e decisões

- **Valores monetários em centavos inteiros (`amount_cents`)**: evita imprecisão de ponto flutuante em somas; cada despesa é convertida para centavos mensais equivalentes na moeda original e arredondada para centavos em BRL com `Math.round` antes de ser somada no total consolidado.
- **Equivalência mensal por ciclo**:
  - `monthly`: `amount_cents`
  - `annual`: `Math.round(amount_cents / 12)`
  - `quarterly`: `Math.round(amount_cents / 3)`
  - `weekly`: `Math.round((amount_cents * 52) / 12)`
- **Módulo de domínio puro (`src/lib/expenses.ts`) separado da persistência (`src/lib/expenses-repository.ts`, `src/lib/exchange-rates.ts`)**: permite reutilizar tipos, validações e cálculos de recorrência/câmbio em componentes client-side e nos domínios de metas e dashboard sem importar `node:sqlite`.
- **Taxas de câmbio offline com seed idempotente**: a migration v2 cria `fixed_expenses` e semeia `exchange_rate_USD = "5.80"` e `exchange_rate_EUR = "6.20"` em `settings` com `INSERT OR IGNORE`, preservando taxas já editadas pelo usuário.

## Casos de borda conhecidos

- **Dia de vencimento inexistente no mês (`getNextDueDate`)**: para `monthly` com `due_day = 31` em fevereiro, o vencimento é ajustado para `28` (ou `29` em anos bissextos, como `2024-02-29`), e para `30` em meses de 30 dias. Ciclos `quarterly` e `annual` preservam o dia âncora original nos ciclos seguintes (ex.: `2024-02-29` retorna `2025-02-28`, mas volta para `2028-02-29`).
- **Datas civis sem deslocamento de fuso horário**: datas `YYYY-MM-DD` são processadas como calendário civil (`parseCivilDate` / `Date.UTC` por dia inteiro) para impedir que fusos negativos desloquem o dia em `-1`.
- **Despesas pausadas (`status = 'paused'`)**: permanecem visíveis na listagem de `/despesas` e em `GET /api/fixed-expenses`, mas são excluídas de `total_monthly_brl_cents`, `total_annual_brl_cents` e `subtotals_by_currency`.
- **Validação estrita na API**: `POST /api/fixed-expenses`, `PATCH /api/fixed-expenses/[id]` e `PUT /api/settings/exchange-rates` validam os dados no servidor (`amount_cents > 0`, taxas `> 0` e finitas, `due_day` obrigatório entre `1..31` para `monthly`) e retornam HTTP `400` com `details` ou `404` quando o ID não existe.
