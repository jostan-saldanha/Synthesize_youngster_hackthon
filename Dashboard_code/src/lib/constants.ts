import type { AppSettings, ChannelMeta, StatusCode } from "@/types/daq";

export const CHANNEL_COUNT = 7;
export const TARGET_SCAN_PERIOD_MS = 10.0;
export const DATA_TIMEOUT_MS = 1500;
export const CSV_HEADER = "scan,time_s,ch,raw,volts,status";

export interface AdcModuleMeta {
  id: 1 | 2;
  title: string;
  address: "0x48" | "0x49";
  channels: number[];
}

export const ADC_MODULES: AdcModuleMeta[] = [
  {
    id: 1,
    title: "ADS1115 – MODULE 01",
    address: "0x48",
    channels: [0, 1, 2, 3],
  },
  {
    id: 2,
    title: "ADS1115 – MODULE 02",
    address: "0x49",
    channels: [4, 5, 6],
  },
];

/**
 * Restrained industrial engineering color palette for the 7 channels.
 * Designed for high contrast and legibility on white/light grey backgrounds.
 */
export const CHANNELS: ChannelMeta[] = [
  {
    index: 0,
    label: "CH0 – DAC INPUT",
    shortLabel: "CH0",
    adcModule: 1,
    adcAddress: "0x48",
    adcInput: "AIN0",
    description: "External DAC Input",
    color: "#2B5B84", // Muted steel blue
    isDac: true,
  },
  {
    index: 1,
    label: "CH1",
    shortLabel: "CH1",
    adcModule: 1,
    adcAddress: "0x48",
    adcInput: "AIN1",
    description: "ADS1115 0x48 · AIN1",
    color: "#1F6E43", // Industrial forest green
  },
  {
    index: 2,
    label: "CH2",
    shortLabel: "CH2",
    adcModule: 1,
    adcAddress: "0x48",
    adcInput: "AIN2",
    description: "ADS1115 0x48 · AIN2",
    color: "#9A6208", // Muted amber ochre
  },
  {
    index: 3,
    label: "CH3",
    shortLabel: "CH3",
    adcModule: 1,
    adcAddress: "0x48",
    adcInput: "AIN3",
    description: "ADS1115 0x48 · AIN3",
    color: "#A5282C", // Restrained brick red
  },
  {
    index: 4,
    label: "CH4",
    shortLabel: "CH4",
    adcModule: 2,
    adcAddress: "0x49",
    adcInput: "AIN0",
    description: "ADS1115 0x49 · AIN0",
    color: "#52497A", // Muted slate violet
  },
  {
    index: 5,
    label: "CH5",
    shortLabel: "CH5",
    adcModule: 2,
    adcAddress: "0x49",
    adcInput: "AIN1",
    description: "ADS1115 0x49 · AIN1",
    color: "#2A7373", // Muted industrial teal
  },
  {
    index: 6,
    label: "CH6",
    shortLabel: "CH6",
    adcModule: 2,
    adcAddress: "0x49",
    adcInput: "AIN2",
    description: "ADS1115 0x49 · AIN2",
    color: "#6B5B45", // Muted bronze brown
  },
];

export const STATUS_LABELS: Record<StatusCode, string> = {
  0: "OK",
  1: "I2C NACK",
  2: "Clamped 0 V",
  3: "NACK + Clamped",
  4: "OVER THR",
  5: "NACK + THR",
  6: "CLAMP + THR",
  7: "ERR + THR",
};

export const STATUS_SHORT_LABELS: Record<StatusCode, string> = {
  0: "OK",
  1: "NACK",
  2: "CLAMP",
  3: "NACK/CLAMP",
  4: "THR",
  5: "NACK/THR",
  6: "CLAMP/THR",
  7: "ERR/THR",
};

export const DEFAULT_THRESHOLD_VOLTS = 1.5;
export const MIN_THRESHOLD_VOLTS = 0.0;
export const MAX_THRESHOLD_VOLTS = 3.0;

export const DEFAULT_SETTINGS: AppSettings = {
  baudRate: 921600,
  timeWindowSec: 10,
  maxDisplayedRecords: 200,
  chartRefreshFps: 18,
  voltagePrecision: 6,
  autoScale: true,
  manualYMin: 0,
  manualYMax: 5.0,
  exportIncludeHeader: true,
  exportFilenamePrefix: "PSI_02_DAQ",
};

export const TIME_WINDOW_OPTIONS: Array<1 | 5 | 10 | 30 | 60> = [1, 5, 10, 30, 60];
export const BAUD_RATE_OPTIONS: Array<921600 | 115200> = [921600, 115200];
