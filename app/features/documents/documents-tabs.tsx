import { useTranslation } from "react-i18next";
import { href, Link } from "react-router";

import { cn } from "~/lib/utils";

export type DocumentsTab = "templates" | "letterhead" | "terms";

/** Templates, Letterhead and Terms & Conditions: the three parts of Documents. */
export function DocumentsTabs({
  current,
  organizationSlug,
}: {
  current: DocumentsTab;
  organizationSlug: string;
}) {
  const { t } = useTranslation("documents", { keyPrefix: "tabs" });
  const tabs: { id: DocumentsTab; to: string }[] = [
    {
      id: "templates",
      to: href("/organizations/:organizationSlug/documents", {
        organizationSlug,
      }),
    },
    {
      id: "letterhead",
      to: href("/organizations/:organizationSlug/documents/letterhead", {
        organizationSlug,
      }),
    },
    {
      id: "terms",
      to: href("/organizations/:organizationSlug/documents/terms", {
        organizationSlug,
      }),
    },
  ];
  return (
    <nav
      aria-label={t("label")}
      className="-mb-px flex gap-1 overflow-x-auto border-b"
    >
      {tabs.map((tab) => (
        <Link
          aria-current={tab.id === current ? "page" : undefined}
          className={cn(
            "whitespace-nowrap border-b-2 px-3 py-2 font-medium text-sm transition-colors",
            tab.id === current
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
          key={tab.id}
          prefetch="intent"
          to={tab.to}
        >
          {t(tab.id)}
        </Link>
      ))}
    </nav>
  );
}
