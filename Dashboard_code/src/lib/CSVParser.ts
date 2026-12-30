import type { Measurement, StatusCode } from "@/types/daq";
import { CHANNEL_COUNT } from "./constants";

export type ParseResult =
  | { ok: true; measurement: Measurement; rawLine: string }
  | { ok: false; reason: string; rawLine: string; ignored?: boolean };

/**
 * Validates and parses a single CSV line emitted by the PSI_02 FPGA.
 * Expected format: scan,time_s,ch,raw,volts,status
 * Example:         000042,000000.420194,3,26400,3.300000,0
 */
export function parseCSVLine(inputLine: string): ParseResult {
  const line = inputLine.trim();
  if (line.length === 0) {
    return { ok: false, reason: "Empty line", rawLine: line, ignored: true };
  }

  // Ignore repeated header lines or FPGA boot/NACK diagnostic preambles
  const lower = line.toLowerCase();
  if (
    (lower.startsWith("scan,") && lower.includes("time_s") && lower.includes("volts")) ||
    line === "FPGA UART READY" ||
    line.startsWith("NACK ")
  ) {
    return { ok: false, reason: "Header or diagnostic line", rawLine: line, ignored: true };
  }

  const parts = line.split(",");
  if (parts.length !== 6) {
    return {
      ok: false,
      reason: `Expected 6 CSV fields, got ${parts.length}`,
      rawLine: line,
    };
  }

  const scanStr = parts[0].trim();
  const timeStr = parts[1].trim();
  const chStr = parts[2].trim();
  const rawStr = parts[3].trim();
  const voltsStr = parts[4].trim();
  const statusStr = parts[5].trim();

  if (!/^\d+$/.test(scanStr)) {
    return { ok: false, reason: `Invalid scan number: "${scanStr}"`, rawLine: line };
  }
  if (!/^-?\d+$/.test(chStr)) {
    return { ok: false, reason: `Invalid channel value: "${chStr}"`, rawLine: line };
  }
  if (!/^-?\d+$/.test(rawStr)) {
    return { ok: false, reason: `Invalid raw ADC code: "${rawStr}"`, rawLine: line };
  }
  if (!/^\d+$/.test(statusStr)) {
    return { ok: false, reason: `Invalid status code: "${statusStr}"`, rawLine: line };
  }

  const scan = Number.parseInt(scanStr, 10);
  const time = Number(timeStr);
  const channel = Number.parseInt(chStr, 10);
  const raw = Number.parseInt(rawStr, 10);
  const voltage = Number(voltsStr);
  const status = Number.parseInt(statusStr, 10);

  if (!Number.isSafeInteger(scan) || scan < 0) {
    return { ok: false, reason: `Scan out of range: ${scanStr}`, rawLine: line };
  }
  if (!Number.isFinite(time) || time < 0) {
    return { ok: false, reason: `Invalid timestamp: "${timeStr}"`, rawLine: line };
  }
  if (channel === 7) {
    return { ok: false, reason: "Unused channel 7", rawLine: line, ignored: true };
  }
  if (!Number.isInteger(channel) || channel < 0 || channel >= CHANNEL_COUNT) {
    return {
      ok: false,
      reason: `Channel out of range (0-${CHANNEL_COUNT - 1}): ${channel}`,
      rawLine: line,
    };
  }
  if (!Number.isFinite(raw) || raw < -32768 || raw > 65535) {
    return { ok: false, reason: `Raw ADC out of range: ${raw}`, rawLine: line };
  }
  if (!Number.isFinite(voltage) || voltage < -100 || voltage > 100) {
    return { ok: false, reason: `Voltage out of range: "${voltsStr}"`, rawLine: line };
  }
  if (status < 0 || status > 7) {
    return { ok: false, reason: `Invalid status code (0-7): ${status}`, rawLine: line };
  }

  return {
    ok: true,
    rawLine: line,
    measurement: {
      scan,
      time,
      channel,
      raw,
      voltage,
      status: status as StatusCode,
    },
  };
}
