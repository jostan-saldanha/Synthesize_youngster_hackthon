"use client";

import React, { useMemo } from "react";
import type { AcquisitionSnapshot, AppSettings } from "@/types/daq";
import { ADC_MODULES, CHANNELS } from "@/lib/constants";
import { formatTimeSec, formatVoltage } from "@/lib/formatters";
import { StatusBadge } from "@/components/StatusBadge";
import { WaveformChart } from "@/components/WaveformChart";

interface ChannelAnalysisViewProps {
  snapshot: AcquisitionSnapshot;
  settings: AppSettings;
  selectedChannel: number;
  onSelectChannel: (ch: number) => void;
}

export function ChannelAnalysisView({
  snapshot,
  settings,
  selectedChannel,
  onSelectChannel,
}: ChannelAnalysisViewProps) {
  const safeChannel = selectedChannel >= 0 && selectedChannel < CHANNELS.length ? selectedChannel : 0;
  const meta = CHANNELS[safeChannel];
  const stats = snapshot.channels[safeChannel];
  const precision = settings.voltagePrecision;

  const visibleMask = useMemo(
    () => Array.from({ length: CHANNELS.length }, (_, i) => i === safeChannel),
    [safeChannel]
  );

  return (
    <div className="space-y-4">
      {/* 7-Channel Selector Grouped by Module */}
      <div className="flex flex-wrap items-center gap-3 rounded-[2px] border border-border bg-surface p-2">
        {ADC_MODULES.map((mod) => (
          <div key={mod.id} className="flex flex-wrap items-center gap-1.5">
            <span className="px-1 font-mono text-[10px] font-semibold text-ink-muted">
              {mod.address}:
            </span>
            {mod.channels.map((chIdx) => {
              const c = CHANNELS[chIdx];
              const active = c.index === safeChannel;
              return (
                <button
                  key={c.index}
                  type="button"
                  onClick={() => onSelectChannel(c.index)}
                  className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "border-accent-border bg-accent-subtle text-accent"
                      : "border-border bg-surface-subtle text-ink-secondary hover:bg-surface-muted hover:text-ink"
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-[1px]"
                    style={{ backgroundColor: c.color }}
                  />
                  {c.shortLabel}
                  {c.isDac && (
                    <span className="font-mono text-[9px] font-semibold text-accent">DAC</span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Selected Channel Metrics */}
      <section className="rounded-[2px] border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle px-4 py-2">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-[1px]"
              style={{ backgroundColor: meta.color }}
            />
            <h2 className="text-[12px] font-semibold uppercase tracking-wider text-ink">
              {meta.label}
            </h2>
            <span className="font-mono text-[10px] text-ink-muted">
              ADS1115 {meta.adcAddress} · {meta.adcInput}
            </span>
          </div>
          <StatusBadge status={stats.currentStatus} waiting={!stats.hasData} />
        </div>

        <div className="grid grid-cols-2 divide-x divide-y divide-border sm:grid-cols-3 lg:grid-cols-9 lg:divide-y-0">
          {[
            { label: "Voltage", value: stats.hasData ? formatVoltage(stats.currentVoltage, precision) : "—" },
            { label: "Raw ADC", value: stats.hasData ? String(stats.currentRaw) : "—" },
            { label: "Min", value: stats.hasData ? formatVoltage(stats.minVoltage, precision) : "—" },
            { label: "Max", value: stats.hasData ? formatVoltage(stats.maxVoltage, precision) : "—" },
            { label: "Average", value: stats.hasData ? formatVoltage(stats.avgVoltage, precision) : "—" },
            { label: "Pk-Pk", value: stats.hasData ? formatVoltage(stats.peakToPeak, precision) : "—" },
            { label: "Count", value: stats.totalCount.toLocaleString() },
            { label: "Errors", value: stats.errorCount.toLocaleString(), err: stats.errorCount > 0 },
            { label: "Timestamp", value: stats.hasData ? formatTimeSec(stats.latestTime, 4) : "—" },
          ].map((item) => (
            <div key={item.label} className="px-3 py-2.5">
              <div className="text-[10px] font-medium uppercase tracking-wide text-ink-muted">
                {item.label}
              </div>
              <div
                className={`mt-1 truncate font-mono text-[12px] font-semibold tabular ${
                  item.err ? "text-status-err" : "text-ink"
                }`}
              >
                {item.value}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Single-Channel Waveform */}
      <section className="rounded-[2px] border border-border bg-surface p-2">
        <WaveformChart
          visibleChannels={visibleMask}
          timeWindowSec={settings.timeWindowSec}
          paused={false}
          autoScale={settings.autoScale}
          manualYMin={settings.manualYMin}
          manualYMax={settings.manualYMax}
          refreshFps={settings.chartRefreshFps}
          voltagePrecision={precision}
          height={280}
          emptyMessage={`Waiting for ${meta.shortLabel} data.`}
        />
      </section>

      {/* All 7 Channels Summary Table */}
      <section className="rounded-[2px] border border-border bg-surface">
        <div className="border-b border-border bg-surface-subtle px-4 py-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink">
            Channel Statistics
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-border bg-surface-subtle text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="px-3 py-2">Channel</th>
                <th className="px-3 py-2">ADC</th>
                <th className="px-3 py-2 text-right">Voltage (V)</th>
                <th className="px-3 py-2 text-right">Raw ADC</th>
                <th className="px-3 py-2 text-right">Min (V)</th>
                <th className="px-3 py-2 text-right">Max (V)</th>
                <th className="px-3 py-2 text-right">Avg (V)</th>
                <th className="px-3 py-2 text-right">Pk-Pk (V)</th>
                <th className="px-3 py-2 text-right">Count</th>
                <th className="px-3 py-2 text-right">Errors</th>
                <th className="px-3 py-2 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono tabular">
              {CHANNELS.map((c) => {
                const ch = snapshot.channels[c.index];
                return (
                  <tr
                    key={c.index}
                    onClick={() => onSelectChannel(c.index)}
                    className={`cursor-pointer transition-colors ${
                      c.index === safeChannel ? "bg-accent-subtle/60" : "hover:bg-surface-subtle"
                    }`}
                  >
                    <td className="px-3 py-2 font-sans font-medium text-ink">
                      <span className="flex items-center gap-2">
                        <span
                          className="h-2 w-2 rounded-[1px]"
                          style={{ backgroundColor: c.color }}
                        />
                        {c.shortLabel}
                        {c.isDac && (
                          <span className="rounded-[2px] border border-accent-border bg-accent-subtle px-1 py-0 font-mono text-[9px] font-semibold text-accent">
                            DAC
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-ink-muted">{c.adcAddress}</td>
                    <td className="px-3 py-2 text-right font-semibold text-ink">
                      {ch.hasData ? ch.currentVoltage.toFixed(precision) : "—"}
                    </td>
                    <td className="px-3 py-2 text-right text-ink-secondary">
                      {ch.hasData ? ch.currentRaw : "—"}
                    </td>
                    <td className="px-3 py-2 text-right text-ink-secondary">
                      {ch.hasData ? ch.minVoltage.toFixed(precision) : "—"}
                    </td>
                    <td className="px-3 py-2 text-right text-ink-secondary">
                      {ch.hasData ? ch.maxVoltage.toFixed(precision) : "—"}
                    </td>
                    <td className="px-3 py-2 text-right text-ink-secondary">
                      {ch.hasData ? ch.avgVoltage.toFixed(precision) : "—"}
                    </td>
                    <td className="px-3 py-2 text-right text-ink-secondary">
                      {ch.hasData ? ch.peakToPeak.toFixed(precision) : "—"}
                    </td>
                    <td className="px-3 py-2 text-right text-ink-secondary">
                      {ch.totalCount.toLocaleString()}
                    </td>
                    <td
                      className={`px-3 py-2 text-right ${
                        ch.errorCount > 0 ? "font-semibold text-status-err" : "text-ink-muted"
                      }`}
                    >
                      {ch.errorCount.toLocaleString()}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <StatusBadge status={ch.currentStatus} waiting={!ch.hasData} compact />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
