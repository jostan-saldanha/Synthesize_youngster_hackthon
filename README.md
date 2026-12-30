# 7-Channel Real-Time FPGA Data Acquisition System (`PSI_02`)

![FPGA](https://img.shields.io/badge/FPGA-Artix--7%20XC7A15T-1f4e79?style=flat-square)
![HDL](https://img.shields.io/badge/HDL-Verilog-2b5b84?style=flat-square)
![Next.js](https://img.shields.io/badge/Dashboard-Next.js%2015-000000?style=flat-square&logo=next.js)
![TypeScript](https://img.shields.io/badge/Language-TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white)
![Web Serial](https://img.shields.io/badge/Interface-Web%20Serial%20921600%208N1-2a7373?style=flat-square)
![Event](https://img.shields.io/badge/Hackathon-SYNTHESIZE%202026-9a6208?style=flat-square)

A 7-channel real-time data acquisition (DAQ) and telemetry system built by **Team Youngstars** during **SYNTHESIZE 2026** (24-hour National Level FPGA-Based Hardware Hackathon organized by the Department of Electronics & Communication Engineering, NMAM Institute of Technology, Nitte, in collaboration with Anmaya Technologies).

The system pairs custom **Verilog RTL** on an Artix-7 FPGA (`XC7A15T-FTG256-1`, Anmaya Compact Board) with a **Next.js + Web Serial API** dashboard for live waveform plotting, microsecond-accurate hardware timestamping, diagnostics, and bidirectional `0–3 V` voltage threshold control.

---

## Repository Structure

```text
Synthesize_youngster_hackthon/
├── README.md
├── Dashboard_code/                          # Next.js 15 + TypeScript Web Serial Dashboard
│   ├── package.json
│   └── src/
│       ├── app/                             # App Router layout & entry page
│       ├── components/                      # Header, Sidebar, ConnectionPanel, ThresholdControl, WaveformChart
│       │   └── views/                       # Overview, LiveMonitoring, ChannelAnalysis, DataLogger, Diagnostics, Settings
│       ├── hooks/useAcquisition.ts          # React snapshot subscription hook
│       ├── lib/
│       │   ├── AcquisitionStore.ts          # Central acquisition state, throughput, timeout & threshold commands
│       │   ├── CSVParser.ts                 # Streaming CSV validator & parser
│       │   ├── ChannelStatistics.ts         # Per-channel min/max/avg, scan period & integrity metrics
│       │   ├── DataLogger.ts                # Lossless raw CSV buffer & file exporter
│       │   ├── SerialManager.ts             # Web Serial API reader/writer (921600 baud, 8N1)
│       │   ├── WaveformEngine.ts            # Ring-buffer storage for real-time canvas rendering
│       │   └── constants.ts                 # Channel metadata, status codes & defaults
│       └── types/daq.ts                     # TypeScript interfaces
└── Verilog_progam_code/
    └── Data_acquistion_system/
        └── Data_acquistion_system.srcs/
            ├── constrs_1/new/main_constraint.xdc   # Artix-7 pinout & 24 MHz clock constraint
            └── sources_1/new/Main_verilog_file.v   # Complete RTL (DAQ, I2C, LCD, UART TX/RX)
```

---

## System Architecture & How It Works

```mermaid
flowchart LR
    CLK["clk_24mhz (24 MHz)"] --> TB["1 us BCD Timebase"]
    CLK --> TMR["10 ms Scan Timer (100 Hz)"]
    TMR -->|"scan_tick"| SCH["Scan Scheduler FSM"]
    TB -->|"time_bcd"| SCH
    SCH <-->|"400 kHz I2C"| I2C["i2c_transaction_master"]
    I2C <-->|"i2c_sda / i2c_scl"| ADC["ADS1115 A (0x48) & B (0x49)"]
    SCH -->|"96-bit record"| FIFO["512-entry FIFO"]
    SCH -->|"threshold_channels"| LED["LEDs led[6:0]"]
    SCH -->|"threshold_channels"| LCD["lcd_ui (16x2 LCD)"]
    FIFO -->|"log_record"| CSV["CSV Formatter FSM"]
    CSV -->|"uart_start / byte"| UTX["uart_tx (921600 baud)"]
    UTX -->|"USB-TTL"| PC["Next.js Web Serial Dashboard"]
    PC -->|"T<mV>\\n"| URX["uart_rx (921600 baud)"]
    URX -->|"threshold_uv / threshold_mv"| SCH
    URX --> LCD
```

### 1. FPGA RTL Design (`Main_verilog_file.v`)
All modules run synchronously on the `24 MHz` board clock (`clk_24mhz`):
- **`psi02_daq` (Top-Level):**
  - **1 µs BCD Timebase:** Divides `24 MHz` by `24` (`us_div == 23`) to maintain packed BCD `seconds.microseconds`.
  - **100 Hz Scan Trigger:** `scan_limit = 239,999` generates a deterministic `scan_tick` every `10.000 ms`.
  - **Scan Scheduler FSM (`scheduler`):** Queries both ADS1115 modules in parallel across 4 rounds (`CH0/CH4`, `CH1/CH5`, `CH2/CH6`, `CH3`), waiting `CONVERSION_WAIT_TICKS = 38,400` (`1.600 ms`) per round for 860 SPS conversions.
  - **512-Entry FIFO (`fifo_mem`):** 96-bit wide circular buffer decoupling I²C acquisition from UART transmission.
  - **Dynamic Threshold & Alarms:** Compares each channel (`raw[14:0] * 125 µV`) against `threshold_uv` (default `1.500 V`, configurable `0–3.000 V` via `uart_rx`), updating `led[6:0]`, the `16×2` LCD, and bit 2 of the CSV `status` field.
- **`i2c_transaction_master`:** Open-drain `400 kHz` Fast-Mode I²C master (`div == 14`, `1.6 MHz` clock-enable / 4 phases) with `START`, `RESTART`, `ACK`/`NACK` detection, and 9-clock bus recovery (`I_RECOVER`).
- **`lcd_ui`:** 8-bit HD44780 `16×2` LCD controller displaying `ABOVE X.XXV CH:` on line 1 and active over-threshold channels (`0–6` or `NONE`) on line 2.
- **`uart_tx` & `uart_rx`:** `8N1` UART transceiver at `CLKS_PER_BIT = 26` (`923,077` baud, `0.16%` from `921600` baud). `uart_rx` uses a 2-flip-flop synchronizer and parses `T<millivolts>\n` (`0–3000` mV).

### 2. Clocking & Timing Summary

| Parameter | Configuration | Effective Rate / Period |
| :--- | :--- | :--- |
| System Clock (`clk_24mhz`) | Pin `D13` | `24 MHz` (`41.667 ns`) |
| Timestamp Timebase | `us_div == 23` (`÷24`) | `1 MHz` (`1 µs` resolution) |
| Scan Trigger | `scan_limit = 239999` (`÷240000`) | `100 Hz` (`10.000 ms` period) |
| ADC Conversion Wait | `CONVERSION_WAIT_TICKS = 38400` | `1.600 ms` per round |
| I²C Bus Clock | `div == 14` (`÷15`, 4 phases/bit) | `400 kHz` |
| UART TX / RX | `CLKS_PER_BIT = 26` | `923,077` baud (`921600` 8N1) |
| Dashboard UI Snapshot | `setInterval(..., 250)` | `4 Hz` (`18 FPS` canvas plot) |

### 3. UART Communication Protocol
- **FPGA → PC (CSV Telemetry, 921600 8N1):**
  ```text
  scan,time_s,ch,raw,volts,status
  000042,000000.420095,0,12000,1.500000,0
  ```
  - `status` is 3-bit coded (`0–7`):
    - Bit `0` (`1`): I²C NACK error
    - Bit `1` (`2`): Negative ADC code clamped to `0 V`
    - Bit `2` (`4`): Channel voltage exceeds configured threshold (`OVER THR`)
- **PC → FPGA (Threshold Command, 921600 8N1):**
  - `T<millivolts>\n` (e.g., `T1500\n` for `1.500 V`, range `0–3000` mV).

### 4. Dashboard Architecture (`Dashboard_code`)
- **`SerialManager` & `AcquisitionStore`:** Streams incoming lines outside React state so high-rate (`700+` records/s) UART traffic never causes per-packet React re-renders.
- **`WaveformEngine` & `WaveformChart`:** Typed ring buffers rendered at `18 FPS` via `requestAnimationFrame` on HTML5 Canvas.
- **`ChannelStatistics` & `DataLogger`:** Computes live min/max/avg, peak-to-peak, scan period deviation, duplicate/missing scan detection, and lossless CSV export.

---

## Hardware Pinout & Wiring

Defined in [`main_constraint.xdc`](Verilog_progam_code/Data_acquistion_system/Data_acquistion_system.srcs/constrs_1/new/main_constraint.xdc):

| Signal | FPGA Pin | Peripheral / Connection |
| :--- | :--- | :--- |
| `clk_24mhz` | `D13` | Onboard `24 MHz` clock |
| `i2c_scl` | `T2` (PMOD J16 `IO_0`) | ADS1115 A (`0x48`) & B (`0x49`) `SCL` (pull-up enabled) |
| `i2c_sda` | `R3` (PMOD J16 `IO_1`) | ADS1115 A (`0x48`) & B (`0x49`) `SDA` (pull-up enabled) |
| `uart_tx` | `T3` (PMOD J16 `IO_2`) | External 3.3 V USB-to-TTL `RXD` |
| `uart_rx` | `T4` (PMOD J16 `IO_3`) | External 3.3 V USB-to-TTL `TXD` (pull-up enabled) |
| `led[6:0]` | `D5, A3, B4, A4, E6, C13, C14` | Per-channel over-threshold alarm LEDs (`CH0–CH6`) |
| `lcd_rs / rw / en` | `G4 / H3 / E1` | Onboard `16×2` HD44780 LCD control |
| `lcd_data[7:0]` | `H1, H2, J4, J5, H4, H5, G1, G2` | Onboard `16×2` HD44780 LCD data bus |

- **ADS1115 Module A (`0x48`, `ADDR → GND`):** `AIN0–AIN3` → `CH0–CH3`
- **ADS1115 Module B (`0x49`, `ADDR → 3.3 V`):** `AIN0–AIN2` → `CH4–CH6`

---

## Getting Started

### 1. FPGA Bitstream (Vivado)
1. Open `Verilog_progam_code/Data_acquistion_system/Data_acquistion_system.xpr` in **Xilinx Vivado**.
2. Run **Synthesis**, **Implementation**, and **Generate Bitstream**.
3. Program the Artix-7 (`XC7A15T`) board over USB-C JTAG.
4. Connect the 3.3 V USB-to-TTL converter:
   - FPGA `T3` (`uart_tx`) → Converter `RXD`
   - FPGA `T4` (`uart_rx`) → Converter `TXD`
   - FPGA `GND` (J16 Pin 19) → Converter `GND`

### 2. Dashboard Setup
> Requires **Google Chrome** or **Microsoft Edge** (Web Serial API support).

```powershell
cd Dashboard_code
npm install
npm run dev
```

Open `http://localhost:3000` in Chrome or Edge.

---

## Testing Procedure

1. **Connect & Verify Stream:**
   - Click **Connect Device** in the top connection bar, select the USB-to-TTL COM port at **921600** baud, and confirm the status changes to `CONNECTED – RECEIVING DATA`.
2. **Verify Acquisition & Timing (`Diagnostics` tab):**
   - Confirm `Measured Period` is `10.000 ms` (`Deviation` ≈ `0.000 ms`).
   - Confirm `Duplicates / Missing` is `0 / 0` and `UART Errors` is `0`.
   - Confirm all 7 channels (`CH0–CH6`) report `OK` (or `Clamped 0 V` if an input is at `0 V`).
3. **Test Live `0–3 V` Threshold Control (`Overview` or `Live Monitoring` tab):**
   - Adjust the **Voltage Threshold Control** slider/input (e.g., set to `1.00 V` or `2.50 V`) and click **Apply**.
   - Verify the `16×2` LCD line 1 updates to `ABOVE 1.00V CH:` (or `2.50V`), line 2 lists channels exceeding that voltage, the corresponding `led[6:0]` LEDs illuminate, and the dashboard badges show `OVER THR` (`status >= 4`).
4. **Test Live Plotting & CSV Export:**
   - Vary an analog input (e.g., potentiometer on `CH0–CH6`) and verify real-time response in **Live Monitoring**.
   - Click **Export CSV** in the header and verify the downloaded file contains `scan,time_s,ch,raw,volts,status` rows.
