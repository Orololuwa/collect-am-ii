import type { BookingRequestStatus, Prisma } from "~/generated/client";
import { prisma } from "~/utils/database.server";

export type BookingStatusFilter = "new" | "all";

function bookingListWhere({
  organizationId,
  status,
  sourceId,
}: {
  organizationId: string;
  status: BookingStatusFilter;
  sourceId?: string;
}): Prisma.BookingRequestWhereInput {
  return {
    organizationId,
    ...(status === "new" ? { status: "new" } : {}),
    ...(sourceId ? { sourceId } : {}),
  };
}

/** One page of an organization's bookings, newest first. */
export async function retrieveBookingsPage({
  organizationId,
  status,
  sourceId,
  skip,
  take,
}: {
  organizationId: string;
  status: BookingStatusFilter;
  sourceId?: string;
  skip: number;
  take: number;
}) {
  const where = bookingListWhere({ organizationId, sourceId, status });
  const [bookings, total, newCount] = await Promise.all([
    prisma.bookingRequest.findMany({
      include: { source: { select: { id: true, name: true } } },
      orderBy: { submittedAt: "desc" },
      skip,
      take,
      where,
    }),
    prisma.bookingRequest.count({ where }),
    prisma.bookingRequest.count({ where: { organizationId, status: "new" } }),
  ]);
  return { bookings, newCount, total };
}

export async function retrieveBooking({
  bookingId,
  organizationId,
}: {
  bookingId: string;
  organizationId: string;
}) {
  return await prisma.bookingRequest.findFirst({
    include: {
      customer: true,
      source: {
        select: {
          id: true,
          name: true,
          workflow: { select: { id: true, name: true } },
        },
      },
    },
    where: { id: bookingId, organizationId },
  });
}

export async function updateBookingStatus({
  bookingId,
  organizationId,
  status,
}: {
  bookingId: string;
  organizationId: string;
  status: BookingRequestStatus;
}) {
  const { count } = await prisma.bookingRequest.updateMany({
    data: { status },
    where: { id: bookingId, organizationId },
  });
  return count > 0;
}

export async function countBookingSources(organizationId: string) {
  return await prisma.bookingSource.count({
    where: { archivedAt: null, organizationId },
  });
}

/** The organization's connected forms, with how many bookings each has. */
export async function retrieveBookingSources(organizationId: string) {
  return await prisma.bookingSource.findMany({
    include: {
      _count: { select: { requests: true } },
      workflow: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "asc" },
    where: { archivedAt: null, organizationId },
  });
}

export async function retrieveBookingSource({
  sourceId,
  organizationId,
}: {
  sourceId: string;
  organizationId: string;
}) {
  return await prisma.bookingSource.findFirst({
    include: {
      _count: { select: { requests: true } },
      recipients: { select: { userId: true } },
    },
    where: { archivedAt: null, id: sourceId, organizationId },
  });
}

/** Active members, for choosing who hears about new bookings. */
export async function retrieveActiveMembers(organizationId: string) {
  const memberships = await prisma.organizationMembership.findMany({
    orderBy: { createdAt: "asc" },
    select: { member: { select: { email: true, id: true, name: true } } },
    where: { deactivatedAt: null, organizationId },
  });
  return memberships.map((membership) => membership.member);
}

export async function retrieveActiveWorkflows(organizationId: string) {
  return await prisma.workflow.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
    where: { archivedAt: null, organizationId },
  });
}
