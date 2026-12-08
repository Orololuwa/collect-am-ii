import { data } from "react-router";
import { z } from "zod";

import type { Route } from "./+types/documents";
import {
  DocumentUploadProblem,
  listBusinessDocuments,
  MAX_DOCUMENT_BYTES,
  saveBusinessDocument,
} from "~/features/assistant/assistant-documents.server";
import { organizationMembershipContext } from "~/features/organizations/organizations-middleware.server";
import { validateFormData } from "~/utils/validate-form-data.server";

z.config({ jitless: true });

const uploadSchema = z.object({
  file: z.file(),
  title: z.string().trim().max(120).optional(),
});

/** The organization's business documents, newest first. */
export async function loader({ context }: Route.LoaderArgs) {
  const { organization, headers } = context.get(organizationMembershipContext);
  const documents = await listBusinessDocuments(organization.id);
  return data(
    {
      documents: documents.map((document) => ({
        ...document,
        createdAt: document.createdAt.toISOString(),
      })),
    },
    { headers },
  );
}

/** Uploads a price list, policy or terms document (PDF or text). */
export async function action({ request, context }: Route.ActionArgs) {
  const { organization, user, headers } = context.get(
    organizationMembershipContext,
  );
  let result: Awaited<ReturnType<typeof validateFormData<typeof uploadSchema>>>;
  try {
    result = await validateFormData(request, uploadSchema, {
      maxFileSize: MAX_DOCUMENT_BYTES,
    });
  } catch {
    // The parser refuses files over the size limit before we see them.
    return data(
      { error: "tooLarge", ok: false as const },
      { headers, status: 400 },
    );
  }
  if (!result.success) {
    return data(
      { error: "invalidUpload", ok: false as const },
      { headers, status: 400 },
    );
  }
  try {
    const document = await saveBusinessDocument({
      file: result.data.file,
      organizationId: organization.id,
      title: result.data.title,
      userId: user.id,
    });
    return data(
      {
        document: {
          fileName: document.fileName,
          id: document.id,
          title: document.title,
        },
        ok: true as const,
      },
      { headers },
    );
  } catch (error) {
    if (error instanceof DocumentUploadProblem) {
      return data(
        { error: error.code, ok: false as const },
        { headers, status: 400 },
      );
    }
    throw error;
  }
}
