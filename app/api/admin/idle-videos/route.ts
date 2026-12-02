import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const IS_VERCEL = process.env.VERCEL === "1";

/** GET — whether this machine plays idle videos on the home screen. */
export async function GET() {
  if (IS_VERCEL) {
    return NextResponse.json({
      success: true,
      enabled: true,
      source: "env",
    });
  }

  try {
    const { sqliteDb } = await import("@/lib/sqlite-db");
    return NextResponse.json({
      success: true,
      enabled: sqliteDb.getIdleVideosEnabled(),
      source: "database",
    });
  } catch (error: unknown) {
    console.error("[Idle Videos API] GET error:", error);
    return NextResponse.json({
      success: true,
      enabled: true,
      source: "fallback",
    });
  }
}

/** POST — turn idle videos on or off for this kiosk only. */
export async function POST(request: NextRequest) {
  if (IS_VERCEL) {
    return NextResponse.json(
      {
        success: false,
        error: "Idle video toggle is only available on the kiosk machine.",
      },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const enabled = Boolean(body?.enabled);

    const { sqliteDb } = await import("@/lib/sqlite-db");
    sqliteDb.setIdleVideosEnabled(enabled);

    return NextResponse.json({
      success: true,
      enabled,
      message: enabled
        ? "Idle videos will play on the home screen"
        : "Idle videos are off on this machine",
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to update idle videos";
    console.error("[Idle Videos API] POST error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
