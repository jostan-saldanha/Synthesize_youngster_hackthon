import type { WebSerialNavigator, WebSerialPort } from "@/types/daq";

export interface SerialManagerCallbacks {
  onLine: (line: string) => void;
  onBytes: (count: number) => void;
  onConnected: (portInfo: string, baudRate: number) => void;
  onDisconnected: (reason?: string) => void;
  onError: (message: string) => void;
}

/**
 * Dedicated Web Serial API manager for continuous UART streaming from the PSI_02 FPGA.
 * Configuration: 8N1, no flow control, default 921600 baud (115200 fallback).
 *
 * Uses a persistent streaming line buffer that handles CRLF, LF, and lines split
 * across arbitrary USB-to-TTL read chunks.
 */
export class SerialManager {
  private port: WebSerialPort | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writerLock: Promise<void> = Promise.resolve();
  private encoder = new TextEncoder();
  private reading = false;
  private intentionalDisconnect = false;
  private lineBuffer = "";
  private decoder = new TextDecoder("utf-8", { fatal: false });
  private callbacks: SerialManagerCallbacks;
  private disconnectHandler: (() => void) | null = null;

  constructor(callbacks: SerialManagerCallbacks) {
    this.callbacks = callbacks;
  }

  static isSupported(): boolean {
    if (typeof navigator === "undefined") return false;
    const nav = navigator as WebSerialNavigator;
    return typeof nav.serial !== "undefined" && typeof nav.serial.requestPort === "function";
  }

  isConnected(): boolean {
    return this.port !== null && this.reading;
  }

  async sendLine(line: string): Promise<boolean> {
    const port = this.port;
    if (!port || !port.writable) {
      return false;
    }

    const payload = this.encoder.encode(line.endsWith("\n") ? line : `${line}\n`);
    const run = this.writerLock.then(async () => {
      if (!port.writable) {
        throw new Error("Serial port writable stream is unavailable.");
      }
      const writer = port.writable.getWriter();
      try {
        await writer.write(payload);
      } finally {
        writer.releaseLock();
      }
    });

    this.writerLock = run.catch(() => undefined);

    try {
      await run;
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.callbacks.onError(`UART write error: ${msg}`);
      return false;
    }
  }

  async connect(baudRate: number): Promise<boolean> {
    if (!SerialManager.isSupported()) {
      this.callbacks.onError(
        "Web Serial API is not supported in this browser. Please use Google Chrome or Microsoft Edge."
      );
      return false;
    }

    if (this.port !== null) {
      // Already connected or connecting; never request a duplicate port
      return true;
    }

    const nav = navigator as WebSerialNavigator;
    let selectedPort: WebSerialPort;

    try {
      selectedPort = await nav.serial!.requestPort();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes("no port selected") || msg.toLowerCase().includes("abort")) {
        // User cancelled the browser port picker — don't treat as critical hardware fault
        this.callbacks.onError("Serial port selection cancelled.");
      } else {
        this.callbacks.onError(`Failed to request serial port: ${msg}`);
      }
      return false;
    }

