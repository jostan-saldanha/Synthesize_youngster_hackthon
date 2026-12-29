"use client";

import React, { useEffect, useRef, useState } from "react";
import { CHANNELS, STATUS_SHORT_LABELS } from "@/lib/constants";
import { acquisitionStore } from "@/lib/AcquisitionStore";

interface WaveformChartProps {
  visibleChannels: boolean[];
  timeWindowSec: number;
  paused: boolean;
  autoScale: boolean;
  manualYMin: number;
  manualYMax: number;
  refreshFps: number;
  voltagePrecision: number;
  height?: number;
  emptyMessage?: string;
}

interface HoverReadout {
  mouseX: number;
  mouseY: number;
  time: number;
  entries: Array<{
    channel: number;
    label: string;
    color: string;
    voltage: number;
    raw: number;
    scan: number;
    status: number;
  }>;
}

const PAD_LEFT = 68;
const PAD_RIGHT = 18;
const PAD_TOP = 16;
const PAD_BOTTOM = 36;

export function WaveformChart({
  visibleChannels,
  timeWindowSec,
  paused,
  autoScale,
  manualYMin,
  manualYMax,
  refreshFps,
  voltagePrecision,
  height = 380,
  emptyMessage = "No waveform data received. Connect the PSI_02 FPGA via UART to begin live plotting.",
}: WaveformChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoverXRef = useRef<number | null>(null);
  const frozenMaxTimeRef = useRef<number | null>(null);
  const lastDrawRangeRef = useRef<{ minT: number; maxT: number; minY: number; maxY: number }>({
    minT: 0,
    maxT: timeWindowSec,
    minY: manualYMin,
    maxY: manualYMax,
  });

  const [hoverInfo, setHoverInfo] = useState<HoverReadout | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 800, height });

  // Capture freeze timestamp when paused
  useEffect(() => {
    if (paused) {
      frozenMaxTimeRef.current = acquisitionStore.waveform.hasData()
        ? acquisitionStore.waveform.getLatestTime()
        : null;
    } else {
      frozenMaxTimeRef.current = null;
    }
  }, [paused]);

  // Track responsive container size cleanly
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(240, Math.floor(entry.contentRect.width));
        setSize({ width: w, height });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [height]);

  // Controlled requestAnimationFrame rendering loop (15-20 FPS default)
  useEffect(() => {
    let rafId = 0;
    let lastRenderMs = 0;
    const minFrameMs = 1000 / Math.max(5, Math.min(30, refreshFps));

    const draw = (nowMs: number) => {
      rafId = requestAnimationFrame(draw);
      if (nowMs - lastRenderMs < minFrameMs) return;
      lastRenderMs = nowMs;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const width = size.width;
      const h = size.height;

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Background
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, width, h);

      const plotW = Math.max(10, width - PAD_LEFT - PAD_RIGHT);
      const plotH = Math.max(10, h - PAD_TOP - PAD_BOTTOM);

      const wf = acquisitionStore.waveform;
      const hasData = wf.hasData();

      let maxT = hasData
        ? paused && frozenMaxTimeRef.current !== null
          ? frozenMaxTimeRef.current
          : wf.getLatestTime()
        : timeWindowSec;
      let minT = Math.max(0, maxT - timeWindowSec);
      if (maxT < timeWindowSec) {
        minT = 0;
        maxT = timeWindowSec;
      }

      // Compute Y-axis range
      let minY = manualYMin;
      let maxY = manualYMax;
      if (autoScale && hasData) {
        let dataMin = Number.POSITIVE_INFINITY;
        let dataMax = Number.NEGATIVE_INFINITY;
        for (let ch = 0; ch < CHANNELS.length; ch++) {
          if (!visibleChannels[ch]) continue;
          wf.forEachInWindow(ch, minT, maxT, (_t, v) => {
            if (v < dataMin) dataMin = v;
            if (v > dataMax) dataMax = v;
          });
        }
        if (Number.isFinite(dataMin) && Number.isFinite(dataMax)) {
          const span = dataMax - dataMin;
          if (span < 0.05) {
            const center = (dataMin + dataMax) / 2;
            minY = center - 0.25;
            maxY = center + 0.25;
          } else {
            const pad = span * 0.12;
            minY = dataMin - pad;
            maxY = dataMax + pad;
          }
        } else {
          minY = 0;
          maxY = 5;
        }
      }
      if (maxY <= minY) {
        maxY = minY + 1;
      }

      lastDrawRangeRef.current = { minT, maxT, minY, maxY };

      const xToPx = (t: number) => PAD_LEFT + ((t - minT) / (maxT - minT)) * plotW;
      const yToPx = (v: number) => PAD_TOP + plotH - ((v - minY) / (maxY - minY)) * plotH;

      // Grid lines (subtle industrial grey)
      const yTicks = 5;
      const xTicks = 5;

      ctx.strokeStyle = "#E8ECEF";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= yTicks; i++) {
        const y = Math.round(PAD_TOP + (plotH * i) / yTicks) + 0.5;
        ctx.moveTo(PAD_LEFT, y);
        ctx.lineTo(PAD_LEFT + plotW, y);
      }
      for (let i = 0; i <= xTicks; i++) {
        const x = Math.round(PAD_LEFT + (plotW * i) / xTicks) + 0.5;
        ctx.moveTo(x, PAD_TOP);
        ctx.lineTo(x, PAD_TOP + plotH);
      }
      ctx.stroke();

      // Plot border
      ctx.strokeStyle = "#C4CCD4";
      ctx.lineWidth = 1;
      ctx.strokeRect(PAD_LEFT + 0.5, PAD_TOP + 0.5, plotW, plotH);

      // Axis tick labels
      ctx.fillStyle = "#4A5568";
      ctx.font = '10px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const yDecimals = maxY - minY < 1 ? 3 : 2;
      for (let i = 0; i <= yTicks; i++) {
        const frac = 1 - i / yTicks;
        const val = minY + frac * (maxY - minY);
        const y = PAD_TOP + (plotH * i) / yTicks;
        ctx.fillText(`${val.toFixed(yDecimals)} V`, PAD_LEFT - 6, y);
      }

      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      for (let i = 0; i <= xTicks; i++) {
        const frac = i / xTicks;
        const val = minT + frac * (maxT - minT);
        const x = PAD_LEFT + (plotW * i) / xTicks;
        ctx.fillText(`${val.toFixed(2)}s`, x, PAD_TOP + plotH + 6);
      }

      // Axis titles
      ctx.fillStyle = "#718096";
      ctx.font = '10px Inter, system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText("Time (seconds)", PAD_LEFT + plotW / 2, h - 14);

      // Clip plot area for waveforms
      ctx.save();
      ctx.beginPath();
      ctx.rect(PAD_LEFT, PAD_TOP, plotW, plotH);
      ctx.clip();

      if (hasData) {
        for (let ch = 0; ch < CHANNELS.length; ch++) {
          if (!visibleChannels[ch]) continue;
          const color = CHANNELS[ch].color;
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          let started = false;
          let prevT = 0;

          wf.forEachInWindow(ch, minT, maxT, (t, v) => {
            const x = xToPx(t);
            const y = yToPx(v);
            if (!started || t - prevT > 0.25) {
              ctx.moveTo(x, y);
              started = true;
            } else {
              ctx.lineTo(x, y);
            }
            prevT = t;
          });
          ctx.stroke();
        }
      }

      // Hover crosshair
      if (hoverXRef.current !== null && hoverXRef.current >= PAD_LEFT && hoverXRef.current <= PAD_LEFT + plotW) {
        const hx = Math.round(hoverXRef.current) + 0.5;
        ctx.strokeStyle = "#718096";
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(hx, PAD_TOP);
        ctx.lineTo(hx, PAD_TOP + plotH);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();

      // Empty state message
      if (!hasData) {
        ctx.fillStyle = "#718096";
        ctx.font = '12px Inter, system-ui, sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(emptyMessage, PAD_LEFT + plotW / 2, PAD_TOP + plotH / 2);
      }

      ctx.restore();
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [size, visibleChannels, timeWindowSec, paused, autoScale, manualYMin, manualYMax, refreshFps, emptyMessage]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const plotW = Math.max(10, size.width - PAD_LEFT - PAD_RIGHT);

    if (mx < PAD_LEFT || mx > PAD_LEFT + plotW || !acquisitionStore.waveform.hasData()) {
      hoverXRef.current = null;
      setHoverInfo(null);
      return;
    }

    hoverXRef.current = mx;
    const { minT, maxT } = lastDrawRangeRef.current;
    const targetTime = minT + ((mx - PAD_LEFT) / plotW) * (maxT - minT);
    const maxDelta = Math.max(0.05, (maxT - minT) * 0.03);

    const entries: HoverReadout["entries"] = [];
    for (let ch = 0; ch < CHANNELS.length; ch++) {
      if (!visibleChannels[ch]) continue;
      const pt = acquisitionStore.waveform.findNearest(ch, targetTime, maxDelta);
      if (pt) {
        entries.push({
          channel: ch,
          label: CHANNELS[ch].shortLabel,
          color: CHANNELS[ch].color,
          voltage: pt.voltage,
          raw: pt.raw,
          scan: pt.scan,
          status: pt.status,
        });
      }
    }

    if (entries.length === 0) {
      setHoverInfo(null);
      return;
    }

    setHoverInfo({
      mouseX: mx,
      mouseY: my,
      time: targetTime,
      entries,
    });
  };

  const handleMouseLeave = () => {
    hoverXRef.current = null;
    setHoverInfo(null);
  };

  return (
    <div ref={containerRef} className="relative w-full select-none" style={{ height }}>
      <canvas
        ref={canvasRef}
        style={{ width: size.width, height: size.height }}
        className="block cursor-crosshair"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      />
      {hoverInfo && (
        <div
          className="pointer-events-none absolute z-10 min-w-[190px] rounded-[2px] border border-border-strong bg-white/95 px-2.5 py-2 shadow-sm"
          style={{
            left:
              hoverInfo.mouseX > size.width - 230
                ? Math.max(8, hoverInfo.mouseX - 210)
                : hoverInfo.mouseX + 14,
            top: Math.min(size.height - 120, Math.max(12, hoverInfo.mouseY - 16)),
          }}
        >
          <div className="mb-1 border-b border-border pb-1 font-mono text-[10px] font-semibold text-ink tabular">
            t = {hoverInfo.time.toFixed(6)} s
          </div>
          <div className="space-y-0.5">
            {hoverInfo.entries.map((entry) => (
              <div
                key={entry.channel}
                className="flex items-center justify-between gap-3 font-mono text-[10px] tabular"
              >
                <span className="flex items-center gap-1.5 text-ink-secondary">
                  <span
                    className="inline-block h-2 w-2 rounded-[1px]"
                    style={{ backgroundColor: entry.color }}
                  />
                  {entry.label}
                </span>
                <span className="font-semibold text-ink">
                  {entry.voltage.toFixed(voltagePrecision)} V
                </span>
                <span className="text-[9px] text-ink-muted">
                  {STATUS_SHORT_LABELS[entry.status as 0 | 1 | 2 | 3]}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
