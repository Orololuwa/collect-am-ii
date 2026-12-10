export default {
  title: "Dokumente",
  tabs: {
    label: "Dokumente",
    templates: "Vorlagen",
    letterhead: "Briefkopf",
    terms: "AGB",
  },
  templates: {
    description:
      "So sehen deine Dokumente aus, wenn Deals sie versenden. Ein Workflow-Schritt nutzt die Vorlage, die du für ihn wählst, sonst deine Standardvorlage für diesen Typ.",
    new: "Neue Vorlage",
    search: "Vorlagen suchen",
    noMatch: "Keine Vorlagen passen zu „{{search}}“",
    empty: "Noch keine Vorlagen",
    emptyHint:
      "Vorlagen bestimmen, wie deine Angebote, Rechnungen und Quittungen aussehen, wenn Deals sie versenden.",
  },
  setupBanner: {
    title: "Richte deinen Briefkopf ein",
    body: "Deine Dokumente tragen nur dein Logo und deinen Namen. Hinterlege einmal Farben, Schriften und Kontaktdaten, und jedes Angebot, jede Rechnung und Quittung nutzt sie.",
    action: "Briefkopf einrichten",
  },
  letterhead: {
    breadcrumb: "Briefkopf",
    pageTitle: "Briefkopf",
    description:
      "Dein Logo, deine Farben, Schriften und Kontaktdaten auf jedem Angebot, jeder Rechnung, Quittung und AGB-PDF. Bereits versendete Dokumente behalten den Briefkopf, mit dem sie verschickt wurden.",
    notSavedYet:
      "Noch nicht gespeichert. Bis dahin zeigen Dokumente nur das Logo und den Namen deiner Organisation.",
    sections: {
      identity: "Logo und Name",
      colors: "Farben",
      fonts: "Schriften",
      details: "Geschäftsdaten",
      header: "Kopfzeilen-Stil",
      footer: "Fußzeile",
    },
    logo: {
      label: "Logo",
      organization:
        "Nutzt das Logo deiner Organisation. Lade ein anderes für Dokumente hoch, etwa eine breite Version.",
      custom: "Ein Logo nur für Dokumente.",
      none: "Noch kein Logo. Dokumente zeigen nur deinen Namen.",
      upload: "Logo hochladen",
      useOrganization: "Logo der Organisation nutzen",
      hint: "PNG, JPG, GIF oder WebP, bis 1 MB.",
      size: "Logogröße",
      sizes: { small: "Klein", medium: "Mittel", large: "Groß" },
    },
    displayName: "Name auf Dokumenten",
    displayNamePlaceholder: "{{name}}",
    tagline: "Slogan",
    taglinePlaceholder:
      "z. B. Überraschungen · Lächeln · Unvergessliche Momente",
    colors: {
      main: "Hauptfarbe",
      mainHint: "Überschriften, die Linie unter dem Kopf, das Band.",
      accent: "Akzent",
      accentHint: "Hervorhebungen und Tabellendetails.",
      text: "Text",
      textHint: "Fließtext.",
      invalid: "Nutze eine Hex-Farbe wie #c2185b.",
      fromLogo: "Aus deinem Logo",
      fromLogoHint: "Tippe auf eine Farbe, um sie als Hauptfarbe zu nutzen.",
      fromLogoFailed: "Aus diesem Logo konnten keine Farben gelesen werden.",
      warnings: {
        mainOnWhite:
          "Deine Hauptfarbe ist sehr hell; Überschriften darin sind auf weißem Papier schwer zu lesen.",
        textOnWhite:
          "Deine Textfarbe ist auf Weiß schwer zu lesen. Wähle eine dunklere.",
        accentOnWhite: "Deine Akzentfarbe verschwindet auf Weiß fast.",
      },
    },
    fonts: {
      heading: "Überschriften",
      body: "Fließtext",
      invalid: "Wähle eine Schrift aus der Liste.",
    },
    details: {
      hint: "Lass ein Feld leer, damit es nicht auf deinen Dokumenten steht.",
      address: "Adresse",
      phone: "Telefon oder WhatsApp",
      email: "E-Mail",
      emailPlaceholder: "{{email}}",
      website: "Website",
      instagram: "Instagram",
      registrationNumber: "Handelsregister- oder Steuernummer",
    },
    header: {
      hint: "Vorlagen mit eigenem Stil behalten ihn. Die eingebauten Simple-Vorlagen nutzen Klassisch, die Professional-Vorlagen Band.",
      styles: {
        classic: "Klassisch",
        band: "Band",
        centred: "Zentriert",
      },
      descriptions: {
        classic:
          "Logo links, Daten daneben, eine feine Linie in deiner Hauptfarbe.",
        band: "Ein Streifen in deiner Hauptfarbe mit Logo und Namen.",
        centred: "Logo über dem Namen, Daten in einer Zeile darunter.",
      },
    },
    footer: {
      text: "Fußzeile",
      textPlaceholder: "z. B. Danke, dass du dich für uns entschieden hast",
      contact: "Kontaktdaten in der Fußzeile zeigen",
      pageNumbers: "Seitenzahlen zeigen",
    },
    preview: {
      label: "Vorschau",
      hint: "Beispielpositionen. Nichts ändert sich, bis du speicherst.",
      types: {
        invoice: "Rechnung",
        receipt: "Quittung",
        quote: "Angebot",
        terms: "AGB",
      },
    },
    tooLong: "Das ist zu lang. Bitte etwas kürzen.",
    emailInvalid: "Das ist keine gültige E-Mail-Adresse.",
    save: "Briefkopf speichern",
    saving: "Wird gespeichert…",
    saved: "Briefkopf gespeichert. Neue Dokumente nutzen ihn.",
  },
};
