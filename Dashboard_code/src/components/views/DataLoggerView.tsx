"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Download, Pause, Play, Trash2 } from "lucide-react";
import type { AcquisitionSnapshot, AppSettings, RawRecordEntry } from "@/types/daq";
import { CHANNELS, STATUS_LABELS } from "@/lib/constants";
import { acquisitionStore } from "@/lib/AcquisitionStore";
import { formatScan } from "@/lib/formatters";
import { StatusBadge } from "@/components/StatusBadge";

interface DataLoggerViewProps {
  snapshot: AcquisitionSnapshot;
  settings: AppSettings;
  onExportCsv: () => void;
  onClearVisibleLog: () => void;
}

export function DataLoggerView({
  snapshot,
  settings,
  onExportCsv,
  onClearVisibleLog,
}: DataLoggerViewProps) {
  const [paused, setPaused] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [scanFilter, setScanFilter] = useState<string>("");
  const [rows, setRows] = useState<RawRecordEntry[]>(() =>
    acquisitionStore.logger.getRecentRecords(settings.maxDisplayedRecords)
  );

  const tableContainerRef = useRef<HTMLDivElement | null>(null);
  const lastVersionRef = useRef<number>(-1);

  useEffect(() => {
    if (paused) return;
    const version = acquisitionStore.logger.getVersion();
    if (version !== lastVersionRef.current) {
      lastVersionRef.current = version;
      setRows(acquisitionStore.logger.getRecentRecords(settings.maxDisplayedRecords));
    }
  }, [snapshot.recordsReceived, paused, settings.maxDisplayedRecords]);

  useEffect(() => {
    if (autoScroll && !paused && tableContainerRef.current) {
      tableContainerRef.current.scrollTop = tableContainerRef.current.scrollHeight;
    }
  }, [rows, autoScroll, paused]);

  const filteredRows = useMemo(() => {
    const trimmedScan = scanFilter.trim();
    return rows.filter((row) => {
      if (channelFilter !== "all" && row.channel !== Number(channelFilter)) return false;
      if (statusFilter !== "all" && row.status !== Number(statusFilter)) return false;
      if (trimmedScan.length > 0 && !String(row.scan).includes(trimmedScan)) return false;
      return true;
    });
  }, [rows, channelFilter, statusFilter, scanFilter]);

  return (
    <section className="rounded-[2px] border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-subtle px-4 py-2">
        <div className="flex items-center gap-2.5">
          <h2 className="text-[12px] font-semibold uppercase tracking-wider text-ink">
            Data Logger
          </h2>
          <span className="font-mono text-[10px] text-ink-muted tabular">
            {snapshot.totalStoredCsvRows.toLocaleString()} stored · {filteredRows.length} shown
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
              className="h-3.5 w-3.5 rounded-[2px] accent-[#2B5B84]"
            />
            Auto-scroll
          </label>

          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className={`inline-flex h-7 items-center gap-1.5 rounded-[2px] border px-2.5 text-[11px] font-medium ${
              paused
                ? "border-accent bg-accent text-white hover:bg-accent-hover"
                : "border-border-strong bg-surface text-ink hover:bg-surface-muted"
            }`}
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {paused ? "Resume" : "Pause"}
          </button>

          <button
            type="button"
            onClick={onClearVisibleLog}
            className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-border-strong bg-surface px-2.5 text-[11px] font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-accent bg-accent px-2.5 text-[11px] font-medium text-white hover:bg-accent-hover"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 border-b border-border bg-surface px-4 py-2 text-[11px]">
        <div className="flex items-center gap-1.5">
          <label htmlFor="log-ch-filter" className="font-medium text-ink-secondary">
            Channel
          </label>
          <select
            id="log-ch-filter"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="h-7 rounded-[2px] border border-border-strong bg-surface px-2 font-mono text-[11px] text-ink focus:border-accent focus:outline-none"
          >
            <option value="all">All (CH0–CH6)</option>
            {CHANNELS.map((c) => (
              <option key={c.index} value={String(c.index)}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <label htmlFor="log-status-filter" className="font-medium text-ink-secondary">
            Status
          </label>
          <select
            id="log-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-7 rounded-[2px] border border-border-strong bg-surface px-2 font-mono text-[11px] text-ink focus:border-accent focus:outline-none"
          >
            <option value="all">All</option>
            {([0, 1, 2, 3] as const).map((code) => (
              <option key={code} value={String(code)}>
                {code} — {STATUS_LABELS[code]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <label htmlFor="log-scan-filter" className="font-medium text-ink-secondary">
            Scan
          </label>
          <input
            id="log-scan-filter"
            type="text"
            placeholder="000042"
            value={scanFilter}
            onChange={(e) => setScanFilter(e.target.value)}
            className="h-7 w-24 rounded-[2px] border border-border-strong bg-surface px-2 font-mono text-[11px] text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      {/* Table */}
      <div ref={tableContainerRef} className="max-h-[500px] overflow-auto">
        <table className="w-full border-collapse text-left text-[11px]">
          <thead className="sticky top-0 z-10 border-b border-border bg-surface-subtle text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            <tr>
              <th className="px-3 py-2">Scan</th>
              <th className="px-3 py-2">Time (s)</th>
              <th className="px-3 py-2">Channel</th>
              <th className="px-3 py-2 text-right">Raw ADC</th>
              <th className="px-3 py-2 text-right">Voltage (V)</th>
              <th className="px-3 py-2 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border font-mono tabular">
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center font-sans text-[12px] text-ink-muted">
                  {rows.length === 0 ? "No records received." : "No matching records."}
                </td>
              </tr>
            ) : (
              filteredRows.map((row) => {
                const meta = CHANNELS[row.channel];
                return (
                  <tr key={row.id} className="hover:bg-surface-subtle">
                    <td className="px-3 py-1.5 text-ink">{formatScan(row.scan)}</td>
                    <td className="px-3 py-1.5 text-ink-secondary">{row.time.toFixed(6)}</td>
                    <td className="px-3 py-1.5">
                      <span className="inline-flex items-center gap-1.5 text-ink">
                        <span
                          className="h-2 w-2 rounded-[1px]"
                          style={{ backgroundColor: meta?.color ?? "#4A5568" }}
                        />
                        {meta?.shortLabel ?? `CH${row.channel}`}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-right text-ink-secondary">{row.raw}</td>
                    <td className="px-3 py-1.5 text-right font-medium text-ink">
                      {row.voltage.toFixed(settings.voltagePrecision)}
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <StatusBadge status={row.status} compact />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
