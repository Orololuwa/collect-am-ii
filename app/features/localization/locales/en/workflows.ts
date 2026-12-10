export default {
  blankName: "New workflow",
  breadcrumb: "Workflows",
  documentTypes: {
    estimate: "Estimate",
    invoice: "Invoice",
    orderConfirmation: "Order confirmation",
    purchaseOrder: "Purchase order",
    quote: "Quote",
    salesOrder: "Sales order",
  },
  editor: {
    addCaution: "Add caution fee",
    addCautionRefund: "Add caution refund",
    cautionDescription:
      "A refundable caution fee the customer pays from the deal page. You set the amount on each deal, and it isn't counted as income.",
    cautionRefundDescription:
      "After the settle-after date, you enter the caution you hold and anything you're keeping, with photos if you like. The customer is asked for the account to refund the rest to; you send it from your bank and mark it sent.",
    cautionRefundGate: {
      description: "Then you refund it from your bank",
      title: "Customer gives their refund account",
    },
    advanceReceipt: "When the payment lands",
    auto: "Auto",
    back: "Workflows",
    canvas: {
      addHere: "Add a step here",
      addStep: "Add a step",
      addStepHint: "Drag onto a line to insert, or click to add at the end.",
      end: "Deal closed",
      fit: "Fit",
      insertBefore: "Add a step before {{name}}",
      insertFirst: "Add a step at the start",
      insertLast: "Add a step at the end",
      start: "Deal starts",
      zoomIn: "Zoom in",
      zoomHint: "Reset to 100%. Hold Ctrl or ⌘ and scroll, or pinch, to zoom.",
      zoomOut: "Zoom out",
    },
    carryBalanceHint: "One line: the total less payments so far",
    carryDepositHint: "One line: a share of the agreed total",
    carryItemsHint: "Copied from the latest accepted document",
    gate: {
      description: "Or declines, or asks for changes",
      descriptionWithPo: "With their PO number. Can ask for changes",
      title: "Customer accepts",
      titleWithPo: "Customer accepts and sends their PO",
      descriptionFixed: "Or declines",
      descriptionWithPoFixed: "With their PO number",
    },
    hasProblem: "Has a problem to fix",
    lanes: {
      customer: "Customer",
      customerHint: "On the deal's share link",
      you: "You",
      youHint: "Your team",
    },
    moveDownShort: "Move down",
    moveUpShort: "Move up",
    noOpenDeals: "No open deals use it",
    openDeals_one: "Used by {{count}} open deal",
    openDeals_other: "Used by {{count}} open deals",
    problems_one: "{{count}} problem to fix",
    problems_other: "{{count}} problems to fix",
    ready: "Ready to use",
    removeShort: "Remove step",
    selectStep: "Pick a step to edit it.",
    stepCount_one: "{{count}} step",
    stepCount_other: "{{count}} steps",
    stepOf: "Step {{number}} of {{total}}",
    stepSettings: "Step settings",
    summary: {
      beforeEvent_one: "Due {{count}} hour before the event",
      beforeEvent_other: "Due {{count}} hours before the event",
      depositWithCaution: "{{percent}}% deposit + caution",
      caution: "Refundable, paid from the share link",
      cautionRefund: "Deductions, then refund to their account",
      balance: "The balance",
      deposit: "{{percent}}% deposit",
      payment: "Paid online from the share link",
      receipt: "Emailed when the payment lands",
      terms_one: "Due in {{count}} day",
      terms_other: "Due in {{count}} days",
      validity_one: "Valid {{count}} day",
      validity_other: "Valid {{count}} days",
    },
    untitledStep: "Untitled step",
    view: "View",
    views: {
      canvas: "Canvas",
      steps: "Steps",
    },
    addDocument: "Add document",
    addPayment: "Add payment",
    addReceipt: "Add receipt",
    advance: "When it's this step's turn",
    advanceAutomatic: "Send it automatically",
    advanceAutomaticReceipt: "Issue it automatically",
    advanceManual: "Let me review it first",
    carryBalance: "The balance still owed",
    carryDeposit: "A deposit",
    carryItems: "The items agreed so far",
    carryItemsFirst: "Products you pick for the deal",
    defaultTemplate: "Your default template",
    depositPercent: "Deposit (%)",
    description: "Description",
    descriptionPlaceholder: "When to use this workflow",
    documentType: "Document",
    issuesTitle: "Fix these before saving:",
    lines: "Lines on this document",
    moveDown: "Move {{name}} down",
    moveUp: "Move {{name}} up",
    name: "Workflow name",
    nameRequired: "Enter a name for the workflow.",
    nameTooLong: "Keep the name under 120 characters.",
    paymentDescription:
      "The customer pays the latest document from the deal page, by card or bank transfer.",
    dueWhen: "When it's due",
    dueAfterSending: "After it's sent",
    dueBeforeEvent: "Before the event",
    dueBeforeEventHours: "Hours before the event",
    paymentTermsDaysFallback: "Without an event date, due in (days)",
    collectsCaution: "Collect the caution with this invoice",
    collectsCautionHint:
      "The {{percent}}% is worked out without the caution, then the caution is added in full. Otherwise it goes on the balance.",
    paymentTermsDays: "Payment due in (days)",
    receiptDescription:
      "A receipt for the payment above, emailed to the customer.",
    remove: "Remove {{name}}",
    negotiable: "Let them negotiate",
    negotiableHint:
      "They can suggest their own quantities, prices, tax and discounts. You approve or turn down what they suggest.",
    terms: "Terms and conditions",
    noTerms: "None",
    termsHint:
      "Customers tick to accept them with this document, and get a copy by email.",
    manageTerms: "Manage terms",
    writeTerms: "Write your terms",
    requestsPurchaseOrder: "Ask for their purchase order",
    requestsPurchaseOrderHint:
      "When they accept, they give their PO number and can attach their PO file. Later documents show the number.",
    requiresAcceptance: "The customer must accept it",
    requiresAcceptanceHint:
      "They can accept, decline or ask for changes from the deal page.",
    runningDealsNote:
      "Changes apply to new deals. Deals already running keep their steps.",
    save: "Save workflow",
    saved: "Saved",
    stepLabel: "Step {{number}}",
    stepName: "Step name",
    steps: "Steps",
    stepsHint:
      "A deal moves through these in order. Payments collect the document before them.",
    template: "Template",
    unsaved: "Unsaved changes",
    validityDays: "Valid for (days)",
  },
  gallery: {
    categories: {
      bookings: "Bookings and rentals",
      goods: "Selling goods",
      projects: "Projects and custom work",
      services: "Services",
    },
    highlights: {
      caution: "Refundable caution",
      deposit: "{{percent}}% upfront",
      depositWithCaution: "{{percent}}% + caution upfront",
      dueBeforeEvent_one: "Balance due {{count}} hour before the event",
      dueBeforeEvent_other: "Balance due {{count}} hours before the event",
      paidUpfront: "Paid before delivery",
      purchaseOrder: "Asks for their PO",
      terms_one: "Invoice due in {{count}} day",
      terms_other: "Invoice due in {{count}} days",
      validity_one: "{{type}} valid {{count}} day",
      validity_other: "{{type}} valid {{count}} days",
    },
    blankDescription: "Start with a single quote and build the steps yourself.",
    blankTitle: "Start from scratch",
    description:
      "Pick the flow closest to how you sell. You can change every step afterwards.",
    title: "New workflow",
    use: "Use this",
  },
  issues: {
    cautionOnlyOnce: "A workflow can take one caution fee and refund it once.",
    cautionIsALineItem:
      "Add the caution as a line on your quote or invoice instead. Remove this step.",
    depositNeedsEarlierDocument:
      "Deposits and balances need an itemised document before them.",
    depositPercentOutOfRange: "Enter a deposit between 1% and 100%.",
    documentTypeRequired: "Choose which document to send.",
    firstStepMustBeDocument: "The first step must be a document.",
    nameRequired: "Give the step a name.",
    nameTooLong: "Keep the step name under 80 characters.",
    paymentNeedsDocument:
      "A payment needs a priced document before it (since the last payment).",
    receiptMustFollowPayment: "A receipt must come right after a payment.",
    dueBeforeEventOutOfRange:
      "Due before the event must be between 1 and 720 hours.",
    termsNotFound: "Those terms are gone. Choose others or none.",
    templateNotFound: "That template isn't available any more. Pick another.",
    tooFewSteps: "Add at least one step.",
    tooManySteps: "A workflow can have at most 15 steps.",
  },
  kinds: {
    caution: "Caution fee",
    cautionRefund: "Caution refund",
    document: "Document",
    payment: "Payment",
    receipt: "Receipt",
  },
  list: {
    active: "Active",
    archive: "Archive",
    archived: "Archived",
    description:
      "The documents and payments a deal moves through, from first quote to receipt.",
    empty: "No workflows yet",
    emptyDescription:
      "Start from a real-life sample, like quote to invoice or deposit and balance.",
    newWorkflow: "New workflow",
    noArchived: "No archived workflows",
    open: "Open",
    restore: "Restore",
    statusLabel: "Show",
    steps_one: "{{count}} step",
    steps_other: "{{count}} steps",
    title: "Workflows",
  },
  newBreadcrumb: "New workflow",
  newPageTitle: "New workflow",
  pageTitle: "Workflows",
  payment: {
    title: "How customers pay",
    description:
      "What the deal page offers when a payment is due. New deals use these; deals already running keep theirs.",
    options: {
      bankTransfer: "Bank transfer",
      paystack: "Paystack",
      stripe: "Stripe",
    },
    hints: {
      bankTransfer:
        "Customers see your account details and tell you when they've paid. You record the payment.",
      paystack: "Card, bank or USSD online. Recorded for you.",
      stripe: "Card online. Recorded for you.",
    },
    notSetUp: "Not set up on this CollectAm yet.",
    account: "Account customers pay into",
    bankName: "Bank",
    accountNumber: "Account number",
    accountName: "Account name",
    noAccountYet:
      "Until you add an account, customers are asked to contact you for payment details.",
    issues: {
      bankDetailsIncomplete:
        "Fill in the bank, account number and account name.",
      noPaymentOption: "Choose at least one way to pay.",
    },
  },
  samples: {
    simpleInvoice: {
      description:
        "Invoice straight away, get paid, send the receipt. For one-off sales and services that don't need a quote first.",
      name: "Simple invoice",
    },
    surpriseBooking: {
      description:
        "For surprises, mascots and party entertainers: a quote the customer accepts with your terms, 70% plus the refundable caution to book, the balance due 24 hours before the event, then the caution settled after it.",
      name: "Surprise booking",
    },
    surpriseBookingWithoutQuote: {
      description:
        "The same as Surprise booking for fixed-price packages: the customer accepts a booking confirmation and your terms instead of a quote.",
      name: "Surprise booking, fixed packages",
    },
    eventCentreBooking: {
      description:
        "For halls and event spaces: a quote, then the booking invoice with the refundable caution as one of its lines. After the event you settle the caution, keeping anything for damage.",
      name: "Event centre booking",
    },
    shortLetStay: {
      description:
        "For short-let apartments and Airbnb hosts: the booking invoice with the caution as one of its lines, then the caution refund after check-out.",
      name: "Short-let apartment stay",
    },
    agencyProject: {
      description:
        "An estimate the client signs off, half upfront to kick off, and the rest when you deliver. For websites, branding and campaigns.",
      name: "Agency or design project",
    },
    constructionProject: {
      description:
        "An estimate for the job, 40% mobilisation so you can buy materials, then a completion invoice when the work is done.",
      name: "Building, renovation or installation",
    },
    eventCatering: {
      description:
        "Quote the menu, confirm the order, collect 70% before you buy ingredients and the rest the day before the event.",
      name: "Catering and event supply",
    },
    freelanceJob: {
      description:
        "Send a quote, invoice as soon as it's accepted and get paid within a week. For one-off jobs like a logo, an audit or a few days of consulting.",
      name: "Freelance or consulting job",
    },
    madeToOrder: {
      description:
        "For furniture, tailoring, printing and other custom work: quote, a sales order the customer approves, 60% to start and the balance before delivery.",
      name: "Made to order",
    },
    photographyBooking: {
      description:
        "A quote to hold the date, a 30% booking deposit, and the balance just before the shoot or event.",
      name: "Photography or event booking",
    },
    purchaseOrderSupply: {
      description:
        "For suppliers to companies: they accept your quote with their purchase order number, you confirm the order, then invoice on 30-day terms quoting their PO.",
      name: "Supplying businesses with purchase orders",
    },
    retailOrder: {
      description:
        "The customer confirms what they're buying, pays upfront and gets a receipt. For orders taken in store, on WhatsApp or on Instagram.",
      name: "Shop or online order",
    },
    wholesaleOnCredit: {
      description:
        "For distributors supplying shops and businesses: a quote, a sales order, then an invoice they pay within 30 days.",
      name: "Wholesale on credit",
    },
  },
  stepNames: {
    bookingInvoice: "Booking invoice",
    bookingPayment: "Booking payment",
    caution: "Caution fee",
    cautionReceipt: "Caution receipt",
    cautionRefund: "Caution refund",
    balanceInvoice: "Balance invoice",
    balancePayment: "Balance payment",
    bookingDeposit: "Booking deposit",
    bookingDepositInvoice: "Booking deposit invoice",
    completionInvoice: "Completion invoice",
    completionPayment: "Completion payment",
    depositInvoice: "Deposit invoice",
    depositPayment: "Deposit payment",
    estimate: "Estimate",
    finalInvoice: "Final invoice",
    finalPayment: "Final payment",
    invoice: "Invoice",
    kickoffInvoice: "Kick-off invoice",
    kickoffPayment: "Kick-off payment",
    mobilisationInvoice: "Mobilisation invoice",
    mobilisationPayment: "Mobilisation payment",
    orderConfirmation: "Order confirmation",
    payment: "Payment",
    quote: "Quote",
    receipt: "Receipt",
    salesOrder: "Sales order",
  },
  toasts: {
    archived: "Workflow archived",
    created: "{{name}} created",
    restored: "Workflow restored",
    saved: "{{name}} saved",
  },
};
