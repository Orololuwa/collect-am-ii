import {
  FileTextIcon,
  Loader2Icon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { href, useFetcher } from "react-router";

import { Button } from "~/components/ui/button";

type DocumentSummary = {
  id: string;
  title: string;
  fileName: string;
  pageCount: number;
  sizeBytes: number;
  characters: number;
  createdAt: string;
};

type UploadData =
  | { ok: true; document: { id: string; title: string } }
  | { ok: false; error: string };

const UPLOAD_ERRORS = [
  "invalidUpload",
  "noText",
  "tooLarge",
  "tooLong",
  "tooMany",
  "unreadable",
  "unsupportedType",
] as const;
type UploadError = (typeof UPLOAD_ERRORS)[number];

function isUploadError(error: string): error is UploadError {
  return (UPLOAD_ERRORS as readonly string[]).includes(error);
}

function DocumentRow({
  document,
  organizationSlug,
  onRemoved,
}: {
  document: DocumentSummary;
  organizationSlug: string;
  onRemoved: () => void;
}) {
  const { t } = useTranslation("assistant", { keyPrefix: "documents" });
  const remove = useFetcher<{ ok: boolean }>();
  const removed = remove.data?.ok;
  const onRemovedRef = useRef(onRemoved);
  onRemovedRef.current = onRemoved;
  useEffect(() => {
    if (removed) onRemovedRef.current();
  }, [removed]);
  const size =
    document.pageCount > 0
      ? t("pages", { count: document.pageCount })
      : t("kilobytes", {
          count: Math.max(1, Math.round(document.sizeBytes / 1024)),
        });

  return (
    <li className="flex items-start justify-between gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
      <div className="flex min-w-0 items-start gap-2">
        <FileTextIcon
          aria-hidden="true"
          className="text-muted-foreground mt-0.5 size-4 shrink-0"
        />
        <div className="min-w-0">
          <p className="truncate">{document.title}</p>
          <p className="text-muted-foreground truncate text-xs">
            {document.fileName} · {size}
          </p>
        </div>
      </div>
      <remove.Form
        action={href(
          "/organizations/:organizationSlug/assistant/documents/:documentId",
          { documentId: document.id, organizationSlug },
        )}
        method="POST"
      >
        <Button
          aria-label={t("remove", { title: document.title })}
          disabled={remove.state !== "idle"}
          size="icon"
          type="submit"
          variant="ghost"
        >
          <Trash2Icon aria-hidden="true" />
        </Button>
      </remove.Form>
    </li>
  );
}

/**
 * Price lists, terms and policies the assistant can read and quote. Picking
 * a file uploads it straight away.
 */
export function BusinessDocuments({
  organizationSlug,
}: {
  organizationSlug: string;
}) {
  const { t } = useTranslation("assistant", { keyPrefix: "documents" });
  const list = useFetcher<{ documents: DocumentSummary[] }>();
  const upload = useFetcher<UploadData>();
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listUrl = href("/organizations/:organizationSlug/assistant/documents", {
    organizationSlug,
  });

  const { load } = list;
  useEffect(() => {
    void load(listUrl);
  }, [listUrl, load]);
  const uploaded = upload.data;
  useEffect(() => {
    if (uploaded?.ok) {
      void load(listUrl);
      formRef.current?.reset();
    }
  }, [uploaded, listUrl, load]);

  const documents = list.data?.documents ?? [];
  const uploadError =
    upload.data && !upload.data.ok
      ? isUploadError(upload.data.error)
        ? t(`errors.${upload.data.error}`)
        : t("errors.invalidUpload")
      : null;

  return (
    <section
      aria-labelledby="business-documents"
      className="flex flex-col gap-2"
    >
      <div className="flex items-center justify-between gap-2 px-2">
        <h2
          className="text-muted-foreground text-xs font-medium uppercase tracking-wide"
          id="business-documents"
        >
          {t("title")}
        </h2>
      </div>
      <p className="text-muted-foreground px-2 text-xs">{t("description")}</p>
      {documents.length > 0 && (
        <ul className="flex flex-col gap-0.5">
          {documents.map((document) => (
            <DocumentRow
              document={document}
              key={document.id}
              onRemoved={() => void load(listUrl)}
              organizationSlug={organizationSlug}
            />
          ))}
        </ul>
      )}
      <upload.Form
        action={listUrl}
        encType="multipart/form-data"
        method="POST"
        ref={formRef}
      >
        <input
          accept=".pdf,.txt,.md,.csv,application/pdf,text/plain,text/markdown,text/csv"
          aria-label={t("upload")}
          className="sr-only"
          name="file"
          onChange={(event) => {
            if (event.currentTarget.files?.length) {
              void upload.submit(event.currentTarget.form);
            }
          }}
          ref={inputRef}
          type="file"
        />
        <Button
          className="w-full"
          disabled={upload.state !== "idle"}
          onClick={() => inputRef.current?.click()}
          size="sm"
          type="button"
          variant="outline"
        >
          {upload.state !== "idle" ? (
            <>
              <Loader2Icon aria-hidden="true" className="animate-spin" />
              {t("uploading")}
            </>
          ) : (
            <>
              <UploadIcon aria-hidden="true" />
              {t("upload")}
            </>
          )}
        </Button>
      </upload.Form>
      {uploadError && (
        <p className="text-destructive px-2 text-xs" role="alert">
          {uploadError}
        </p>
      )}
    </section>
  );
}
