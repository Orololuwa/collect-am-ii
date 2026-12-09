export default {
  breadcrumb: "Bookings",
  pageTitle: "Bookings",
  bookingPageTitle: "Booking",
  formsBreadcrumb: "Connected forms",
  formsPageTitle: "Connected forms",
  formPageTitle: "Connected form",
  list: {
    title: "Bookings",
    description:
      "Responses from your connected booking forms. Each one waits here until you act on it.",
    tabs: { all: "All", new: "New" },
    manageForms: "Connected forms",
    columns: {
      customer: "Customer",
      event: "Event",
      form: "Form",
      package: "Package",
      status: "Status",
      submitted: "Received",
    },
    empty: {
      action: "Connect a form",
      description:
        "Connect a booking form and every response will show up here, with the customer added for you.",
      title: "No bookings yet",
    },
    emptyNew: "No new bookings. Everything has been looked at.",
    unnamed: "No name given",
    previous: "Previous",
    next: "Next",
    page: "Page {{page}} of {{totalPages}}",
  },
  status: {
    declined: "Declined",
    drafted: "Drafted",
    new: "New",
    spam: "Spam",
  },
  detail: {
    received: "Received {{date}} from {{form}}",
    details: "Booking details",
    fields: {
      customerName: "Customer",
      email: "Email",
      eventDate: "Event date",
      eventTime: "Event time",
      package: "Package",
      phone: "Phone",
      venue: "Venue",
    },
    googleEmail: "Google account",
    answers: "Every answer",
    answersDescription: "Exactly as the customer filled in the form.",
    customer: "Customer",
    openCustomer: "Open customer",
    noCustomer:
      "No customer was added because the response had no name, email or phone.",
    next: {
      title: "Next step",
      follows: "Bookings from this form follow",
      noWorkflow: "This form has no workflow yet.",
      chooseWorkflow: "Choose one",
      draft: "Draft the quote or invoice",
      draftPrompt: "Draft the first document for this booking.",
      draftHint:
        "The assistant reads this booking and prepares the first document of the workflow. Nothing reaches the customer until you press Send on the draft.",
      noCustomer:
        "Add the customer first: this response had no name, email or phone.",
      whatsapp: "Message on WhatsApp",
      whatsappMessage:
        "Hi {{name}}, thank you for booking with {{business}}. We've received your request{{when}} and will send your quotation and payment details shortly.",
      at: " at ",
      whatsappWhen: " for {{when}}",
      manualDeal: "Start a deal yourself",
    },
    actions: {
      declined: "Decline",
      new: "Mark as new",
      spam: "Mark as spam",
    },
  },
  forms: {
    title: "Connected forms",
    description:
      "Booking forms that send each response to CollectAm, such as a Google Form.",
    add: "Connect a form",
    addTitle: "Connect a booking form",
    addDescription:
      'Name it the way you\'d recognise it, like "Booking form" or "Corporate form".',
    name: "Name",
    nameRequired: "Give the form a name.",
    nameTooLong: "Keep the name under 100 characters.",
    workflow: "Workflow",
    workflowHint: "The workflow bookings from this form will follow.",
    noWorkflow: "None yet",
    create: "Connect",
    creating: "Connecting…",
    empty: "No forms connected yet.",
    columns: {
      bookings: "Bookings",
      lastReceived: "Last response",
      name: "Form",
      status: "Status",
      workflow: "Workflow",
    },
    never: "None yet",
    statusActive: "Receiving",
    statusPaused: "Paused",
    open: "Set up",
    settings: "Settings",
    recipients: "Who hears about new bookings",
    recipientsHint:
      "They get a notification in CollectAm and an email. If nobody is ticked, every member hears.",
    notifyEmails: "Also email",
    notifyEmailsHint:
      "Up to 5 addresses outside your team, one per line. Each email shows the customer's name, phone, email, package, event and venue.",
    tooManyEmails: "Add at most 5 addresses.",
    emailInvalid: "One of these isn't a valid email address.",
    paused: "Pause this form",
    pausedHint:
      "While paused, CollectAm refuses new responses. They stay in Google Forms; run sendAllResponses later to bring them in.",
    save: "Save",
    saving: "Saving…",
    reload: "Something on this page changed. Reload it and try again.",
    fieldMap: "Which question is which",
    fieldMapHint:
      "CollectAm reads these details from every response. It guessed from the question titles; check each one.",
    fieldMapWaiting:
      "Submit one response to the form first. Its questions will show up here to match.",
    notMapped: "Not on this form",
    setup: "Connect the Google Form",
    setupSteps: {
      step1: "Open the form in Google Forms, then Extensions → Apps Script.",
      step2: "Replace what's in the editor with the script below and save.",
      step3:
        "Project Settings → Script Properties → add collect-am-api-key with your API key as the value.",
      step4:
        "Triggers → Add trigger: sendToCollectAm, From form, On form submit.",
      step5:
        "Submit a test response. It shows up in Bookings within a few seconds.",
    },
    verifiedEmail:
      "To get each customer's Google email too, turn on Settings → Responses → Collect email addresses → Verified in the form.",
    apiKey: "API key",
    apiKeyReady:
      "Your organization has an API key ({{prefix}}…). Owners and admins can copy it from Settings → API keys.",
    apiKeyMissing:
      "Your organization has no API key yet. An owner or admin can create one in Settings → API keys.",
    openApiKeys: "Open API keys",
    copy: "Copy script",
    copied: "Copied",
    copyFailed: "Select the script and copy it.",
    script: "Script",
    archive: "Disconnect form",
    archiveHint:
      "Stops accepting this form's responses. Bookings already received stay.",
    lastReceived: "Last response {{date}}",
    bookingsCount_one: "{{count}} booking",
    bookingsCount_other: "{{count}} bookings",
  },
  toasts: {
    formArchived: "Form disconnected.",
    formCreated: "Connected {{name}}. Next, add the script to the form.",
    formSaved: "Saved {{name}}.",
    status: {
      declined: "Booking declined.",
      new: "Marked as new.",
      spam: "Marked as spam.",
    },
  },
};
