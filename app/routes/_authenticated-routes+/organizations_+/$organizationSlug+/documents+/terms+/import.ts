import { data } from "react-router";
import { z } from "zod";

import type { Route } from "./+types/import";
import {
  DocumentUploadProblem,
  extractDocumentText,
  MAX_DOCUMENT_BYTES,
} from "~/features/assistant/assistant-documents.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { MAX_TERMS_CLAUSES, parseTermsDocument } from "~/features/terms/terms";
import { validateFormData } from "~/utils/validate-form-data.server";

const importSchema = z.object({ file: z.file() });

/**
 * Reads terms from an uploaded PDF or text file for the editor to fill in.
 * Nothing is saved: the member checks the clauses, then saves.
 */
export async function action({ request, context }: Route.ActionArgs) {
  const { headers } = context.get(organizationMembershipContext);
  const fail = (error: string) =>
    data({ error, ok: false as const }, { headers, status: 400 });

  let result: Awaited<ReturnType<typeof validateFormData<typeof importSchema>>>;
  try {
    result = await validateFormData(request, importSchema, {
      maxFileSize: MAX_DOCUMENT_BYTES,
    });
  } catch {
    return fail("tooLarge");
  }
  if (!result.success) {
    return fail("unsupportedType");
  }

  let text: string;
  try {
    ({ text } = await extractDocumentText(result.data.file));
  } catch (error) {
    if (error instanceof DocumentUploadProblem) return fail(error.code);
    throw error;
  }
  const draft = parseTermsDocument(text);
  if (draft.clauses.length === 0) {
    return fail("noClauses");
  }
  return data(
    {
      draft: {
        ...draft,
        clauses: draft.clauses.slice(0, MAX_TERMS_CLAUSES),
        fileName: result.data.file.name,
      },
      ok: true as const,
    },
    { headers },
  );
}
