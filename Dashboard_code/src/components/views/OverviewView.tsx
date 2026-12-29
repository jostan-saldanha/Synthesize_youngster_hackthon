"use client";

import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import type { AcquisitionSnapshot, AppSettings } from "@/types/daq";
import { ADC_MODULES, CHANNELS } from "@/lib/constants";
import { formatScan, formatVoltage } from "@/lib/formatters";
import { StatusBadge } from "@/components/StatusBadge";
import { ThresholdControl } from "@/components/ThresholdControl";

interface OverviewViewProps {
  snapshot: AcquisitionSnapshot;
  settings: AppSettings;
  onSelectChannel: (ch: number) => void;
  onReconnect: () => void;
}

export function OverviewView({
  snapshot,
  settings,
  onSelectChannel,
  onReconnect,
}: OverviewViewProps) {
  const isConnected = snapshot.connectionState === "connected";
  const isTimeout = isConnected && snapshot.dataTimedOut;
  const okCount = snapshot.channels.filter((c) => c.hasData && (c.currentStatus & 0x03) === 0).length;
  const errCount = snapshot.channels.filter((c) => c.hasData && (c.currentStatus & 0x03) !== 0).length;
  const precision = settings.voltagePrecision;

  return (
    <div className="space-y-4">
      {isTimeout && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-status-warnBorder bg-status-warnBg px-3.5 py-2 text-[12px] text-status-warn">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <strong>DATA TIMEOUT</strong> — Incoming stream stopped. Previous readings are stale.
            </span>
          </span>
          <button
            type="button"
            onClick={onReconnect}
            className="inline-flex h-6 items-center gap-1 rounded-[2px] border border-status-warnBorder bg-surface px-2.5 text-[11px] font-medium text-status-warn hover:bg-[#faf0d7]"
          >
            <RefreshCw className="h-3 w-3" />
            Reconnect
          </button>
        </div>
      )}

      {/* Concise 4-metric strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[2px] border border-border bg-surface px-3.5 py-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Scan Rate
          </div>
          <div className="mt-1 font-mono text-[18px] font-semibold text-ink tabular">
            {isTimeout ? "0.0" : snapshot.scansPerSec.toFixed(1)}{" "}
            <span className="text-[12px] font-normal text-ink-muted">/ s</span>
          </div>
        </div>

        <div className="rounded-[2px] border border-border bg-surface px-3.5 py-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Scans
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono text-[18px] font-semibold text-ink tabular">
              {snapshot.totalScans.toLocaleString()}
            </span>
            <span className="font-mono text-[10px] text-ink-muted tabular">
              #{formatScan(snapshot.latestScan)}
            </span>
          </div>
        </div>

        <div className="rounded-[2px] border border-border bg-surface px-3.5 py-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Interval
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono text-[18px] font-semibold text-ink tabular">
              {snapshot.scanPeriod.actualMs !== null
                ? `${snapshot.scanPeriod.actualMs.toFixed(3)} ms`
                : "—"}
            </span>
            <span className="font-mono text-[10px] text-ink-muted tabular">
              Target 10.000 ms
            </span>
          </div>
        </div>

        <div className="rounded-[2px] border border-border bg-surface px-3.5 py-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Active Channels
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono text-[18px] font-semibold text-ink tabular">
              {isTimeout ? 0 : okCount} / {CHANNELS.length}
            </span>
            {errCount > 0 ? (
              <span className="font-mono text-[10px] font-medium text-status-err">
                {errCount} fault
              </span>
            ) : (
              <span className="font-mono text-[10px] text-ink-muted">0 fault</span>
            )}
          </div>
        </div>
      </div>

      {/* Configurable Voltage Threshold (0 to 3 V) */}
      <ThresholdControl snapshot={snapshot} />

      {/* Two Visually Distinct ADS1115 Module Sections */}
      {ADC_MODULES.map((mod) => {
        const isMod1 = mod.id === 1;
        return (
          <section
            key={mod.id}
            className={`rounded-[2px] border border-border border-l-[3px] bg-surface ${
              isMod1 ? "border-l-[#2B5B84]" : "border-l-[#2A7373]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle px-4 py-2">
              <h2 className="text-[12px] font-semibold uppercase tracking-wider text-ink">
                {mod.title}
              </h2>
              <span className="rounded-[2px] border border-border bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold text-ink-secondary">
                I²C ADDRESS: {mod.address}
              </span>
            </div>

            <div
              className={`grid grid-cols-1 gap-3 p-3.5 sm:grid-cols-2 ${
                isMod1 ? "lg:grid-cols-4" : "lg:grid-cols-3"
              }`}
            >
              {mod.channels.map((chIdx) => {
                const meta = CHANNELS[chIdx];
                const ch = snapshot.channels[chIdx];
                const waiting = !ch.hasData;
                const stale = isTimeout && ch.hasData;
                return (
                  <button
                    key={meta.index}
                    type="button"
                    onClick={() => onSelectChannel(meta.index)}
                    className={`flex min-h-[116px] flex-col justify-between rounded-[2px] border p-3.5 text-left transition-colors hover:bg-surface-subtle ${
                      stale
                        ? "border-status-warnBorder bg-status-warnBg/20 opacity-80"
                        : ch.hasData && ch.overThreshold
                        ? "border-status-warnBorder bg-status-warnBg/30"
                        : meta.isDac
                        ? "border-accent-border bg-accent-subtle/25"
                        : "border-border bg-surface"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-[1px]"
                          style={{ backgroundColor: meta.color }}
                        />
                        <span className="truncate text-[12px] font-semibold text-ink">
                          {meta.shortLabel}
                        </span>
                        {meta.isDac && (
                          <span className="rounded-[2px] border border-accent-border bg-accent-subtle px-1.5 py-0 font-mono text-[9px] font-semibold uppercase tracking-wider text-accent">
                            DAC
                          </span>
                        )}
                      </div>
                      {stale ? (
                        <span className="inline-flex items-center gap-1 rounded-[2px] border border-status-warnBorder bg-status-warnBg px-1 py-0 font-mono text-[10px] font-medium uppercase text-status-warn">
                          STALE
                        </span>
                      ) : (
                        <StatusBadge status={ch.currentStatus} waiting={waiting} compact />
                      )}
                    </div>

                    <div className="my-2">
                      {meta.isDac && (
                        <div className="mb-0.5 text-[10px] font-medium uppercase tracking-wide text-accent">
                          DAC INPUT
                        </div>
                      )}
                      <div
                        className={`font-mono text-[22px] font-semibold leading-none tracking-tight tabular ${
                          stale ? "text-ink-muted" : "text-ink"
                        }`}
                      >
                        {waiting ? (
                          <span className="text-[14px] font-medium text-ink-muted">WAITING</span>
                        ) : (
                          formatVoltage(ch.currentVoltage, precision)
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-border/80 pt-2 font-mono text-[11px] text-ink-secondary tabular">
                      <span className="text-[10px] uppercase text-ink-muted">Raw ADC</span>
                      <span className={`font-medium ${stale ? "text-ink-muted" : "text-ink"}`}>
                        {waiting ? "—" : ch.currentRaw}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
