export type Stm32Config = {
  port: string;
  baudRate: number;
  timeoutMs: number;
  mock: boolean;
};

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

  // Default to 75 seconds timeout (Arduino SPINCONSTANT is 70s + buffer for other operations)
  const timeoutMs = timeoutRaw ? Number(timeoutRaw) : 75000;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error("Invalid env STM32_TIMEOUT_MS");
  }

  return { port, baudRate, timeoutMs, mock };
}

type DispenseResult = {
  rawLines: string[];
  okLine?: string;
  errorLine?: string;
  /** Sensor tripped as soon as the belt started. The product has not landed yet. */
  earlyDrop?: boolean;
};

function normalizeLine(line: string): string {
  return line.replace(/[\r\n]+/g, "").trim();
}

type LineVerdict = "pending" | "ok" | "error" | "early";

type LinePatterns = { okPattern?: RegExp; errorPattern?: RegExp };

type VendWatch = {
  /** When the board printed "Dispensing now" and the belt started. */
  dispenseAt: number | null;
  /** The board printed "Product drop detected" for this vend. */
  landed: boolean;
  /** The sensor tripped before the product could have reached the tray. */
  fastDrop: boolean;
};

/**
 * A trip in the first few seconds is the belt starting, not a product on the tray.
 * The sketch then stops the belt. The kiosk must run it again and leave the tray put.
 */
const MIN_BELT_BEFORE_DROP_MS = 4000;

/** After a real landing, leave the tray at the slot so the product can finish falling. */
const TRAY_WAIT_AFTER_LAND_MS = 12000;

function newVendWatch(): VendWatch {
  return { dispenseAt: null, landed: false, fastDrop: false };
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
): Promise<void> {
  const ready = new Promise<void>((resolve) => {
    let settled = false;
    let afterWelcome: ReturnType<typeof setTimeout> | undefined;
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(giveUp);
      clearTimeout(afterWelcome);
      parser.off("data", onData);
      resolve();
    };
    const onData = (data: string | Buffer) => {
      const line = normalizeLine(typeof data === "string" ? data : data.toString("utf8"));
      if (/Welcome/i.test(line) && !afterWelcome) {
        // Welcome is printed before the sensor chips finish starting.
        // Sending RQ in that window makes the first sensor read look like a drop.
        afterWelcome = setTimeout(finish, 2000);
      }
    };
    giveUp = setTimeout(finish, 8000);
    parser.on("data", onData);
  });

  await new Promise<void>((resolve, reject) => {
    port.set({ dtr: true, rts: true }, (err: Error | null) => (err ? reject(err) : resolve()));
  });
  await ready;
}

/** Slot vend (RQ or a bare motor number). HOME, REOPEN, TRAY, and M are not vends. */
function isProductVendCommand(commandCode: string): boolean {
  const c = commandCode.trim().toUpperCase();
  if (!c || c === "TRAY") return false;
  if (/^(HOME|REOPEN|STEP|STOP|STATUS|HELP|TESTARRAY|M)/.test(c)) return false;
  return true;
}

/**
 * Machine 5 RQ does not home the tray. It prints "Product drop detected",
 * keeps the belt running so the product can land, then "Stopping motors"
 * and "Turning off motors". The kiosk sends TRAY only after that, which is
 * what brings the tray home.
 * A bare "Turning off motors" is not a landing — motorsDisable() prints it
 * whenever the coil turns off, including when the product was not detected.
 * TRAY is finished only by the final "200" after the door closes.
 * HOME, REOPEN, and M use their own success lines.
 */
function classifyDispenseLine(
  line: string,
  commandCode: string,
  watch: VendWatch,
  patterns?: LinePatterns,
  acceptFastDrop = false
): LineVerdict {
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
    watch.dispenseAt = Date.now();
    watch.landed = false;
    watch.fastDrop = false;
    return "pending";
  }
  // Timeout text is "Product not detected, returning home". The sketch does
  // not home on that line. Do not follow it with TRAY.
  if (/Product not detected|^400$|^(500|501)$|No detection|Sensor already/i.test(line)) {
    return "error";
  }
  if (/Product drop detected/i.test(line)) {
    const elapsed = watch.dispenseAt == null ? null : Date.now() - watch.dispenseAt;
    watch.landed = true;
    watch.fastDrop = elapsed != null && elapsed < MIN_BELT_BEFORE_DROP_MS;
    console.log(
      `[STM32] Product drop detected ${elapsed == null ? "with no belt start time" : `${elapsed}ms after the belt started`}`
    );
    return "pending";
  }
  if (watch.landed && /Stopping motors|Turning off motors/i.test(line)) {
    if (watch.fastDrop && !acceptFastDrop) return "early";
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
      okLine: "Request sequence finished",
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
    hupcl: false,
  });

  const parser = port.pipe(new ReadlineParser({ delimiter: "\n" }));

  const rawLines: string[] = [];

  try {
    await new Promise<void>((resolve, reject) => {
      port.open((err) => (err ? reject(err) : resolve()));
    });
    await armBoard(port, parser);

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
        });
        if (verdict === "ok" || verdict === "early") {
          cleanup();
          return resolve(
            verdict === "early" ? { rawLines, earlyDrop: true } : { rawLines, okLine: line }
          );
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

  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  const { SerialPort } = await import("serialport");
  const { ReadlineParser } = await import("@serialport/parser-readline");

  const port = new SerialPort({
    path: cfg.port,
    baudRate: cfg.baudRate,
    autoOpen: false,
    hupcl: false,
  });

  const parser = port.pipe(new ReadlineParser({ delimiter: "\n" }));

  const runOne = async (
    code: string,
    _patterns?: { okPattern?: RegExp; errorPattern?: RegExp },
    prefixOverride?: string,
    acceptFastDrop = false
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

        const verdict = classifyDispenseLine(line, code, watch, _patterns, acceptFastDrop);
        if (verdict === "ok" || verdict === "early") {
          cleanup();
          return resolve(
            verdict === "early" ? { rawLines, earlyDrop: true } : { rawLines, okLine: line }
          );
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
    await armBoard(port, parser);

    const results: Array<{ productCode: string; result: DispenseResult }> = [];
    for (const code of normalized) {
      const isTray = code.trim().toUpperCase() === "TRAY";
      console.log(`[STM32] Sending command: ${code}, isTray: ${isTray}`);
      let res = await runOne(code);
      // The sketch stops the belt on the first sensor flicker. Run it again and
      // leave the tray at the slot. A second flicker means the product is there.
      if (res.earlyDrop && isProductVendCommand(code)) {
        console.log(`[STM32] ${code}: sensor tripped before the product could land. Running the belt again. Tray stays.`);
        res = await runOne(code, undefined, undefined, true);
        if (res.earlyDrop) {
          res = { ...res, okLine: "Product drop detected", earlyDrop: false };
        }
      }
      console.log(`[STM32] Response for ${code}:`, res.okLine || res.errorLine, "rawLines:", res.rawLines);
      results.push({ productCode: code, result: res });
      if (res.errorLine) break;
      if (res.okLine && isProductVendCommand(code)) {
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
