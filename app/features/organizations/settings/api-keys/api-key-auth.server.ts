import { hashApiKey, verifyApiKey } from "./api-key-utils.server";
import { retrieveOrganizationFromDatabaseById } from "~/features/organizations/organizations-model.server";
import type { Organization } from "~/generated/client";
import { prisma } from "~/utils/database.server";

/** The header Google Apps Script and other outside callers send the key in. */
export const API_KEY_HEADER = "collect-am-api-key";

/**
 * Extracts the API key from the `collect-am-api-key` header, or from the
 * Authorization header as "Bearer sk_live_..." or "sk_live_...".
 * @param request - The incoming request
 * @returns The API key string or null if not found
 */
function extractApiKeyFromHeader(request: Request): string | null {
  const keyHeader = request.headers.get(API_KEY_HEADER)?.trim();
  if (keyHeader) {
    return keyHeader;
  }

  const authHeader = request.headers.get("Authorization");

  if (!authHeader) {
    return null;
  }

  // Support both "Bearer sk_live_..." and "sk_live_..." formats
  if (authHeader.startsWith("Bearer ")) {
    return authHeader.substring(7).trim();
  }

  // If it starts with the API key prefix, assume it's the key itself
  if (authHeader.startsWith("sk_live_")) {
    return authHeader.trim();
  }

  return null;
}

/**
 * Finds the organization an API key belongs to. Keys are looked up by their
 * hash; keys made before hashes existed are found by decrypting them, and
 * get their hash then, so each one is only ever searched for that way once.
 */
async function findOrganizationIdForApiKey(apiKey: string) {
  const keyHash = hashApiKey(apiKey);
  const hashed = await prisma.organizationApiKey.findUnique({
    select: { organizationId: true },
    where: { keyHash },
  });
  if (hashed) {
    return hashed.organizationId;
  }

  const legacyKeys = await prisma.organizationApiKey.findMany({
    select: { encryptedKey: true, id: true, organizationId: true },
    where: { keyHash: null },
  });
  const match = legacyKeys.find((record) =>
    verifyApiKey(apiKey, record.encryptedKey),
  );
  if (!match) {
    return null;
  }
  await prisma.organizationApiKey.update({
    data: { keyHash },
    where: { id: match.id },
  });
  return match.organizationId;
}

/**
 * Authenticates an API key from the request and returns the associated organization.
 * @param request - The incoming request
 * @returns Object containing the organization and headers, or throws a Response with 401 status
 * @throws {Response} 401 Unauthorized if API key is missing or invalid
 */
export async function authenticateApiKey(
  request: Request,
): Promise<{ organization: Organization; headers: Headers }> {
  const apiKey = extractApiKeyFromHeader(request);

  if (!apiKey) {
    throw new Response(
      JSON.stringify({
        success: false,
        error: {
          code: "missing_api_key",
          message:
            "API key is required. Send it in the collect-am-api-key header, or in the Authorization header as 'Bearer sk_live_...'.",
        },
      }),
      {
        status: 401,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  const matchingOrganizationId = await findOrganizationIdForApiKey(apiKey);

  if (!matchingOrganizationId) {
    throw new Response(
      JSON.stringify({
        success: false,
        error: {
          code: "invalid_api_key",
          message: "Invalid API key",
        },
      }),
      {
        status: 401,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  // Get the organization
  const organization = await retrieveOrganizationFromDatabaseById(
    matchingOrganizationId,
  );

  if (!organization) {
    throw new Response(
      JSON.stringify({
        success: false,
        error: {
          code: "organization_not_found",
          message: "Organization associated with API key not found",
        },
      }),
      {
        status: 401,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  const headers = new Headers();
  headers.set("Content-Type", "application/json");

  return { organization, headers };
}
