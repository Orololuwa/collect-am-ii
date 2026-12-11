import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Hr,
  Html,
  Img,
  Preview,
  Row,
  Section,
  Text,
} from "@react-email/components";
import type { CSSProperties, ReactNode } from "react";
import { createContext, useContext } from "react";

/** The app's primary colour, as hex for email clients. */
export const EMAIL_PRIMARY = "#f44250";

const LOGO_URL =
  "https://res.cloudinary.com/df1fw15ei/image/upload/v1793261538/CollectAm/app-assets/collectam-logo-email_abjxmi.png";

const colors = {
  border: "#e7e7ea",
  faint: "#a1a1aa",
  muted: "#52525b",
  page: "#f6f6f7",
  subtle: "#71717a",
  text: "#18181b",
};

const fontFamily =
  "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

/** The business an email is sent on behalf of. */
export type EmailSender = {
  name: string;
  /** The organization's logo; left out when it isn't a full https address. */
  logoUrl?: string | null;
  /** The business's main colour for buttons, when white text reads on it. */
  accentColor?: string | null;
};

/** The button colour: the business's, else the app's. */
const ButtonColor = createContext(EMAIL_PRIMARY);

/** Only absolute https images load in email clients. */
function usableLogo(url: string | null | undefined) {
  return url && /^https:\/\//i.test(url) ? url : null;
}

/** "Mascot 'N' Momentz" → "MM", for businesses without a logo. */
function initials(name: string) {
  const letters = name
    .split(/\s+/)
    .map((word) => word.replace(/[^\p{L}\p{N}]/gu, "")[0])
    .filter(Boolean);
  return (letters.slice(0, 2).join("") || "?").toUpperCase();
}

function HeaderMark({
  name,
  logoUrl,
}: {
  name: string;
  logoUrl: string | null;
}) {
  return (
    <Section style={{ marginBottom: "24px" }}>
      <Row>
        <Column style={{ width: "52px" }}>
          {logoUrl ? (
            <Img
              alt=""
              height="40"
              src={logoUrl}
              style={{
                borderRadius: "10px",
                display: "block",
                objectFit: "contain",
              }}
              width="40"
            />
          ) : (
            <Text
              style={{
                backgroundColor: colors.text,
                borderRadius: "10px",
                color: "#ffffff",
                fontSize: "15px",
                fontWeight: 600,
                height: "40px",
                lineHeight: "40px",
                margin: 0,
                textAlign: "center",
                width: "40px",
              }}
            >
              {initials(name)}
            </Text>
          )}
        </Column>
        <Column>
          <Text
            style={{
              color: colors.text,
              fontSize: "17px",
              fontWeight: 600,
              margin: 0,
            }}
          >
            {name}
          </Text>
        </Column>
      </Row>
    </Section>
  );
}

/** "Powered by", then the app's logo and name, under a business's email. */
function PoweredBy({ appName }: { appName: string }) {
  return (
    <Section style={{ marginTop: "24px", textAlign: "center" }}>
      <Text
        style={{ color: colors.faint, fontSize: "11px", margin: "0 0 6px" }}
      >
        Powered by
      </Text>
      <table
        align="center"
        cellPadding={0}
        cellSpacing={0}
        role="presentation"
        style={{ margin: "0 auto" }}
      >
        <tbody>
          <tr>
            <td style={{ paddingRight: "6px", verticalAlign: "middle" }}>
              <Img
                alt=""
                height="20"
                src={LOGO_URL}
                style={{ borderRadius: "5px", display: "block" }}
                width="20"
              />
            </td>
            <td style={{ verticalAlign: "middle" }}>
              <Text
                style={{
                  color: colors.muted,
                  fontSize: "13px",
                  fontWeight: 600,
                  margin: 0,
                }}
              >
                {appName}
              </Text>
            </td>
          </tr>
        </tbody>
      </table>
    </Section>
  );
}

/**
 * The frame every email the app sends sits in: a logo, a white card for the
 * content and a short footer. Emails a business sends its customers pass
 * `sender`: its logo and name go at the top, and "Powered by" the app at the
 * bottom.
 */
export function EmailLayout({
  preview,
  appName,
  footer,
  sender,
  children,
}: {
  /** The line inboxes show next to the subject. */
  preview: string;
  appName: string;
  footer?: ReactNode;
  /** The business the email is from, when it isn't from the app itself. */
  sender?: EmailSender;
  children: ReactNode;
}) {
  return (
    <ButtonColor.Provider value={sender?.accentColor || EMAIL_PRIMARY}>
      <Html dir="ltr" lang="en">
        <Head />
        <Preview>{preview}</Preview>
        <Body
          style={{
            backgroundColor: colors.page,
            fontFamily,
            margin: 0,
            padding: "32px 12px",
          }}
        >
          <Container
            style={{
              backgroundColor: "#ffffff",
              border: `1px solid ${colors.border}`,
              borderRadius: "12px",
              maxWidth: "520px",
              padding: "32px",
            }}
          >
            {sender ? (
              <HeaderMark
                logoUrl={usableLogo(sender.logoUrl)}
                name={sender.name}
              />
            ) : (
              <HeaderMark logoUrl={LOGO_URL} name={appName} />
            )}

            {children}

            {footer ? (
              <>
                <Hr
                  style={{ borderColor: colors.border, margin: "24px 0 16px" }}
                />
                <Text
                  style={{
                    color: colors.faint,
                    fontSize: "12px",
                    lineHeight: "18px",
                    margin: 0,
                  }}
                >
                  {footer}
                </Text>
              </>
            ) : null}
            {sender ? <PoweredBy appName={appName} /> : null}
          </Container>
        </Body>
      </Html>
    </ButtonColor.Provider>
  );
}

export function EmailHeading({ children }: { children: ReactNode }) {
  return (
    <Text
      style={{
        color: colors.text,
        fontSize: "20px",
        fontWeight: 600,
        lineHeight: "28px",
        margin: "0 0 8px",
      }}
    >
      {children}
    </Text>
  );
}

export function EmailText({
  children,
  muted = false,
  style,
}: {
  children: ReactNode;
  muted?: boolean;
  style?: CSSProperties;
}) {
  return (
    <Text
      style={{
        color: muted ? colors.muted : colors.text,
        fontSize: muted ? "14px" : "15px",
        lineHeight: muted ? "22px" : "24px",
        margin: "0 0 12px",
        ...style,
      }}
    >
      {children}
    </Text>
  );
}

/** A label and a big figure on a grey panel, e.g. the total. */
export function EmailHighlight({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <Section
      style={{
        backgroundColor: colors.page,
        borderRadius: "10px",
        margin: "8px 0 24px",
        padding: "16px 20px",
      }}
    >
      <Text style={{ color: colors.subtle, fontSize: "13px", margin: 0 }}>
        {label}
      </Text>
      <Text
        style={{
          color: colors.text,
          fontSize: "24px",
          fontWeight: 600,
          margin: "4px 0 0",
        }}
      >
        {value}
      </Text>
    </Section>
  );
}

/** The email's main action, with the plain link underneath for clients that drop buttons. */
export function EmailButton({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  const backgroundColor = useContext(ButtonColor);
  return (
    <Button
      href={href}
      style={{
        backgroundColor,
        borderRadius: "10px",
        color: "#ffffff",
        display: "block",
        fontSize: "15px",
        fontWeight: 600,
        margin: "8px 0 20px",
        padding: "12px 20px",
        textAlign: "center",
        textDecoration: "none",
      }}
    >
      {children}
    </Button>
  );
}
