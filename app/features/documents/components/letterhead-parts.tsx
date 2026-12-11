import type { CSSProperties } from "react";

import type {
  FooterSurface,
  LetterheadHeaderStyle,
  ResolvedLetterhead,
} from "../letterhead";
import { fontStack, LOGO_HEIGHTS } from "../letterhead";

/*
 * The letterhead as it sits on paper. Paper is always white, so these use
 * the letterhead's own colours as inline styles rather than the app theme.
 */

const MUTED = "#555555";

const PRINT_EXACT: CSSProperties = {
  printColorAdjust: "exact",
  WebkitPrintColorAdjust: "exact",
};

function Logo({ letterhead }: { letterhead: ResolvedLetterhead }) {
  if (!letterhead.logo) return null;
  return (
    <img
      alt={letterhead.name}
      src={letterhead.logo}
      style={{
        display: "block",
        height: LOGO_HEIGHTS[letterhead.logoSize],
        maxWidth: 220,
        objectFit: "contain",
        width: "auto",
      }}
    />
  );
}

function Name({
  letterhead,
  color,
  align = "left",
}: {
  letterhead: ResolvedLetterhead;
  color: string;
  align?: CSSProperties["textAlign"];
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 2,
        textAlign: align,
      }}
    >
      <span
        style={{
          color,
          fontFamily: fontStack(letterhead.headingFont),
          fontSize: 20,
          fontWeight: 700,
          lineHeight: 1.2,
        }}
      >
        {letterhead.name}
      </span>
      {letterhead.tagline ? (
        <span style={{ color, fontSize: 11, opacity: 0.85 }}>
          {letterhead.tagline}
        </span>
      ) : null}
    </div>
  );
}

/** The top of every document: Classic, Band or Centred. */
export function LetterheadHeader({
  letterhead,
  headerStyle = letterhead.headerStyle,
  snug = false,
}: {
  letterhead: ResolvedLetterhead;
  headerStyle?: LetterheadHeaderStyle;
  /**
   * The document opens with a coloured block (Professional templates):
   * Classic and Centred sit closer to it and leave out their line, since
   * the block already sets the letterhead apart.
   */
  snug?: boolean;
}) {
  const body = fontStack(letterhead.bodyFont);
  const padding = snug ? "16px 32px 14px" : "24px 32px 0";
  const rule = snug ? null : (
    <div
      style={{
        background: letterhead.mainColor,
        borderRadius: 2,
        height: 3,
        marginTop: 16,
      }}
    />
  );
  if (headerStyle === "band") {
    return (
      <header
        data-letterhead="band"
        style={{
          alignItems: "center",
          background: letterhead.mainColor,
          color: letterhead.onMain,
          display: "flex",
          fontFamily: body,
          gap: 16,
          padding: "20px 32px",
        }}
      >
        <Logo letterhead={letterhead} />
        <Name color={letterhead.onMain} letterhead={letterhead} />
      </header>
    );
  }
  if (headerStyle === "centred") {
    return (
      <header data-letterhead="centred" style={{ fontFamily: body, padding }}>
        <div
          style={{
            alignItems: "center",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <Logo letterhead={letterhead} />
          <Name
            align="center"
            color={letterhead.mainColor}
            letterhead={letterhead}
          />
          {letterhead.contact.length > 0 ? (
            <span style={{ color: MUTED, fontSize: 10.5, textAlign: "center" }}>
              {letterhead.contact.map((item) => item.value).join(" · ")}
            </span>
          ) : null}
        </div>
        {rule}
      </header>
    );
  }
  return (
    <header data-letterhead="classic" style={{ fontFamily: body, padding }}>
      <div
        style={{
          alignItems: "center",
          display: "flex",
          gap: 16,
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            alignItems: "center",
            display: "flex",
            gap: 14,
            minWidth: 0,
          }}
        >
          <Logo letterhead={letterhead} />
          <Name color={letterhead.mainColor} letterhead={letterhead} />
        </div>
        {letterhead.contact.length > 0 ? (
          <div
            style={{
              color: MUTED,
              display: "flex",
              flexDirection: "column",
              fontSize: 10.5,
              gap: 1,
              textAlign: "right",
            }}
          >
            {letterhead.contact.slice(0, 4).map((item) => (
              <span key={item.kind}>{item.value}</span>
            ))}
          </div>
        ) : null}
      </div>
      {rule}
    </header>
  );
}

/** The bottom of every page: the footer line, contact details, page numbers. */
export function LetterheadFooter({
  letterhead,
  page = 1,
  pages = 1,
  headerStyle = letterhead.headerStyle,
  pageLabel,
  showPageNumbers = letterhead.pageNumbers,
  surface = null,
}: {
  letterhead: ResolvedLetterhead;
  page?: number;
  pages?: number;
  headerStyle?: LetterheadHeaderStyle;
  /** "Page 1 of 1", in the document's language. */
  pageLabel?: string;
  /** Off when the PDF prints page numbers in the page margin instead. */
  showPageNumbers?: boolean;
  /**
   * The colours of the section above, when it runs to the bottom of the
   * page: the footer carries them on rather than ending in white.
   */
  surface?: FooterSurface | null;
}) {
  // The band has no room for contact details, so they always move here.
  const showContact =
    (letterhead.footerContact || headerStyle === "band") &&
    letterhead.contact.length > 0;
  const hidden = !letterhead.footerText && !showContact && !showPageNumbers;
  if (hidden) return null;
  const ink = surface?.color ?? MUTED;
  return (
    <footer
      data-letterhead="footer"
      style={{
        background: surface?.background,
        padding: "0 32px",
        ...(surface ? PRINT_EXACT : {}),
      }}
    >
      <div
        style={{
          borderTop: `1px solid ${surface ? `${surface.color}40` : "#e5e5e5"}`,
          color: ink,
          display: "flex",
          flexWrap: "wrap",
          fontFamily: fontStack(letterhead.bodyFont),
          fontSize: 9.5,
          gap: "4px 16px",
          justifyContent: "space-between",
          opacity: surface ? 0.92 : undefined,
          padding: "10px 0 16px",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 2,
            minWidth: 0,
          }}
        >
          {letterhead.footerText ? (
            <span style={{ color: surface?.color ?? letterhead.textColor }}>
              {letterhead.footerText}
            </span>
          ) : null}
          {showContact ? (
            <span>
              {letterhead.contact.map((item) => item.value).join(" · ")}
            </span>
          ) : null}
        </div>
        {showPageNumbers ? (
          <span style={{ whiteSpace: "nowrap" }}>
            {pageLabel ?? `Page ${page} of ${pages}`}
          </span>
        ) : null}
      </div>
    </footer>
  );
}
