-- The Professional order confirmation, packing slip, delivery note and
-- contract used one palette slot for both the body text and the header's
-- background, so with a letterhead the header took the text colour. Their
-- templates now keep the body text in a slot of its own (the last one),
-- starting as the same colour, so nothing changes until a letterhead
-- repaints them.
UPDATE "templates"
SET
  "colorPalette" = "colorPalette" || jsonb_build_array("colorPalette" -> 0),
  "sections" = regexp_replace(
    "sections"::text,
    '"color"\s*:\s*"\$colorPalette\[0\]"',
    '"color": "$colorPalette[4]"',
    'g'
  )::jsonb,
  "globalStyles" = regexp_replace(
    "globalStyles"::text,
    '"color"\s*:\s*"\$colorPalette\[0\]"',
    '"color": "$colorPalette[4]"',
    'g'
  )::jsonb
WHERE "sourceTemplateId" IN (
    'order-confirmation-professional',
    'packing-slip-professional',
    'delivery-note-professional',
    'contract-professional'
  )
  AND jsonb_typeof("colorPalette") = 'array'
  AND jsonb_array_length("colorPalette") = 4;
