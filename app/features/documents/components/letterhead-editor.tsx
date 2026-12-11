import type { SubmissionResult } from "@conform-to/react/future";
import { useForm } from "@conform-to/react/future";
import { coerceFormValue } from "@conform-to/zod/v4/future";
import { ImageIcon, TriangleAlertIcon, UploadIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Form, useNavigation } from "react-router";

import type {
  LetterheadHeaderStyle,
  LetterheadOrganization,
  LetterheadSettings,
} from "../letterhead";
import {
  colorWarnings,
  LETTERHEAD_FONTS,
  LETTERHEAD_HEADER_STYLES,
  LETTERHEAD_LOGO_SIZES,
  normalizeHex,
  resolveLetterhead,
} from "../letterhead";
import {
  letterheadFormSchema,
  MAX_LOGO_BYTES,
  SAVE_LETTERHEAD_INTENT,
} from "../letterhead-schemas";
import { useLogoColors } from "../logo-colors";
import type { PreviewType } from "./letterhead-preview";
import { LetterheadPreview, PREVIEW_TYPES } from "./letterhead-preview";
import { StickyActionBar } from "~/components/sticky-action-bar";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "~/components/ui/field";
import { Input, inputClassName } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";

type ColorKey = "mainColor" | "accentColor" | "textColor";
type TextKey =
  | "displayName"
  | "tagline"
  | "address"
  | "phone"
  | "email"
  | "website"
  | "instagram"
  | "registrationNumber"
  | "footerText";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-b pb-6 last:border-b-0">
      <h2 className="font-semibold text-base">{title}</h2>
      {children}
    </section>
  );
}

