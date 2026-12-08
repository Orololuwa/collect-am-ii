import {
  CheckIcon,
  DownloadIcon,
  ExternalLinkIcon,
  LinkIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { href, Link } from "react-router";

import { Button } from "~/components/ui/button";

/**
 * Download PDF, copy the customer's link, open the deal: what a member needs
 * to share an issued document themselves, over WhatsApp or anywhere else.
 */
export function DocumentShareActions({
  organizationSlug,
  dealId,
  documentId,
  shareUrl,
  autoDownload = false,
}: {
  organizationSlug: string;
  dealId: string;
  documentId: string | null;
  shareUrl: string | null;
  /** Starts the download once, right after the document was issued. */
  autoDownload?: boolean;
}) {
  const { t } = useTranslation("assistant", { keyPrefix: "share" });
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const linkInputRef = useRef<HTMLInputElement>(null);
  const downloadRef = useRef<HTMLAnchorElement>(null);
  const pdfUrl = documentId
    ? href(
        "/organizations/:organizationSlug/deals/:dealId/documents/:documentId/pdf",
        { dealId, documentId, organizationSlug },
      )
    : null;

  const downloadedRef = useRef(false);
  useEffect(() => {
    if (autoDownload && pdfUrl && !downloadedRef.current) {
      downloadedRef.current = true;
      downloadRef.current?.click();
    }
  }, [autoDownload, pdfUrl]);

  useEffect(() => {
    if (copy === "failed") linkInputRef.current?.select();
  }, [copy]);

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {pdfUrl && (
          <Button asChild size="sm" variant="outline">
            <a download href={pdfUrl} ref={downloadRef}>
              <DownloadIcon aria-hidden="true" />
              {t("downloadPdf")}
            </a>
          </Button>
        )}
        {shareUrl && (
          <Button onClick={copyLink} size="sm" type="button" variant="outline">
            {copy === "copied" ? (
              <CheckIcon aria-hidden="true" />
            ) : (
              <LinkIcon aria-hidden="true" />
            )}
            {copy === "copied" ? t("copied") : t("copyLink")}
          </Button>
        )}
        <Button asChild size="sm" variant="ghost">
          <Link
            to={href("/organizations/:organizationSlug/deals/:dealId", {
              dealId,
              organizationSlug,
            })}
          >
            {t("openDeal")}
            <ExternalLinkIcon aria-hidden="true" />
          </Link>
        </Button>
      </div>
      {copy === "failed" && shareUrl && (
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-muted-foreground">{t("copyFallback")}</span>
          <input
            className="bg-muted rounded border px-2 py-1 font-mono text-xs"
            readOnly
            ref={linkInputRef}
            value={shareUrl}
          />
        </label>
      )}
    </div>
  );
}
