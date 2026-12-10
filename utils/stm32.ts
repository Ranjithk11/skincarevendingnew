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
};

function normalizeLine(line: string): string {
  return line.replace(/[\r\n]+/g, "").trim();
}

/** Drop bytes already sitting on the port so a previous serial-monitor line cannot finish this vend. */
function discardStaleSerial(parser: { on: Function; off: Function }): Promise<void> {
  return new Promise((resolve) => {
    const ignore = () => {};
    parser.on("data", ignore);
    setTimeout(() => {
      parser.off("data", ignore);
      resolve();
    }, 300);
  });
}

type LineVerdict = "pending" | "ok" | "error";

/**
 * This board's RQ keeps the tray at the slot until the product drops.
 * It prints "Product drop detected", waits, then "Stopping motors" /
 * "Turning off motors". Only a later TRAY command homes the tray.
 * "Turning off motors" by itself is not success — motorsDisable() prints
 * that line whenever the coil turns off, including before a drop.
 */
function classifyDispenseLine(
  line: string,
  commandCode: string,
  sawDrop: { value: boolean }
): LineVerdict {
  const isTray = commandCode.trim().toUpperCase() === "TRAY";
  if (/Product not detected|^400$|^(500|501)$|No detection|Sensor already/i.test(line)) {
    return "error";
  }
  if (isTray) {
    return /^200$/i.test(line) ? "ok" : "pending";
  }
  if (/Product drop detected/i.test(line)) {
    sawDrop.value = true;
    return "pending";
  }
  if (sawDrop.value && /Stopping motors|Turning off motors/i.test(line)) return "ok";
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
    await discardStaleSerial(parser);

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
      const sawDrop = { value: false };

      const onData = (data: string | Buffer) => {
        const line = normalizeLine(typeof data === "string" ? data : data.toString("utf8"));
        if (!line) return;

        rawLines.push(line);

        const verdict = classifyDispenseLine(line, code, sawDrop);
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
      const sawDrop = { value: false };

      const onData = (data: string | Buffer) => {
        const line = normalizeLine(typeof data === "string" ? data : data.toString("utf8"));
        if (!line) return;
        rawLines.push(line);

        const verdict = classifyDispenseLine(line, code, sawDrop);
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
    await discardStaleSerial(parser);

    const results: Array<{ productCode: string; result: DispenseResult }> = [];
    for (const code of normalized) {
      const isTray = code.trim().toUpperCase() === "TRAY";
      console.log(`[STM32] Sending command: ${code}, isTray: ${isTray}`);
      const res = await runOne(code);
      console.log(`[STM32] Response for ${code}:`, res.okLine || res.errorLine, "rawLines:", res.rawLines);
      results.push({ productCode: code, result: res });
      if (res.errorLine) break;
      if (delayBetweenCommandsMs > 0) {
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