/** A colour picker paired with its hex value, which is what's submitted. */
function ColorField({
  name,
  label,
  hint,
  value,
  onChange,
  errors,
  follows,
}: {
  name: ColorKey;
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  errors?: string[];
  /** Lets "" stand for another colour, such as the accent following the main. */
  follows?: { label: string; value: string };
}) {
  const id = useId();
  const following = Boolean(follows) && !value;
  const shown = following ? (follows?.value ?? "") : value;
  const valid = normalizeHex(shown);
  return (
    <Field data-invalid={errors?.length ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="flex items-center gap-2">
        <input
          aria-label={label}
          className="h-9 w-11 shrink-0 cursor-pointer rounded-md border bg-transparent p-1 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={following}
          onChange={(event) => onChange(event.target.value)}
          type="color"
          value={valid ?? "#000000"}
        />
        <Input
          autoComplete="off"
          className="font-mono uppercase"
          disabled={following}
          id={id}
          maxLength={7}
          name={following ? undefined : name}
          onChange={(event) => onChange(event.target.value)}
          spellCheck={false}
          value={shown}
        />
        {following ? <input name={name} type="hidden" value="" /> : null}
      </div>
      {follows ? (
        <div className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={following}
            id={`${id}-follows`}
            onCheckedChange={(checked) =>
              onChange(checked === true ? "" : follows.value)
            }
          />
          <label htmlFor={`${id}-follows`}>{follows.label}</label>
        </div>
      ) : null}
      <FieldDescription>{hint}</FieldDescription>
      <FieldError errors={errors} />
    </Field>
  );
}

export function LetterheadEditor({
  settings,
  organization,
  saved,
  lastResult,
}: {
  settings: LetterheadSettings;
  organization: LetterheadOrganization;
  saved: boolean;
  lastResult?: SubmissionResult;
}) {
  const { t } = useTranslation("documents", { keyPrefix: "letterhead" });
  const navigation = useNavigation();
  const saving =
    navigation.state !== "idle" &&
    navigation.formData?.get("intent") === SAVE_LETTERHEAD_INTENT;
  const { form, fields } = useForm(coerceFormValue(letterheadFormSchema), {
    lastResult,
  });

  const [values, setValues] = useState(settings);
  const [previewType, setPreviewType] = useState<PreviewType>("invoice");
  const [logoSource, setLogoSource] = useState<"keep" | "organization">("keep");
  const [uploadUrl, setUploadUrl] = useState<string | null>(null);
  useEffect(() => {
    // A new save brings new settings; start again from them.
    setValues(settings);
    setLogoSource("keep");
    setUploadUrl(null);
  }, [settings]);
  useEffect(
    () => () => {
      if (uploadUrl) URL.revokeObjectURL(uploadUrl);
    },
    [uploadUrl],
  );

  const set = <Key extends keyof LetterheadSettings>(
    key: Key,
    value: LetterheadSettings[Key],
  ) => setValues((current) => ({ ...current, [key]: value }));

  const shownLogoUrl =
    uploadUrl ?? (logoSource === "organization" ? "" : values.logoUrl);
  const previewSettings = useMemo(
    () => ({
      ...values,
      accentColor: values.accentColor
        ? (normalizeHex(values.accentColor) ?? settings.accentColor)
        : "",
      logoUrl: shownLogoUrl,
      mainColor: normalizeHex(values.mainColor) ?? settings.mainColor,
      textColor: normalizeHex(values.textColor) ?? settings.textColor,
    }),
    [values, shownLogoUrl, settings],
  );
  const letterhead = resolveLetterhead(previewSettings, organization);
  const warnings = colorWarnings(previewSettings);
  const logoColors = useLogoColors(letterhead.logo);

  const errorsOf = (name: string) =>
    (fields as Record<string, { errors?: string[] }>)[name]?.errors;
  const textField = (
    name: TextKey,
    label: string,
    options: {
      placeholder?: string;
      type?: string;
      inputMode?: "tel" | "url" | "email";
    } = {},
  ) => (
    <Field data-invalid={errorsOf(name)?.length ? true : undefined}>
      <FieldLabel htmlFor={`letterhead-${name}`}>{label}</FieldLabel>
      <Input
        autoComplete="off"
        id={`letterhead-${name}`}
        inputMode={options.inputMode}
        name={name}
        onChange={(event) => set(name, event.target.value)}
        placeholder={options.placeholder}
        type={options.type ?? "text"}
        value={values[name]}
      />
      <FieldError errors={errorsOf(name)} />
    </Field>
  );

  return (
    <Form
      className="flex flex-col gap-6"
      encType="multipart/form-data"
      method="POST"
      {...form.props}
    >
      <input name="intent" type="hidden" value={SAVE_LETTERHEAD_INTENT} />
      <input name="logoSource" type="hidden" value={logoSource} />
      {saved ? null : (
        <p className="rounded-lg border border-dashed p-3 text-muted-foreground text-sm">
          {t("notSavedYet")}
        </p>
      )}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Section title={t("sections.identity")}>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex h-16 w-28 shrink-0 items-center justify-center rounded-md border bg-white p-2">
                {letterhead.logo ? (
                  <img
                    alt=""
                    className="max-h-full max-w-full object-contain"
                    src={letterhead.logo}
                  />
                ) : (
                  <ImageIcon
                    aria-hidden="true"
                    className="size-6 text-muted-foreground"
                  />
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2 text-sm">
                <p className="text-muted-foreground">
                  {uploadUrl || (values.logoUrl && logoSource === "keep")
                    ? t("logo.custom")
                    : organization.imageUrl
                      ? t("logo.organization")
                      : t("logo.none")}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm" variant="outline">
                    <label className="cursor-pointer">
                      <UploadIcon aria-hidden="true" />
                      {t("logo.upload")}
                      <input
                        accept="image/png,image/jpeg,image/gif,image/webp"
                        className="sr-only"
                        name="logo"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (!file || file.size > MAX_LOGO_BYTES) {
                            setUploadUrl(null);
                            return;
                          }
                          setUploadUrl(URL.createObjectURL(file));
                          setLogoSource("keep");
                        }}
                        type="file"
                      />
                    </label>
                  </Button>
                  {(values.logoUrl && logoSource === "keep") || uploadUrl ? (
                    <Button
                      onClick={(event) => {
                        const input = event.currentTarget
                          .closest("form")
                          ?.querySelector<HTMLInputElement>(
                            'input[name="logo"]',
                          );
                        if (input) input.value = "";
                        setUploadUrl(null);
                        setLogoSource("organization");
                      }}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      {t("logo.useOrganization")}
                    </Button>
                  ) : null}
                </div>
                <p className="text-muted-foreground text-xs">
                  {t("logo.hint")}
                </p>
                <FieldError errors={errorsOf("logo")} />
              </div>
            </div>
            <Field>
              <FieldLabel htmlFor="letterhead-logoSize">
                {t("logo.size")}
              </FieldLabel>
              <select
                className={cn(
                  inputClassName,
                  "read-only:opacity-100 sm:max-w-48",
                )}
                id="letterhead-logoSize"
                name="logoSize"
                onChange={(event) =>
                  set(
                    "logoSize",
                    event.target.value as LetterheadSettings["logoSize"],
                  )
                }
                value={values.logoSize}
              >
                {LETTERHEAD_LOGO_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {t(`logo.sizes.${size}`)}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {textField("displayName", t("displayName"), {
                placeholder: organization.name,
              })}
              {textField("tagline", t("tagline"), {
                placeholder: t("taglinePlaceholder"),
              })}
            </div>
          </Section>

          <Section title={t("sections.colors")}>
            <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              <ColorField
                errors={errorsOf("mainColor")}
                hint={t("colors.mainHint")}
                label={t("colors.main")}
                name="mainColor"
                onChange={(value) => set("mainColor", value)}
                value={values.mainColor}
              />
              <ColorField
                errors={errorsOf("accentColor")}
                follows={{
                  label: t("colors.sameAsMain"),
                  value: normalizeHex(values.mainColor) ?? settings.mainColor,
                }}
                hint={t("colors.accentHint")}
                label={t("colors.accent")}
                name="accentColor"
                onChange={(value) => set("accentColor", value)}
                value={values.accentColor}
              />
              <ColorField
                errors={errorsOf("textColor")}
                hint={t("colors.textHint")}
                label={t("colors.text")}
                name="textColor"
                onChange={(value) => set("textColor", value)}
                value={values.textColor}
              />
            </div>
            {logoColors.status === "ready" ? (
              <div className="flex flex-col gap-2">
                <p className="font-medium text-sm">{t("colors.fromLogo")}</p>
                <div className="flex flex-wrap gap-2">
                  {logoColors.colors.map((color) => (
                    <button
                      aria-label={color}
                      className={cn(
                        "size-9 rounded-full border-2 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2",
                        normalizeHex(values.mainColor) === color
                          ? "border-foreground"
                          : "border-transparent",
                      )}
                      key={color}
                      onClick={() => set("mainColor", color)}
                      style={{ background: color }}
                      title={color}
                      type="button"
                    />
                  ))}
                </div>
                <p className="text-muted-foreground text-xs">
                  {t("colors.fromLogoHint")}
                </p>
              </div>
            ) : logoColors.status === "failed" ? (
              <p className="text-muted-foreground text-xs">
                {t("colors.fromLogoFailed")}
              </p>
            ) : null}
            {warnings.map((warning) => (
              <p
                className="flex items-start gap-2 text-amber-700 text-sm dark:text-amber-400"
                key={warning}
              >
                <TriangleAlertIcon
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0"
                />
                {t(`colors.warnings.${warning}`)}
              </p>
            ))}
          </Section>

          <Section title={t("sections.fonts")}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {(["headingFont", "bodyFont"] as const).map((name) => (
                <Field key={name}>
                  <FieldLabel htmlFor={`letterhead-${name}`}>
                    {name === "headingFont"
                      ? t("fonts.heading")
                      : t("fonts.body")}
                  </FieldLabel>
                  <select
                    className={cn(inputClassName, "read-only:opacity-100")}
                    id={`letterhead-${name}`}
                    name={name}
                    onChange={(event) => set(name, event.target.value)}
                    value={values[name]}
                  >
                    {LETTERHEAD_FONTS.map((font) => (
                      <option key={font.family} value={font.family}>
                        {font.family}
                      </option>
                    ))}
                  </select>
                  <FieldError errors={errorsOf(name)} />
                </Field>
              ))}
            </div>
          </Section>

          <Section title={t("sections.details")}>
            <p className="-mt-2 text-muted-foreground text-sm">
              {t("details.hint")}
            </p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {textField("address", t("details.address"))}
              {textField("phone", t("details.phone"), { inputMode: "tel" })}
              {textField("email", t("details.email"), {
                inputMode: "email",
                placeholder: organization.billingEmail,
              })}
              {textField("website", t("details.website"), { inputMode: "url" })}
              {textField("instagram", t("details.instagram"), {
                placeholder: "@yourbusiness",
              })}
              {textField("registrationNumber", t("details.registrationNumber"))}
            </div>
          </Section>

          <Section title={t("sections.header")}>
            <fieldset className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              <legend className="sr-only">{t("sections.header")}</legend>
              {LETTERHEAD_HEADER_STYLES.map((style) => (
                <label
                  className={cn(
                    "flex cursor-pointer flex-col gap-1 rounded-lg border p-3 text-sm transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
                    values.headerStyle === style
                      ? "border-primary bg-primary/5"
                      : "hover:bg-muted/50",
                  )}
                  key={style}
                >
                  <input
                    checked={values.headerStyle === style}
                    className="sr-only"
                    name="headerStyle"
                    onChange={() =>
                      set("headerStyle", style as LetterheadHeaderStyle)
                    }
                    type="radio"
                    value={style}
                  />
                  <span className="font-medium">
                    {t(`header.styles.${style}`)}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {t(`header.descriptions.${style}`)}
                  </span>
                </label>
              ))}
            </fieldset>
            <p className="text-muted-foreground text-xs">{t("header.hint")}</p>
          </Section>

          <Section title={t("sections.footer")}>
            {textField("footerText", t("footer.text"), {
              placeholder: t("footer.textPlaceholder"),
            })}
            {(["footerContact", "pageNumbers"] as const).map((name) => (
              <div className="flex items-center gap-3 text-sm" key={name}>
                <Checkbox
                  checked={values[name]}
                  id={`letterhead-${name}`}
                  name={name}
                  onCheckedChange={(checked) => set(name, checked === true)}
                />
                <label htmlFor={`letterhead-${name}`}>
                  {name === "footerContact"
                    ? t("footer.contact")
                    : t("footer.pageNumbers")}
                </label>
              </div>
            ))}
          </Section>
        </div>

        <div className="min-w-0">
          <div className="flex flex-col gap-3 lg:sticky lg:top-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-base">{t("preview.label")}</h2>
              <fieldset className="flex flex-wrap gap-1">
                <legend className="sr-only">{t("preview.label")}</legend>
                {PREVIEW_TYPES.map((type) => (
                  <Button
                    aria-pressed={previewType === type}
                    key={type}
                    onClick={() => setPreviewType(type)}
                    size="sm"
                    type="button"
                    variant={previewType === type ? "secondary" : "ghost"}
                  >
                    {t(`preview.types.${type}`)}
                  </Button>
                ))}
              </fieldset>
            </div>
            <LetterheadPreview letterhead={letterhead} type={previewType} />
            <p className="text-muted-foreground text-xs">{t("preview.hint")}</p>
          </div>
        </div>
      </div>

      <StickyActionBar>
        <Button disabled={saving} type="submit">
          {saving ? <Spinner /> : null}
          {saving ? t("saving") : t("save")}
        </Button>
      </StickyActionBar>
    </Form>
  );
}
