"use client";

import React, { useEffect, useState } from "react";
import { Check, Send, Sliders } from "lucide-react";
import type { AcquisitionSnapshot } from "@/types/daq";
import { MAX_THRESHOLD_VOLTS, MIN_THRESHOLD_VOLTS } from "@/lib/constants";
import { acquisitionStore } from "@/lib/AcquisitionStore";

interface ThresholdControlProps {
  snapshot: AcquisitionSnapshot;
  compact?: boolean;
}

const PRESET_VOLTS = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0];

export function ThresholdControl({ snapshot, compact = false }: ThresholdControlProps) {
  const isConnected = snapshot.connectionState === "connected";
  const [draftStr, setDraftStr] = useState<string>(snapshot.thresholdVolts.toFixed(2));
  const [sending, setSending] = useState(false);

  useEffect(() => {
    setDraftStr(snapshot.thresholdVolts.toFixed(2));
  }, [snapshot.thresholdVolts]);

  const parsedDraft = Number.parseFloat(draftStr);
  const clampedDraft = Number.isFinite(parsedDraft)
    ? Math.min(MAX_THRESHOLD_VOLTS, Math.max(MIN_THRESHOLD_VOLTS, parsedDraft))
    : snapshot.thresholdVolts;

  const trippedChannels = snapshot.channels
    .filter((c) => c.hasData && c.overThreshold)
    .map((c) => `CH${c.channel}`);

  const applyThreshold = async (volts: number) => {
    const clamped = Math.min(MAX_THRESHOLD_VOLTS, Math.max(MIN_THRESHOLD_VOLTS, volts));
    setDraftStr(clamped.toFixed(2));
    setSending(true);
    try {
      await acquisitionStore.setThreshold(clamped);
    } finally {
      setSending(false);
    }
  };

  const isSynced =
    isConnected &&
    snapshot.thresholdSyncedVolts !== null &&
    Math.round(snapshot.thresholdSyncedVolts * 1000) === Math.round(clampedDraft * 1000);

  return (
    <section className="rounded-[2px] border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle px-4 py-2">
        <div className="flex items-center gap-2">
          <Sliders className="h-3.5 w-3.5 text-accent" />
          <h2 className="text-[12px] font-semibold uppercase tracking-wider text-ink">
            Voltage Threshold Control (0.00 – 3.00 V)
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          {trippedChannels.length > 0 ? (
            <span className="rounded-[2px] border border-status-warnBorder bg-status-warnBg px-2 py-0.5 font-medium text-status-warn">
              OVER THR: {trippedChannels.join(", ")}
            </span>
          ) : (
            <span className="rounded-[2px] border border-border bg-surface px-2 py-0.5 text-ink-muted">
              NO CHANNELS OVER THR
            </span>
          )}

          {isConnected ? (
            <span
              className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 ${
                isSynced
                  ? "border-status-okBorder bg-status-okBg text-status-ok"
                  : "border-accent-border bg-accent-subtle text-accent"
              }`}
            >
              {isSynced && <Check className="h-3 w-3" />}
              FPGA: {(snapshot.thresholdSyncedVolts ?? snapshot.thresholdVolts).toFixed(3)} V
            </span>
          ) : (
            <span className="rounded-[2px] border border-border bg-surface px-2 py-0.5 text-ink-muted">
              OFFLINE (DEFAULT {snapshot.thresholdVolts.toFixed(2)} V)
            </span>
          )}
        </div>
      </div>

      <div className={`flex flex-wrap items-center gap-4 px-4 ${compact ? "py-2.5" : "py-3"}`}>
        <div className="flex min-w-[220px] flex-1 items-center gap-3">
          <span className="font-mono text-[11px] text-ink-muted tabular">0.00 V</span>
          <input
            type="range"
            min={MIN_THRESHOLD_VOLTS}
            max={MAX_THRESHOLD_VOLTS}
            step={0.01}
            value={clampedDraft}
            onChange={(e) => setDraftStr(Number(e.target.value).toFixed(2))}
            onMouseUp={() => {
              if (isConnected) void applyThreshold(clampedDraft);
            }}
            onTouchEnd={() => {
              if (isConnected) void applyThreshold(clampedDraft);
            }}
            aria-label="Voltage threshold slider (0 to 3 volts)"
            className="h-1.5 flex-1 cursor-pointer accent-[#2B5B84]"
          />
          <span className="font-mono text-[11px] text-ink-muted tabular">3.00 V</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-[2px] border border-border-strong bg-surface">
            <input
              type="number"
              min={MIN_THRESHOLD_VOLTS}
              max={MAX_THRESHOLD_VOLTS}
              step={0.01}
              value={draftStr}
              onChange={(e) => setDraftStr(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  void applyThreshold(clampedDraft);
                }
              }}
              aria-label="Voltage threshold in volts"
              className="h-7 w-20 bg-transparent px-2 font-mono text-[12px] font-medium text-ink tabular focus:outline-none"
            />
            <span className="border-l border-border bg-surface-subtle px-2 py-1 font-mono text-[11px] text-ink-muted">
              V
            </span>
          </div>

          <button
            type="button"
            disabled={sending}
            onClick={() => void applyThreshold(clampedDraft)}
            className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-accent bg-accent px-3 text-[11px] font-medium text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-3 w-3" />
            {isConnected ? (sending ? "Sending..." : "Apply") : "Set"}
          </button>
        </div>

        {!compact && (
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_VOLTS.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => void applyThreshold(v)}
                className={`rounded-[2px] border px-2 py-1 font-mono text-[10px] font-medium tabular ${
                  Math.abs(clampedDraft - v) < 0.005
                    ? "border-accent bg-accent-subtle text-accent"
                    : "border-border bg-surface-subtle text-ink-secondary hover:bg-surface-muted hover:text-ink"
                }`}
              >
                {v.toFixed(1)}V
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
