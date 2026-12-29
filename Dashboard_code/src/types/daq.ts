export type StatusCode = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface Measurement {
  scan: number;
  time: number;
  channel: number;
  raw: number;
  voltage: number;
  status: StatusCode;
}

export interface RawRecordEntry {
  id: number;
  scan: number;
  time: number;
  channel: number;
  raw: number;
  voltage: number;
  status: StatusCode;
  rawLine: string;
}

export interface ChannelMeta {
  index: number;
  label: string;
  shortLabel: string;
  adcModule: 1 | 2;
  adcAddress: "0x48" | "0x49";
  adcInput: string;
  description: string;
  color: string;
  isDac?: boolean;
}

export interface ChannelStats {
  channel: number;
  hasData: boolean;
  currentVoltage: number;
  currentRaw: number;
  currentStatus: StatusCode;
  overThreshold: boolean;
  latestTime: number;
  latestScan: number;
  latestArrivalMs: number;
  minVoltage: number;
  maxVoltage: number;
  sumVoltage: number;
  avgVoltage: number;
  peakToPeak: number;
  totalCount: number;
  okCount: number;
  nackCount: number;
  clampedCount: number;
  bothErrorCount: number;
  errorCount: number;
  errorPercent: number;
}

export type ConnectionState =
  | "disconnected"
  | "connecting"
  | "connected"
  | "disconnecting"
  | "error";

export type AcquisitionState = "idle" | "running" | "stopped" | "timeout";

export type DiagnosticLevel = "info" | "warn" | "error";

export interface DiagnosticEvent {
  id: number;
  timestamp: string;
  level: DiagnosticLevel;
  message: string;
}

export interface ScanPeriodStats {
  targetMs: number;
  actualMs: number | null;
  minMs: number | null;
  maxMs: number | null;
  avgMs: number | null;
  deviationMs: number | null;
  sampleCount: number;
}

export interface DataIntegrityStats {
  totalReceivedRecords: number;
  invalidCsvRecords: number;
  duplicateRecords: number;
  missingRecords: number;
  uartErrors: number;
  lastInvalidLine: string | null;
  lastInvalidReason: string | null;
}

export interface AppSettings {
  baudRate: 921600 | 115200;
  timeWindowSec: 1 | 5 | 10 | 30 | 60;
  maxDisplayedRecords: number;
  chartRefreshFps: number;
  voltagePrecision: number;
  autoScale: boolean;
  manualYMin: number;
  manualYMax: number;
  exportIncludeHeader: boolean;
  exportFilenamePrefix: string;
}

export type NavSection =
  | "overview"
  | "live"
  | "analysis"
  | "logger"
  | "diagnostics"
  | "settings";

export interface AcquisitionSnapshot {
  connectionState: ConnectionState;
  acquisitionState: AcquisitionState;
  serialSupported: boolean | null;
  baudRate: number;
  connectedAtMs: number | null;
  uptimeSec: number;
  bytesReceived: number;
  recordsReceived: number;
  totalScans: number;
  latestScan: number | null;
  latestTimeS: number | null;
  lastReceivedAtMs: number | null;
  lastSuccessfulAtMs: number | null;
  recordsPerSec: number;
  bytesPerSec: number;
  scansPerSec: number;
  lastError: string | null;
  portInfo: string | null;
  channels: ChannelStats[];
  scanPeriod: ScanPeriodStats;
  integrity: DataIntegrityStats;
  events: DiagnosticEvent[];
  totalStoredCsvRows: number;
  dataTimedOut: boolean;
  thresholdVolts: number;
  thresholdSyncedVolts: number | null;
}

// Minimal Web Serial API type declarations for strict TypeScript
export interface SerialPortInfo {
  usbVendorId?: number;
  usbProductId?: number;
}

export interface SerialOptions {
  baudRate: number;
  dataBits?: 7 | 8;
  stopBits?: 1 | 2;
  parity?: "none" | "even" | "odd";
  bufferSize?: number;
  flowControl?: "none" | "hardware";
}

export interface WebSerialPort {
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  open(options: SerialOptions): Promise<void>;
  close(): Promise<void>;
  getInfo(): SerialPortInfo;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
}

export interface WebSerialNavigator extends Navigator {
  serial?: {
    requestPort(options?: { filters?: Array<{ usbVendorId?: number; usbProductId?: number }> }): Promise<WebSerialPort>;
    getPorts(): Promise<WebSerialPort[]>;
  };
}
