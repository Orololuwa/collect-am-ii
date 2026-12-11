import { StampIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { href, Link, useFetcher } from "react-router";

import type {
  LetterheadHeaderStyle,
  TemplateLetterheadControls,
} from "../letterhead";
import { LETTERHEAD_HEADER_STYLES } from "../letterhead";
import { Button } from "~/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/popover";
import { Switch } from "~/components/ui/switch";
import { cn } from "~/lib/utils";

/**
 * In the template editor: whether this template's documents carry the
 * letterhead, and which header style they use. Saved on its own, apart
 * from the template's autosave.
 */
export function TemplateLetterheadMenu({
  controls,
  templateId,
  organizationSlug,
}: {
  controls: TemplateLetterheadControls;
  templateId: string;
  organizationSlug: string;
}) {
  const { t } = useTranslation("documents", { keyPrefix: "templateMenu" });
  const { t: tStyles } = useTranslation("documents", {
    keyPrefix: "letterhead.header.styles",
  });
  const fetcher = useFetcher();
  const [usesLetterhead, setUsesLetterhead] = useState(controls.usesLetterhead);
  const [headerStyle, setHeaderStyle] = useState<LetterheadHeaderStyle | null>(
    controls.headerStyle,
  );
  useEffect(() => {
    setUsesLetterhead(controls.usesLetterhead);
    setHeaderStyle(controls.headerStyle);
  }, [controls.usesLetterhead, controls.headerStyle]);

  const save = (next: {
    usesLetterhead: boolean;
    headerStyle: LetterheadHeaderStyle | null;
  }) => {
    setUsesLetterhead(next.usesLetterhead);
    setHeaderStyle(next.headerStyle);
    fetcher.submit(
      {
        headerStyle: next.headerStyle ?? "",
        intent: "letterhead",
        templateId,
        usesLetterhead: String(next.usesLetterhead),
      },
      { method: "POST" },
    );
  };
  const letterheadUrl = href(
    "/organizations/:organizationSlug/documents/letterhead",
    { organizationSlug },
  );
  const status = !controls.letterheadSaved
    ? t("statusNotSetUp")
    : usesLetterhead
      ? t("statusOn", {
          style: tStyles(headerStyle ?? controls.defaultStyle),
        })
      : t("statusOff");

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button aria-label={t("button")} size="sm" variant="outline">
          <StampIcon aria-hidden="true" />
          <span className="hidden xl:inline">{t("button")}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-80 flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="font-semibold text-sm">{t("title")}</p>
          <p className="text-muted-foreground text-xs">{status}</p>
        </div>
        {controls.editable ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <label
                className="font-medium text-sm"
                htmlFor="template-uses-letterhead"
              >
                {t("uses")}
              </label>
              <Switch
                checked={usesLetterhead}
                id="template-uses-letterhead"
                onCheckedChange={(checked) =>
                  save({ headerStyle, usesLetterhead: checked })
                }
              />
            </div>
            <fieldset
              className={cn(
                "flex flex-col gap-1.5",
                !usesLetterhead && "opacity-50",
              )}
              disabled={!usesLetterhead}
            >
              <legend className="mb-1.5 font-medium text-sm">
                {t("style")}
              </legend>
              {[null, ...LETTERHEAD_HEADER_STYLES].map((style) => {
                const id = `template-header-style-${style ?? "default"}`;
                return (
                  <label
                    className="flex items-center gap-2 text-sm"
                    htmlFor={id}
                    key={id}
                  >
                    <input
                      checked={headerStyle === style}
                      className="size-4 accent-primary"
                      id={id}
                      name="template-header-style"
                      onChange={() =>
                        save({ headerStyle: style, usesLetterhead })
                      }
                      type="radio"
                    />
                    {style
                      ? tStyles(style)
                      : t("inherit", {
                          style: tStyles(controls.defaultStyle),
                        })}
                  </label>
                );
              })}
            </fieldset>
          </>
        ) : (
          <p className="text-muted-foreground text-sm">{t("builtIn")}</p>
        )}
        <Button asChild size="sm" variant="secondary">
          <Link to={letterheadUrl}>
            {controls.letterheadSaved ? t("edit") : t("setUp")}
          </Link>
        </Button>
      </PopoverContent>
    </Popover>
  );
}
