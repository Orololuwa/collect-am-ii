-- Templates made before the letterhead keep their own colours and header.
-- Templates created from now on use the letterhead (the column's default),
-- and any template can switch it on or off from the editor.
UPDATE "templates" SET "usesLetterhead" = false;
