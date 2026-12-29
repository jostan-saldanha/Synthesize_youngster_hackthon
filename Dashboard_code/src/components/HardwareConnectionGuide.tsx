"use client";

import React, { useState } from "react";
import { AlertTriangle, X } from "lucide-react";

interface HardwareConnectionGuideProps {
  open: boolean;
  onClose: () => void;
}

type GuideSectionId =
  | "overview"
  | "architecture"
  | "connections"
  | "safety"
  | "procedure"
  | "format"
  | "troubleshooting";

const SECTIONS: Array<{ id: GuideSectionId; code: string; title: string }> = [
  { id: "overview", code: "A", title: "System Overview" },
  { id: "architecture", code: "B", title: "FPGA Architecture" },
  { id: "connections", code: "C", title: "Hardware Connections" },
  { id: "safety", code: "D", title: "Power & Wiring Safety" },
  { id: "procedure", code: "E", title: "Connection Procedure" },
  { id: "format", code: "F", title: "UART & CSV Format" },
  { id: "troubleshooting", code: "G", title: "Troubleshooting" },
];

const ARCH_FLOW = [
  "TWO ADS1115 MODULES (0x48 & 0x49)",
  "I²C MASTER (400 kHz)",
  "SCAN CONTROLLER",
  "TIMESTAMP & RESULT HANDLING",
  "VOLTAGE CONVERSION",
  "FIFO / DATA BUFFER",
  "CSV FORMATTING",
  "UART TRANSMITTER",
  "USB-TO-TTL CONVERTER (3.3 V)",
  "PC DASHBOARD (WEB SERIAL API)",
];

const ARCH_BLOCKS = [
  { name: "I²C Master", desc: "Handles 400 kHz communication with both ADS1115 modules on the shared bus." },
  { name: "Scan Controller", desc: "Coordinates ADC conversions in parallel across Module A and Module B." },
  { name: "Scan Timer", desc: "Generates the periodic 10 ms scan trigger (~100 scans/s target)." },
  { name: "Timestamp Counter", desc: "Provides microsecond-resolution hardware timestamps formatted as a 12-digit decimal field." },
  { name: "Results", desc: "Stores acquired raw channel measurements and associated status codes." },
  { name: "FIFO", desc: "Buffers formatted records prior to UART transmission to avoid dropped samples." },
  { name: "Voltage Conversion", desc: "Converts raw 16-bit ADS1115 codes into voltage values before transmission." },
  { name: "UART Transmitter", desc: "Streams CSV records at 921600 baud (8N1) to the PC via external USB-to-TTL." },
];

const J16_PINS = [
  { pin: "IO_0 (T2)", fn: "I²C SCL" },
  { pin: "IO_1 (R3)", fn: "I²C SDA" },
  { pin: "IO_2 (T3)", fn: "UART TX" },
  { pin: "IO_3 (T4)", fn: "UART RX (Threshold Cmd)" },
  { pin: "Pin 20", fn: "3.3 V" },
  { pin: "Pin 19", fn: "GND" },
];

const SETUP_STEPS = [
  "Connect the FPGA board to the computer through its USB-C programming connection (JTAG / power).",
  "Connect the external USB-to-TTL converter: FPGA IO_2 (T3) TX → Converter RXD, FPGA IO_3 (T4) RX ← Converter TXD, and FPGA GND → Converter GND.",
  "Power the FPGA board and confirm the revised ADS1115 RTL design is running.",
  "Open this dashboard in Google Chrome or Microsoft Edge.",
  "Click SYSTEM GUIDE in the connection bar if wiring reference is needed.",
  "Click Connect Device.",
  "Select the USB-to-TTL converter COM port in the browser permission prompt.",
  "Confirm the baud rate is set to 921600 (115200 fallback if configured).",
  "Receive live, hardware-measured FPGA records in real time.",
];

const UART_CONFIG = [
  { label: "Baud Rate", value: "921600" },
  { label: "Data Bits", value: "8" },
  { label: "Parity", value: "None" },
  { label: "Stop Bits", value: "1" },
  { label: "Flow Control", value: "None" },
  { label: "Format", value: "8N1 (CSV)" },
];

