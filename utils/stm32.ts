export type Stm32Firmware = "m4" | "m5";

export type Stm32Config = {
  port: string;
  baudRate: number;
  timeoutMs: number;
  mock: boolean;
  firmware: Stm32Firmware;
};

/** Machine 4 V2 mainboard: RQ/TRAY finish on 200. */
export const STM32_RQ_OK_PATTERN = /^200$/i;
export const STM32_RQ_ERROR_PATTERN =
  /^(400|500|501)$|Product not detected|Invalid motor number|Unknown command/i;
export const STM32_TRAY_OK_PATTERN = /^(?:200|TRAY sequence complete)$/i;
export const STM32_TRAY_ERROR_PATTERN = /^(400|500|501)$|Unknown command/i;
export const STM32_REOPEN_OK_PATTERN = /^(?:200|REOPEN complete)$/i;
export const STM32_REOPEN_ERROR_PATTERN = /^(400|500|501)$|Unknown command/i;

export function getStm32Firmware(): Stm32Firmware {
  const raw = (getEnv("STM32_FIRMWARE") || "m5").toLowerCase();
  if (raw === "m4" || raw === "v2" || raw === "machine4") return "m4";
  return "m5";
}

export function isM4Firmware(cfg?: Pick<Stm32Config, "firmware">): boolean {
  return (cfg?.firmware ?? getStm32Firmware()) === "m4";
}

function getEnv(name: string): string | undefined {
  const v = process.env[name];
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : undefined;
}

function isServerlessEnvironment(): boolean {
  // Detect Vercel, AWS Lambda, or other serverless environments
  return !!(
    process.env.VERCEL ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.NETLIFY ||
    process.env.SERVERLESS
  );
}

export function getStm32Config(): Stm32Config {
  // Auto-enable mock mode in serverless environments (serialport doesn't work there)
  const isServerless = isServerlessEnvironment();
  const mockEnv = getEnv("STM32_MOCK");
  const mock = isServerless || mockEnv === "true" || mockEnv === "1";

  if (isServerless) {
    console.log("[STM32] Running in serverless environment - using mock mode");
  }

  const port = getEnv("STM32_PORT") || "COM3";

  const baudRateRaw = getEnv("STM32_BAUDRATE");
  const timeoutRaw = getEnv("STM32_TIMEOUT_MS");

  // Default to 115200 baud rate (matching STM32 firmware Serial.begin(115200))
  const baudRate = baudRateRaw ? Number(baudRateRaw) : 115200;
  if (!Number.isFinite(baudRate) || baudRate <= 0) {
    throw new Error("Invalid env STM32_BAUDRATE");
  }

  const firmware = getStm32Firmware();
  // m5 default 75s. m4 RQ can home, move, then spin for 70s, so default 150s.
  const timeoutMs = timeoutRaw ? Number(timeoutRaw) : firmware === "m4" ? 150000 : 75000;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error("Invalid env STM32_TIMEOUT_MS");
  }

  return { port, baudRate, timeoutMs, mock, firmware };
}

type DispenseResult = {
  rawLines: string[];
  okLine?: string;
  errorLine?: string;
};

function normalizeLine(line: string): string {
  return line.replace(/[\r\n]+/g, "").trim();
}

type LineVerdict = "pending" | "ok" | "error";

type LinePatterns = { okPattern?: RegExp; errorPattern?: RegExp };

type VendWatch = {
  /** The board printed "Product drop detected" for this vend. */
  landed: boolean;
};

/** After a real landing, leave the tray at the slot so the product can finish falling. */
const TRAY_WAIT_AFTER_LAND_MS = 3000;
/** Let the detected item finish leaving the belt, then kill motors (firmware DROPDELAY is 6s). */
const BELT_CLEAR_AFTER_DROP_MS = 400;

function newVendWatch(): VendWatch {
  return { landed: false };
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

type SerialPortControl = {
  set: (opts: { dtr: boolean; rts: boolean }, cb: (err: Error | null) => void) => void;
  write: (data: string, cb: (err?: Error | null) => void) => void;
  drain: (cb: (err?: Error | null) => void) => void;
  isOpen: boolean;
  open: (cb: (err: Error | null) => void) => void;
  close: (cb?: (err?: Error | null) => void) => void;
};

async function setPortLines(port: SerialPortControl, dtr: boolean, rts: boolean): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    port.set({ dtr, rts }, (err) => (err ? reject(err) : resolve()));
  });
}

