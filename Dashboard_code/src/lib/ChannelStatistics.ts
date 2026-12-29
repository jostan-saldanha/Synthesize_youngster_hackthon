import type {
  ChannelStats,
  DataIntegrityStats,
  Measurement,
  ScanPeriodStats,
  StatusCode,
} from "@/types/daq";
import { CHANNEL_COUNT, TARGET_SCAN_PERIOD_MS } from "./constants";

function createEmptyChannelStats(channel: number): ChannelStats {
  return {
    channel,
    hasData: false,
    currentVoltage: 0,
    currentRaw: 0,
    currentStatus: 0,
    overThreshold: false,
    latestTime: 0,
    latestScan: 0,
    latestArrivalMs: 0,
    minVoltage: Number.POSITIVE_INFINITY,
    maxVoltage: Number.NEGATIVE_INFINITY,
    sumVoltage: 0,
    avgVoltage: 0,
    peakToPeak: 0,
    totalCount: 0,
    okCount: 0,
    nackCount: 0,
    clampedCount: 0,
    bothErrorCount: 0,
    errorCount: 0,
    errorPercent: 0,
  };
}

export class ChannelStatistics {
  private channels: ChannelStats[];
  private seenScanChannel: Map<number, number> = new Map(); // scan -> bitmask of channels seen
  private scanFirstTime: Map<number, number> = new Map();
  private latestScanNumber: number | null = null;
  private lastScanTimestamp: number | null = null;
  private totalScans = 0;

  private scanPeriodSumMs = 0;
  private scanPeriodCount = 0;
  private scanPeriodMinMs = Number.POSITIVE_INFINITY;
  private scanPeriodMaxMs = Number.NEGATIVE_INFINITY;
  private scanPeriodActualMs: number | null = null;

  private integrity: DataIntegrityStats = {
    totalReceivedRecords: 0,
    invalidCsvRecords: 0,
    duplicateRecords: 0,
    missingRecords: 0,
    uartErrors: 0,
    lastInvalidLine: null,
    lastInvalidReason: null,
  };

  // Track previous status per channel to emit recovery/error transitions cleanly
  private prevChannelStatus: Array<StatusCode | null> = Array(CHANNEL_COUNT).fill(null);

  constructor() {
    this.channels = Array.from({ length: CHANNEL_COUNT }, (_, i) => createEmptyChannelStats(i));
  }

  reset(): void {
    this.channels = Array.from({ length: CHANNEL_COUNT }, (_, i) => createEmptyChannelStats(i));
    this.seenScanChannel.clear();
    this.scanFirstTime.clear();
    this.latestScanNumber = null;
    this.lastScanTimestamp = null;
    this.totalScans = 0;
    this.scanPeriodSumMs = 0;
    this.scanPeriodCount = 0;
    this.scanPeriodMinMs = Number.POSITIVE_INFINITY;
    this.scanPeriodMaxMs = Number.NEGATIVE_INFINITY;
    this.scanPeriodActualMs = null;
    this.prevChannelStatus = Array(CHANNEL_COUNT).fill(null);
    this.integrity = {
      totalReceivedRecords: 0,
      invalidCsvRecords: 0,
      duplicateRecords: 0,
      missingRecords: 0,
      uartErrors: 0,
      lastInvalidLine: null,
      lastInvalidReason: null,
    };
  }

  recordInvalidCsv(rawLine: string, reason: string): void {
    this.integrity.invalidCsvRecords++;
    this.integrity.lastInvalidLine = rawLine.slice(0, 120);
    this.integrity.lastInvalidReason = reason;
  }

  recordUartError(): void {
    this.integrity.uartErrors++;
  }

