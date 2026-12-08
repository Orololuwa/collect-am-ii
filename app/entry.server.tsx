import crypto from "node:crypto";
import { PassThrough } from "node:stream";
import { contentSecurity } from "@nichtsam/helmet/content";
import { createReadableStreamFromReadable } from "@react-router/node";
import { isbot } from "isbot";
import type { RenderToPipeableStreamOptions } from "react-dom/server";
import { renderToPipeableStream } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import type { EntryContext, RouterContextProvider } from "react-router";
import { ServerRouter } from "react-router";

import { getInstance } from "./features/localization/i18next-middleware.server";
import { getEnv, init } from "./utils/env.server";
import { NonceProvider } from "./utils/nonce-provider";

init();
global.ENV = getEnv();

export const streamTimeout = 5000;

const oneSecond = 1000;
const nonceLength = 16;
const MODE = process.env.NODE_ENV ?? "development";

let mockServerInitialized = false;

async function initializeMockServer() {
  if (mockServerInitialized) {
    return;
  }

  if (process.env.MOCKS === "true") {
    const { anthropicHandlers } = await import(
      "~/test/mocks/handlers/anthropic"
    );
    const { auth0Handlers } = await import("~/test/mocks/handlers/auth0");
    const { cloudinaryHandlers } = await import(
      "~/test/mocks/handlers/cloudinary"
    );
    const { resendHandlers } = await import("~/test/mocks/handlers/resend");
    const { stripeHandlers } = await import("~/test/mocks/handlers/stripe");
    const { startMockServer } = await import("~/test/mocks/server");
    startMockServer([
      ...anthropicHandlers,
      ...auth0Handlers,
      ...cloudinaryHandlers,
      ...resendHandlers,
      ...stripeHandlers,
    ]);
  }

  mockServerInitialized = true;
}

// Start the mocks as soon as the server build loads, not on the first document
// render: resource routes (e.g. `/auth/callback`) never reach `handleRequest`,
// so their outgoing requests would otherwise escape the mocks.
await initializeMockServer();

export default async function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  entryContext: EntryContext,
  routerContext: RouterContextProvider,
) {
  await initializeMockServer();

  // Generate a cryptographically random nonce for this request
  const nonce = crypto.randomBytes(nonceLength).toString("hex");

  return new Promise((resolve, reject) => {
    let shellRendered = false;

    const userAgent = request.headers.get("user-agent");

    // Ensure requests from bots and SPA Mode renders wait for all content to load before responding
    // https://react.dev/reference/react-dom/server/renderToPipeableStream#waiting-for-all-content-to-load-for-crawlers-and-static-generation
    const readyOption: keyof RenderToPipeableStreamOptions =
      (userAgent && isbot(userAgent)) || entryContext.isSpaMode
        ? "onAllReady"
        : "onShellReady";

    let timeoutId: ReturnType<typeof setTimeout> | undefined = setTimeout(
      () => abort(),
      streamTimeout + oneSecond,
    );

    const { pipe, abort } = renderToPipeableStream(
      <NonceProvider value={nonce}>
        <I18nextProvider i18n={getInstance(routerContext)}>
          <ServerRouter
            context={entryContext}
            nonce={nonce}
            url={request.url}
          />
        </I18nextProvider>
      </NonceProvider>,
      {
        nonce,
        [readyOption]() {
          shellRendered = true;
          const body = new PassThrough({
            final(callback) {
              clearTimeout(timeoutId);
              timeoutId = undefined;
              callback();
            },
          });
          const stream = createReadableStreamFromReadable(body);

          responseHeaders.set("Content-Type", "text/html");

          // Configure Content Security Policy with the nonce.
          // frame-ancestors allowlists who may embed the app. X-Frame-Options
          // cannot name another origin, so it is omitted. COOP same-origin
          // would still refuse a cross-origin parent such as the portfolio.
          contentSecurity(responseHeaders, {
            contentSecurityPolicy: {
              directives: {
                fetch: {
                  // Allow WebSocket connections in development for HMR
                  "connect-src": [
                    MODE === "development" ? "ws:" : undefined,
                    "'self'",
                  ],
                  "font-src": ["'self'"],
                  "frame-src": ["'self'", "blob:"],
                  "img-src": ["*"],
                  // Script sources with nonce and strict-dynamic
                  "script-src": [
                    "'strict-dynamic'",
                    "'self'",
                    `'nonce-${nonce}'`,
                  ],
                  // Inline event handlers with nonce
                  "script-src-attr": [`'nonce-${nonce}'`],
                },
                navigation: {
                  "frame-ancestors": [
                    "'self'",
                    "https://orololuwa.dev",
                    "https://www.orololuwa.dev",
                    "http://localhost:3000",
                  ],
                },
              },
              // Report-only in dev/test, enforce in production
              reportOnly: MODE !== "production",
            },
            crossOriginEmbedderPolicy: false,
            crossOriginOpenerPolicy: "unsafe-none",
            xFrameOptions: false,
          });

          resolve(
            new Response(stream, {
              headers: responseHeaders,
              status: responseStatusCode,
            }),
          );

          pipe(body);
        },
        onError(error: unknown) {
          const internalServerErrorStatusCode = 500;
          responseStatusCode = internalServerErrorStatusCode;
          // Log streaming rendering errors from inside the shell.  Don't log
          // errors encountered during initial shell rendering since they'll
          // reject and get logged in handleDocumentRequest.
          if (shellRendered) {
            console.error(error);
          }
        },
        onShellError(error: unknown) {
          reject(error as Error);
        },
      },
    );
  });
}