/**
 * The Arduino sketch keeps the belt on for DROPDELAY (6s) after a drop and
 * cannot read STOP during delay(). Pulse DTR so setup() runs motorsDisable()
 * immediately instead of dumping extra products.
 */
async function pulseReset(port: SerialPortControl): Promise<void> {
  await setPortLines(port, false, false);
  await sleep(100);
  await setPortLines(port, true, true);
}

async function writeSerial(port: SerialPortControl, command: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    port.write(command, (err) => {
      if (err) return reject(err);
      port.drain((drainErr) => (drainErr ? reject(drainErr) : resolve()));
    });
  });
}

async function reopenPort(port: SerialPortControl): Promise<void> {
  await new Promise<void>((resolve) => {
    if (!port.isOpen) return resolve();
    port.close(() => resolve());
  });
  await sleep(300);
  await new Promise<void>((resolve, reject) => {
    port.open((err) => (err ? reject(err) : resolve()));
  });
}

function waitForWelcome(
  parser: { on: Function; off: Function },
  giveUpMs = 8000,
  afterWelcomeMs = 2000
): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    let sawWelcome = false;
    let afterWelcome: ReturnType<typeof setTimeout> | undefined;
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    const finish = (saw: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(giveUp);
      clearTimeout(afterWelcome);
      parser.off("data", onData);
      resolve(saw);
    };
    const onData = (data: string | Buffer) => {
      const line = normalizeLine(typeof data === "string" ? data : data.toString("utf8"));
      if (/Welcome/i.test(line) && !afterWelcome) {
        sawWelcome = true;
        // Welcome is printed before the sensor chips finish starting.
        afterWelcome = setTimeout(() => finish(true), afterWelcomeMs);
      }
    };
    giveUp = setTimeout(() => finish(sawWelcome), giveUpMs);
    parser.on("data", onData);
  });
}

/**
 * Opening the COM port pulses reset. The sketch prints "Welcome" once Serial
 * is up, then finishes the I/O chips before loop(). Wait for that banner so
 * RQ / HOME / REOPEN are not written into the bootloader, and raise DTR so
 * the board is not held in reset (which leaves the tray sitting and the belt off).
 */
async function armBoard(
  port: { set: Function },
  parser: { on: Function; off: Function }
): Promise<boolean> {
  const ready = waitForWelcome(parser);
  await new Promise<void>((resolve, reject) => {
    port.set({ dtr: true, rts: true }, (err: Error | null) => (err ? reject(err) : resolve()));
  });
  return ready;
}

/** Kill the belt as soon as a product lands, then wait until the board is ready again. */
async function haltBeltAfterDrop(
  port: SerialPortControl,
  parser: { on: Function; off: Function }
): Promise<void> {
  console.log("[STM32] Product landed — resetting the board so the belt stops instead of running another 6s");
  await sleep(BELT_CLEAR_AFTER_DROP_MS);
  const welcome = waitForWelcome(parser);
  try {
    await pulseReset(port);
  } catch (err) {
    console.warn("[STM32] DTR reset after drop failed:", err);
  }
  const sawWelcome = await welcome;
  if (!sawWelcome) {
    console.warn("[STM32] No Welcome after drop reset — reopening the serial port");
    try {
      await reopenPort(port);
      await armBoard(port, parser);
    } catch (err) {
      console.warn("[STM32] Reopen after drop reset failed:", err);
    }
  }
  try {
    await writeSerial(port, "STOP\r\n");
  } catch (err) {
    console.warn("[STM32] STOP after drop reset failed:", err);
  }
}

/** Slot vend (RQ or a bare motor number). HOME, REOPEN, TRAY, and M are not vends. */
function isProductVendCommand(commandCode: string): boolean {
  const c = commandCode.trim().toUpperCase();
  if (!c || c === "TRAY") return false;
  if (/^(HOME|REOPEN|STEP|STOP|STATUS|HELP|TESTARRAY|M)/.test(c)) return false;
  return true;
}

/**
 * Machine 5 RQ does not home the tray. It prints "Product drop detected"
 * then keeps the belt on for DROPDELAY (6s) while delay() blocks STOP.
 * Treat the drop line as success immediately so the host can reset the
 * board and stop the belt; TRAY is sent after that to bring the tray home.
 * A bare "Turning off motors" is not a landing — motorsDisable() prints it
 * whenever the coil turns off, including when the product was not detected.
 * TRAY is finished only by the final "200" after the door closes.
 * HOME, REOPEN, and M use their own success lines.
 */