    try {
      await selectedPort.open({
        baudRate,
        dataBits: 8,
        stopBits: 1,
        parity: "none",
        flowControl: "none",
        bufferSize: 65536,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.callbacks.onError(`Failed to open serial port at ${baudRate} baud: ${msg}`);
      return false;
    }

    this.port = selectedPort;
    this.intentionalDisconnect = false;
    this.lineBuffer = "";
    this.decoder = new TextDecoder("utf-8", { fatal: false });

    const info = selectedPort.getInfo();
    const vid = info.usbVendorId !== undefined ? `0x${info.usbVendorId.toString(16).toUpperCase().padStart(4, "0")}` : null;
    const pid = info.usbProductId !== undefined ? `0x${info.usbProductId.toString(16).toUpperCase().padStart(4, "0")}` : null;
    const portLabel = vid && pid ? `USB-TTL (VID:${vid} PID:${pid})` : "USB-to-TTL Serial Port";

    this.disconnectHandler = () => {
      if (!this.intentionalDisconnect) {
        this.cleanupAfterUnexpectedDisconnect("USB-to-TTL device physically disconnected.");
      }
    };
    selectedPort.addEventListener("disconnect", this.disconnectHandler);

    this.callbacks.onConnected(portLabel, baudRate);
    void this.startReadLoop(selectedPort);
    return true;
  }

  private async startReadLoop(port: WebSerialPort): Promise<void> {
    if (!port.readable) {
      this.callbacks.onError("Serial port readable stream is unavailable.");
      await this.disconnect();
      return;
    }

    this.reading = true;

    try {
      while (port.readable && !this.intentionalDisconnect) {
        const reader = port.readable.getReader();
        this.reader = reader;

        try {
          while (!this.intentionalDisconnect) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value && value.byteLength > 0) {
              this.callbacks.onBytes(value.byteLength);
              const chunk = this.decoder.decode(value, { stream: true });
              this.processChunk(chunk);
            }
          }
        } catch (err) {
          if (!this.intentionalDisconnect) {
            const msg = err instanceof Error ? err.message : String(err);
            this.callbacks.onError(`UART read error: ${msg}`);
          }
        } finally {
          try {
            reader.releaseLock();
          } catch {
            // Reader may already be released after error/cancel
          }
          if (this.reader === reader) {
            this.reader = null;
          }
        }

        if (this.intentionalDisconnect) break;
        // Break out on unrecoverable disconnect/error rather than spinning endlessly
        if (!port.readable) break;
      }
    } finally {
      this.reading = false;
      if (!this.intentionalDisconnect && this.port === port) {
        this.cleanupAfterUnexpectedDisconnect("Serial stream ended.");
      }
    }
  }

  private processChunk(chunk: string): void {
    this.lineBuffer += chunk;

    // Protect against runaway buffer if garbage/binary arrives with no newlines
    if (this.lineBuffer.length > 65536) {
      this.lineBuffer = this.lineBuffer.slice(-4096);
    }

    let searchStart = 0;
    while (true) {
      const nlIdx = this.lineBuffer.indexOf("\n", searchStart);
      if (nlIdx === -1) break;

      let line = this.lineBuffer.slice(searchStart, nlIdx);
      if (line.endsWith("\r")) {
        line = line.slice(0, -1);
      }
      searchStart = nlIdx + 1;

      if (line.length > 0) {
        this.callbacks.onLine(line);
      }
    }

    if (searchStart > 0) {
      this.lineBuffer = this.lineBuffer.slice(searchStart);
    }
  }

  private cleanupAfterUnexpectedDisconnect(reason: string): void {
    const port = this.port;
    this.port = null;
    this.reader = null;
    this.reading = false;
    this.lineBuffer = "";

    if (port && this.disconnectHandler) {
      try {
        port.removeEventListener("disconnect", this.disconnectHandler);
      } catch {
        // Ignore
      }
      this.disconnectHandler = null;
    }

    this.callbacks.onDisconnected(reason);
  }

  async disconnect(): Promise<void> {
    this.intentionalDisconnect = true;
    const port = this.port;
    const reader = this.reader;

    if (reader) {
      try {
        await reader.cancel();
      } catch {
        // Ignore cancel errors during shutdown
      }
    }

    // Brief yield to let the read loop release its lock cleanly
    await new Promise((resolve) => setTimeout(resolve, 40));

    if (reader) {
      try {
        reader.releaseLock();
      } catch {
        // Already released
      }
    }
    this.reader = null;

    if (port) {
      if (this.disconnectHandler) {
        try {
          port.removeEventListener("disconnect", this.disconnectHandler);
        } catch {
          // Ignore
        }
        this.disconnectHandler = null;
      }
      try {
        await port.close();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.callbacks.onError(`Error closing serial port: ${msg}`);
      }
    }

    this.port = null;
    this.reading = false;
    this.lineBuffer = "";
    this.callbacks.onDisconnected("Disconnected by user.");
  }
}
