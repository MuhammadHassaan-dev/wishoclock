import { NextResponse } from "next/server";
import { EVENT_TYPES, LIMITS, RELATIONSHIPS, supportedTimezones } from "@/server/domain/constants";

/** Static reference data for building forms. Safe to cache aggressively. */
export function GET() {
  return NextResponse.json(
    {
      data: {
        relationships: RELATIONSHIPS,
        eventTypes: EVENT_TYPES,
        timezones: supportedTimezones(),
        limits: {
          maxUploadBytes: LIMITS.maxUploadBytes,
          maxVideoDurationSec: LIMITS.maxVideoDurationSec,
          maxMessageChars: LIMITS.maxMessageChars,
          allowedVideoMime: LIMITS.allowedVideoMime,
        },
      },
    },
    { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } },
  );
}