function classifyM4Line(
  line: string,
  commandCode: string,
  patterns?: LinePatterns
): LineVerdict {
  const code = commandCode.trim().toUpperCase();
  if (code === "TRAY") {
    if ((patterns?.okPattern ?? STM32_TRAY_OK_PATTERN).test(line)) return "ok";
    if ((patterns?.errorPattern ?? STM32_TRAY_ERROR_PATTERN).test(line)) return "error";
    return "pending";
  }
  if (code === "REOPEN") {
    if ((patterns?.okPattern ?? STM32_REOPEN_OK_PATTERN).test(line)) return "ok";
    if ((patterns?.errorPattern ?? STM32_REOPEN_ERROR_PATTERN).test(line)) return "error";
    return "pending";
  }
  const isMotorTest = /^M\d/i.test(code);
  if (isMotorTest) {
    if (patterns?.errorPattern?.test(line)) return "error";
    if (patterns?.okPattern) {
      return patterns.okPattern.test(line) ? "ok" : "pending";
    }
    return /Testing (?:single|dual) motors/i.test(line) ? "ok" : "pending";
  }
  if (patterns?.errorPattern?.test(line) || STM32_RQ_ERROR_PATTERN.test(line)) {
    return "error";
  }
  return STM32_RQ_OK_PATTERN.test(line) ? "ok" : "pending";
}

function classifyDispenseLine(
  line: string,
  commandCode: string,
  watch: VendWatch,
  patterns?: LinePatterns,
  firmware?: Stm32Firmware
): LineVerdict {
  if (isM4Firmware(firmware ? { firmware } : undefined)) {
    return classifyM4Line(line, commandCode, patterns);
  }

  const code = commandCode.trim().toUpperCase();
  if (code === "TRAY") {
    if (/^200$/.test(line)) return "ok";
    if (/Endstop error|Unknown command|command invalid/i.test(line)) return "error";
    return "pending";
  }

  if (!isProductVendCommand(commandCode)) {
    if (patterns?.errorPattern?.test(line)) return "error";
    if (patterns?.okPattern) {
      return patterns.okPattern.test(line) ? "ok" : "pending";
    }
    if (/^200$/.test(line) || /REOPEN complete|Homed axis successfully|Motor test complete/i.test(line)) {
      return "ok";
    }
    if (/Endstop error|Unknown command|command invalid/i.test(line)) return "error";
    return "pending";
  }

  if (/Dispensing now/i.test(line)) {
    watch.landed = false;
    return "pending";
  }
  // Timeout text is "Product not detected, returning home". The sketch does
  // not home on that line. Do not follow it with TRAY.
  if (/Product not detected|^400$|^(500|501)$|No detection|Sensor already/i.test(line)) {
    return "error";
  }
  if (/Product drop detected/i.test(line)) {
    watch.landed = true;
    console.log("[STM32] Product drop detected — treating as a successful vend");
    return "ok";
  }
  if (watch.landed && /Stopping motors|Turning off motors/i.test(line)) {
    return "ok";
  }
  return "pending";
}

