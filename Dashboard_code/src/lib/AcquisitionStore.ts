import type {
  AcquisitionSnapshot,
  AcquisitionState,
  ConnectionState,
  DiagnosticEvent,
  DiagnosticLevel,
} from "@/types/daq";
import {
  DATA_TIMEOUT_MS,
  DEFAULT_SETTINGS,
  DEFAULT_THRESHOLD_VOLTS,
  MAX_THRESHOLD_VOLTS,
  MIN_THRESHOLD_VOLTS,
  STATUS_LABELS,
} from "./constants";
import { parseCSVLine } from "./CSVParser";
import { ChannelStatistics } from "./ChannelStatistics";
import { DataLogger } from "./DataLogger";
import { SerialManager } from "./SerialManager";
import { WaveformEngine } from "./WaveformEngine";

const MAX_EVENTS = 250;

function formatEventTime(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/**
 * Centralized high-performance acquisition engine.
 * Keeps incoming UART streams, typed ring buffers, statistics, and raw CSV logs
 * outside React state so React never re-renders on individual UART records.
 */
class AcquisitionStore {
  readonly waveform = new WaveformEngine();
  readonly stats = new ChannelStatistics();
  readonly logger = new DataLogger();
  private serial: SerialManager;

  private connectionState: ConnectionState = "disconnected";
  private acquisitionState: AcquisitionState = "idle";
  private baudRate: number = DEFAULT_SETTINGS.baudRate;
  private connectedAtMs: number | null = null;
  private lastReceivedAtMs: number | null = null;
  private lastSuccessfulAtMs: number | null = null;
  private latestTimeS: number | null = null;
  private lastError: string | null = null;
  private portInfo: string | null = null;
  private firstValidLogged = false;
  private acquisitionRunningLogged = false;
  private timeoutLogged = false;

  private bytesReceived = 0;
  private recordsReceived = 0;
  private thresholdVolts = DEFAULT_THRESHOLD_VOLTS;
  private thresholdSyncedVolts: number | null = null;

  // Throughput rolling delta trackers (updated every UI snapshot tick)
  private lastThroughputCalcMs = 0;
  private prevBytes = 0;
  private prevRecords = 0;
  private prevScans = 0;
  private bytesPerSec = 0;
  private recordsPerSec = 0;
  private scansPerSec = 0;

  private events: DiagnosticEvent[] = [];
  private nextEventId = 1;
  private initializedLogged = false;
  private listeners: Set<() => void> = new Set();
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.serial = new SerialManager({
      onLine: (line) => this.handleIncomingLine(line),
      onBytes: (count) => {
        this.bytesReceived += count;
      },
      onConnected: (portInfo, baudRate) => this.handleConnected(portInfo, baudRate),
      onDisconnected: (reason) => this.handleDisconnected(reason),
      onError: (message) => this.handleError(message),
    });
  }

  private addEvent(level: DiagnosticLevel, message: string): void {
    const entry: DiagnosticEvent = {
      id: this.nextEventId++,
      timestamp: formatEventTime(),
      level,
      message,
    };
    this.events.unshift(entry);
    if (this.events.length > MAX_EVENTS) {
      this.events.length = MAX_EVENTS;
    }
  }

  startTicker(): void {
    if (this.tickTimer !== null) return;
    this.lastThroughputCalcMs = performance.now();
    // Emit React-level snapshot at ~4 Hz (250 ms) for crisp counters & cards.
    // Waveform Canvas draws independently via requestAnimationFrame at 15-20 FPS.
    this.tickTimer = setInterval(() => {
      this.updateThroughputAndTimeout();
      this.notify();
    }, 250);
  }

  stopTicker(): void {
    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  subscribe(listener: () => void): () => void {
    if (!this.initializedLogged && typeof window !== "undefined") {
      this.initializedLogged = true;
      this.addEvent("info", "PSI_02 dashboard ready. Waiting for FPGA connection.");
    }
    this.listeners.add(listener);
    if (this.listeners.size === 1) {
      this.startTicker();
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        this.stopTicker();
      }
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private updateThroughputAndTimeout(): void {
    const nowPerf = performance.now();
    const dtSec = (nowPerf - this.lastThroughputCalcMs) / 1000;
    if (dtSec >= 0.45) {
      const currentScans = this.stats.getTotalScans();
      this.bytesPerSec = Math.max(0, (this.bytesReceived - this.prevBytes) / dtSec);
      this.recordsPerSec = Math.max(0, (this.recordsReceived - this.prevRecords) / dtSec);
      this.scansPerSec = Math.max(0, (currentScans - this.prevScans) / dtSec);
      this.prevBytes = this.bytesReceived;
      this.prevRecords = this.recordsReceived;
      this.prevScans = currentScans;
      this.lastThroughputCalcMs = nowPerf;
    }

    if (this.connectionState === "connected") {
      const now = Date.now();
      const refTime = this.lastReceivedAtMs ?? this.connectedAtMs;
      if (refTime !== null && now - refTime > DATA_TIMEOUT_MS) {
        if (this.acquisitionState !== "timeout") {
          this.acquisitionState = "timeout";
          if (!this.timeoutLogged) {
            this.addEvent("warn", `DATA TIMEOUT: No valid records received for >${(DATA_TIMEOUT_MS / 1000).toFixed(1)} s.`);
            this.timeoutLogged = true;
          }
        }
      }
    }
  }

  async connect(baudRate: number): Promise<boolean> {
    if (this.connectionState === "connected" || this.connectionState === "connecting") {
      return true;
    }
    this.baudRate = baudRate;
    this.lastError = null;
    this.connectionState = "connecting";
    this.notify();

    const ok = await this.serial.connect(baudRate);
    if (!ok && this.connectionState === "connecting") {
      this.connectionState = "disconnected";
      this.notify();
    }
    return ok;
  }

  async disconnect(): Promise<void> {
    if (this.connectionState === "disconnected" || this.connectionState === "disconnecting") {
      return;
    }
    this.connectionState = "disconnecting";
    this.notify();
    await this.serial.disconnect();
  }

  async reconnect(baudRate: number): Promise<boolean> {
    if (this.connectionState === "connected") {
      await this.disconnect();
    }
    return this.connect(baudRate);
  }

  setBaudRate(baudRate: number): void {
    this.baudRate = baudRate;
    this.notify();
  }

  async setThreshold(volts: number): Promise<boolean> {
    const clamped = Math.min(
      MAX_THRESHOLD_VOLTS,
      Math.max(MIN_THRESHOLD_VOLTS, Number.isFinite(volts) ? volts : DEFAULT_THRESHOLD_VOLTS)
    );
    const mv = Math.round(clamped * 1000);
    const normalizedVolts = mv / 1000;
    this.thresholdVolts = normalizedVolts;
    this.notify();

    if (!this.serial.isConnected()) {
      return false;
    }

    const ok = await this.serial.sendLine(`T${mv}`);
    if (ok) {
      this.thresholdSyncedVolts = normalizedVolts;
      this.addEvent(
        "info",
        `Threshold updated to ${normalizedVolts.toFixed(3)} V (sent T${mv} to FPGA).`
      );
      this.notify();
    }
    return ok;
  }

  clearWaveforms(): void {
    this.waveform.clear();
    this.addEvent("info", "Waveform history buffer cleared by user.");
    this.notify();
  }

  clearVisibleLogs(): void {
    this.logger.clearDisplayBuffer();
    this.addEvent("info", "Visible data logger table buffer cleared.");
    this.notify();
  }

  resetSession(): void {
    this.waveform.clear();
    this.stats.reset();
    this.logger.clearAll();
    this.bytesReceived = 0;
    this.recordsReceived = 0;
    this.prevBytes = 0;
    this.prevRecords = 0;
    this.prevScans = 0;
    this.bytesPerSec = 0;
    this.recordsPerSec = 0;
    this.scansPerSec = 0;
    this.latestTimeS = null;
    this.lastReceivedAtMs = null;
    this.lastSuccessfulAtMs = null;
    this.firstValidLogged = false;
    this.acquisitionRunningLogged = false;
    this.timeoutLogged = false;
    this.addEvent("info", "Acquisition counters, waveforms, and logs reset.");
    this.notify();
  }

  exportCsv(prefix = DEFAULT_SETTINGS.exportFilenamePrefix, includeHeader = true): boolean {
    const ok = this.logger.exportToCsvFile(prefix, includeHeader);
    if (ok) {
      this.addEvent(
        "info",
        `Exported ${this.logger.getTotalExportRows().toLocaleString()} raw records to CSV.`
      );
      this.notify();
    }
    return ok;
  }

  private handleConnected(portInfo: string, baudRate: number): void {
    this.connectionState = "connected";
    this.acquisitionState = "idle";
    this.portInfo = portInfo;
    this.baudRate = baudRate;
    this.connectedAtMs = Date.now();
    this.lastReceivedAtMs = null;
    this.firstValidLogged = false;
    this.acquisitionRunningLogged = false;
    this.timeoutLogged = false;
    this.lastError = null;
    this.thresholdSyncedVolts = DEFAULT_THRESHOLD_VOLTS;
    this.addEvent("info", `UART connection established (${portInfo}, ${baudRate} baud, 8N1).`);
    if (Math.round(this.thresholdVolts * 1000) !== Math.round(DEFAULT_THRESHOLD_VOLTS * 1000)) {
      void this.setThreshold(this.thresholdVolts);
    }
    this.notify();
  }

  private handleDisconnected(reason?: string): void {
    this.connectionState = "disconnected";
    this.acquisitionState = "stopped";
    this.bytesPerSec = 0;
    this.recordsPerSec = 0;
    this.scansPerSec = 0;
    this.connectedAtMs = null;
    this.timeoutLogged = false;
    this.thresholdSyncedVolts = null;
    this.addEvent("info", reason ?? "UART connection closed.");
    this.notify();
  }

  private handleError(message: string): void {
    this.lastError = message;
    this.stats.recordUartError();
    if (message.toLowerCase().includes("cancelled")) {
      this.addEvent("info", message);
    } else {
      this.addEvent("error", message);
    }
    this.notify();
  }

  private handleIncomingLine(rawLine: string): void {
    const parsed = parseCSVLine(rawLine);
    if (!parsed.ok) {
      if (!parsed.ignored) {
        this.stats.recordInvalidCsv(parsed.rawLine, parsed.reason);
      }
      return;
    }

    const now = Date.now();
    const m = parsed.measurement;

    this.recordsReceived++;
    this.lastReceivedAtMs = now;
    this.latestTimeS = m.time;

    if ((m.status & 0x03) === 0) {
      this.lastSuccessfulAtMs = now;
    }

    if (this.timeoutLogged) {
      this.addEvent("info", "Data stream resumed after timeout.");
      this.timeoutLogged = false;
    }

    if (!this.firstValidLogged) {
      this.firstValidLogged = true;
      this.addEvent("info", `First valid measurement received (scan ${m.scan}, CH${m.channel}).`);
    } else if (!this.acquisitionRunningLogged && this.recordsReceived >= 8) {
      this.acquisitionRunningLogged = true;
      this.addEvent("info", "Acquisition running.");
    }

    this.acquisitionState = "running";
    this.waveform.push(m);
    this.logger.push(m, parsed.rawLine);
    const { prevStatus, statusChanged } = this.stats.recordMeasurement(m, now);

    // Log fault status transitions (ignore threshold bit-2 to avoid log spam)
    const faultStatus = m.status & 0x03;
    const prevFaultStatus = prevStatus !== null ? prevStatus & 0x03 : null;
    if (statusChanged && prevFaultStatus !== null && faultStatus !== prevFaultStatus) {
      if (faultStatus !== 0 && prevFaultStatus === 0) {
        this.addEvent(
          faultStatus === 2 ? "warn" : "error",
          `${STATUS_LABELS[faultStatus as 1 | 2 | 3]} detected on CH${m.channel} (scan ${m.scan}).`
        );
      } else if (faultStatus === 0 && prevFaultStatus !== 0) {
        this.addEvent("info", `CH${m.channel} communication recovered.`);
      }
    }
  }

  /**
   * Deterministic snapshot for SSR and initial client hydration.
   * Contains zero browser API reads (navigator/window/Date.now) so server
   * and client HTML always match identically.
   */
  getInitialSnapshot(): AcquisitionSnapshot {
    return {
      connectionState: "disconnected",
      acquisitionState: "idle",
      serialSupported: null,
      baudRate: DEFAULT_SETTINGS.baudRate,
      connectedAtMs: null,
      uptimeSec: 0,
      bytesReceived: 0,
      recordsReceived: 0,
      totalScans: 0,
      latestScan: null,
      latestTimeS: null,
      lastReceivedAtMs: null,
      lastSuccessfulAtMs: null,
      recordsPerSec: 0,
      bytesPerSec: 0,
      scansPerSec: 0,
      lastError: null,
      portInfo: null,
      channels: this.stats.getChannelSnapshots(),
      scanPeriod: this.stats.getScanPeriodStats(),
      integrity: this.stats.getIntegrityStats(),
      events: [],
      totalStoredCsvRows: 0,
      dataTimedOut: false,
      thresholdVolts: DEFAULT_THRESHOLD_VOLTS,
      thresholdSyncedVolts: null,
    };
  }

  getSnapshot(): AcquisitionSnapshot {
    const now = Date.now();
    const uptimeSec =
      this.connectedAtMs !== null ? Math.max(0, (now - this.connectedAtMs) / 1000) : 0;

    return {
      connectionState: this.connectionState,
      acquisitionState: this.acquisitionState,
      serialSupported: SerialManager.isSupported(),
      baudRate: this.baudRate,
      connectedAtMs: this.connectedAtMs,
      uptimeSec,
      bytesReceived: this.bytesReceived,
      recordsReceived: this.recordsReceived,
      totalScans: this.stats.getTotalScans(),
      latestScan: this.stats.getLatestScan(),
      latestTimeS: this.latestTimeS,
      lastReceivedAtMs: this.lastReceivedAtMs,
      lastSuccessfulAtMs: this.lastSuccessfulAtMs,
      recordsPerSec: this.recordsPerSec,
      bytesPerSec: this.bytesPerSec,
      scansPerSec: this.scansPerSec,
      lastError: this.lastError,
      portInfo: this.portInfo,
      channels: this.stats.getChannelSnapshots(),
      scanPeriod: this.stats.getScanPeriodStats(),
      integrity: this.stats.getIntegrityStats(),
      events: this.events.slice(),
      totalStoredCsvRows: this.logger.getTotalExportRows(),
      dataTimedOut: this.acquisitionState === "timeout",
      thresholdVolts: this.thresholdVolts,
      thresholdSyncedVolts: this.thresholdSyncedVolts,
    };
  }
}

export const acquisitionStore = new AcquisitionStore();
