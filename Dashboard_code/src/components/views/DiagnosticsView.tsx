"use client";

import React from "react";
import { RotateCcw } from "lucide-react";
import type { AcquisitionSnapshot } from "@/types/daq";
import { ADC_MODULES, CHANNELS } from "@/lib/constants";
import { StatusBadge } from "@/components/StatusBadge";

interface DiagnosticsViewProps {
  snapshot: AcquisitionSnapshot;
  onResetSession: () => void;
}

export function DiagnosticsView({ snapshot, onResetSession }: DiagnosticsViewProps) {
  const { scanPeriod, integrity } = snapshot;

  const fmtMs = (v: number | null) => (v !== null ? `${v.toFixed(3)} ms` : "—");
  const fmtDev = (v: number | null) => {
    if (v === null) return "—";
    return `${v >= 0 ? "+" : ""}${v.toFixed(3)} ms`;
  };

  return (
    <div className="space-y-4">
      {/* Timing & Integrity */}
      <section className="rounded-[2px] border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle px-4 py-2">
          <h2 className="text-[12px] font-semibold uppercase tracking-wider text-ink">
            Timing & Data Integrity
          </h2>
          <button
            type="button"
            onClick={onResetSession}
            className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-border-strong bg-surface px-2.5 text-[11px] font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Counters
          </button>
        </div>

        <div className="grid grid-cols-2 divide-x divide-y divide-border sm:grid-cols-4">
          {[
            { label: "Target Period", value: fmtMs(scanPeriod.targetMs) },
            { label: "Measured Period", value: fmtMs(scanPeriod.actualMs) },
            { label: "Min / Max", value: scanPeriod.minMs !== null ? `${scanPeriod.minMs.toFixed(2)} / ${scanPeriod.maxMs?.toFixed(2)} ms` : "—" },
            {
              label: "Deviation",
              value: fmtDev(scanPeriod.deviationMs),
              warn: scanPeriod.deviationMs !== null && Math.abs(scanPeriod.deviationMs) > 0.5,
            },
            { label: "Records Received", value: integrity.totalReceivedRecords.toLocaleString() },
            {
              label: "Invalid CSV",
              value: integrity.invalidCsvRecords.toLocaleString(),
              err: integrity.invalidCsvRecords > 0,
            },
            {
              label: "Duplicates / Missing",
              value: `${integrity.duplicateRecords} / ${integrity.missingRecords}`,
              warn: integrity.duplicateRecords > 0 || integrity.missingRecords > 0,
            },
            {
              label: "UART Errors",
              value: integrity.uartErrors.toLocaleString(),
              err: integrity.uartErrors > 0,
            },
          ].map((item) => (
            <div key={item.label} className="px-4 py-3">
              <div className="text-[10px] font-medium uppercase tracking-wide text-ink-muted">
                {item.label}
              </div>
              <div
                className={`mt-1 font-mono text-[14px] font-semibold tabular ${
                  item.err ? "text-status-err" : item.warn ? "text-status-warn" : "text-ink"
                }`}
              >
                {item.value}
              </div>
            </div>
          ))}
        </div>

        {integrity.lastInvalidLine && (
          <div className="border-t border-border bg-surface-subtle px-4 py-1.5 font-mono text-[10px] text-ink-secondary">
            Last invalid: <span className="text-status-err">{integrity.lastInvalidLine}</span> (
            {integrity.lastInvalidReason})
          </div>
        )}
      </section>

      {/* Channel Fault Summary Grouped by Module */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {ADC_MODULES.map((mod) => (
          <section
            key={mod.id}
            className={`rounded-[2px] border border-border border-l-[3px] bg-surface ${
              mod.id === 1 ? "border-l-[#2B5B84]" : "border-l-[#2A7373]"
            }`}
          >
            <div className="flex items-center justify-between border-b border-border bg-surface-subtle px-4 py-1.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink">
                {mod.title}
              </h3>
              <span className="font-mono text-[10px] text-ink-muted">{mod.address}</span>
            </div>
            <div className="divide-y divide-border">
              {mod.channels.map((chIdx) => {
                const meta = CHANNELS[chIdx];
                const ch = snapshot.channels[chIdx];
                return (
                  <div
                    key={meta.index}
                    className="flex items-center justify-between px-4 py-2 text-[11px]"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-ink">{meta.shortLabel}</span>
                      {meta.isDac && (
                        <span className="rounded-[2px] border border-accent-border bg-accent-subtle px-1 font-mono text-[9px] font-semibold text-accent">
                          DAC
                        </span>
                      )}
                      <StatusBadge status={ch.currentStatus} waiting={!ch.hasData} compact />
                    </div>
                    <div className="flex items-center gap-4 font-mono text-[10px] text-ink-muted tabular">
                      <span>OK: {ch.okCount}</span>
                      <span className={ch.nackCount > 0 ? "text-status-err" : ""}>
                        NACK: {ch.nackCount}
                      </span>
                      <span className={ch.clampedCount > 0 ? "text-status-warn" : ""}>
                        Clamp: {ch.clampedCount}
                      </span>
                      <span>{ch.errorPercent.toFixed(1)}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Event Log */}
      <section className="rounded-[2px] border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border bg-surface-subtle px-4 py-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink">
            Event Log
          </h3>
          <span className="font-mono text-[10px] text-ink-muted">
            {snapshot.events.length} events
          </span>
        </div>
        <div className="max-h-[300px] divide-y divide-border overflow-auto font-mono text-[11px]">
          {snapshot.events.map((ev) => {
            const rowBg =
              ev.level === "error"
                ? "bg-status-errBg/40"
                : ev.level === "warn"
                ? "bg-status-warnBg/40"
                : "";
            const badgeColor =
              ev.level === "error"
                ? "text-status-err"
                : ev.level === "warn"
                ? "text-status-warn"
                : "text-accent";
            return (
              <div key={ev.id} className={`flex items-start gap-3 px-4 py-1.5 ${rowBg}`}>
                <span className="shrink-0 text-ink-muted tabular">[{ev.timestamp}]</span>
                <span className={`w-10 shrink-0 text-[10px] font-semibold uppercase ${badgeColor}`}>
                  {ev.level}
                </span>
                <span className="break-all text-ink">{ev.message}</span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
