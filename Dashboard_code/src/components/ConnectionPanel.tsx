"use client";

import React from "react";
import { AlertTriangle, BookOpen, Plug, RefreshCw, Unplug } from "lucide-react";
import type { AcquisitionSnapshot } from "@/types/daq";
import { BAUD_RATE_OPTIONS } from "@/lib/constants";
import { formatBytes, formatClockMs, formatUptime } from "@/lib/formatters";

interface ConnectionPanelProps {
  snapshot: AcquisitionSnapshot;
  baudRate: 921600 | 115200;
  onBaudRateChange: (baud: 921600 | 115200) => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onReconnect: () => void;
  onOpenGuide: () => void;
}

export function ConnectionPanel({
  snapshot,
  baudRate,
  onBaudRateChange,
  onConnect,
  onDisconnect,
  onReconnect,
  onOpenGuide,
}: ConnectionPanelProps) {
  const isConnected = snapshot.connectionState === "connected";
  const isBusy =
    snapshot.connectionState === "connecting" || snapshot.connectionState === "disconnecting";
  const isReceiving = isConnected && snapshot.acquisitionState === "running";
  const isWaiting = isConnected && snapshot.acquisitionState === "idle";
  const isTimeout = isConnected && snapshot.dataTimedOut;

  // Deterministic SSR-safe check: only show unsupported banner after client mount confirms false
  const isUnsupported = snapshot.serialSupported === false;

  const statusLabel = !isConnected
    ? "DISCONNECTED"
    : isTimeout
    ? "DATA TIMEOUT"
    : isReceiving
    ? "CONNECTED – RECEIVING DATA"
    : "CONNECTED – WAITING FOR DATA";

  const statusDot = !isConnected
    ? "bg-ink-muted"
    : isTimeout
    ? "bg-status-warn"
    : isReceiving
    ? "bg-status-ok"
    : "bg-accent";

  const statusTextColor = !isConnected
    ? "text-ink-secondary"
    : isTimeout
    ? "text-status-warn"
    : isReceiving
    ? "text-status-ok"
    : "text-accent";

  return (
    <section className="rounded-[2px] border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${statusDot}`} />
            <span className={`font-mono text-[11px] font-semibold uppercase tracking-wide ${statusTextColor}`}>
              {statusLabel}
            </span>
          </div>

          {isConnected && (
            <div className="hidden items-center gap-3.5 border-l border-border pl-3.5 font-mono text-[11px] text-ink-secondary tabular md:flex">
              <span>{snapshot.portInfo ?? "USB-TTL"}</span>
              <span>
                <span className="text-ink-muted">Bytes:</span>{" "}
                {formatBytes(snapshot.bytesReceived)}
              </span>
              <span>
                <span className="text-ink-muted">Records:</span>{" "}
                {snapshot.recordsReceived.toLocaleString()}
              </span>
              <span>
                <span className="text-ink-muted">Last Rx:</span>{" "}
                {formatClockMs(snapshot.lastReceivedAtMs)}
              </span>
              <span>
                <span className="text-ink-muted">Uptime:</span>{" "}
                {formatUptime(snapshot.uptimeSec)}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenGuide}
            className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-accent-border bg-accent-subtle px-2.5 text-[11px] font-semibold uppercase tracking-wide text-accent hover:bg-[#dce8f2]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>System Guide</span>
          </button>

          <select
            aria-label="Baud rate"
            value={baudRate}
            disabled={isConnected || isBusy}
            onChange={(e) => onBaudRateChange(Number(e.target.value) as 921600 | 115200)}
            className="h-7 rounded-[2px] border border-border-strong bg-surface px-2 font-mono text-[11px] text-ink tabular focus:border-accent focus:outline-none disabled:bg-surface-muted disabled:text-ink-muted"
          >
            {BAUD_RATE_OPTIONS.map((b) => (
              <option key={b} value={b}>
                {b} baud
              </option>
            ))}
          </select>

          {!isConnected ? (
            <button
              type="button"
              disabled={isUnsupported || isBusy}
              onClick={onConnect}
              className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-accent bg-accent px-3 text-[11px] font-medium text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plug className="h-3.5 w-3.5" />
              {snapshot.connectionState === "connecting" ? "Connecting..." : "Connect Device"}
            </button>
          ) : isTimeout ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={onReconnect}
                className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-status-warnBorder bg-status-warnBg px-3 text-[11px] font-medium text-status-warn hover:bg-[#f7e9c7] disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reconnect
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={onDisconnect}
                className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-border-strong bg-surface px-2.5 text-[11px] font-medium text-ink-secondary hover:bg-surface-muted"
              >
                <Unplug className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={onDisconnect}
              className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-status-errBorder bg-status-errBg px-3 text-[11px] font-medium text-status-err hover:bg-[#f6dada] disabled:opacity-50"
            >
              <Unplug className="h-3.5 w-3.5" />
              Disconnect
            </button>
          )}
        </div>
      </div>

      {/* First-time compact 4-step guide (automatically hidden once connected) */}
      {!isConnected && !isUnsupported && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-border bg-surface-subtle px-3.5 py-2 font-mono text-[10px] text-ink-secondary">
          <span>
            <strong className="text-accent">01</strong> Connect USB-to-TTL converter
          </span>
          <span>
            <strong className="text-accent">02</strong> Open serial connection
          </span>
          <span>
            <strong className="text-accent">03</strong> Select the COM port
          </span>
          <span>
            <strong className="text-accent">04</strong> Receive live FPGA measurements
          </span>
        </div>
      )}

      {isWaiting && (
        <div className="border-t border-accent-border bg-accent-subtle/50 px-3.5 py-1.5 font-mono text-[10px] text-accent">
          Port open at {snapshot.baudRate} baud (8N1). Waiting for valid CSV records…
        </div>
      )}

      {isUnsupported && (
        <div className="flex items-center gap-2 border-t border-status-warnBorder bg-status-warnBg px-3.5 py-1.5 text-[11px] text-status-warn">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            Web Serial API unavailable. Open in <strong>Google Chrome</strong> or{" "}
            <strong>Microsoft Edge</strong>.
          </span>
        </div>
      )}

      {snapshot.lastError && !snapshot.lastError.toLowerCase().includes("cancelled") && (
        <div className="border-t border-status-errBorder bg-status-errBg px-3.5 py-1.5 font-mono text-[11px] text-status-err">
          {snapshot.lastError}
        </div>
      )}
    </section>
  );
}
