export default {
  breadcrumb: "Buchungen",
  pageTitle: "Buchungen",
  bookingPageTitle: "Buchung",
  formsBreadcrumb: "Verbundene Formulare",
  formsPageTitle: "Verbundene Formulare",
  formPageTitle: "Verbundenes Formular",
  list: {
    title: "Buchungen",
    description:
      "Antworten aus deinen verbundenen Buchungsformularen. Jede wartet hier, bis du dich darum kümmerst.",
    tabs: { all: "Alle", new: "Neu" },
    manageForms: "Verbundene Formulare",
    columns: {
      customer: "Kunde",
      event: "Termin",
      form: "Formular",
      package: "Paket",
      status: "Status",
      submitted: "Eingegangen",
    },
    empty: {
      action: "Formular verbinden",
      description:
        "Verbinde ein Buchungsformular, und jede Antwort erscheint hier, die Kundschaft wird automatisch angelegt.",
      title: "Noch keine Buchungen",
    },
    emptyNew: "Keine neuen Buchungen. Alles wurde angesehen.",
    unnamed: "Kein Name angegeben",
    previous: "Zurück",
    next: "Weiter",
    page: "Seite {{page}} von {{totalPages}}",
  },
  status: {
    declined: "Abgelehnt",
    drafted: "Entworfen",
    new: "Neu",
    spam: "Spam",
  },
  detail: {
    received: "Eingegangen am {{date}} über {{form}}",
    details: "Buchungsdetails",
    fields: {
      customerName: "Kunde",
      email: "E-Mail",
      eventDate: "Datum",
      eventTime: "Uhrzeit",
      package: "Paket",
      phone: "Telefon",
      venue: "Ort",
    },
    googleEmail: "Google-Konto",
    answers: "Alle Antworten",
    answersDescription:
      "Genau so, wie die Kundschaft das Formular ausgefüllt hat.",
    customer: "Kunde",
    openCustomer: "Kunde öffnen",
    noCustomer:
      "Es wurde keine Kundschaft angelegt, weil die Antwort weder Name, E-Mail noch Telefon enthielt.",
    next: {
      title: "Nächster Schritt",
      follows: "Buchungen aus diesem Formular folgen",
      noWorkflow: "Dieses Formular hat noch keinen Workflow.",
      chooseWorkflow: "Einen wählen",
      draft: "Angebot oder Rechnung entwerfen",
      draftPrompt: "Entwirf das erste Dokument für diese Buchung.",
      draftHint:
        "Der Assistent liest diese Buchung und bereitet das erste Dokument des Workflows vor. Die Kundschaft erhält nichts, bevor du im Entwurf auf Senden drückst.",
      noCustomer:
        "Lege zuerst die Kundschaft an: Diese Antwort enthielt weder Name, E-Mail noch Telefon.",
      whatsapp: "Per WhatsApp schreiben",
      whatsappMessage:
        "Hallo {{name}}, danke für deine Buchung bei {{business}}. Wir haben deine Anfrage{{when}} erhalten und schicken dir in Kürze das Angebot und die Zahlungsdetails.",
      at: " um ",
      whatsappWhen: " für {{when}}",
      manualDeal: "Deal selbst anlegen",
    },
    priced: {
      title: "Aus deinen Preisregeln",
      line: "{{name}} × {{quantity}}",
      caution: "Erstattbare Kaution",
      none: "Keine Regel passt zu diesen Antworten.",
      unmatched: "Keine Regel passt zu „{{answer}}“ bei „{{question}}“.",
      hint: "Der Assistent beginnt den Entwurf mit diesen Positionen und fragt nach allem anderen, etwa der Anfahrt.",
      notSetUp:
        "Richte Preise ein, damit der Assistent Antworten in Positionen verwandeln kann.",
      setUp: "Preise einrichten",
    },
    actions: {
      declined: "Ablehnen",
      new: "Als neu markieren",
      spam: "Als Spam markieren",
    },
  },
  forms: {
    title: "Verbundene Formulare",
    description:
      "Buchungsformulare, die jede Antwort an CollectAm senden, zum Beispiel ein Google-Formular.",
    add: "Formular verbinden",
    addTitle: "Buchungsformular verbinden",
    addDescription:
      "Benenne es so, dass du es wiedererkennst, etwa „Buchungsformular“ oder „Firmenformular“.",
    name: "Name",
    nameRequired: "Gib dem Formular einen Namen.",
    nameTooLong: "Der Name darf höchstens 100 Zeichen lang sein.",
    workflow: "Workflow",
    workflowHint: "Der Workflow, dem Buchungen aus diesem Formular folgen.",
    noWorkflow: "Noch keiner",
    create: "Verbinden",
    creating: "Wird verbunden…",
    empty: "Noch keine Formulare verbunden.",
    columns: {
      bookings: "Buchungen",
      lastReceived: "Letzte Antwort",
      name: "Formular",
      status: "Status",
      workflow: "Workflow",
    },
    never: "Noch keine",
    statusActive: "Empfängt",
    statusPaused: "Pausiert",
    open: "Einrichten",
    settings: "Einstellungen",
    recipients: "Wer von neuen Buchungen erfährt",
    recipientsHint:
      "Sie erhalten eine Benachrichtigung in CollectAm und eine E-Mail. Ist niemand ausgewählt, erfahren es alle Mitglieder.",
    notifyEmails: "Zusätzlich per E-Mail an",
    notifyEmailsHint:
      "Bis zu 5 Adressen außerhalb deines Teams, eine pro Zeile. Jede E-Mail zeigt Name, Telefon, E-Mail, Paket, Termin und Ort.",
    tooManyEmails: "Füge höchstens 5 Adressen hinzu.",
    emailInvalid: "Eine dieser Adressen ist keine gültige E-Mail-Adresse.",
    paused: "Formular pausieren",
    pausedHint:
      "Während der Pause lehnt CollectAm neue Antworten ab. Sie bleiben in Google Forms; führe später sendAllResponses aus, um sie zu übernehmen.",
    save: "Speichern",
    saving: "Wird gespeichert…",
    reload:
      "Auf dieser Seite hat sich etwas geändert. Lade sie neu und versuche es noch einmal.",
    fieldMap: "Welche Frage ist welche",
    fieldMapHint:
      "CollectAm liest diese Angaben aus jeder Antwort. Die Zuordnung wurde anhand der Fragetitel geraten; prüfe sie.",
    fieldMapWaiting:
      "Sende zuerst eine Antwort über das Formular. Seine Fragen erscheinen dann hier zum Zuordnen.",
    quoteMap: {
      title: "Preise",
      description:
        "Wie Antworten zu Positionen werden, wenn der Assistent eine Buchung entwirft. Regeln fügen Produkte aus deinem Katalog hinzu; nach allem anderen, etwa der Anfahrt, fragt der Assistent.",
      empty:
        "Noch keine Regeln. Lege eine für jedes Paket an und für Extras wie zusätzliche Maskottchen oder einen Abendzuschlag.",
      noProducts: "Lege deine Pakete und Extras zuerst als Produkte an.",
      ruleLabel: "Regel {{number}}",
      when: "Produkt hinzufügen, wenn",
      kinds: {
        answer: "eine Antwort enthält",
        count: "für jedes in einer Antwort",
        after: "der Termin um oder nach",
      },
      question: "Frage",
      pickQuestion: "Frage wählen",
      text: "Text in der Antwort",
      textPlaceholder: "z. B. Unforgettable Moment",
      time: "Uhrzeit",
      product: "Hinzuzufügendes Produkt",
      productEach: "Produkt je Stück",
      pickProduct: "Produkt wählen",
      remove: "Regel {{number}} entfernen",
      incomplete: "Vervollständige diese Regel, um sie zu speichern.",
      add: "Regel hinzufügen",
      caution: "Erstattbare Kaution ({{currency}})",
      cautionHint:
        "Wird jeder Buchung aus diesem Formular voll hinzugefügt. Leer lassen für keine.",
      invalid:
        "Die Preisregeln konnten nicht gelesen werden. Lade die Seite neu und versuche es noch einmal.",
      unknownProduct:
        "Eine Regel nutzt ein archiviertes Produkt. Wähle ein anderes.",
      unknownQuestion:
        "Eine Regel nutzt eine Frage, die das Formular nicht mehr hat. Wähle eine andere.",
    },
    notMapped: "Nicht im Formular",
    setup: "Google-Formular verbinden",
    setupSteps: {
      step1:
        "Öffne das Formular in Google Forms, dann Erweiterungen → Apps Script.",
      step2:
        "Ersetze den Inhalt des Editors durch das Skript unten und speichere.",
      step3:
        "Projekteinstellungen → Skripteigenschaften → füge collect-am-api-key mit deinem API-Schlüssel als Wert hinzu.",
      step4:
        "Trigger → Trigger hinzufügen: sendToCollectAm, Aus Formular, Beim Senden des Formulars.",
      step5:
        "Sende eine Testantwort. Sie erscheint innerhalb weniger Sekunden unter Buchungen.",
    },
    verifiedEmail:
      "Um auch die Google-E-Mail jeder Kundschaft zu erhalten, aktiviere im Formular Einstellungen → Antworten → E-Mail-Adressen erfassen → Bestätigt.",
    apiKey: "API-Schlüssel",
    apiKeyReady:
      "Deine Organisation hat einen API-Schlüssel ({{prefix}}…). Inhaber und Admins können ihn unter Einstellungen → API-Schlüssel kopieren.",
    apiKeyMissing:
      "Deine Organisation hat noch keinen API-Schlüssel. Inhaber oder Admins können ihn unter Einstellungen → API-Schlüssel erstellen.",
    openApiKeys: "API-Schlüssel öffnen",
    copy: "Skript kopieren",
    copied: "Kopiert",
    copyFailed: "Markiere das Skript und kopiere es.",
    script: "Skript",
    archive: "Formular trennen",
    archiveHint:
      "Nimmt keine Antworten dieses Formulars mehr an. Bereits eingegangene Buchungen bleiben.",
    lastReceived: "Letzte Antwort {{date}}",
    bookingsCount_one: "{{count}} Buchung",
    bookingsCount_other: "{{count}} Buchungen",
  },
  toasts: {
    formArchived: "Formular getrennt.",
    formCreated:
      "{{name}} verbunden. Füge als Nächstes das Skript zum Formular hinzu.",
    formSaved: "{{name}} gespeichert.",
    status: {
      declined: "Buchung abgelehnt.",
      new: "Als neu markiert.",
      spam: "Als Spam markiert.",
    },
  },
} satisfies typeof import("../en/bookings").default;
