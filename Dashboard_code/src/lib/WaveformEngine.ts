import type { Measurement } from "@/types/daq";
import { CHANNEL_COUNT } from "./constants";

/**
 * Capacity per channel: 12,000 samples.
 * At 100 scans/s (100 samples/s per channel), this stores 120 seconds of full-resolution history
 * with zero heap allocations during live streaming.
 */
const DEFAULT_CHANNEL_CAPACITY = 12000;

export interface WaveformPoint {
  time: number;
  voltage: number;
  raw: number;
  scan: number;
  status: number;
}

class ChannelRingBuffer {
  readonly capacity: number;
  readonly times: Float64Array;
  readonly voltages: Float64Array;
  readonly raws: Int32Array;
  readonly scans: Uint32Array;
  readonly statuses: Uint8Array;
  head = 0;
  count = 0;

  constructor(capacity = DEFAULT_CHANNEL_CAPACITY) {
    this.capacity = capacity;
    this.times = new Float64Array(capacity);
    this.voltages = new Float64Array(capacity);
    this.raws = new Int32Array(capacity);
    this.scans = new Uint32Array(capacity);
    this.statuses = new Uint8Array(capacity);
  }

  push(m: Measurement): void {
    const idx = this.head;
    this.times[idx] = m.time;
    this.voltages[idx] = m.voltage;
    this.raws[idx] = m.raw;
    this.scans[idx] = m.scan;
    this.statuses[idx] = m.status;
    this.head = (idx + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count++;
    }
  }

  clear(): void {
    this.head = 0;
    this.count = 0;
  }

  getLatestTime(): number | null {
    if (this.count === 0) return null;
    const idx = (this.head - 1 + this.capacity) % this.capacity;
    return this.times[idx];
  }

  /**
   * Returns logical index 0..count-1 mapped to buffer index.
   */
  bufferIndex(logicalIdx: number): number {
    if (this.count < this.capacity) return logicalIdx;
    return (this.head + logicalIdx) % this.capacity;
  }
}

export class WaveformEngine {
  readonly buffers: ChannelRingBuffer[];
  private latestGlobalTime = 0;
  private hasAnyData = false;

  constructor(capacity = DEFAULT_CHANNEL_CAPACITY) {
    this.buffers = Array.from({ length: CHANNEL_COUNT }, () => new ChannelRingBuffer(capacity));
  }

  push(m: Measurement): void {
    if (m.channel < 0 || m.channel >= CHANNEL_COUNT) return;
    this.buffers[m.channel].push(m);
    if (!this.hasAnyData || m.time >= this.latestGlobalTime) {
      this.latestGlobalTime = m.time;
      this.hasAnyData = true;
    } else if (m.time < this.latestGlobalTime - 10) {
      // Handle FPGA timestamp reset (e.g., board reset back to 0.000 s)
      this.latestGlobalTime = m.time;
    }
  }

  clear(): void {
    for (const buf of this.buffers) {
      buf.clear();
    }
    this.latestGlobalTime = 0;
    this.hasAnyData = false;
  }

  getLatestTime(): number {
    return this.latestGlobalTime;
  }

  hasData(): boolean {
    return this.hasAnyData;
  }

  /**
   * Binary-like scan from the newest sample backward to locate samples within [minTime, maxTime].
   * Invokes callback in chronological order (oldest -> newest).
   */
  forEachInWindow(
    channel: number,
    minTime: number,
    maxTime: number,
    cb: (time: number, voltage: number, raw: number, scan: number, status: number, idx: number) => void
  ): number {
    const buf = this.buffers[channel];
    if (!buf || buf.count === 0) return 0;

    let startLogical = 0;
    // Fast backward scan from newest sample
    for (let i = buf.count - 1; i >= 0; i--) {
      const bi = buf.bufferIndex(i);
      if (buf.times[bi] < minTime) {
        startLogical = i + 1;
        break;
      }
    }

    let emitted = 0;
    for (let i = startLogical; i < buf.count; i++) {
      const bi = buf.bufferIndex(i);
      const t = buf.times[bi];
      if (t > maxTime) continue;
      cb(t, buf.voltages[bi], buf.raws[bi], buf.scans[bi], buf.statuses[bi], emitted);
      emitted++;
    }
    return emitted;
  }

  /**
   * Finds the nearest sample to targetTime within a given channel buffer.
   */
  findNearest(channel: number, targetTime: number, maxDeltaSec: number): WaveformPoint | null {
    const buf = this.buffers[channel];
    if (!buf || buf.count === 0) return null;

    let bestDist = maxDeltaSec;
    let bestBi = -1;

    for (let i = buf.count - 1; i >= 0; i--) {
      const bi = buf.bufferIndex(i);
      const t = buf.times[bi];
      const dist = Math.abs(t - targetTime);
      if (dist <= bestDist) {
        bestDist = dist;
        bestBi = bi;
      } else if (t < targetTime - bestDist) {
        break;
      }
    }

    if (bestBi === -1) return null;
    return {
      time: buf.times[bestBi],
      voltage: buf.voltages[bestBi],
      raw: buf.raws[bestBi],
      scan: buf.scans[bestBi],
      status: buf.statuses[bestBi],
    };
  }
}