const CSV_FIELDS = [
  { field: "scan", desc: "Scan sequence number." },
  { field: "time_s", desc: "Hardware timestamp in seconds (12-digit decimal microsecond counter)." },
  { field: "ch", desc: "Channel number, 0–6 (7 records per scan)." },
  { field: "raw", desc: "Raw 16-bit ADS1115 ADC conversion code." },
  { field: "volts", desc: "Converted voltage transmitted directly by the FPGA." },
  { field: "status", desc: "Measurement status code (0–3)." },
];

const STATUS_CODES = [
  { code: "0", desc: "Normal measurement (below threshold)." },
  { code: "1", desc: "I²C communication error (NACK)." },
  { code: "2", desc: "Negative ADC value clamped to zero." },
  { code: "3", desc: "Both I²C error and clamped condition." },
  { code: "4–7", desc: "Bit 2 set: channel voltage exceeds configured threshold (0–3 V)." },
];

const TROUBLESHOOTING = [
  {
    issue: "No serial data",
    checks: "Verify COM port selection; confirm FPGA IO_2 (T3) TX → converter RXD; check common GND; verify FPGA bitstream is running.",
  },
  {
    issue: "Garbage characters",
    checks: "Confirm both FPGA and dashboard use the same baud rate (921600); verify 3.3 V logic compatibility on the USB-to-TTL converter.",
  },
  {
    issue: "ADC communication errors",
    checks: "Inspect SDA/SCL wiring to IO_1 (R3) / IO_0 (T2); verify 3.3 V supply; confirm ADDR pins (Module A = GND for 0x48, Module B = 3.3 V for 0x49).",
  },
  {
    issue: "Incorrect channel readings",
    checks: "Verify physical wiring to AIN0–AIN3 (0x48) and AIN0–AIN2 (0x49); confirm conversion wait time is sufficient in RTL.",
  },
  {
    issue: "Dashboard shows DATA TIMEOUT",
    checks: "Check if the FPGA is actively transmitting; verify the right COM port is open; use Reconnect to re-establish the stream.",
  },
];

