import { CalendarCheckIcon, ChevronRightIcon, PlugIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { data, href, Link } from "react-router";

import type { Route } from "./+types/_index";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { formatBookingWhen } from "~/features/bookings/booking-fields";
import { BOOKINGS_PAGE_SIZE } from "~/features/bookings/bookings-constants";
import type { BookingStatusFilter } from "~/features/bookings/bookings-model.server";
import {
  countBookingSources,
  retrieveBookingsPage,
} from "~/features/bookings/bookings-model.server";
import { BookingStatusBadge } from "~/features/bookings/components/booking-status-badge";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { cn } from "~/lib/utils";
import { getPageTitle } from "~/utils/get-page-title.server";

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const { organization, headers } = context.get(organizationMembershipContext);
  const i18n = getInstance(context);
  const searchParams = new URL(request.url).searchParams;
  const status: BookingStatusFilter =
    searchParams.get("status") === "all" ? "all" : "new";
  const requestedPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const page = Math.max(Number.isFinite(requestedPage) ? requestedPage : 1, 1);

  const { bookings, total, newCount } = await retrieveBookingsPage({
    organizationId: organization.id,
    skip: (page - 1) * BOOKINGS_PAGE_SIZE,
    status,
    take: BOOKINGS_PAGE_SIZE,
  });
  const hasForms =
    total > 0 || (await countBookingSources(organization.id)) > 0;

  return data(
    {
      bookings: bookings.map((booking) => ({
        customerName: booking.customerName,
        email: booking.email,
        eventDate: booking.eventDate,
        eventTime: booking.eventTime,
        formName: booking.source.name,
        id: booking.id,
        packageAnswer: booking.packageAnswer,
        phone: booking.phone,
        status: booking.status,
        submittedAt: booking.submittedAt.toISOString(),
      })),
      breadcrumb: {
        title: i18n.t("bookings:breadcrumb"),
        to: href("/organizations/:organizationSlug/bookings", {
          organizationSlug: params.organizationSlug,
        }),
      },
      hasForms,
      newCount,
      page,
      pageTitle: getPageTitle(i18n.t.bind(i18n), "bookings:pageTitle"),
      status,
      totalPages: Math.max(1, Math.ceil(total / BOOKINGS_PAGE_SIZE)),
    },
    { headers },
  );
}

export const meta: Route.MetaFunction = ({ loaderData }) => [
  { title: loaderData?.pageTitle },
];

export default function BookingsRoute({
  loaderData,
  params,
}: Route.ComponentProps) {
  const { t, i18n } = useTranslation("bookings", { keyPrefix: "list" });
  const { bookings, status, page, totalPages, newCount, hasForms } = loaderData;
  const organizationSlug = params.organizationSlug;
  const listUrl = href("/organizations/:organizationSlug/bookings", {
    organizationSlug,
  });
  const formsUrl = href("/organizations/:organizationSlug/bookings/forms", {
    organizationSlug,
  });
  const urlFor = (next: { status?: BookingStatusFilter; page?: number }) => {
    const query = new URLSearchParams();
    const nextStatus = next.status ?? status;
    if (nextStatus === "all") query.set("status", "all");
    if (next.page && next.page > 1) query.set("page", String(next.page));
    const string = query.toString();
    return string ? `${listUrl}?${string}` : listUrl;
  };
  const received = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <div className="mx-auto flex w-full max-w-[1000px] flex-1 flex-col gap-6 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-semibold text-2xl tracking-tight">
            {t("title")}
          </h1>
          <p className="max-w-2xl text-muted-foreground">{t("description")}</p>
        </div>
        <Button asChild variant="outline">
          <Link to={formsUrl}>
            <PlugIcon aria-hidden="true" />
            {t("manageForms")}
          </Link>
        </Button>
      </header>

      <nav
        aria-label={t("title")}
        className="flex self-start rounded-lg border bg-card p-0.5"
      >
        {(["new", "all"] as const).map((value) => (
          <Link
            aria-current={value === status ? "page" : undefined}
            className={cn(
              "flex h-9 items-center gap-2 rounded-md px-3 font-medium text-sm transition-colors",
              value === status
                ? "bg-accent text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
            key={value}
            to={urlFor({ page: 1, status: value })}
          >
            {t(`tabs.${value}`)}
            {value === "new" && newCount > 0 ? (
              <Badge variant="secondary">{newCount}</Badge>
            ) : null}
          </Link>
        ))}
      </nav>

      {bookings.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center">
          <CalendarCheckIcon
            aria-hidden="true"
            className="size-10 text-muted-foreground"
          />
          {hasForms ? (
            <p className="font-medium">
              {status === "new" ? t("emptyNew") : t("empty.title")}
            </p>
          ) : (
            <>
              <p className="font-medium">{t("empty.title")}</p>
              <p className="max-w-sm text-muted-foreground text-sm">
                {t("empty.description")}
              </p>
              <Button asChild>
                <Link to={formsUrl}>
                  <PlugIcon aria-hidden="true" />
                  {t("empty.action")}
                </Link>
              </Button>
            </>
          )}
        </div>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {bookings.map((booking) => {
            const when = formatBookingWhen(booking, i18n.language);
            return (
              <li key={booking.id}>
                <Link
                  className="flex items-center gap-3 px-4 py-3 hover:bg-accent/50"
                  to={href(
                    "/organizations/:organizationSlug/bookings/:bookingId",
                    { bookingId: booking.id, organizationSlug },
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-medium">
                        {booking.customerName ||
                          booking.phone ||
                          booking.email ||
                          t("unnamed")}
                      </span>
                      <BookingStatusBadge status={booking.status} />
                    </div>
                    {booking.packageAnswer ? (
                      <p className="truncate text-sm">
                        {booking.packageAnswer}
                      </p>
                    ) : null}
                    <p className="truncate text-muted-foreground text-xs">
                      {[when, booking.formName].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <div className="hidden shrink-0 text-right text-muted-foreground text-xs sm:block">
                    {received.format(new Date(booking.submittedAt))}
                  </div>
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 ? (
        <nav className="flex items-center justify-between gap-2 text-sm">
          <Button asChild={page > 1} disabled={page <= 1} variant="outline">
            {page > 1 ? (
              <Link to={urlFor({ page: page - 1 })}>{t("previous")}</Link>
            ) : (
              <span>{t("previous")}</span>
            )}
          </Button>
          <span className="text-muted-foreground">
            {t("page", { page, totalPages })}
          </span>
          <Button
            asChild={page < totalPages}
            disabled={page >= totalPages}
            variant="outline"
          >
            {page < totalPages ? (
              <Link to={urlFor({ page: page + 1 })}>{t("next")}</Link>
            ) : (
              <span>{t("next")}</span>
            )}
          </Button>
        </nav>
      ) : null}
    </div>
  );
}
