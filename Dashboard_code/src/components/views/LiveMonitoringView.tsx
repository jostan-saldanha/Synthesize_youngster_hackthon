"use client";

import React, { useState } from "react";
import { Pause, Play, RotateCcw, Trash2 } from "lucide-react";
import type { AcquisitionSnapshot, AppSettings } from "@/types/daq";
import { ADC_MODULES, CHANNELS, TIME_WINDOW_OPTIONS } from "@/lib/constants";
import { formatVoltage } from "@/lib/formatters";
import { WaveformChart } from "@/components/WaveformChart";
import { ThresholdControl } from "@/components/ThresholdControl";

interface LiveMonitoringViewProps {
  snapshot: AcquisitionSnapshot;
  settings: AppSettings;
  onSettingsChange: (patch: Partial<AppSettings>) => void;
  onClearWaveform: () => void;
}

export function LiveMonitoringView({
  snapshot,
  settings,
  onSettingsChange,
  onClearWaveform,
}: LiveMonitoringViewProps) {
  const [visibleChannels, setVisibleChannels] = useState<boolean[]>(
    Array(CHANNELS.length).fill(true)
  );
  const [paused, setPaused] = useState(false);

  const toggleChannel = (index: number) => {
    setVisibleChannels((prev) => prev.map((v, i) => (i === index ? !v : v)));
  };

  const selectOnlyChannel = (index: number) => {
    setVisibleChannels(Array.from({ length: CHANNELS.length }, (_, i) => i === index));
  };

  const selectAllChannels = () => {
    setVisibleChannels(Array(CHANNELS.length).fill(true));
  };

  return (
    <div className="space-y-4">
      <ThresholdControl snapshot={snapshot} compact />

      <section className="rounded-[2px] border border-border bg-surface">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-subtle px-4 py-2">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[12px] font-semibold uppercase tracking-wider text-ink">
              Live Waveform
            </h2>
            {paused && (
              <span className="rounded-[2px] border border-status-warnBorder bg-status-warnBg px-1.5 py-0.5 font-mono text-[10px] font-medium text-status-warn">
                PAUSED
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-[2px] border border-border bg-surface p-0.5">
              {TIME_WINDOW_OPTIONS.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onSettingsChange({ timeWindowSec: w })}
                  className={`rounded-[1px] px-2 py-0.5 font-mono text-[11px] font-medium tabular ${
                    settings.timeWindowSec === w
                      ? "bg-accent text-white"
                      : "text-ink-secondary hover:bg-surface-muted"
                  }`}
                >
                  {w}s
                </button>
              ))}
            </div>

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
              onClick={onClearWaveform}
              className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-border-strong bg-surface px-2.5 text-[11px] font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>
        </div>

        {/* Scale Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-4 py-1.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-1.5 font-medium text-ink-secondary">
              <input
                type="checkbox"
                checked={settings.autoScale}
                onChange={(e) => onSettingsChange({ autoScale: e.target.checked })}
                className="h-3.5 w-3.5 rounded-[2px] accent-[#2B5B84]"
              />
              Auto-scale
            </label>

            {!settings.autoScale && (
              <div className="flex items-center gap-2 font-mono">
                <label className="text-ink-muted">Min</label>
                <input
                  type="number"
                  step="0.1"
                  value={settings.manualYMin}
                  onChange={(e) => onSettingsChange({ manualYMin: Number(e.target.value) })}
                  className="h-6 w-16 rounded-[2px] border border-border-strong px-1.5 text-[11px] text-ink tabular focus:border-accent focus:outline-none"
                />
                <label className="text-ink-muted">Max</label>
                <input
                  type="number"
                  step="0.1"
                  value={settings.manualYMax}
                  onChange={(e) => onSettingsChange({ manualYMax: Number(e.target.value) })}
                  className="h-6 w-16 rounded-[2px] border border-border-strong px-1.5 text-[11px] text-ink tabular focus:border-accent focus:outline-none"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={selectAllChannels}
            className="inline-flex h-6 items-center gap-1 rounded-[2px] border border-border bg-surface-subtle px-2 text-[10px] font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink"
          >
            <RotateCcw className="h-3 w-3" />
            Show All
          </button>
        </div>

        {/* Plot */}
        <div className="p-2">
          <WaveformChart
            visibleChannels={visibleChannels}
            timeWindowSec={settings.timeWindowSec}
            paused={paused}
            autoScale={settings.autoScale}
            manualYMin={settings.manualYMin}
            manualYMax={settings.manualYMax}
            refreshFps={settings.chartRefreshFps}
            voltagePrecision={settings.voltagePrecision}
            height={420}
            emptyMessage="Waiting for UART waveform data."
          />
        </div>
      </section>

      {/* 7-Channel Selector Grouped by Module */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {ADC_MODULES.map((mod) => {
          const isMod1 = mod.id === 1;
          return (
            <section
              key={mod.id}
              className={`rounded-[2px] border border-border border-l-[3px] bg-surface ${
                isMod1 ? "border-l-[#2B5B84]" : "border-l-[#2A7373]"
              }`}
            >
              <div className="flex items-center justify-between border-b border-border bg-surface-subtle px-3.5 py-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink">
                  {mod.title}
                </span>
                <span className="font-mono text-[10px] text-ink-muted">{mod.address}</span>
              </div>
              <div className="divide-y divide-border">
                {mod.channels.map((chIdx) => {
                  const meta = CHANNELS[chIdx];
                  const ch = snapshot.channels[chIdx];
                  const isVisible = visibleChannels[chIdx];
                  return (
                    <div
                      key={meta.index}
                      className={`flex items-center justify-between px-3.5 py-2 ${
                        isVisible ? "bg-surface" : "bg-surface-muted/60"
                      }`}
                    >
                      <label className="flex cursor-pointer items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isVisible}
                          onChange={() => toggleChannel(chIdx)}
                          className="h-3.5 w-3.5 rounded-[2px] accent-[#2B5B84]"
                        />
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-[1px]"
                          style={{ backgroundColor: isVisible ? meta.color : "#A0AEC0" }}
                        />
                        <span className="text-[11px] font-semibold text-ink">
                          {meta.shortLabel}
                        </span>
                        {meta.isDac && (
                          <span className="rounded-[2px] border border-accent-border bg-accent-subtle px-1 py-0 font-mono text-[9px] font-semibold text-accent">
                            DAC
                          </span>
                        )}
                      </label>

                      <div className="flex items-center gap-3">
                        <span className="font-mono text-[11px] text-ink-secondary tabular">
                          {ch.hasData
                            ? formatVoltage(ch.currentVoltage, settings.voltagePrecision)
                            : "WAITING"}
                        </span>
                        <button
                          type="button"
                          onClick={() => selectOnlyChannel(chIdx)}
                          className="rounded-[2px] border border-border bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary hover:border-accent-border hover:bg-accent-subtle hover:text-accent"
                        >
                          Solo
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