function WiringDiagramSvg() {
  return (
    <div className="overflow-x-auto rounded-[2px] border border-border bg-surface p-3">
      <svg
        viewBox="0 0 760 270"
        className="h-auto w-full min-w-[600px] font-mono text-[10px]"
        role="img"
        aria-label="Hardware wiring diagram for Anmaya Compact Dev Board PMOD J16, ADS1115 Modules A and B, and USB-to-TTL converter"
      >
        {/* Background grid feel */}
        <rect x="0" y="0" width="760" height="270" fill="#FFFFFF" />

        {/* FPGA Block */}
        <rect x="18" y="28" width="186" height="214" rx="2" fill="#F8F9FA" stroke="#2B5B84" strokeWidth="1.5" />
        <rect x="18" y="28" width="186" height="26" fill="#2B5B84" />
        <text x="111" y="45" textAnchor="middle" fill="#FFFFFF" fontWeight="600" fontSize="10.5">
          FPGA · PMOD J16
        </text>
        <text x="111" y="68" textAnchor="middle" fill="#4A5568" fontSize="9">
          Artix-7 XC7A35T-FTG256
        </text>

        {/* FPGA Pins */}
        <g fill="#1A202C" fontWeight="600">
          <text x="194" y="96" textAnchor="end">Pin 20 · 3.3 V</text>
          <text x="194" y="122" textAnchor="end">Pin 19 · GND</text>
          <text x="194" y="152" textAnchor="end">IO_0 (T2) · SCL</text>
          <text x="194" y="178" textAnchor="end">IO_1 (R3) · SDA</text>
          <text x="194" y="212" textAnchor="end">IO_2 (T3) · TX</text>
          <text x="194" y="232" textAnchor="end" fill="#718096" fontWeight="400">IO_3 (T4) · scan_busy</text>
        </g>

        {/* Pin dots */}
        <circle cx="204" cy="92" r="3" fill="#A5282C" />
        <circle cx="204" cy="118" r="3" fill="#1A202C" />
        <circle cx="204" cy="148" r="3" fill="#2B5B84" />
        <circle cx="204" cy="174" r="3" fill="#2A7373" />
        <circle cx="204" cy="208" r="3" fill="#9A6208" />

        {/* Shared Bus Lines */}
        {/* 3.3V bus */}
        <line x1="204" y1="92" x2="540" y2="92" stroke="#A5282C" strokeWidth="1.4" />
        <text x="275" y="86" fill="#A5282C" fontSize="8.5" fontWeight="600">3.3 V</text>
        {/* GND bus */}
        <line x1="204" y1="118" x2="560" y2="118" stroke="#1A202C" strokeWidth="1.4" />
        <text x="275" y="113" fill="#1A202C" fontSize="8.5" fontWeight="600">GND (Common)</text>
        {/* SCL bus */}
        <line x1="204" y1="148" x2="540" y2="148" stroke="#2B5B84" strokeWidth="1.4" />
        <text x="275" y="143" fill="#2B5B84" fontSize="8.5" fontWeight="600">I²C SCL (400 kHz)</text>
        {/* SDA bus */}
        <line x1="204" y1="174" x2="540" y2="174" stroke="#2A7373" strokeWidth="1.4" />
        <text x="275" y="169" fill="#2A7373" fontSize="8.5" fontWeight="600">I²C SDA (400 kHz)</text>

        {/* UART TX line to USB-TTL */}
        <path d="M 204 208 L 350 208 L 350 232 L 560 232" fill="none" stroke="#9A6208" strokeWidth="1.5" />
        <text x="410" y="226" fill="#9A6208" fontSize="8.5" fontWeight="600">UART TX (921600 8N1)</text>
        {/* GND drop to USB-TTL */}
        <path d="M 552 118 L 552 248 L 560 248" fill="none" stroke="#1A202C" strokeWidth="1.3" strokeDasharray="3,2" />

        {/* ADS1115 Module A */}
        <rect x="330" y="20" width="170" height="58" rx="2" fill="#F8F9FA" stroke="#2B5B84" strokeWidth="1.3" />
        <text x="415" y="36" textAnchor="middle" fill="#16202E" fontWeight="600" fontSize="9.5">
          ADS1115 MODULE A (0x48)
        </text>
        <text x="415" y="50" textAnchor="middle" fill="#4A5568" fontSize="8.5">
          ADDR → GND · AIN0–AIN3
        </text>
        <text x="415" y="64" textAnchor="middle" fill="#2B5B84" fontSize="8.5" fontWeight="600">
          CH0 (DAC), CH1, CH2, CH3
        </text>
        {/* Taps to Module A */}
        <line x1="358" y1="78" x2="358" y2="92" stroke="#A5282C" strokeWidth="1.2" />
        <line x1="392" y1="78" x2="392" y2="118" stroke="#1A202C" strokeWidth="1.2" />
        <line x1="426" y1="78" x2="426" y2="148" stroke="#2B5B84" strokeWidth="1.2" />
        <line x1="460" y1="78" x2="460" y2="174" stroke="#2A7373" strokeWidth="1.2" />

        {/* ADS1115 Module B */}
        <rect x="540" y="20" width="200" height="58" rx="2" fill="#F8F9FA" stroke="#2A7373" strokeWidth="1.3" />
        <text x="640" y="36" textAnchor="middle" fill="#16202E" fontWeight="600" fontSize="9.5">
          ADS1115 MODULE B (0x49)
        </text>
        <text x="640" y="50" textAnchor="middle" fill="#4A5568" fontSize="8.5">
          ADDR → 3.3 V · AIN0–AIN2
        </text>
        <text x="640" y="64" textAnchor="middle" fill="#2A7373" fontSize="8.5" fontWeight="600">
          CH4, CH5, CH6
        </text>
        {/* Taps to Module B */}
        <line x1="540" y1="92" x2="565" y2="92" stroke="#A5282C" strokeWidth="1.2" />
        <line x1="565" y1="78" x2="565" y2="92" stroke="#A5282C" strokeWidth="1.2" />
        <line x1="598" y1="78" x2="598" y2="118" stroke="#1A202C" strokeWidth="1.2" />
        <line x1="540" y1="148" x2="632" y2="148" stroke="#2B5B84" strokeWidth="1.2" />
        <line x1="632" y1="78" x2="632" y2="148" stroke="#2B5B84" strokeWidth="1.2" />
        <line x1="540" y1="174" x2="666" y2="174" stroke="#2A7373" strokeWidth="1.2" />
        <line x1="666" y1="78" x2="666" y2="174" stroke="#2A7373" strokeWidth="1.2" />

        {/* USB-to-TTL Block */}
        <rect x="560" y="200" width="180" height="58" rx="2" fill="#F8F9FA" stroke="#9A6208" strokeWidth="1.4" />
        <text x="650" y="216" textAnchor="middle" fill="#16202E" fontWeight="600" fontSize="9.5">
          USB-TO-TTL (3.3 V)
        </text>
        <text x="572" y="235" fill="#9A6208" fontSize="9" fontWeight="600">RXD</text>
        <text x="572" y="250" fill="#1A202C" fontSize="9" fontWeight="600">GND</text>
        <text x="728" y="235" textAnchor="end" fill="#A5282C" fontSize="8">TXD (NC)</text>
        <text x="728" y="250" textAnchor="end" fill="#A5282C" fontSize="8">5V/VCC (NC)</text>

        {/* Junction dots */}
        <circle cx="358" cy="92" r="2.2" fill="#A5282C" />
        <circle cx="392" cy="118" r="2.2" fill="#1A202C" />
        <circle cx="426" cy="148" r="2.2" fill="#2B5B84" />
        <circle cx="460" cy="174" r="2.2" fill="#2A7373" />
        <circle cx="552" cy="118" r="2.2" fill="#1A202C" />
      </svg>
    </div>
  );
}

