import React, { useState } from 'react';
import {
  BarChart3,
  Clock,
  FileDown,
  Lightbulb,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { AnalyticsPeriod, StoreAnalyticsResult } from '../../hooks/useStoreAnalytics';

interface StoreSmartReportTabProps {
  storeName: string;
  analytics: StoreAnalyticsResult;
  period: AnalyticsPeriod;
  onChangePeriod: (period: AnalyticsPeriod) => void;
  onOpenChampions: () => void;
}

function formatBRL(value: number): string {
  return `R$ ${value.toFixed(2).replace('.', ',')}`;
}

export const StoreSmartReportTab: React.FC<StoreSmartReportTabProps> = ({
  storeName,
  analytics,
  period,
  onChangePeriod,
  onOpenChampions,
}) => {
  const [compareTraditionalApp, setCompareTraditionalApp] = useState(true);

  const maxDayOrders = Math.max(
    1,
    ...analytics.weekdaySeries.map((day) => day.orderCount)
  );
  const maxSlotOrders = Math.max(
    1,
    ...analytics.timeSlots.map((slot) => slot.orderCount)
  );

  return (
    <div id="saboro-report-print-root" className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-extrabold text-[#1F1A17] inline-flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-[#C62F2B]" />
              Relatório da minha loja
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
              Dados reais
            </span>
          </div>
          <p className="text-xs text-[#6B5D52] mt-0.5">
            {storeName} · Comissão Zero Saborô · Cancelados e duplicados filtrados automaticamente
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FAF7F2] border border-[#E9DCC8]">
            {([
              ['7d', '7 dias'],
              ['30d', '30 dias'],
              ['all', 'Tudo'],
            ] as Array<[AnalyticsPeriod, string]>).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => onChangePeriod(key)}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  period === key
                    ? 'bg-[#C62F2B] text-white'
                    : 'text-[#5C4E44] hover:text-[#1F1A17]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] px-4 rounded-xl bg-[#1F1A17] hover:bg-[#332A25] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileDown className="h-4 w-4" />
            Exportar PDF
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[#E9DCC8] bg-white p-4">
          <p className="text-xs font-semibold text-[#6B5D52]">Faturamento</p>
          <p className="text-xl font-extrabold text-[#1F1A17] mt-1 tabular-nums">
            {formatBRL(analytics.totalRevenue)}
          </p>
          <p className="text-[11px] text-emerald-700 font-semibold mt-1">
            100% seu (0% comissão)
          </p>
        </div>

        <div className="rounded-2xl border border-[#E9DCC8] bg-white p-4">
          <p className="text-xs font-semibold text-[#6B5D52]">Pedidos válidos</p>
          <p className="text-xl font-extrabold text-[#1F1A17] mt-1 tabular-nums">
            {analytics.orderCount}
          </p>
          <p className="text-[11px] text-[#6B5D52] mt-1">
            Sem cancelamentos/duplicatas
          </p>
        </div>

        <div className="rounded-2xl border border-[#E9DCC8] bg-white p-4">
          <p className="text-xs font-semibold text-[#6B5D52]">Ticket médio</p>
          <p className="text-xl font-extrabold text-[#1F1A17] mt-1 tabular-nums">
            {formatBRL(analytics.avgTicket)}
          </p>
          <p className="text-[11px] text-[#6B5D52] mt-1 tabular-nums">
            Cupons roleta: {formatBRL(analytics.rouletteDiscountTotal)}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-semibold text-emerald-900">Economia Comissão Zero</p>
            <button
              type="button"
              onClick={() => setCompareTraditionalApp((prev) => !prev)}
              className="text-[11px] font-bold text-emerald-800 underline cursor-pointer no-print"
            >
              {compareTraditionalApp ? 'Ocultar 12%' : 'Comparar 12%'}
            </button>
          </div>
          <p className="text-xl font-extrabold text-emerald-800 mt-1 tabular-nums">
            {compareTraditionalApp
              ? formatBRL(analytics.traditionalAppCommission12Pct)
              : 'R$ 0,00 taxa'}
          </p>
          <p className="text-[11px] text-emerald-800 mt-1">
            {compareTraditionalApp
              ? 'Economizado vs. app tradicional (12%)'
              : 'Taxa por pedido no Saborô: 0%'}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Horizontal Weekday Bar Chart */}
        <section className="rounded-2xl border border-[#E9DCC8] bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFE3D1]">
            <h3 className="text-sm font-bold text-[#1F1A17]">Movimento por dia (Seg–Dom)</h3>
            {analytics.bestWeekday && (
              <span className="text-xs font-semibold text-[#C62F2B]">
                Melhor: {analytics.bestWeekday.dayLabel}
              </span>
            )}
          </div>

          <div className="space-y-2.5">
            {analytics.weekdaySeries.map((day) => {
              const widthPct = Math.round((day.orderCount / maxDayOrders) * 100);
              const isPeak = analytics.bestWeekday?.dayIndex === day.dayIndex && day.orderCount > 0;
              return (
                <div key={day.dayIndex} className="grid grid-cols-[44px_1fr_92px] items-center gap-2.5">
                  <span className="text-xs font-bold text-[#5C4E44]">{day.shortLabel}</span>
                  <div className="h-3.5 rounded-full bg-[#F3ECE0] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isPeak ? 'bg-[#C62F2B]' : 'bg-[#EA580C]/80'
                      }`}
                      style={{ width: `${day.orderCount > 0 ? Math.max(6, widthPct) : 0}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold text-[#1F1A17] text-right tabular-nums">
                    {day.orderCount} · {formatBRL(day.revenue)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Peak Time Slots */}
        <section className="rounded-2xl border border-[#E9DCC8] bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFE3D1]">
            <h3 className="text-sm font-bold text-[#1F1A17] inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-[#C62F2B]" />
              Horários de pico
            </h3>
            {analytics.peakTimeSlot && (
              <span className="text-xs font-semibold text-[#C62F2B] tabular-nums">
                Pico: {analytics.peakTimeSlot.label}
              </span>
            )}
          </div>

          <div className="space-y-3">
            {analytics.timeSlots.map((slot) => {
              const widthPct = Math.round((slot.orderCount / maxSlotOrders) * 100);
              const isPeak = analytics.peakTimeSlot?.id === slot.id && slot.orderCount > 0;
              return (
                <div key={slot.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-bold tabular-nums ${isPeak ? 'text-[#C62F2B]' : 'text-[#1F1A17]'}`}>
                      {slot.label}
                    </span>
                    <span className="text-[#5C4E44] font-semibold tabular-nums">
                      {slot.orderCount} pedidos ({slot.sharePct}%) · {formatBRL(slot.revenue)}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#F3ECE0] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isPeak ? 'bg-[#C62F2B]' : 'bg-amber-500'}`}
                      style={{ width: `${slot.orderCount > 0 ? Math.max(6, widthPct) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Smart Insights & Shortcut */}
      <section className="rounded-2xl border border-[#E9DCC8] bg-[#FCF9F4] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#1F1A17] inline-flex items-center gap-1.5">
            <Lightbulb className="h-4 w-4 text-amber-600" />
            Leituras inteligentes da sua operação
          </h3>
          <button
            type="button"
            onClick={onOpenChampions}
            className="min-h-[40px] px-3.5 rounded-xl bg-white border border-[#DECDB6] hover:border-[#C62F2B] text-xs font-bold text-[#1F1A17] inline-flex items-center gap-1.5 cursor-pointer no-print"
          >
            <Trophy className="h-3.5 w-3.5 text-[#C62F2B]" />
            Ver Produtos Campeões e criar oferta
          </button>
        </div>

        <ul className="space-y-2">
          {analytics.insights.map((line, index) => (
            <li
              key={index}
              className="flex items-start gap-2 text-xs text-[#4A3E35] leading-relaxed"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C62F2B] mt-0.5 shrink-0" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
