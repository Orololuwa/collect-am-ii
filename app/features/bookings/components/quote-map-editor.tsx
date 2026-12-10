import { PlusIcon, Trash2Icon } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";

import type { BookingQuestion } from "../booking-fields";
import type { QuoteRule } from "../booking-quote";
import { MAX_QUOTE_RULES } from "../booking-quote";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "~/components/ui/field";
import { Input, inputClassName } from "~/components/ui/input";
import { minorUnitsToMajorString } from "~/features/products/products-format";
import { cn } from "~/lib/utils";

type Product = {
  id: string;
  name: string;
  unit: string;
  unitPriceMinor: number;
  currency: string;
};

type Kind = QuoteRule["kind"];

/** A rule as it's being edited: any field may still be empty. */
type DraftRule = {
  key: string;
  kind: Kind;
  itemId: string;
  text: string;
  time: string;
  productId: string;
};

function toDraft(rule: QuoteRule, index: number): DraftRule {
  return {
    itemId: rule.kind === "after" ? "" : rule.itemId,
    key: `saved-${index}`,
    kind: rule.kind,
    productId: rule.productId,
    text: rule.kind === "answer" ? rule.text : "",
    time: rule.kind === "after" ? rule.time : "19:00",
  };
}

/** The finished rule, or null while something is missing. */
function toRule(draft: DraftRule): QuoteRule | null {
  if (!draft.productId) return null;
  switch (draft.kind) {
    case "answer":
      return draft.itemId && draft.text.trim()
        ? {
            itemId: draft.itemId,
            kind: "answer",
            productId: draft.productId,
            text: draft.text.trim(),
          }
        : null;
    case "count":
      return draft.itemId
        ? { itemId: draft.itemId, kind: "count", productId: draft.productId }
        : null;
    case "after":
      return /^([01]\d|2[0-3]):[0-5]\d$/.test(draft.time)
        ? { kind: "after", productId: draft.productId, time: draft.time }
        : null;
  }
}

const selectClassName = cn(inputClassName, "read-only:opacity-100");

/**
 * The pricing card on a connected form: rules that turn answers into lines,
 * and the caution. Posts as JSON in `quoteMap` with the rest of the form.
 */
