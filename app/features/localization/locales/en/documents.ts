export default {
  title: "Documents",
  tabs: {
    label: "Documents",
    templates: "Templates",
    letterhead: "Letterhead",
    terms: "Terms & Conditions",
  },
  templates: {
    description:
      "How your documents look when deals send them. A workflow step uses the template you pick for it, or your default for that type.",
    new: "New template",
    search: "Search templates",
    noMatch: 'No templates match "{{search}}"',
    empty: "No templates yet",
    emptyHint:
      "Templates set how your quotes, invoices and receipts look when deals send them.",
  },
  setupBanner: {
    title: "Set up your letterhead",
    body: "Your documents only carry your logo and name. Add your colours, fonts and contact details once, and every quote, invoice and receipt uses them.",
    action: "Set up letterhead",
  },
  letterhead: {
    breadcrumb: "Letterhead",
    pageTitle: "Letterhead",
    description:
      "Your logo, colours, fonts and contact details, on every quote, invoice, receipt and terms PDF. Documents already sent keep the letterhead they were sent with.",
    notSavedYet:
      "Not saved yet. Until you save, documents show your organization's logo and name only.",
    sections: {
      identity: "Logo and name",
      colors: "Colours",
      fonts: "Fonts",
      details: "Business details",
      header: "Header style",
      footer: "Footer",
    },
    logo: {
      label: "Logo",
      organization:
        "Uses your organization logo. Upload a different one for documents, such as a wide version.",
      custom: "A logo just for documents.",
      none: "No logo yet. Documents show your name only.",
      upload: "Upload a logo",
      useOrganization: "Use organization logo",
      hint: "PNG, JPG, GIF or WebP, up to 1 MB.",
      size: "Logo size",
      sizes: { small: "Small", medium: "Medium", large: "Large" },
    },
    displayName: "Name on documents",
    displayNamePlaceholder: "{{name}}",
    tagline: "Tagline",
    taglinePlaceholder: "e.g. Surprises · Smiles · Unforgettable Moments",
    colors: {
      main: "Main",
      mainHint: "Headings, the line under the header, the band.",
      accent: "Accent",
      accentHint: "Highlights and table details.",
      text: "Text",
      textHint: "Body text.",
      invalid: "Use a hex colour like #c2185b.",
      fromLogo: "From your logo",
      fromLogoHint: "Tap a swatch to use it as your main colour.",
      fromLogoFailed: "Couldn't read colours from this logo.",
      warnings: {
        mainOnWhite:
          "Your main colour is very light, so headings in it will be hard to read on white paper.",
        textOnWhite:
          "Your text colour is hard to read on white. Pick something darker.",
        accentOnWhite: "Your accent colour almost disappears on white.",
      },
    },
    fonts: {
      heading: "Headings",
      body: "Body text",
      invalid: "Pick a font from the list.",
    },
    details: {
      hint: "Leave any of these empty to keep it off your documents.",
      address: "Address",
      phone: "Phone or WhatsApp",
      email: "Email",
      emailPlaceholder: "{{email}}",
      website: "Website",
      instagram: "Instagram",
      registrationNumber: "RC number or TIN",
    },
    header: {
      hint: "Templates that pick their own style keep it. The built-in Simple templates use Classic and the Professional ones Band.",
      styles: {
        classic: "Classic",
        band: "Band",
        centred: "Centred",
      },
      descriptions: {
        classic:
          "Logo on the left, details beside it, a thin line in your main colour.",
        band: "A strip in your main colour with your logo and name.",
        centred: "Logo above your name, details on one line under it.",
      },
    },
    footer: {
      text: "Footer line",
      textPlaceholder: "e.g. Thank you for choosing Mascot 'N' Momentz",
      contact: "Show contact details in the footer",
      pageNumbers: "Show page numbers",
    },
    preview: {
      label: "Preview",
      hint: "Sample lines. Nothing changes until you save.",
      types: {
        invoice: "Invoice",
        receipt: "Receipt",
        quote: "Quote",
        terms: "Terms",
      },
    },
    tooLong: "That's too long. Shorten it a little.",
    emailInvalid: "That isn't a valid email address.",
    save: "Save letterhead",
    saving: "Saving…",
    saved: "Letterhead saved. New documents use it.",
  },
};
