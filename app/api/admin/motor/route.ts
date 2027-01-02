import { NextRequest, NextResponse } from "next/server";
import {
  stm32Dispense,
  getStm32Config,
  isM4Firmware,
  STM32_RQ_ERROR_PATTERN,
  STM32_RQ_OK_PATTERN,
  STM32_TRAY_ERROR_PATTERN,
  STM32_TRAY_OK_PATTERN,
  STM32_REOPEN_ERROR_PATTERN,
  STM32_REOPEN_OK_PATTERN,
} from "@/utils/stm32";

/** Same motor number a customer vend uses (STM32_SLOT_ID_OFFSET, usually -1). */
function firmwareMotorNumber(slotId: string): string {
  const n = Number(String(slotId).trim());
  const raw = process.env.STM32_SLOT_ID_OFFSET;
  const offset = raw != null && String(raw).trim() !== "" ? Number(raw) : 0;
  if (!Number.isFinite(n)) return String(slotId).trim();
  if (!Number.isFinite(offset) || offset === 0) return String(Math.trunc(n));
  return String(Math.trunc(n + offset));
}

// POST motor control command
// Connects to real STM32 hardware via serial port
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { command } = body;

    if (!command) {
      return NextResponse.json(
        { success: false, message: "Command is required" },
        { status: 400 }
      );
    }

    // Get STM32 config
    let cfg;
    try {
      cfg = getStm32Config();
    } catch (envError) {
      console.error("STM32 config error:", envError);
      return NextResponse.json(
        { success: false, message: "STM32 not configured. Check STM32_PORT in .env.local" },
        { status: 500 }
      );
    }

    // Parse command (format: "M,slotId,action" where action is 0=test, 1=dispense)
    const parts = command.split(",");
    
    if (parts[0] === "M" && parts.length >= 3) {
      const slotId = parts[1];
      const action = parts[2] === "1" ? "dispense" : "test";
      
      console.log(`[STM32] Motor command: ${action} for slot ${slotId}`);
      
      // In mock mode, simulate success
      if (cfg.mock) {
        console.log(`[STM32 Mock] Simulating ${action} for slot ${slotId}`);

        if (action === "dispense") {
          try {
            const { adminDb } = await import("@/lib/admin-db");
            const slotNum = Number(slotId);
            if (Number.isFinite(slotNum)) {
              adminDb.updateSlotQuantity(slotNum, -1);
              console.log(`[STM32 Mock] Decremented slot ${slotNum} by 1`);
            }
          } catch (e) {
            console.warn("[STM32 Mock] Failed to decrement slot inventory:", e);
          }
        }

        return NextResponse.json({
          success: true,
          message: `Motor ${action} command sent for slot ${slotId} (mock)`,
          response: `200 OK - ${action.toUpperCase()} completed`,
          rawLines: [`[MOCK] ${action} slot ${slotId}`, "[MOCK] Request sequence finished"],
        });
      }
      
      // M<motor> spins that belt for a few seconds. Previously "test" returned
      // success without writing to the board, so the belt never moved.
      if (action === "test") {
        try {
          const motorId = firmwareMotorNumber(slotId);
          const result = await stm32Dispense(cfg, `M${motorId}`, {
            commandPrefix: "",
            okPattern: isM4Firmware(cfg)
              ? /Testing (?:single|dual) motors/i
              : /Motor test complete/i,
            errorPattern: isM4Firmware(cfg)
              ? /Invalid motor number|Unknown command|^(400|500|501)$/i
              : /Unknown command|command invalid|Endstop error/i,
          });
          if (!result.okLine || result.errorLine) {
            return NextResponse.json({
              success: false,
              message: result.errorLine || "Motor test did not finish",
              rawLines: result.rawLines,
            }, { status: 500 });
          }
          return NextResponse.json({
            success: true,
            message: `Motor test complete for slot ${slotId}`,
            response: result.okLine,
            rawLines: result.rawLines,
          });
        } catch (err) {
          const error = err instanceof Error ? err : new Error(String(err));
          console.error("[STM32] Motor test error:", error);
          return NextResponse.json({
            success: false,
            message: error.message,
          }, { status: 500 });
        }
      }

      // Send RQ command to STM32 for dispense
      if (action === "dispense") {
        try {
          const result = await stm32Dispense(cfg, firmwareMotorNumber(slotId), {
            okPattern: isM4Firmware(cfg) ? STM32_RQ_OK_PATTERN : undefined,
            errorPattern: isM4Firmware(cfg) ? STM32_RQ_ERROR_PATTERN : undefined,
          });
          
          if (result.okLine) {
            try {
              const { adminDb } = await import("@/lib/admin-db");
              const slotNum = Number(slotId);
              if (Number.isFinite(slotNum)) {
                adminDb.updateSlotQuantity(slotNum, -1);
                console.log(`[STM32] Decremented slot ${slotNum} by 1 after successful dispense`);
              }
            } catch (e) {
              console.warn("[STM32] Dispense succeeded but failed to decrement slot inventory:", e);
            }

            return NextResponse.json({
              success: true,
              message: `Motor ${action} command sent for slot ${slotId}`,
              response: result.okLine,
              rawLines: result.rawLines,
            });
          } else if (result.errorLine) {
            return NextResponse.json({
              success: false,
              message: `STM32 error: ${result.errorLine}`,
              rawLines: result.rawLines,
            }, { status: 500 });
          }
        } catch (err) {
          const error = err instanceof Error ? err : new Error(String(err));
          console.error("[STM32] Dispense error:", error);
          return NextResponse.json({
            success: false,
            message: error.message,
          }, { status: 500 });
        }
      }
      
      return NextResponse.json({
        success: true,
        message: `Motor ${action} command sent for slot ${slotId}`,
        response: `200 OK - ${action.toUpperCase()} completed`,
      });
    }

    // Handle HOME command. Machine 4 V2 has no HOME; TRAY homes and cycles the doors.
    if (command === "HOME" || command === "TRAY") {
      const homeCommand = isM4Firmware(cfg) ? "TRAY" : "HOME0";
      if (cfg.mock) {
        console.log(`[STM32 Mock] Simulating ${homeCommand} command`);
        return NextResponse.json({
          success: true,
          message: "Home command sent (mock)",
          response: isM4Firmware(cfg) ? "TRAY sequence complete" : "Homing initiated",
          rawLines: isM4Firmware(cfg)
            ? ["[MOCK] TRAY sequence complete", "[MOCK] 200"]
            : ["[MOCK] HOME command", "[MOCK] Homing complete"],
        });
      }

      try {
        const result = await stm32Dispense(
          cfg,
          homeCommand,
          isM4Firmware(cfg)
            ? {
                commandPrefix: "",
                okPattern: STM32_TRAY_OK_PATTERN,
                errorPattern: STM32_TRAY_ERROR_PATTERN,
              }
            : {
                commandPrefix: "",
                okPattern: /Homed axis successfully/i,
                errorPattern: /Endstop error|Invalid stepper Motor selected|Unknown command/i,
              }
        );

        if (isM4Firmware(cfg) && (result.errorLine || !result.okLine)) {
          return NextResponse.json(
            {
              success: false,
              message: result.errorLine || "Tray sequence did not complete",
              rawLines: result.rawLines,
            },
            { status: 500 }
          );
        }

        return NextResponse.json({
          success: true,
          message: "Home command sent",
          response: result.okLine || (isM4Firmware(cfg) ? "TRAY sequence complete" : "Homing initiated"),
          rawLines: result.rawLines,
        });
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        console.error("[STM32] Home error:", error);
        return NextResponse.json({
          success: false,
          message: error.message,
        }, { status: 500 });
      }
    }

    // Handle REOPEN command - reopens the tray door
    // Firmware outputs: "REOPEN command received", "Opening dispensing door", 
    // "Door opened. Waiting 10 seconds...", "Closing dispensing door", "REOPEN complete", "200"
    if (command === "REOPEN") {
      if (cfg.mock) {
        console.log("[STM32 Mock] Simulating REOPEN command");
        return NextResponse.json({
          success: true,
          message: "Reopen command sent (mock)",
          response: "REOPEN complete",
          rawLines: [
            "[MOCK] REOPEN command received",
            "[MOCK] Opening dispensing door",
            "[MOCK] Door opened. Waiting 10 seconds...",
            "[MOCK] Closing dispensing door",
            "[MOCK] REOPEN complete",
            "[MOCK] 200",
          ],
        });
      }
      
      try {
        const result = await stm32Dispense(cfg, "REOPEN", {
          commandPrefix: "",
          okPattern: isM4Firmware(cfg) ? STM32_REOPEN_OK_PATTERN : /REOPEN complete|^200$/i,
          errorPattern: isM4Firmware(cfg)
            ? STM32_REOPEN_ERROR_PATTERN
            : /Endstop error|Unknown command|command invalid/i,
        });
        
        return NextResponse.json({
          success: true,
          message: "Reopen command sent",
          response: result.okLine || "REOPEN complete",
          rawLines: result.rawLines,
        });
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        console.error("[STM32] Reopen error:", error);
        return NextResponse.json({
          success: false,
          message: error.message,
        }, { status: 500 });
      }
    }

    // Handle DISPENSE command (generic - no slot selected)
    if (command === "DISPENSE") {
      // In mock mode, return helpful message
      if (cfg.mock) {
        return NextResponse.json({
          success: false,
          message: "Please select a slot first before dispensing",
        }, { status: 400 });
      }
      return NextResponse.json({
        success: false,
        message: "Please select a slot first before dispensing",
      }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      message: `Command '${command}' processed`,
      response: "200 OK",
    });
  } catch (error) {
    console.error("Motor control error:", error);
    const err = error instanceof Error ? error : new Error(String(error));
    return NextResponse.json(
      { success: false, message: err.message || "Failed to send motor command" },
      { status: 500 }
    );
  }
}