  /**
   * Updates all channel stats, scan timing validation, and data integrity metrics.
   * Returns any status transition on this channel so the store can log diagnostic events.
   */
  recordMeasurement(
    m: Measurement,
    arrivalMs: number
  ): { isNewScan: boolean; prevStatus: StatusCode | null; statusChanged: boolean } {
    this.integrity.totalReceivedRecords++;

    const ch = this.channels[m.channel];
    const faultStatus = m.status & 0x03;
    ch.hasData = true;
    ch.currentVoltage = m.voltage;
    ch.currentRaw = m.raw;
    ch.currentStatus = m.status;
    ch.overThreshold = (m.status & 0x04) !== 0;
    ch.latestTime = m.time;
    ch.latestScan = m.scan;
    ch.latestArrivalMs = arrivalMs;
    ch.totalCount++;

    if (m.voltage < ch.minVoltage) ch.minVoltage = m.voltage;
    if (m.voltage > ch.maxVoltage) ch.maxVoltage = m.voltage;
    ch.sumVoltage += m.voltage;
    ch.avgVoltage = ch.sumVoltage / ch.totalCount;
    ch.peakToPeak = ch.maxVoltage - ch.minVoltage;

    if (faultStatus === 0) {
      ch.okCount++;
    } else if (faultStatus === 1) {
      ch.nackCount++;
      ch.errorCount++;
    } else if (faultStatus === 2) {
      ch.clampedCount++;
      ch.errorCount++;
    } else if (faultStatus === 3) {
      ch.bothErrorCount++;
      ch.nackCount++;
      ch.clampedCount++;
      ch.errorCount++;
    }
    ch.errorPercent = ch.totalCount > 0 ? (ch.errorCount / ch.totalCount) * 100 : 0;

    // Duplicate & missing scan/channel detection within a rolling window of recent scans
    const bit = 1 << m.channel;
    const prevMask = this.seenScanChannel.get(m.scan) ?? 0;
    if ((prevMask & bit) !== 0) {
      this.integrity.duplicateRecords++;
    } else {
      this.seenScanChannel.set(m.scan, prevMask | bit);
    }

    let isNewScan = false;
    if (!this.scanFirstTime.has(m.scan)) {
      isNewScan = true;
      this.totalScans++;
      this.scanFirstTime.set(m.scan, m.time);

      // Compute scan interval using FPGA timestamps when scan advances monotonically
      if (this.lastScanTimestamp !== null && this.latestScanNumber !== null) {
        const deltaScan = m.scan - this.latestScanNumber;
        if (deltaScan === 1) {
          const deltaMs = (m.time - this.lastScanTimestamp) * 1000;
          if (deltaMs > 0 && deltaMs < 1000) {
            this.scanPeriodActualMs = deltaMs;
            this.scanPeriodSumMs += deltaMs;
            this.scanPeriodCount++;
            if (deltaMs < this.scanPeriodMinMs) this.scanPeriodMinMs = deltaMs;
            if (deltaMs > this.scanPeriodMaxMs) this.scanPeriodMaxMs = deltaMs;
          }
        } else if (deltaScan > 1 && deltaScan < 1000) {
          // Account for completely dropped scans
          this.integrity.missingRecords += (deltaScan - 1) * CHANNEL_COUNT;
        }
      }

      if (this.latestScanNumber === null || m.scan > this.latestScanNumber || m.scan < this.latestScanNumber - 1000) {
        this.latestScanNumber = m.scan;
        this.lastScanTimestamp = m.time;
      }

      // Prune old scan tracking entries to bound memory & count missing channels in completed scans
      if (this.seenScanChannel.size > 64) {
        const oldestKey = this.seenScanChannel.keys().next().value;
        if (oldestKey !== undefined) {
          const mask = this.seenScanChannel.get(oldestKey) ?? 0;
          let present = 0;
          for (let c = 0; c < CHANNEL_COUNT; c++) {
            if ((mask & (1 << c)) !== 0) present++;
          }
          if (present < CHANNEL_COUNT) {
            this.integrity.missingRecords += CHANNEL_COUNT - present;
          }
          this.seenScanChannel.delete(oldestKey);
          this.scanFirstTime.delete(oldestKey);
        }
      }
    }

    const prevStatus = this.prevChannelStatus[m.channel];
    const statusChanged = prevStatus !== m.status;
    this.prevChannelStatus[m.channel] = m.status;

    return { isNewScan, prevStatus, statusChanged };
  }

  getTotalScans(): number {
    return this.totalScans;
  }

  getLatestScan(): number | null {
    return this.latestScanNumber;
  }

  getChannelSnapshots(): ChannelStats[] {
    return this.channels.map((ch) => ({
      ...ch,
      minVoltage: Number.isFinite(ch.minVoltage) ? ch.minVoltage : 0,
      maxVoltage: Number.isFinite(ch.maxVoltage) ? ch.maxVoltage : 0,
    }));
  }

  getScanPeriodStats(): ScanPeriodStats {
    const avgMs = this.scanPeriodCount > 0 ? this.scanPeriodSumMs / this.scanPeriodCount : null;
    const deviationMs =
      this.scanPeriodActualMs !== null ? this.scanPeriodActualMs - TARGET_SCAN_PERIOD_MS : null;
    return {
      targetMs: TARGET_SCAN_PERIOD_MS,
      actualMs: this.scanPeriodActualMs,
      minMs: Number.isFinite(this.scanPeriodMinMs) ? this.scanPeriodMinMs : null,
      maxMs: Number.isFinite(this.scanPeriodMaxMs) ? this.scanPeriodMaxMs : null,
      avgMs,
      deviationMs,
      sampleCount: this.scanPeriodCount,
    };
  }

  getIntegrityStats(): DataIntegrityStats {
    return { ...this.integrity };
  }
}