export function HardwareConnectionGuide({ open, onClose }: HardwareConnectionGuideProps) {
  const [active, setActive] = useState<GuideSectionId>("overview");

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sys-guide-title"
      onClick={onClose}
    >
      <div
        className="flex h-[84vh] max-h-[760px] w-full max-w-4xl flex-col overflow-hidden rounded-[2px] border border-border-strong bg-surface shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-border bg-surface-subtle px-4 py-2.5">
          <div>
            <h2
              id="sys-guide-title"
              className="text-[12px] font-semibold uppercase tracking-wider text-ink"
            >
              System Guide — 7-Channel FPGA Data Acquisition System
            </h2>
            <p className="font-mono text-[10px] text-ink-muted">
              Revised ADS1115 (16-bit) Architecture · Anmaya Compact Dev Board (XC7A35T)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close system guide"
            className="inline-flex h-7 w-7 items-center justify-center rounded-[2px] border border-border bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body with Section Nav */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav className="flex shrink-0 flex-row gap-1 overflow-x-auto border-b border-border bg-surface-subtle p-2 md:w-52 md:flex-col md:border-b-0 md:border-r">
            {SECTIONS.map((s) => {
              const isActive = active === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActive(s.id)}
                  className={`flex shrink-0 items-center gap-2 rounded-[2px] border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                    isActive
                      ? "border-accent-border bg-accent-subtle text-accent"
                      : "border-transparent text-ink-secondary hover:bg-surface-muted hover:text-ink"
                  }`}
                >
                  <span className="font-mono text-[10px] font-semibold">{s.code}.</span>
                  <span className="truncate">{s.title}</span>
                </button>
              );
            })}
          </nav>

          {/* Section Content */}
          <div className="min-w-0 flex-1 overflow-y-auto p-4 text-[12px] text-ink-secondary">
            {active === "overview" && (
              <div className="space-y-4">
                <h3 className="text-[13px] font-semibold uppercase tracking-wide text-[#16202E]">
                  A. System Overview
                </h3>
                <p className="leading-relaxed text-ink">
                  This project is a <strong>7-Channel FPGA Data Acquisition System</strong> based on
                  the <strong>Xilinx Artix-7 XC7A35T</strong> FPGA on the{" "}
                  <strong>Anmaya Compact Development Board</strong>. Two{" "}
                  <strong>ADS1115 16-bit ADC</strong> modules share a common I²C bus to acquire
                  seven analog input channels.
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-[2px] border border-border border-l-[3px] border-l-[#2B5B84] bg-surface-subtle p-3">
                    <div className="text-[11px] font-semibold uppercase text-ink">
                      ADS1115 Module A
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-accent">I²C Address: 0x48</div>
                    <div className="mt-1 font-mono text-[11px] text-ink-secondary">
                      CH0 (DAC INPUT), CH1, CH2, CH3
                    </div>
                  </div>
                  <div className="rounded-[2px] border border-border border-l-[3px] border-l-[#2A7373] bg-surface-subtle p-3">
                    <div className="text-[11px] font-semibold uppercase text-ink">
                      ADS1115 Module B
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-[#2A7373]">I²C Address: 0x49</div>
                    <div className="mt-1 font-mono text-[11px] text-ink-secondary">
                      CH4, CH5, CH6
                    </div>
                  </div>
                </div>

                <p className="leading-relaxed">
                  The FPGA controls ADC acquisition, timestamps measurements, converts raw ADC codes
                  into voltage values, formats CSV records, and transmits them via UART through an
                  external 3.3 V USB-to-TTL converter. This dashboard reads and visualises actual
                  FPGA measurements via the browser&apos;s Web Serial API—no simulated data is used.
                </p>
              </div>
            )}

            {active === "architecture" && (
              <div className="space-y-4">
                <h3 className="text-[13px] font-semibold uppercase tracking-wide text-[#16202E]">
                  B. FPGA Architecture
                </h3>

                {/* Vertical Data Flow Diagram */}
                <div className="rounded-[2px] border border-border bg-surface-subtle p-3">
                  <div className="mx-auto flex max-w-md flex-col items-center">
                    {ARCH_FLOW.map((stage, i) => (
                      <React.Fragment key={stage}>
                        <div className="w-full rounded-[2px] border border-border-strong bg-surface px-3 py-1.5 text-center font-mono text-[10px] font-semibold text-[#16202E]">
                          {stage}
                        </div>
                        {i < ARCH_FLOW.length - 1 && (
                          <div className="h-3 w-px bg-accent" aria-hidden="true" />
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                {/* Block Descriptions */}
                <div className="rounded-[2px] border border-border">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <tbody className="divide-y divide-border">
                      {ARCH_BLOCKS.map((b) => (
                        <tr key={b.name}>
                          <td className="w-40 px-3 py-2 font-semibold text-ink">{b.name}</td>
                          <td className="px-3 py-2 text-ink-secondary">{b.desc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-[2px] border border-border bg-surface-subtle px-3 py-2 text-[11px]">
                  <strong>Scope note:</strong> The active dashboard strictly tracks 7 channels (
                  <code className="font-mono">CH0–CH6</code>). Internal FPGA blocks follow the
                  revised ADS1115 architecture described in the Build Guide; RTL source files are
                  not bundled in this web dashboard repository.
                </div>
              </div>
            )}

            {active === "connections" && (
              <div className="space-y-4">
                <h3 className="text-[13px] font-semibold uppercase tracking-wide text-[#16202E]">
                  C. Hardware Connections
                </h3>

                <WiringDiagramSvg />

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {/* PMOD J16 Table */}
                  <section className="rounded-[2px] border border-border">
                    <div className="border-b border-border bg-surface-subtle px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink">
                      FPGA PMOD J16
                    </div>
                    <table className="w-full border-collapse text-left text-[11px]">
                      <thead>
                        <tr className="border-b border-border text-[10px] uppercase text-ink-muted">
                          <th className="px-3 py-1.5">FPGA Pin</th>
                          <th className="px-3 py-1.5">Function</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border font-mono">
                        {J16_PINS.map((p) => (
                          <tr key={p.pin}>
                            <td className="px-3 py-1.5 text-ink">{p.pin}</td>
                            <td className="px-3 py-1.5 text-ink-secondary">{p.fn}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>

                  {/* USB-to-TTL Table */}
                  <section className="rounded-[2px] border border-border">
                    <div className="border-b border-border bg-surface-subtle px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink">
                      USB-to-TTL Converter (3.3 V)
                    </div>
                    <table className="w-full border-collapse text-left text-[11px]">
                      <tbody className="divide-y divide-border font-mono">
                        <tr>
                          <td className="px-3 py-1.5 text-ink">FPGA IO_2 (T3)</td>
                          <td className="px-3 py-1.5 font-semibold text-accent">→ Converter RXD</td>
                        </tr>
                        <tr>
                          <td className="px-3 py-1.5 text-ink">FPGA GND (Pin 19)</td>
                          <td className="px-3 py-1.5 font-semibold text-ink">→ Converter GND</td>
                        </tr>
                        <tr className="bg-status-errBg/40">
                          <td className="px-3 py-1.5 text-status-err">Do NOT connect</td>
                          <td className="px-3 py-1.5 text-status-err">TXD, VCC, 5 V</td>
                        </tr>
                      </tbody>
                    </table>
                  </section>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-[2px] border border-border bg-surface-subtle p-3 text-[11px]">
                    <div className="font-semibold text-ink">ADS1115 Module A (0x48)</div>
                    <ul className="mt-1.5 space-y-0.5 font-mono text-[10.5] text-ink-secondary">
                      <li>VDD → 3.3 V · GND → GND</li>
                      <li>SCL → IO_0 (T2) · SDA → IO_1 (R3)</li>
                      <li>ADDR → GND (Address: 0x48)</li>
                      <li>AIN0–AIN3 → CH0–CH3</li>
                    </ul>
                  </div>
                  <div className="rounded-[2px] border border-border bg-surface-subtle p-3 text-[11px]">
                    <div className="font-semibold text-ink">ADS1115 Module B (0x49)</div>
                    <ul className="mt-1.5 space-y-0.5 font-mono text-[10.5] text-ink-secondary">
                      <li>VDD → 3.3 V · GND → GND</li>
                      <li>SCL → IO_0 (T2) · SDA → IO_1 (R3)</li>
                      <li>ADDR → 3.3 V (Address: 0x49)</li>
                      <li>AIN0–AIN2 → CH4–CH6</li>
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {active === "safety" && (
              <div className="space-y-4">
                <h3 className="text-[13px] font-semibold uppercase tracking-wide text-[#16202E]">
                  D. Power & Wiring Safety
                </h3>

                <div className="flex items-start gap-2.5 rounded-[2px] border border-status-errBorder bg-status-errBg px-3.5 py-2.5 text-[11.5px] text-status-err">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <ul className="space-y-1">
                    <li>• <strong>Never apply 5 V</strong> to FPGA input pins or ADS1115 analog inputs.</li>
                    <li>• Do <strong>NOT</strong> connect the USB-to-TTL converter&apos;s <strong>TXD</strong>, <strong>VCC</strong>, or <strong>5 V</strong> pins.</li>
                  </ul>
                </div>

                <div className="flex items-start gap-2.5 rounded-[2px] border border-status-warnBorder bg-status-warnBg px-3.5 py-2.5 text-[11.5px] text-status-warn">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <ul className="space-y-1">
                    <li>• Both ADS1115 modules must operate at <strong>3.3 V</strong>.</li>
                    <li>• Keep analog input signals within <strong>0–3.3 V</strong>.</li>
                    <li>• Verify the USB-to-TTL adapter logic level is <strong>3.3 V</strong> before wiring.</li>
                  </ul>
                </div>

                <div className="rounded-[2px] border border-border bg-surface-subtle p-3 text-[11.5px] text-ink">
                  <ul className="space-y-1.5">
                    <li>• Both ADC modules and the USB-to-TTL converter must share a <strong>common GND</strong> with the FPGA board.</li>
                    <li>• I²C SDA and SCL lines require pull-ups to <strong>3.3 V</strong>.</li>
                    <li>• Add external <strong>4.7 kΩ</strong> pull-up resistors if onboard module pull-ups are insufficient for 400 kHz operation.</li>
                  </ul>
                </div>
              </div>
            )}

            {active === "procedure" && (
              <div className="space-y-4">
                <h3 className="text-[13px] font-semibold uppercase tracking-wide text-[#16202E]">
                  E. Dashboard Connection Procedure
                </h3>

                <ol className="divide-y divide-border rounded-[2px] border border-border text-[11.5px]">
                  {SETUP_STEPS.map((step, i) => (
                    <li key={step} className="flex items-start gap-3 px-3.5 py-2">
                      <span className="font-mono text-[10px] font-semibold text-accent tabular">
                        STEP {i + 1}
                      </span>
                      <span className="text-ink">{step}</span>
                    </li>
                  ))}
                </ol>

                <div className="space-y-2 rounded-[2px] border border-border bg-surface-subtle p-3 text-[11px]">
                  <p>
                    <strong>Browser Permission:</strong> Web Serial requires explicit user selection
                    and authorisation of the COM port. Plugging in the USB cable alone does not
                    automatically grant browser access.
                  </p>
                  <p>
                    <strong>Local Execution:</strong> No cloud server or online database is
                    required. The dashboard runs locally (e.g. <code className="font-mono">localhost</code>)
                    and logs incoming records directly in browser memory for CSV export.
                  </p>
                  <p>
                    <strong>Note on USB-C:</strong> The FPGA board&apos;s onboard USB-C port is for
                    JTAG programming—the UART data stream uses the external USB-to-TTL converter.
                  </p>
                </div>
              </div>
            )}

            {active === "format" && (
              <div className="space-y-4">
                <h3 className="text-[13px] font-semibold uppercase tracking-wide text-[#16202E]">
                  F. UART & CSV Data Format
                </h3>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <section className="rounded-[2px] border border-border">
                    <div className="border-b border-border bg-surface-subtle px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink">
                      UART Configuration
                    </div>
                    <table className="w-full border-collapse text-left text-[11px]">
                      <tbody className="divide-y divide-border">
                        {UART_CONFIG.map((u) => (
                          <tr key={u.label}>
                            <td className="px-3 py-1.5 text-ink-muted">{u.label}</td>
                            <td className="px-3 py-1.5 text-right font-mono font-medium text-ink">
                              {u.value}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>

                  <section className="rounded-[2px] border border-border">
                    <div className="border-b border-border bg-surface-subtle px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink">
                      Status Codes
                    </div>
                    <table className="w-full border-collapse text-left text-[11px]">
                      <tbody className="divide-y divide-border">
                        {STATUS_CODES.map((s) => (
                          <tr key={s.code}>
                            <td className="w-12 px-3 py-1.5 font-mono font-semibold text-ink">
                              {s.code}
                            </td>
                            <td className="px-3 py-1.5 text-ink-secondary">{s.desc}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                </div>

                <div className="rounded-[2px] border border-border bg-surface-subtle px-3 py-2 font-mono text-[11px] text-ink">
                  <div className="text-ink-muted">scan,time_s,ch,raw,volts,status</div>
                  <div className="mt-1 font-semibold">000042,000000.420194,3,26400,3.300000,0</div>
                </div>

                <section className="rounded-[2px] border border-border">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-border bg-surface-subtle text-[10px] uppercase text-ink-muted">
                        <th className="px-3 py-1.5">Field</th>
                        <th className="px-3 py-1.5">Description</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {CSV_FIELDS.map((f) => (
                        <tr key={f.field}>
                          <td className="w-28 px-3 py-1.5 font-mono font-semibold text-ink">
                            {f.field}
                          </td>
                          <td className="px-3 py-1.5 text-ink-secondary">{f.desc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>

                <p className="text-[11px]">
                  The FPGA transmits <strong>7 channel records per scan</strong> (<code className="font-mono">CH0–CH6</code>).
                  The dashboard validates each line and updates channel readings, waveforms,
                  diagnostics, and the CSV logger.
                </p>
              </div>
            )}

            {active === "troubleshooting" && (
              <div className="space-y-4">
                <h3 className="text-[13px] font-semibold uppercase tracking-wide text-[#16202E]">
                  G. Troubleshooting
                </h3>

                <div className="overflow-x-auto rounded-[2px] border border-border">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-border bg-surface-subtle text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                        <th className="w-48 px-3 py-2">Symptom</th>
                        <th className="px-3 py-2">Checks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {TROUBLESHOOTING.map((t) => (
                        <tr key={t.issue}>
                          <td className="px-3 py-2 font-semibold text-ink">{t.issue}</td>
                          <td className="px-3 py-2 text-ink-secondary">{t.checks}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-border bg-surface-subtle px-4 py-2">
          <span className="font-mono text-[10px] text-ink-muted">
            7-Channel System (CH0–CH6) · ADS1115 0x48 / 0x49
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-7 rounded-[2px] border border-accent bg-accent px-3.5 text-[11px] font-medium text-white hover:bg-accent-hover"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
