import { data } from "react-router";
import { z } from "zod";

import type { Route } from "./+types/booking-sources.$sourceId.responses";
import {
  BookingIntakeError,
  receiveBookingResponse,
} from "~/features/bookings/booking-intake.server";
import { notifyNewBooking } from "~/features/bookings/booking-notifications.server";
import { BOOKING_INTAKE_RATE_LIMIT } from "~/features/bookings/bookings-constants";
import { bookingResponsePayloadSchema } from "~/features/bookings/bookings-schemas";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { authenticateApiKey } from "~/features/organizations/settings/api-keys/api-key-auth.server";
import { consumeRateLimit } from "~/utils/rate-limit.server";

/** Large enough for 200 long answers; anything bigger isn't a form response. */
const MAX_BODY_BYTES = 2_000_000;

function failure(status: number, code: string, message: string) {
  return data({ error: { code, message }, success: false }, { status });
}

export function loader() {
  return failure(405, "method_not_allowed", "Send responses with POST.");
}

/**
 * Receives one booking form response, sent by the form's Apps Script with the
 * organization's API key in the `collect-am-api-key` header. Safe to send the
 * same response again: the second time returns the first booking.
 */
export async function action({ request, params, context }: Route.ActionArgs) {
  if (request.method !== "POST") {
    return failure(405, "method_not_allowed", "Send responses with POST.");
  }
  const { organization } = await authenticateApiKey(request);

  if (
    !consumeRateLimit({
      key: `booking-intake:${params.sourceId}`,
      limit: BOOKING_INTAKE_RATE_LIMIT,
      windowMs: 60_000,
    })
  ) {
    return failure(
      429,
      "rate_limited",
      "Too many responses. Try again in a minute.",
    );
  }

  const length = Number(request.headers.get("Content-Length") ?? 0);
  if (length > MAX_BODY_BYTES) {
    return failure(413, "too_large", "The response is too large.");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return failure(400, "invalid_json", "The body must be JSON.");
  }
  const parsed = bookingResponsePayloadSchema.safeParse(body);
  if (!parsed.success) {
    return data(
      {
        error: {
          code: "invalid_response",
          issues: z.flattenError(parsed.error).fieldErrors,
          message:
            "The response must have responseId, submittedAt and answers ([{ itemId, question, answer }]).",
        },
        success: false,
      },
      { status: 400 },
    );
  }

  try {
    const { booking, created } = await receiveBookingResponse({
      organizationId: organization.id,
      payload: parsed.data,
      sourceId: params.sourceId,
    });
    if (created) {
      try {
        await notifyNewBooking({
          appName: getInstance(context).t("translation:appName"),
          bookingId: booking.id,
        });
      } catch (error) {
        console.error("Failed to notify about booking", booking.id, error);
      }
    }
    return data(
      { data: { bookingId: booking.id, duplicate: !created }, success: true },
      { status: created ? 201 : 200 },
    );
  } catch (error) {
    if (!(error instanceof BookingIntakeError)) throw error;
    return error.code === "formPaused"
      ? failure(409, "form_paused", "This form is paused in CollectAm.")
      : failure(
          404,
          "form_not_found",
          "There's no connected form with this id.",
        );
  }
}
