"use client";

import React from "react";
import type { AppSettings } from "@/types/daq";
import { BAUD_RATE_OPTIONS, TIME_WINDOW_OPTIONS } from "@/lib/constants";

interface SettingsViewProps {
  settings: AppSettings;
  isConnected: boolean;
  onSettingsChange: (patch: Partial<AppSettings>) => void;
  onResetSettings: () => void;
}

export function SettingsView({
  settings,
  isConnected,
  onSettingsChange,
  onResetSettings,
}: SettingsViewProps) {
  return (
    <div className="max-w-2xl">
      <section className="rounded-[2px] border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border bg-surface-subtle px-4 py-2">
          <h2 className="text-[12px] font-semibold uppercase tracking-wider text-ink">
            Settings
          </h2>
          <button
            type="button"
            onClick={onResetSettings}
            className="rounded-[2px] border border-border-strong bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink"
          >
            Defaults
          </button>
        </div>

        <div className="divide-y divide-border text-[12px]">
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="font-medium text-ink">Baud Rate</span>
            <select
              value={settings.baudRate}
              disabled={isConnected}
              onChange={(e) =>
                onSettingsChange({ baudRate: Number(e.target.value) as 921600 | 115200 })
              }
              className="h-8 w-36 rounded-[2px] border border-border-strong bg-surface px-2 font-mono text-[12px] text-ink tabular disabled:bg-surface-muted disabled:text-ink-muted"
            >
              {BAUD_RATE_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="font-medium text-ink">Time Window</span>
            <select
              value={settings.timeWindowSec}
              onChange={(e) =>
                onSettingsChange({
                  timeWindowSec: Number(e.target.value) as 1 | 5 | 10 | 30 | 60,
                })
              }
              className="h-8 w-36 rounded-[2px] border border-border-strong bg-surface px-2 font-mono text-[12px] text-ink tabular"
            >
              {TIME_WINDOW_OPTIONS.map((w) => (
                <option key={w} value={w}>
                  {w} s
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="font-medium text-ink">Max Log Rows</span>
            <select
              value={settings.maxDisplayedRecords}
              onChange={(e) =>
                onSettingsChange({ maxDisplayedRecords: Number(e.target.value) })
              }
              className="h-8 w-36 rounded-[2px] border border-border-strong bg-surface px-2 font-mono text-[12px] text-ink tabular"
            >
              {[100, 200, 500, 1000, 2000].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="font-medium text-ink">Chart Refresh</span>
            <select
              value={settings.chartRefreshFps}
              onChange={(e) =>
                onSettingsChange({ chartRefreshFps: Number(e.target.value) })
              }
              className="h-8 w-36 rounded-[2px] border border-border-strong bg-surface px-2 font-mono text-[12px] text-ink tabular"
            >
              {[10, 15, 18, 20, 30].map((fps) => (
                <option key={fps} value={fps}>
                  {fps} FPS
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="font-medium text-ink">Voltage Precision</span>
            <select
              value={settings.voltagePrecision}
              onChange={(e) =>
                onSettingsChange({ voltagePrecision: Number(e.target.value) })
              }
              className="h-8 w-36 rounded-[2px] border border-border-strong bg-surface px-2 font-mono text-[12px] text-ink tabular"
            >
              {[2, 3, 4, 5, 6].map((p) => (
                <option key={p} value={p}>
                  {p} decimals
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="font-medium text-ink">Auto-scale Y-Axis</span>
            <input
              type="checkbox"
              checked={settings.autoScale}
              onChange={(e) => onSettingsChange({ autoScale: e.target.checked })}
              className="h-4 w-4 rounded-[2px] accent-[#2B5B84]"
            />
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="font-medium text-ink">CSV Header Row</span>
            <input
              type="checkbox"
              checked={settings.exportIncludeHeader}
              onChange={(e) =>
                onSettingsChange({ exportIncludeHeader: e.target.checked })
              }
              className="h-4 w-4 rounded-[2px] accent-[#2B5B84]"
            />
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="font-medium text-ink">Export Prefix</span>
            <input
              type="text"
              value={settings.exportFilenamePrefix}
              onChange={(e) =>
                onSettingsChange({
                  exportFilenamePrefix:
                    e.target.value.replace(/[^a-zA-Z0-9_-]/g, "") || "PSI_02_DAQ",
                })
              }
              className="h-8 w-36 rounded-[2px] border border-border-strong bg-surface px-2 font-mono text-[12px] text-ink focus:border-accent focus:outline-none"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
