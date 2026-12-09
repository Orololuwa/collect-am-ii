export default {
  breadcrumb: "AGB",
  pageTitle: "Allgemeine Geschäftsbedingungen",
  newBreadcrumb: "Neue AGB",
  newPageTitle: "Neue AGB",
  newTitle: "Neue Geschäftsbedingungen",
  newDescription:
    "Kunden lesen und akzeptieren sie im Deal-Raum, bevor dein Angebot oder deine Rechnung bestätigt wird, und erhalten eine Kopie per E-Mail.",
  list: {
    title: "Geschäftsbedingungen",
    description:
      "Die Bedingungen, die Kunden mit einem Angebot oder einer Rechnung akzeptieren. Wähle sie bei einem Workflow-Schritt, der eine Annahme braucht.",
    new: "Neue AGB",
    emptyTitle: "Noch keine AGB",
    emptyDescription:
      "Füge die Bedingungen ein, die du Kunden schon schickst, und sie werden zu nummerierten Klauseln für deine Workflows.",
    version: "Version {{version}}, {{date}}",
    usedBy_one: "Von {{count}} Workflow-Schritt genutzt",
    usedBy_other: "Von {{count}} Workflow-Schritten genutzt",
  },
  editor: {
    name: "Name",
    namePlaceholder: "Buchungsbedingungen",
    keyPoints: "Das Wichtigste",
    keyPointsPlaceholder:
      "70 % bei Buchung; 30 % fällig 24 Stunden vor dem Auftritt.\n50.000 ₦ rückzahlbare Kaution, separat zu zahlen.",
    keyPointsHint:
      "Eine kurze Zusammenfassung vor den Klauseln. Kunden sehen sie zuerst.",
    importTitle: "Deine Bedingungen übernehmen",
    importDescription:
      "Lade deine vorhandenen Bedingungen hoch (PDF oder Textdatei) oder füge sie ein. Nummerierte Klauseln, das Wichtigste und der Titel werden zum Prüfen ausgefüllt.",
    uploadButton: "Dokument hochladen",
    uploading: "Wird gelesen…",
    importWarning:
      "Das ersetzt die Klauseln unten. Gespeichert wird erst, wenn du speicherst. Word-Dokumente: zuerst als PDF speichern.",
    importErrors: {
      unsupportedType: "Lade eine PDF- oder Textdatei hoch.",
      tooLarge: "Die Datei darf höchstens 10 MB groß sein.",
      unreadable:
        "Die Datei konnte nicht gelesen werden. Versuche eine andere Kopie oder füge den Text ein.",
      noText:
        "Diese PDF enthält keinen Text (vielleicht ein Scan). Füge den Text stattdessen ein.",
      tooLong: "Dieses Dokument ist für AGB zu lang.",
      noClauses:
        "In diesem Dokument wurden keine Klauseln gefunden. Füge den Text stattdessen ein.",
    },
    imported: {
      fromFile_one: "{{count}} Klausel in {{file}} gefunden.",
      fromFile_other: "{{count}} Klauseln in {{file}} gefunden.",
      fromText_one: "{{count}} Klausel gefunden.",
      fromText_other: "{{count}} Klauseln gefunden.",
      keyPoints: "Das Wichtigste wurde auch ausgefüllt.",
      leftOutIntro: "Die Einleitung vor den Klauseln wurde weggelassen.",
      leftOutAcceptance:
        "Der Unterschriftenteil am Ende wurde weggelassen: Kunden akzeptieren im Deal-Raum.",
      check: "Prüfe jede Klausel und speichere dann.",
    },
    pasteTitle: "Bedingungen einfügen",
    pastePlaceholder:
      "1. Buchung und Bestätigung\nEine Buchung ist erst bestätigt, wenn…\n\n2. Rückzahlbare Kaution\nEine rückzahlbare Kaution von…",
    pasteButton: "Klauseln füllen",
    pasteOpen: "Stattdessen Bedingungen einfügen",
    clauses_one: "{{count}} Klausel",
    clauses_other: "{{count}} Klauseln",
    clauseHeading: "Überschrift von Klausel {{number}}",
    clauseBody: "Text von Klausel {{number}}",
    headingPlaceholder: "Überschrift (optional)",
    bodyPlaceholder: "Was diese Klausel besagt",
    moveUp: "Klausel {{number}} nach oben",
    moveDown: "Klausel {{number}} nach unten",
    remove: "Klausel {{number}} entfernen",
    addClause: "Klausel hinzufügen",
    create: "AGB erstellen",
    save: "Speichern",
    versionNote:
      "Geänderter Wortlaut wird als neue Version gespeichert. Bereits gesendete Deals behalten ihre Version.",
    errors: {
      generic:
        "Etwas an den Bedingungen stimmt nicht. Prüfe die Klauseln und versuche es noch einmal.",
      nameRequired: "Gib den Bedingungen einen Namen.",
      nameTooLong: "Der Name darf höchstens 100 Zeichen lang sein.",
      noClauses: "Füge mindestens eine Klausel hinzu.",
      tooManyClauses: "Verwende höchstens 100 Klauseln.",
      emptyClause: "Jede Klausel mit Überschrift braucht einen Text.",
      keyPointsTooLong:
        "Das Wichtigste darf höchstens 2.000 Zeichen lang sein.",
    },
  },
  versions: {
    title: "Versionen",
    description:
      "Jeder gespeicherte Wortlaut. Kunden akzeptieren die Version, mit der ihr Deal begann.",
    version: "Version {{version}}",
    pdf: "PDF",
    preview: "Vorschau",
    previewTitle: "Version {{version}}, so wie Kunden sie sehen",
    closePreview: "Vorschau schließen",
  },
  usedBy: {
    title: "Genutzt von",
    none: "Noch kein Workflow nutzt sie. Wähle sie bei einem Angebots- oder Rechnungsschritt, der eine Annahme braucht.",
  },
  archive: "AGB archivieren",
  archiveHint:
    "Workflow-Schritte fragen nicht mehr danach. Laufende Deals behalten ihre Version.",
  toasts: {
    created: "{{name}} erstellt.",
    saved:
      "Gespeichert. Der Wortlaut ist gleich geblieben, also keine neue Version.",
    versionSaved: "Als Version {{version}} gespeichert.",
    archived: "AGB archiviert.",
  },
} satisfies typeof import("../en/terms").default;
