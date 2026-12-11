export default {
  breadcrumb: "Terms & Conditions",
  pageTitle: "Terms & Conditions",
  newBreadcrumb: "New terms",
  newPageTitle: "New terms",
  newTitle: "New terms and conditions",
  newDescription:
    "Customers read and accept these in the deal room before your quote or invoice is confirmed, and get a copy by email.",
  list: {
    title: "Terms & Conditions",
    description:
      "The terms customers accept with a quote or invoice. Choose them on a workflow step that needs acceptance.",
    new: "New terms",
    emptyTitle: "No terms yet",
    emptyDescription:
      "Paste the terms you already send customers, and they'll be numbered clauses ready to attach to a workflow.",
    version: "Version {{version}}, {{date}}",
    usedBy_one: "Used by {{count}} workflow step",
    usedBy_other: "Used by {{count}} workflow steps",
  },
  editor: {
    name: "Name",
    namePlaceholder: "Booking terms",
    keyPoints: "Key points",
    keyPointsPlaceholder:
      "70% to book; 30% due 24 hours before the performance.\n₦50,000 refundable security deposit, paid separately.",
    keyPointsHint:
      "A short summary shown before the clauses. Customers see it first.",
    importTitle: "Bring in your terms",
    importDescription:
      "Upload the terms you already use (PDF or text file), or paste them. Numbered clauses, the key points and the title are filled in for you to check.",
    uploadButton: "Upload a document",
    uploading: "Reading…",
    importWarning:
      "This replaces the clauses below. Nothing is saved until you save. Word documents: save as PDF first.",
    importErrors: {
      unsupportedType: "Upload a PDF or a text file.",
      tooLarge: "The file must be 10 MB or smaller.",
      unreadable:
        "That file couldn't be read. Try another copy, or paste the text.",
      noText:
        "There's no text in that PDF (it may be a scan). Paste the text instead.",
      tooLong: "That document is too long for terms.",
      noClauses:
        "No clauses were found in that document. Paste the text instead.",
    },
    imported: {
      fromFile_one: "Found {{count}} clause in {{file}}.",
      fromFile_other: "Found {{count}} clauses in {{file}}.",
      fromText_one: "Found {{count}} clause.",
      fromText_other: "Found {{count}} clauses.",
      keyPoints: "The key points were filled in too.",
      leftOutIntro: "The introduction before the clauses was left out.",
      leftOutAcceptance:
        "The signature section at the end was left out: customers accept in the deal room.",
      check: "Check each clause, then save.",
    },
    pasteTitle: "Paste your terms",
    pastePlaceholder:
      "1. Booking and confirmation\nA booking is confirmed only when…\n\n2. Refundable security deposit\nA refundable security deposit of…",
    pasteButton: "Fill the clauses",
    pasteOpen: "Paste terms instead",
    clauses_one: "{{count}} clause",
    clauses_other: "{{count}} clauses",
    clauseHeading: "Heading of clause {{number}}",
    clauseBody: "Text of clause {{number}}",
    headingPlaceholder: "Heading (optional)",
    bodyPlaceholder: "What this clause says",
    moveUp: "Move clause {{number}} up",
    moveDown: "Move clause {{number}} down",
    remove: "Remove clause {{number}}",
    addClause: "Add a clause",
    create: "Create terms",
    save: "Save",
    versionNote:
      "Changed wording is saved as a new version. Deals already sent keep the version they started with.",
    errors: {
      generic:
        "Something in the terms isn't right. Check the clauses and try again.",
      nameRequired: "Give the terms a name.",
      nameTooLong: "Keep the name under 100 characters.",
      noClauses: "Add at least one clause.",
      tooManyClauses: "Use at most 100 clauses.",
      emptyClause: "Every clause with a heading needs text.",
      keyPointsTooLong: "Keep the key points under 2,000 characters.",
    },
  },
  versions: {
    title: "Versions",
    description:
      "Each saved wording. Customers accept the version their deal started with.",
    version: "Version {{version}}",
    pdf: "PDF",
    preview: "Preview",
    previewTitle: "Version {{version}}, as customers see it",
    closePreview: "Close preview",
  },
  usedBy: {
    title: "Used by",
    none: "No workflow uses these yet. Choose them on a quote or invoice step that needs acceptance.",
  },
  archive: "Archive terms",
  archiveHint:
    "Workflow steps stop asking for them. Deals already running keep their version.",
  toasts: {
    created: "Created {{name}}.",
    saved: "Saved. The wording didn't change, so no new version.",
    versionSaved: "Saved as version {{version}}.",
    archived: "Terms archived.",
  },
};
