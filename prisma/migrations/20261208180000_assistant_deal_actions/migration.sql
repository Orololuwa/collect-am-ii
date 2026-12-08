-- The assistant can also record payments and resend documents, each waiting
-- for the member to confirm it.
ALTER TYPE "AssistantActionKind" ADD VALUE 'recordPayment';
ALTER TYPE "AssistantActionKind" ADD VALUE 'resendDocument';
