# Painel Principal (Dashboard)

## Como usar e conferir

1. Inicie a aplicação (`npm run dev` ou `npm run build && npm run start`) e acesse `/`.
2. O painel inicial exibe 5 blocos consolidados:
   - **Renda líquida mensal e margem livre**: permite informar, editar e limpar a renda líquida mensal em `BRL` diretamente em `/` (persistida na tabela `settings` sob a chave `monthly_net_income_cents` via `GET`/`PUT /api/settings/income`), exibindo `Renda líquida mensal`, `Custos fixos comprometidos`, `Sobra após custos fixos`, `Aportes planejados` (somados automaticamente dos `monthly_contribution_cents` das caixinhas) e `Livre para gastar no mês` (preservando e destacando valores negativos quando os compromissos superam a renda).
   - **Custo fixo comprometido**: total mensal e anual equivalente em `BRL`, além de breakdown por moeda ativa (`BRL`, `USD`, `EUR`) quando houver despesas estrangeiras.
   - **Termômetro da reserva de emergência**: soma das caixinhas `emergency_fund`, meses de custo fixo cobertos (com 1 casa decimal), progresso em relação à meta consolidada, aporte mensal planejado consolidado e projeção de meses até atingir a meta.
   - **Próximos vencimentos (30 dias)**: despesas `active` com vencimento nos próximos `0..30` dias ordenadas da mais próxima para a mais distante, com destaque visual para `<= 7` dias (`Hoje`, `Amanhã` ou `Em X dias`).
   - **Resumo das caixinhas**: lista compacta de todas as caixinhas com saldo atual, meta efetiva, progresso, aporte planejado, projeção de meses até a meta e atalho para `/metas`.
3. Também é possível consultar ou atualizar a renda líquida e inspecionar o JSON consolidado via API (com `referenceDate` opcional para inspeção determinística):

   ```bash
   curl -s -X PUT http://localhost:3000/api/settings/income \
     -H "Content-Type: application/json" \
     -d '{"monthly_net_income_cents": 550000}'

   curl -s "http://localhost:3000/api/dashboard?referenceDate=2026-03-10"
   ```

   Resultado esperado: HTTP `200` com `income_summary`, `fixed_costs`, `upcoming_due_expenses`, `emergency_fund` e `goals`. Para limpar a renda configurada, envie `{"monthly_net_income_cents": null}`.

## Decisões e consistência

- **Lógica agregadora pura (`src/lib/dashboard.ts` e `src/lib/income.ts`)**: `buildDashboardSummary(...)` reutiliza diretamente `summarizeFixedExpenses`, `enrichFixedExpense` (`src/lib/expenses.ts`), `enrichGoal`, `summarizeGoals` (`src/lib/goals.ts`) e `computeIncomeSummary` (`src/lib/income.ts`), alimentando `income_summary.planned_contributions_cents` com `goalsSummary.total_planned_monthly_contribution_cents` (respeitando override explícito quando fornecido em testes) e consolidando `remaining_to_target_cents`, `planned_monthly_contribution_cents` e `estimated_months_to_target` em `emergency_fund`.
- **Persistência em `settings` (`monthly_net_income_cents`)**: armazena a renda mensal em centavos `INTEGER >= 0` e remove a chave quando o usuário limpa para `null`.
- **Renderização dinâmica (`export const dynamic = "force-dynamic"`)**: aplicada em `src/app/page.tsx`, `GET /api/dashboard` e `/api/settings/income` para impedir cache estático do Next.js App Router, garantindo que alterações em `/`, `/despesas` ou `/metas` apareçam imediatamente.

## Casos de borda conhecidos

- **Banco vazio ou renda não configurada (`null`)**: retorna `income_summary.monthly_net_income_cents: null`, `remaining_after_fixed_cents: null`, `free_to_spend_cents: null` (além de totais `0`, `upcoming_due_expenses: []` e `emergency_fund.months_covered: null`, sem `NaN`), exibindo estado orientativo para cadastrar a renda sem quebrar os demais cards.
- **Renda `0` ou margem negativa**: `monthly_net_income_cents: 0` é aceito como valor configurado válido (`>= 0`); quando os custos fixos ou aportes planejados superam a renda, `remaining_after_fixed_cents` e `free_to_spend_cents` preservam o sinal negativo com destaque visual de alerta.
- **Despesas pausadas (`status = 'paused'`)**: permanecem fora dos totais mensal/anual, do cálculo da margem livre e da lista de próximos vencimentos, mesmo que a data do mês caia dentro dos próximos 30 dias.
- **Reserva existente sem despesas fixas ativas**: exibe o saldo acumulado da reserva e orienta cadastrar despesas em `/despesas` em vez de dividir por zero.