export async function stm32Dispense(
  cfg: Stm32Config,
  productCode: string,
  opts?: {
    commandPrefix?: string;
    commandSuffix?: string;
    okPattern?: RegExp;
    errorPattern?: RegExp;
  }
): Promise<DispenseResult> {
  const code = typeof productCode === "string" ? productCode.trim() : "";
  if (!code) {
    throw new Error("Invalid productCode");
  }

  // Mock mode - simulate successful dispense without hardware
  // Used in serverless environments (Vercel, AWS Lambda) where serialport doesn't work
  if (cfg.mock) {
    console.log(`[STM32 Mock] Simulating dispense for product code: ${code}`);
    await new Promise((resolve) => setTimeout(resolve, 500)); // Simulate small delay
    return {
      rawLines: [`[MOCK] Dispensing ${code}`, "[MOCK] Request sequence finished"],
      okLine: isM4Firmware(cfg) ? "200" : "Request sequence finished",
    };
  }

  const commandPrefix = opts?.commandPrefix ?? "RQ";
  const commandSuffix = opts?.commandSuffix ?? "\r\n";

  const effectiveCode = code.toUpperCase().startsWith(commandPrefix.toUpperCase()) ? code : `${commandPrefix}${code}`;
  const command = `${effectiveCode}${commandSuffix}`;

  // Dynamic import to avoid webpack bundling issues
  const { SerialPort } = await import("serialport");
  const { ReadlineParser } = await import("@serialport/parser-readline");

  const port = new SerialPort({
    path: cfg.port,
    baudRate: cfg.baudRate,
    autoOpen: false,
    ...(isM4Firmware(cfg) ? {} : { hupcl: false }),
  });

  const parser = port.pipe(new ReadlineParser({ delimiter: "\n" }));

  const rawLines: string[] = [];

  try {
    await new Promise<void>((resolve, reject) => {
      port.open((err) => (err ? reject(err) : resolve()));
    });
    if (!isM4Firmware(cfg)) {
      await armBoard(port, parser);
    }

    await new Promise<void>((resolve, reject) => {
      port.write(command, (err) => {
        if (err) return reject(err);
        port.drain((drainErr) => (drainErr ? reject(drainErr) : resolve()));
      });
    });

    const result = await new Promise<DispenseResult>((resolve, reject) => {
      const timeout = setTimeout(() => {
        cleanup();
        reject(new Error("STM32 response timeout"));
      }, cfg.timeoutMs);
      const watch = newVendWatch();

      const onData = (data: string | Buffer) => {
        const line = normalizeLine(typeof data === "string" ? data : data.toString("utf8"));
        if (!line) return;

        rawLines.push(line);

        const verdict = classifyDispenseLine(line, code, watch, {
          okPattern: opts?.okPattern,
          errorPattern: opts?.errorPattern,
        }, cfg.firmware);
        if (verdict === "ok") {
          cleanup();
          return resolve({ rawLines, okLine: line });
        }
        if (verdict === "error") {
          cleanup();
          return resolve({ rawLines, errorLine: line });
        }
      };

      const onError = (err: unknown) => {
        cleanup();
        reject(err instanceof Error ? err : new Error("Serial error"));
      };

      const cleanup = () => {
        clearTimeout(timeout);
        parser.off("data", onData);
        port.off("error", onError);
      };

      parser.on("data", onData);
      port.on("error", onError);
    });

    if (!isM4Firmware(cfg) && result.okLine && isProductVendCommand(code)) {
      try {
        await haltBeltAfterDrop(port, parser);
      } catch (err) {
        console.warn("[STM32] Belt halt after drop failed:", err);
      }
    }

    return result;
  } finally {
    await new Promise<void>((resolve) => {
      if (!port.isOpen) return resolve();
      port.close(() => resolve());
    });
  }
}

