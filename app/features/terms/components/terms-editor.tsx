import {
  ArrowDownIcon,
  ArrowUpIcon,
  ClipboardPasteIcon,
  PlusIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Form, href, useFetcher, useParams } from "react-router";

import type { TermsClause, TermsDraft } from "../terms";
import {
  MAX_CLAUSE_BODY,
  MAX_CLAUSE_HEADING,
  MAX_KEY_POINTS,
  MAX_TERMS_CLAUSES,
  parseTermsDocument,
} from "../terms";
import { SAVE_TERMS_INTENT } from "../terms-constants";
import { StickyActionBar } from "~/components/sticky-action-bar";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";
import { Textarea } from "~/components/ui/textarea";

type EditorClause = TermsClause & { key: string };

type ImportResult =
  | { ok: true; draft: TermsDraft & { fileName: string } }
  | { ok: false; error: string };

let nextKey = 0;
const withKey = (clause: TermsClause): EditorClause => ({
  ...clause,
  key: `clause-${nextKey++}`,
});

/**
 * Writes a set of terms: a name, key points and numbered clauses. Pasting
 * existing terms fills the clauses in one go. Saving changed wording makes a
 * new version.
 */
export function TermsEditor({
  defaults,
  errors,
  isSaving,
  submitLabel,
}: {
  defaults: { name: string; keyPoints: string; clauses: TermsClause[] };
  /** Translation keys from the server. */
  errors: string[];
  isSaving: boolean;
  submitLabel: string;
}) {
  const { t } = useTranslation("terms", { keyPrefix: "editor" });
  const { organizationSlug = "" } = useParams();
  const importUrl = href(
    "/organizations/:organizationSlug/documents/terms/import",
    {
      organizationSlug,
    },
  );
  const [clauses, setClauses] = useState<EditorClause[]>(() =>
    (defaults.clauses.length > 0
      ? defaults.clauses
      : [{ body: "", heading: "" }]
    ).map(withKey),
  );
  const [name, setName] = useState(defaults.name);
  const [keyPoints, setKeyPoints] = useState(defaults.keyPoints);
  const [pasted, setPasted] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  // What the last upload or paste brought in, to tell the member.
  const [imported, setImported] = useState<{
    clauses: number;
    keyPoints: boolean;
    leftOutIntro: boolean;
    leftOutAcceptance: boolean;
    fileName: string | null;
  } | null>(null);
  const upload = useFetcher<ImportResult>();
  const fileRef = useRef<HTMLInputElement>(null);

  const update = (key: string, changes: Partial<TermsClause>) =>
    setClauses((current) =>
      current.map((clause) =>
        clause.key === key ? { ...clause, ...changes } : clause,
      ),
    );
  const move = (index: number, offset: -1 | 1) =>
    setClauses((current) => {
      const next = [...current];
      const [clause] = next.splice(index, 1);
      if (clause) next.splice(index + offset, 0, clause);
      return next;
    });
  const remove = (key: string) =>
    setClauses((current) =>
      current.length > 1
        ? current.filter((clause) => clause.key !== key)
        : current,
    );
  const applyDraft = (draft: TermsDraft, fileName: string | null) => {
    if (draft.clauses.length === 0) return;
    setClauses(draft.clauses.slice(0, MAX_TERMS_CLAUSES).map(withKey));
    if (draft.keyPoints) setKeyPoints(draft.keyPoints);
    if (draft.name && !name.trim()) setName(draft.name.slice(0, 100));
    setImported({
      clauses: Math.min(draft.clauses.length, MAX_TERMS_CLAUSES),
      fileName,
      keyPoints: Boolean(draft.keyPoints),
      leftOutAcceptance: draft.leftOutAcceptance,
      leftOutIntro: draft.leftOutIntro,
    });
  };
  const fillFromText = () => {
    applyDraft(parseTermsDocument(pasted), null);
    setPasted("");
    setShowPaste(false);
  };

  // Fills the editor once an upload has been read. Nothing is saved yet.
  const applyRef = useRef(applyDraft);
  applyRef.current = applyDraft;
  const uploaded = upload.data;
  useEffect(() => {
    if (uploaded?.ok) {
      applyRef.current(uploaded.draft, uploaded.draft.fileName);
      if (fileRef.current) fileRef.current.value = "";
    }
  }, [uploaded]);
  const uploadError =
    upload.state === "idle" && upload.data && !upload.data.ok
      ? upload.data.error
      : null;

  return (
    <Form className="flex flex-col gap-6" method="POST">
      <input name="intent" type="hidden" value={SAVE_TERMS_INTENT} />
      <input
        name="clauses"
        type="hidden"
        value={JSON.stringify(
          clauses.map(({ heading, body }) => ({ body, heading })),
        )}
      />

      <Card>
        <CardContent className="flex flex-col gap-5">
          <Field>
            <FieldLabel htmlFor="terms-name">{t("name")}</FieldLabel>
            <Input
              autoComplete="off"
              id="terms-name"
              maxLength={100}
              name="name"
              onChange={(event) => setName(event.target.value)}
              placeholder={t("namePlaceholder")}
              required
              value={name}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="terms-key-points">{t("keyPoints")}</FieldLabel>
            <Textarea
              id="terms-key-points"
              maxLength={MAX_KEY_POINTS}
              name="keyPoints"
              onChange={(event) => setKeyPoints(event.target.value)}
              placeholder={t("keyPointsPlaceholder")}
              rows={5}
              value={keyPoints}
            />
            <FieldDescription>{t("keyPointsHint")}</FieldDescription>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("importTitle")}</CardTitle>
          <CardDescription>{t("importDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <input
              accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
              aria-label={t("uploadButton")}
              className="sr-only"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (!file) return;
                const formData = new FormData();
                formData.set("file", file);
                void upload.submit(formData, {
                  action: importUrl,
                  encType: "multipart/form-data",
                  method: "POST",
                });
              }}
              ref={fileRef}
              type="file"
            />
            <Button
              disabled={upload.state !== "idle"}
              onClick={() => fileRef.current?.click()}
              type="button"
              variant="outline"
            >
              {upload.state !== "idle" ? (
                <Spinner />
              ) : (
                <UploadIcon aria-hidden="true" />
              )}
              {upload.state !== "idle" ? t("uploading") : t("uploadButton")}
            </Button>
            {showPaste ? null : (
              <Button
                onClick={() => setShowPaste(true)}
                type="button"
                variant="ghost"
              >
                <ClipboardPasteIcon aria-hidden="true" />
                {t("pasteOpen")}
              </Button>
            )}
          </div>
          {showPaste ? (
            <>
              <Textarea
                aria-label={t("pasteTitle")}
                onChange={(event) => setPasted(event.target.value)}
                placeholder={t("pastePlaceholder")}
                rows={8}
                value={pasted}
              />
              <Button
                className="self-start"
                disabled={!pasted.trim()}
                onClick={fillFromText}
                type="button"
                variant="outline"
              >
                <ClipboardPasteIcon aria-hidden="true" />
                {t("pasteButton")}
              </Button>
            </>
          ) : null}
          <p className="text-muted-foreground text-xs">{t("importWarning")}</p>
          {uploadError ? (
            <p className="text-destructive text-sm" role="alert">
              {t(
                `importErrors.${uploadError}` as "importErrors.unsupportedType",
                { defaultValue: t("importErrors.unreadable") },
              )}
            </p>
          ) : null}
          {imported ? (
            <output className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
              {[
                imported.fileName
                  ? t("imported.fromFile", {
                      count: imported.clauses,
                      file: imported.fileName,
                    })
                  : t("imported.fromText", { count: imported.clauses }),
                imported.keyPoints ? t("imported.keyPoints") : null,
                imported.leftOutIntro ? t("imported.leftOutIntro") : null,
                imported.leftOutAcceptance
                  ? t("imported.leftOutAcceptance")
                  : null,
                t("imported.check"),
              ]
                .filter(Boolean)
                .join(" ")}
            </output>
          ) : null}
        </CardContent>
      </Card>

      <section aria-labelledby="terms-clauses" className="flex flex-col gap-3">
        <h2 className="font-semibold text-lg" id="terms-clauses">
          {t("clauses", { count: clauses.length })}
        </h2>
        <ol className="flex flex-col gap-3">
          {clauses.map((clause, index) => (
            <li key={clause.key}>
              <Card className="gap-3 py-4">
                <CardContent className="flex flex-col gap-3 px-4">
                  <div className="flex items-center gap-2">
                    <span className="w-6 shrink-0 text-right font-medium text-muted-foreground text-sm tabular-nums">
                      {index + 1}.
                    </span>
                    <Input
                      aria-label={t("clauseHeading", { number: index + 1 })}
                      maxLength={MAX_CLAUSE_HEADING}
                      onChange={(event) =>
                        update(clause.key, { heading: event.target.value })
                      }
                      placeholder={t("headingPlaceholder")}
                      value={clause.heading}
                    />
                    <Button
                      aria-label={t("moveUp", { number: index + 1 })}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                      size="icon"
                      type="button"
                      variant="ghost"
                    >
                      <ArrowUpIcon aria-hidden="true" />
                    </Button>
                    <Button
                      aria-label={t("moveDown", { number: index + 1 })}
                      disabled={index === clauses.length - 1}
                      onClick={() => move(index, 1)}
                      size="icon"
                      type="button"
                      variant="ghost"
                    >
                      <ArrowDownIcon aria-hidden="true" />
                    </Button>
                    <Button
                      aria-label={t("remove", { number: index + 1 })}
                      disabled={clauses.length === 1}
                      onClick={() => remove(clause.key)}
                      size="icon"
                      type="button"
                      variant="ghost"
                    >
                      <Trash2Icon aria-hidden="true" />
                    </Button>
                  </div>
                  <Textarea
                    aria-label={t("clauseBody", { number: index + 1 })}
                    className="sm:ml-8 sm:w-[calc(100%-2rem)]"
                    maxLength={MAX_CLAUSE_BODY}
                    onChange={(event) =>
                      update(clause.key, { body: event.target.value })
                    }
                    placeholder={t("bodyPlaceholder")}
                    rows={4}
                    value={clause.body}
                  />
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>
        <Button
          className="self-start"
          disabled={clauses.length >= MAX_TERMS_CLAUSES}
          onClick={() =>
            setClauses((current) => [
              ...current,
              withKey({ body: "", heading: "" }),
            ])
          }
          type="button"
          variant="outline"
        >
          <PlusIcon aria-hidden="true" />
          {t("addClause")}
        </Button>
      </section>

      <StickyActionBar>
        <Button
          disabled={isSaving}
          name="intent"
          type="submit"
          value={SAVE_TERMS_INTENT}
        >
          {isSaving ? <Spinner /> : null}
          {submitLabel}
        </Button>
        {errors.length > 0 ? (
          <ul
            className="min-w-0 flex-1 list-disc pl-5 text-destructive text-sm"
            role="alert"
          >
            {errors.map((error) => (
              <li key={error}>
                {t(error.replace("terms:editor.", "") as "errors.generic")}
              </li>
            ))}
          </ul>
        ) : (
          <p className="min-w-0 flex-1 text-muted-foreground text-xs">
            {t("versionNote")}
          </p>
        )}
      </StickyActionBar>
    </Form>
  );
}
