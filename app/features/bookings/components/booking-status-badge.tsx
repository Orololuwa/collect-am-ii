import { useTranslation } from "react-i18next";

import { Badge } from "~/components/ui/badge";
import type { BookingRequestStatus } from "~/generated/browser";

const VARIANT = {
  declined: "outline",
  drafted: "secondary",
  new: "default",
  spam: "outline",
} as const satisfies Record<BookingRequestStatus, string>;

export function BookingStatusBadge({
  status,
}: {
  status: BookingRequestStatus;
}) {
  const { t } = useTranslation("bookings", { keyPrefix: "status" });
  return <Badge variant={VARIANT[status]}>{t(status)}</Badge>;
}
