import { FileTextIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { DocumentCard as DocumentCardData } from "../assistant-types";
import { DocumentShareActions } from "./document-share-actions";
import { useDateOnly, useMoney } from "./use-money";
import { Badge } from "~/components/ui/badge";

const DOCUMENT_STATUSES = [
  "accepted",
  "changesRequested",
  "declined",
  "draft",
  "sent",
  "viewed",
] as const;
type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

function isDocumentStatus(status: string): status is DocumentStatus {
  return (DOCUMENT_STATUSES as readonly string[]).includes(status);
}

/** An issued document from a deal, ready to download or share. */
export function DocumentCard({
  card,
  organizationSlug,
}: {
  card: DocumentCardData;
  organizationSlug: string;
}) {
  const { t } = useTranslation("assistant", { keyPrefix: "document" });
  const money = useMoney(card.currency);
  const formatDate = useDateOnly();

  return (
    <article
      aria-label={`${card.label} ${card.number ?? ""}`}
      className="bg-card text-card-foreground rounded-lg border text-sm shadow-xs"
    >
      <header className="flex items-start justify-between gap-3 border-b p-3">
        <div className="flex min-w-0 items-start gap-2">
          <FileTextIcon
            aria-hidden="true"
            className="text-muted-foreground mt-0.5 size-4 shrink-0"
          />
          <div className="min-w-0">
            <p className="font-medium">
              {card.label} {card.number ?? ""}
            </p>
            <p className="text-muted-foreground truncate text-xs">
              {card.dealTitle} · {card.customer.name}
            </p>
          </div>
        </div>
        <Badge variant="secondary">
          {isDocumentStatus(card.status)
            ? t(`status.${card.status}`)
            : card.status}
        </Badge>
      </header>
      <dl className="flex flex-col gap-1.5 p-3">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">{t("total")}</dt>
          <dd className="font-medium tabular-nums">{money(card.total)}</dd>
        </div>
        {card.dueDate && (
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t("due")}</dt>
            <dd>{formatDate(card.dueDate)}</dd>
          </div>
        )}
        <p className="text-muted-foreground pt-1 text-xs">{t("hint")}</p>
      </dl>
      <footer className="border-t p-3">
        <DocumentShareActions
          dealId={card.dealId}
          documentId={card.documentId}
          organizationSlug={organizationSlug}
          shareUrl={card.shareUrl || null}
        />
      </footer>
    </article>
  );
}
