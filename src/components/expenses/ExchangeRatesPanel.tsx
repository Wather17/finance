"use client";

import { useState, type FormEvent } from "react";
import { parseDecimalInput, type ExchangeRates } from "@/lib/expenses";

interface ExchangeRatesPanelProps {
  exchangeRates: ExchangeRates;
  onRatesUpdated: () => Promise<void>;
}

function formatRateInput(value: number): string {
  return String(value).replace(".", ",");
}

export function ExchangeRatesPanel({
  exchangeRates,
  onRatesUpdated,
}: ExchangeRatesPanelProps) {
  const [usdInput, setUsdInput] = useState(formatRateInput(exchangeRates.USD));
  const [eurInput, setEurInput] = useState(formatRateInput(exchangeRates.EUR));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    const parsedUsd = parseDecimalInput(usdInput);
    const parsedEur = parseDecimalInput(eurInput);

    if (parsedUsd === null || parsedEur === null) {
      setError("Informe taxas de câmbio numéricas maiores que zero.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/settings/exchange-rates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ USD: parsedUsd, EUR: parsedEur }),
      });

      const data = (await response.json()) as {
        error?: string;
        details?: Record<string, string>;
      };

      if (!response.ok) {
        const detailsMsg = data.details
          ? Object.values(data.details).join(" ")
          : null;
        setError(detailsMsg || data.error || "Não foi possível salvar taxas.");
        return;
      }

      await onRatesUpdated();
      setUsdInput(formatRateInput(parsedUsd));
      setEurInput(formatRateInput(parsedEur));
      setSuccess("Taxas atualizadas e totais recalculados.");
    } catch {
      setError("Erro de rede ao salvar taxas de câmbio.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-labelledby="exchange-rates-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="exchange-rates-heading"
            className="text-sm font-semibold text-slate-900"
          >
            Taxas de câmbio locais (para BRL)
          </h2>
          <p className="text-xs text-slate-500">
            Ajuste manual para assinaturas em dólar ou euro (funciona 100%
            offline).
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <div className="flex-1">
          <label
            htmlFor="rate-usd"
            className="block text-xs font-medium text-slate-700"
          >
            1 USD em BRL
          </label>
          <input
            id="rate-usd"
            name="usd"
            type="text"
            inputMode="decimal"
            value={usdInput}
            onChange={(e) => setUsdInput(e.target.value)}
            placeholder="5,80"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <div className="flex-1">
          <label
            htmlFor="rate-eur"
            className="block text-xs font-medium text-slate-700"
          >
            1 EUR em BRL
          </label>
          <input
            id="rate-eur"
            name="eur"
            type="text"
            inputMode="decimal"
            value={eurInput}
            onChange={(e) => setEurInput(e.target.value)}
            placeholder="6,20"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? "Salvando..." : "Salvar taxas"}
        </button>
      </form>

      {error ? (
        <p role="alert" className="mt-2.5 text-xs font-medium text-rose-600">
          {error}
        </p>
      ) : null}

      {success ? (
        <p
          aria-live="polite"
          className="mt-2.5 text-xs font-medium text-emerald-700"
        >
          {success}
        </p>
      ) : null}
    </section>
  );
}
