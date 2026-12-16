# Painel Principal (Dashboard)

## Como usar e conferir

1. Inicie a aplicação (`npm run dev` ou `npm run build && npm run start`) e acesse `/`.
2. O painel inicial exibe 4 blocos consolidados:
   - **Custo fixo comprometido**: total mensal e anual equivalente em `BRL`, além de breakdown por moeda ativa (`BRL`, `USD`, `EUR`) quando houver despesas estrangeiras.
   - **Termômetro da reserva de emergência**: soma das caixinhas `emergency_fund`, meses de custo fixo cobertos (com 1 casa decimal) e progresso em relação à meta consolidada.
   - **Próximos vencimentos (30 dias)**: despesas `active` com vencimento nos próximos `0..30` dias ordenadas da mais próxima para a mais distante, com destaque visual para `<= 7` dias (`Hoje`, `Amanhã` ou `Em X dias`).
   - **Resumo das caixinhas**: lista compacta de todas as caixinhas com saldo atual, meta efetiva, progresso e atalho para `/metas`.
3. Também é possível consultar o JSON consolidado via API (com `referenceDate` opcional para inspeção determinística):

   ```bash
   curl -s "http://localhost:3000/api/dashboard?referenceDate=2026-03-10"
   ```

   Resultado esperado: HTTP `200` com `fixed_costs`, `upcoming_due_expenses`, `emergency_fund` e `goals`.

## Decisões e consistência

- **Lógica agregadora pura (`src/lib/dashboard.ts`)**: `buildDashboardSummary(...)` reutiliza diretamente `summarizeFixedExpenses`, `enrichFixedExpense` (`src/lib/expenses.ts`) e `enrichGoal`, `summarizeGoals` (`src/lib/goals.ts`), evitando qualquer duplicação de fórmulas financeiras nos componentes React.
- **Renderização dinâmica (`export const dynamic = "force-dynamic"`)**: aplicada em `src/app/page.tsx` e `GET /api/dashboard` para impedir cache estático do Next.js App Router, garantindo que alterações em `/despesas` ou `/metas` apareçam imediatamente ao voltar para `/`.

## Casos de borda conhecidos

- **Banco vazio ou primeiro acesso**: retorna totais `0`, `upcoming_due_expenses: []` e `emergency_fund.months_covered: null` (sem `NaN`), exibindo estados vazios com CTAs diretos para `/despesas` e `/metas`.
- **Despesas pausadas (`status = 'paused'`)**: permanecem fora dos totais mensal/anual e da lista de próximos vencimentos, mesmo que a data do mês caia dentro dos próximos 30 dias.
- **Reserva existente sem despesas fixas ativas**: exibe o saldo acumulado da reserva e orienta cadastrar despesas em `/despesas` em vez de dividir por zero.
