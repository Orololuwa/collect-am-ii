import {
  ArrowDownIcon,
  ArrowUpIcon,
  ClipboardPasteIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Form } from "react-router";

import type { TermsClause } from "../terms";
import {
  MAX_CLAUSE_BODY,
  MAX_CLAUSE_HEADING,
  MAX_KEY_POINTS,
  MAX_TERMS_CLAUSES,
  parseTermsText,
} from "../terms";
import { SAVE_TERMS_INTENT } from "../terms-constants";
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
  const [clauses, setClauses] = useState<EditorClause[]>(() =>
    (defaults.clauses.length > 0
      ? defaults.clauses
      : [{ body: "", heading: "" }]
    ).map(withKey),
  );
  const [pasted, setPasted] = useState("");
  const [showPaste, setShowPaste] = useState(defaults.clauses.length === 0);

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
  const fillFromText = () => {
    const parsed = parseTermsText(pasted);
    if (parsed.length === 0) return;
    setClauses(parsed.slice(0, MAX_TERMS_CLAUSES).map(withKey));
    setPasted("");
    setShowPaste(false);
  };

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
              defaultValue={defaults.name}
              id="terms-name"
              maxLength={100}
              name="name"
              placeholder={t("namePlaceholder")}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="terms-key-points">{t("keyPoints")}</FieldLabel>
            <Textarea
              defaultValue={defaults.keyPoints}
              id="terms-key-points"
              maxLength={MAX_KEY_POINTS}
              name="keyPoints"
              placeholder={t("keyPointsPlaceholder")}
              rows={5}
            />
            <FieldDescription>{t("keyPointsHint")}</FieldDescription>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("pasteTitle")}</CardTitle>
          <CardDescription>{t("pasteDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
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
              <p className="text-muted-foreground text-xs">
                {t("pasteWarning")}
              </p>
            </>
          ) : (
            <Button
              className="self-start"
              onClick={() => setShowPaste(true)}
              type="button"
              variant="outline"
            >
              <ClipboardPasteIcon aria-hidden="true" />
              {t("pasteOpen")}
            </Button>
          )}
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

      {errors.length > 0 ? (
        <ul className="list-disc pl-5 text-destructive text-sm" role="alert">
          {errors.map((error) => (
            <li key={error}>
              {t(error.replace("terms:editor.", "") as "errors.generic")}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          disabled={isSaving}
          name="intent"
          type="submit"
          value={SAVE_TERMS_INTENT}
        >
          {isSaving ? <Spinner /> : null}
          {submitLabel}
        </Button>
        <p className="text-muted-foreground text-sm">{t("versionNote")}</p>
      </div>
    </Form>
  );
}
