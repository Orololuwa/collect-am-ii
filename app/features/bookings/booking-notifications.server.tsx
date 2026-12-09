import { formatBookingWhen } from "./booking-fields";
import { BookingRequestEmail } from "./booking-request-email";
import { LINK_NOTIFICATION_TYPE } from "~/features/notifications/notification-constants";
import { createNotificationForUsersInDatabaseById } from "~/features/notifications/notifications-model.server";
import { prisma } from "~/utils/database.server";
import { sendEmail } from "~/utils/email.server";

/** The booking's details as label and value pairs, empty ones left out. */
export function bookingSummary(booking: {
  customerName: string;
  phone: string;
  email: string | null;
  packageAnswer: string;
  eventDate: string;
  eventTime: string;
  venue: string;
}) {
  const when = formatBookingWhen(booking, "en-GB", " at ");
  return [
    { label: "Customer", value: booking.customerName },
    { label: "Phone", value: booking.phone },
    { label: "Email", value: booking.email ?? "" },
    { label: "Package", value: booking.packageAnswer },
    { label: "Event", value: when },
    { label: "Venue", value: booking.venue },
  ].filter((detail) => detail.value);
}

/**
 * Tells the people a form is set to tell about a new booking: in the app for
 * its chosen members (every member when none are chosen), and by email for
 * those members and the form's extra addresses. Returns how many emails
 * failed; the booking is saved either way.
 */
export async function notifyNewBooking({
  bookingId,
  appName,
}: {
  bookingId: string;
  appName: string;
}) {
  const booking = await prisma.bookingRequest.findUnique({
    include: {
      organization: {
        select: { id: true, imageUrl: true, name: true, slug: true },
      },
      source: {
        include: {
          recipients: {
            include: { user: { select: { email: true, id: true } } },
          },
        },
      },
    },
    where: { id: bookingId },
  });
  if (!booking) return 0;

  const { organization, source } = booking;
  const members =
    source.recipients.length > 0
      ? source.recipients.map((recipient) => recipient.user)
      : (
          await prisma.organizationMembership.findMany({
            select: { member: { select: { email: true, id: true } } },
            where: { deactivatedAt: null, organizationId: organization.id },
          })
        ).map((membership) => membership.member);

  const path = `/organizations/${organization.slug}/bookings/${booking.id}`;
  const summary = bookingSummary(booking);
  const headline = [
    `New booking from ${booking.customerName || booking.phone || booking.email || "a customer"}`,
    booking.packageAnswer,
    summary.find((detail) => detail.label === "Event")?.value,
  ]
    .filter(Boolean)
    .join(" · ");

  await createNotificationForUsersInDatabaseById({
    content: { href: path, text: headline, type: LINK_NOTIFICATION_TYPE },
    organizationId: organization.id,
    userIds: members.map((member) => member.id),
  });

  const appUrl = (process.env.APP_URL ?? "").replace(/\/$/, "");
  const addresses = [
    ...new Set(
      [...members.map((member) => member.email), ...source.notifyEmails].map(
        (email) => email.trim().toLowerCase(),
      ),
    ),
  ].filter(Boolean);

  let failed = 0;
  for (const to of addresses) {
    try {
      const result = await sendEmail({
        idempotencyKey: `booking-${booking.id}-${to}`,
        react: (
          <BookingRequestEmail
            appName={appName}
            bookingUrl={`${appUrl}${path}`}
            details={summary}
            formName={source.name}
            organizationLogoUrl={organization.imageUrl}
            organizationName={organization.name}
          />
        ),
        subject: `${headline} (${source.name})`,
        to,
      });
      if (result.status !== "success") failed += 1;
    } catch (error) {
      console.error("Failed to email new booking", booking.id, error);
      failed += 1;
    }
  }
  return failed;
}