export function QuoteMapEditor({
  caution: savedCaution,
  currency,
  products,
  questions,
  rules: savedRules,
  suggestions,
}: {
  caution: string;
  currency: string;
  products: Product[];
  questions: BookingQuestion[];
  rules: QuoteRule[];
  suggestions: Record<string, string[]>;
}) {
  const { t, i18n } = useTranslation("bookings", {
    keyPrefix: "forms.quoteMap",
  });
  const id = useId();
  const [rules, setRules] = useState<DraftRule[]>(() =>
    savedRules.map(toDraft),
  );
  const [caution, setCaution] = useState(savedCaution);
  const [nextKey, setNextKey] = useState(0);

  const price = (product: Product) =>
    new Intl.NumberFormat(i18n.language, {
      currency: product.currency,
      currencyDisplay: "narrowSymbol",
      maximumFractionDigits: 0,
      style: "currency",
    }).format(
      Number(minorUnitsToMajorString(product.unitPriceMinor, product.currency)),
    );
  const update = (key: string, changes: Partial<DraftRule>) =>
    setRules((current) =>
      current.map((rule) =>
        rule.key === key ? { ...rule, ...changes } : rule,
      ),
    );
  const addRule = () => {
    setRules((current) => [
      ...current,
      {
        itemId: "",
        key: `new-${nextKey}`,
        kind: "answer",
        productId: "",
        text: "",
        time: "19:00",
      },
    ]);
    setNextKey((key) => key + 1);
  };

  const value = JSON.stringify({
    caution: caution.trim(),
    rules: rules.flatMap((rule) => toRule(rule) ?? []),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <input name="quoteMap" type="hidden" value={value} />
        {products.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("noProducts")}</p>
        ) : null}

        {rules.length === 0 ? (
          <p className="rounded-lg border border-dashed p-4 text-center text-muted-foreground text-sm">
            {t("empty")}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {rules.map((rule, index) => {
              const prefix = `${id}-${rule.key}`;
              const complete = toRule(rule) !== null;
              return (
                <li
                  aria-label={t("ruleLabel", { number: index + 1 })}
                  className="flex flex-col gap-3 rounded-lg border p-3"
                  key={rule.key}
                >
                  <div className="grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
                    <Field>
                      <FieldLabel htmlFor={`${prefix}-kind`}>
                        {t("when")}
                      </FieldLabel>
                      <select
                        className={selectClassName}
                        id={`${prefix}-kind`}
                        onChange={(event) =>
                          update(rule.key, {
                            kind: event.target.value as Kind,
                          })
                        }
                        value={rule.kind}
                      >
                        <option value="answer">{t("kinds.answer")}</option>
                        <option value="count">{t("kinds.count")}</option>
                        <option value="after">{t("kinds.after")}</option>
                      </select>
                    </Field>
                    {rule.kind === "after" ? (
                      <Field>
                        <FieldLabel htmlFor={`${prefix}-time`}>
                          {t("time")}
                        </FieldLabel>
                        <Input
                          id={`${prefix}-time`}
                          onChange={(event) =>
                            update(rule.key, { time: event.target.value })
                          }
                          type="time"
                          value={rule.time}
                        />
                      </Field>
                    ) : (
                      <Field>
                        <FieldLabel htmlFor={`${prefix}-question`}>
                          {t("question")}
                        </FieldLabel>
                        <select
                          className={selectClassName}
                          id={`${prefix}-question`}
                          onChange={(event) =>
                            update(rule.key, { itemId: event.target.value })
                          }
                          value={rule.itemId}
                        >
                          <option value="">{t("pickQuestion")}</option>
                          {questions.map((question) => (
                            <option
                              key={question.itemId}
                              value={question.itemId}
                            >
                              {question.question}
                            </option>
                          ))}
                        </select>
                      </Field>
                    )}
                  </div>

                  {rule.kind === "answer" ? (
                    <Field>
                      <FieldLabel htmlFor={`${prefix}-text`}>
                        {t("text")}
                      </FieldLabel>
                      <Input
                        autoComplete="off"
                        id={`${prefix}-text`}
                        list={`${prefix}-suggestions`}
                        maxLength={200}
                        onChange={(event) =>
                          update(rule.key, { text: event.target.value })
                        }
                        placeholder={t("textPlaceholder")}
                        value={rule.text}
                      />
                      <datalist id={`${prefix}-suggestions`}>
                        {(suggestions[rule.itemId] ?? []).map((answer) => (
                          <option key={answer} value={answer} />
                        ))}
                      </datalist>
                    </Field>
                  ) : null}

                  <div className="flex flex-wrap items-end gap-3">
                    <Field className="min-w-0 flex-1">
                      <FieldLabel htmlFor={`${prefix}-product`}>
                        {rule.kind === "count"
                          ? t("productEach")
                          : t("product")}
                      </FieldLabel>
                      <select
                        className={selectClassName}
                        id={`${prefix}-product`}
                        onChange={(event) =>
                          update(rule.key, { productId: event.target.value })
                        }
                        value={rule.productId}
                      >
                        <option value="">{t("pickProduct")}</option>
                        {products.map((product) => (
                          <option key={product.id} value={product.id}>
                            {`${product.name} · ${price(product)}`}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Button
                      aria-label={t("remove", { number: index + 1 })}
                      onClick={() =>
                        setRules((current) =>
                          current.filter((other) => other.key !== rule.key),
                        )
                      }
                      size="icon"
                      type="button"
                      variant="ghost"
                    >
                      <Trash2Icon aria-hidden="true" />
                    </Button>
                  </div>
                  {complete ? null : (
                    <p className="text-muted-foreground text-xs">
                      {t("incomplete")}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <div>
          <Button
            disabled={rules.length >= MAX_QUOTE_RULES || products.length === 0}
            onClick={addRule}
            size="sm"
            type="button"
            variant="outline"
          >
            <PlusIcon aria-hidden="true" />
            {t("add")}
          </Button>
        </div>

        <Field className="sm:max-w-xs">
          <FieldLabel htmlFor={`${id}-caution`}>
            {t("caution", { currency })}
          </FieldLabel>
          <Input
            id={`${id}-caution`}
            inputMode="decimal"
            onChange={(event) => setCaution(event.target.value)}
            placeholder="50000"
            value={caution}
          />
          <FieldDescription>{t("cautionHint")}</FieldDescription>
        </Field>
      </CardContent>
    </Card>
  );
}
