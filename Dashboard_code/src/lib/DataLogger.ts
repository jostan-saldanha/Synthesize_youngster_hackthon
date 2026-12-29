import type { Measurement, RawRecordEntry } from "@/types/daq";
import { CSV_HEADER } from "./constants";

const MAX_DISPLAY_BUFFER = 5000;
const MAX_EXPORT_LINES = 500000;

/**
 * Stores incoming FPGA records for lossless CSV export and bounded table display.
 * Preserves the original raw CSV string verbatim so exports never alter measurement precision.
 */
export class DataLogger {
  private displayBuffer: RawRecordEntry[] = [];
  private exportRawLines: string[] = [];
  private nextId = 1;
  private version = 0;

  push(m: Measurement, rawLine: string): void {
    const entry: RawRecordEntry = {
      id: this.nextId++,
      scan: m.scan,
      time: m.time,
      channel: m.channel,
      raw: m.raw,
      voltage: m.voltage,
      status: m.status,
      rawLine,
    };

    this.displayBuffer.push(entry);
    if (this.displayBuffer.length > MAX_DISPLAY_BUFFER) {
      // Drop oldest 500 in bulk to avoid O(n) shift per packet
      this.displayBuffer.splice(0, this.displayBuffer.length - (MAX_DISPLAY_BUFFER - 500));
    }

    if (this.exportRawLines.length < MAX_EXPORT_LINES) {
      this.exportRawLines.push(rawLine);
    }

    this.version++;
  }

  getVersion(): number {
    return this.version;
  }

  getTotalExportRows(): number {
    return this.exportRawLines.length;
  }

  /**
   * Returns a slice of recent records for the Data Logger table.
   */
  getRecentRecords(limit: number): RawRecordEntry[] {
    if (this.displayBuffer.length <= limit) {
      return this.displayBuffer.slice();
    }
    return this.displayBuffer.slice(this.displayBuffer.length - limit);
  }

  clearDisplayBuffer(): void {
    this.displayBuffer = [];
    this.version++;
  }

  clearAll(): void {
    this.displayBuffer = [];
    this.exportRawLines = [];
    this.version++;
  }

  buildCsvContent(includeHeader = true): string {
    if (includeHeader) {
      if (this.exportRawLines.length === 0) return `${CSV_HEADER}\n`;
      return `${CSV_HEADER}\n${this.exportRawLines.join("\n")}\n`;
    }
    if (this.exportRawLines.length === 0) return "";
    return `${this.exportRawLines.join("\n")}\n`;
  }

  exportToCsvFile(prefix = "PSI_02_DAQ", includeHeader = true): boolean {
    if (typeof window === "undefined") return false;
    const content = this.buildCsvContent(includeHeader);
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(
      now.getHours()
    )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const filename = `${prefix}_${stamp}.csv`;

    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  }
}
