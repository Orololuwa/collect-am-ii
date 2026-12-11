import { useEffect, useRef, useState } from "react";

import type { ResolvedLetterhead } from "../letterhead";
import { contrastRatio, fontStack, googleFontsUrl, WHITE } from "../letterhead";
import { LetterheadFooter, LetterheadHeader } from "./letterhead-parts";

export const PREVIEW_TYPES = ["invoice", "receipt", "quote", "terms"] as const;
export type PreviewType = (typeof PREVIEW_TYPES)[number];

const SAMPLE_LINES = [
  { amount: 350_000, name: "Event package", quantity: 1 },
  { amount: 20_000, name: "Extra hour", quantity: 1 },
  { amount: 15_000, name: "Delivery", quantity: 1 },
];

const SAMPLE_CLAUSES = [
  {
    body: "A booking is confirmed once the booking payment arrives and these terms are accepted.",
    heading: "Booking and confirmation",
  },
  {
    body: "The balance is due 24 hours before the event unless agreed otherwise in writing.",
    heading: "Payment",
  },
  {
    body: "The refundable caution is settled after the event, less any agreed deductions.",
    heading: "Caution",
  },
];

const naira = (amount: number) =>
  new Intl.NumberFormat("en-NG", {
    currency: "NGN",
    maximumFractionDigits: 0,
    style: "currency",
  }).format(amount);

const DOCUMENT_TITLES: Record<Exclude<PreviewType, "terms">, string> = {
  invoice: "INVOICE",
  quote: "QUOTE",
  receipt: "RECEIPT",
};

const DOCUMENT_NUMBERS: Record<Exclude<PreviewType, "terms">, string> = {
  invoice: "INV-0007",
  quote: "QUO-0004",
  receipt: "RCP-0007",
};

function DocumentBody({
  letterhead,
  type,
}: {
  letterhead: ResolvedLetterhead;
  type: Exclude<PreviewType, "terms">;
}) {
  const total = SAMPLE_LINES.reduce((sum, line) => sum + line.amount, 0);
  const cell = { borderBottom: "1px solid #eeeeee", padding: "7px 8px" };
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 18,
        padding: "20px 32px",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span
            style={{
              color: letterhead.mainColor,
              fontFamily: fontStack(letterhead.headingFont),
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: "0.04em",
            }}
          >
            {DOCUMENT_TITLES[type]}
          </span>
          <span style={{ fontSize: 11 }}>{DOCUMENT_NUMBERS[type]}</span>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            fontSize: 11,
            gap: 2,
            textAlign: "right",
          }}
        >
          <span>Date: 10 Dec 2026</span>
          {type === "invoice" ? <span>Due: 15 Jan 2027</span> : null}
          {type === "quote" ? <span>Valid until: 13 Dec 2026</span> : null}
          {type === "receipt" ? <span>Paid by bank transfer</span> : null}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          fontSize: 11,
          gap: 2,
        }}
      >
        <span
          style={{
            // A pale accent wouldn't read as text on white.
            color:
              contrastRatio(letterhead.accentColor, WHITE) >= 3
                ? letterhead.accentColor
                : letterhead.mainColor,
            fontSize: 9.5,
            fontWeight: 600,
            letterSpacing: "0.06em",
          }}
        >
          {type === "receipt" ? "RECEIVED FROM" : "BILL TO"}
        </span>
        <span style={{ fontWeight: 600 }}>Tolu Adeyemi</span>
        <span>Lekki Phase 1, Lagos</span>
      </div>
      <table
        style={{ borderCollapse: "collapse", fontSize: 11, width: "100%" }}
      >
        <thead>
          <tr
            style={{
              background: letterhead.highlight,
              color: letterhead.textColor,
            }}
          >
            <th style={{ ...cell, textAlign: "left" }}>Item</th>
            <th style={{ ...cell, textAlign: "right" }}>Qty</th>
            <th style={{ ...cell, textAlign: "right" }}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {SAMPLE_LINES.map((line) => (
            <tr key={line.name}>
              <td style={cell}>{line.name}</td>
              <td style={{ ...cell, textAlign: "right" }}>{line.quantity}</td>
              <td style={{ ...cell, textAlign: "right" }}>
                {naira(line.amount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div
        style={{
          alignSelf: "flex-end",
          display: "flex",
          gap: 24,
          fontSize: 12,
        }}
      >
        <span style={{ fontWeight: 600 }}>
          {type === "receipt" ? "Paid" : "Total"}
        </span>
        <span style={{ color: letterhead.mainColor, fontWeight: 700 }}>
          {naira(total)}
        </span>
      </div>
    </div>
  );
}

function TermsBody({ letterhead }: { letterhead: ResolvedLetterhead }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        padding: "20px 32px",
        fontSize: 11,
      }}
    >
      <span
        style={{
          color: letterhead.mainColor,
          fontFamily: fontStack(letterhead.headingFont),
          fontSize: 20,
          fontWeight: 700,
        }}
      >
        Terms and Conditions
      </span>
      {SAMPLE_CLAUSES.map((clause, index) => (
        <div
          key={clause.heading}
          style={{ display: "flex", flexDirection: "column", gap: 3 }}
        >
          <span style={{ color: letterhead.mainColor, fontWeight: 600 }}>
            {index + 1}. {clause.heading}
          </span>
          <span style={{ lineHeight: 1.5 }}>{clause.body}</span>
        </div>
      ))}
    </div>
  );
}

/** A4 at 96 dpi: what the PDF renderer draws. */
const PAGE_WIDTH = 794;
const PAGE_HEIGHT = 1123;

/**
 * A page drawn with the letterhead and sample content, at A4 size, scaled
 * down to the column it sits in so it looks the way the PDF will.
 */
export function LetterheadPreview({
  letterhead,
  type,
}: {
  letterhead: ResolvedLetterhead;
  type: PreviewType;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const measure = () => setScale(element.clientWidth / PAGE_WIDTH);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      className="overflow-hidden rounded-md border shadow-sm"
      ref={frame}
      style={{ background: "#ffffff", height: PAGE_HEIGHT * scale }}
    >
      <link
        href={googleFontsUrl([letterhead.headingFont, letterhead.bodyFont])}
        rel="stylesheet"
      />
      <div
        data-testid="letterhead-preview"
        style={{
          color: letterhead.textColor,
          display: "flex",
          flexDirection: "column",
          fontFamily: fontStack(letterhead.bodyFont),
          height: PAGE_HEIGHT,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          width: PAGE_WIDTH,
        }}
      >
        <LetterheadHeader letterhead={letterhead} />
        <div style={{ flex: 1 }}>
          {type === "terms" ? (
            <TermsBody letterhead={letterhead} />
          ) : (
            <DocumentBody letterhead={letterhead} type={type} />
          )}
        </div>
        <LetterheadFooter letterhead={letterhead} />
      </div>
    </div>
  );
}