export async function stm32DispenseMany(
  cfg: Stm32Config,
  productCodes: string[],
  opts?: {
    commandPrefix?: string;
    commandSuffix?: string;
    okPattern?: RegExp;
    errorPattern?: RegExp;
    finalizeCommand?: string;
    finalizeOkPattern?: RegExp;
    finalizeErrorPattern?: RegExp;
    delayBetweenCommandsMs?: number;
    delayBeforeFinalizeMs?: number;
  }
): Promise<Array<{ productCode: string; result: DispenseResult }>> {
  const normalized = (Array.isArray(productCodes) ? productCodes : [])
    .map((c) => (typeof c === "string" ? c.trim() : ""))
    .filter((c) => c.length > 0);

  if (normalized.length === 0) {
    throw new Error("Missing productCode(s)");
  }

  if (cfg.mock) {
    const results: Array<{ productCode: string; result: DispenseResult }> = [];
    for (const code of normalized) {
      const res = await stm32Dispense(cfg, code, opts);
      results.push({ productCode: code, result: res });
    }
    return results;
  }

  const commandPrefix = opts?.commandPrefix ?? "RQ";
  const commandSuffix = opts?.commandSuffix ?? "\r\n";
  // Match success patterns - require "Stopping motors" to confirm dispense completion
  // This prevents false positives from early sensor triggers
  const okPattern =
    opts?.okPattern ??
    /Stopping motors|Request sequence finished|^200$|Response 200/i;
  const errorPattern = opts?.errorPattern ?? /^ERROR\b/i;

  const finalizeCommandRaw = typeof opts?.finalizeCommand === "string" ? opts?.finalizeCommand.trim() : "";
  const finalizeCommand = finalizeCommandRaw.length > 0 ? finalizeCommandRaw : undefined;
  const finalizeOkPattern = opts?.finalizeOkPattern ?? okPattern;
  const finalizeErrorPattern = opts?.finalizeErrorPattern ?? errorPattern;

  const delayBetweenCommandsMs =
    typeof opts?.delayBetweenCommandsMs === "number" && Number.isFinite(opts.delayBetweenCommandsMs) && opts.delayBetweenCommandsMs > 0
      ? Math.floor(opts.delayBetweenCommandsMs)
      : 0;

  const delayBeforeFinalizeMs =
    typeof opts?.delayBeforeFinalizeMs === "number" && Number.isFinite(opts.delayBeforeFinalizeMs) && opts.delayBeforeFinalizeMs > 0
      ? Math.floor(opts.delayBeforeFinalizeMs)
      : 0;

  const { SerialPort } = await import("serialport");
  const { ReadlineParser } = await import("@serialport/parser-readline");

  const port = new SerialPort({
    path: cfg.port,
    baudRate: cfg.baudRate,
    autoOpen: false,
    ...(isM4Firmware(cfg) ? {} : { hupcl: false }),
  });

  const parser = port.pipe(new ReadlineParser({ delimiter: "\n" }));

  const runOne = async (
    code: string,
    _patterns?: { okPattern?: RegExp; errorPattern?: RegExp },
    prefixOverride?: string
  ): Promise<DispenseResult> => {
    const rawLines: string[] = [];
    const prefix = typeof prefixOverride === "string" ? prefixOverride : commandPrefix;
    const effectiveCode =
      prefix.length > 0 && code.toUpperCase().startsWith(prefix.toUpperCase()) ? code : `${prefix}${code}`;
    const command = `${effectiveCode}${commandSuffix}`;

    await new Promise<void>((resolve, reject) => {
      port.write(command, (err) => {
        if (err) return reject(err);
        port.drain((drainErr) => (drainErr ? reject(drainErr) : resolve()));
      });
    });

    return await new Promise<DispenseResult>((resolve, reject) => {
      const timeout = setTimeout(() => {
        cleanup();
        reject(new Error("STM32 response timeout"));
      }, cfg.timeoutMs);
      const watch = newVendWatch();

      const onData = (data: string | Buffer) => {
        const line = normalizeLine(typeof data === "string" ? data : data.toString("utf8"));
        if (!line) return;
        rawLines.push(line);

        const verdict = classifyDispenseLine(line, code, watch, _patterns, cfg.firmware);
        if (verdict === "ok") {
          cleanup();
          return resolve({ rawLines, okLine: line });
        }
        if (verdict === "error") {
          cleanup();
          return resolve({ rawLines, errorLine: line });
        }
      };

      const onError = (err: unknown) => {
        cleanup();
        reject(err instanceof Error ? err : new Error("Serial error"));
      };

      const cleanup = () => {
        clearTimeout(timeout);
        parser.off("data", onData);
        port.off("error", onError);
      };

      parser.on("data", onData);
      port.on("error", onError);
    });
  };

  try {
    await new Promise<void>((resolve, reject) => {
      port.open((err) => (err ? reject(err) : resolve()));
    });
    if (!isM4Firmware(cfg)) {
      await armBoard(port, parser);
    }

    const results: Array<{ productCode: string; result: DispenseResult }> = [];
    for (const code of normalized) {
      const isTray = code.trim().toUpperCase() === "TRAY";
      console.log(`[STM32] Sending command: ${code}, isTray: ${isTray}`);
      const res = await runOne(code);
      console.log(`[STM32] Response for ${code}:`, res.okLine || res.errorLine, "rawLines:", res.rawLines);
      results.push({ productCode: code, result: res });
      if (res.errorLine) break;
      if (!isM4Firmware(cfg) && res.okLine && isProductVendCommand(code)) {
        try {
          await haltBeltAfterDrop(port, parser);
        } catch (err) {
          console.warn("[STM32] Belt halt after drop failed:", err);
        }
        console.log(`[STM32] Holding the tray at the slot for ${TRAY_WAIT_AFTER_LAND_MS}ms so the product can land.`);
        await sleep(Math.max(delayBetweenCommandsMs, TRAY_WAIT_AFTER_LAND_MS));
      } else if (delayBetweenCommandsMs > 0) {
        await sleep(delayBetweenCommandsMs);
      }
    }

    if (finalizeCommand && results.length === normalized.length && results.every((r) => Boolean(r.result.okLine) && !r.result.errorLine)) {
      if (delayBeforeFinalizeMs > 0) {
        await sleep(delayBeforeFinalizeMs);
      }
      const finalizeRes = await runOne(
        finalizeCommand,
        { okPattern: finalizeOkPattern, errorPattern: finalizeErrorPattern },
        ""
      );
      results.push({ productCode: finalizeCommand, result: finalizeRes });
    }

    return results;
  } finally {
    await new Promise<void>((resolve) => {
      if (!port.isOpen) return resolve();
      port.close(() => resolve());
    });
  }
}
