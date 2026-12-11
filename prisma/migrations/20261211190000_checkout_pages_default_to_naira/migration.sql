-- New checkout pages default to naira, the only currency for now.
ALTER TABLE "CheckoutPage" ALTER COLUMN "defaultCurrency" SET DEFAULT 'NGN';
