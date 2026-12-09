/** Limits on what a connected form may send with one response. */
export const MAX_ANSWERS = 200;
export const MAX_ANSWER_LENGTH = 5000;

/** Addresses outside the organization a form can tell about new bookings. */
export const MAX_NOTIFY_EMAILS = 5;

/** Responses one form may send a minute. */
export const BOOKING_INTAKE_RATE_LIMIT = 30;

export const BOOKINGS_PAGE_SIZE = 25;

export const CREATE_BOOKING_FORM_INTENT = "createBookingForm";
export const SAVE_BOOKING_FORM_INTENT = "saveBookingForm";
export const ARCHIVE_BOOKING_FORM_INTENT = "archiveBookingForm";
export const SET_BOOKING_STATUS_INTENT = "setBookingStatus";

/** The script property the Apps Script reads the API key from. */
export const APPS_SCRIPT_KEY_PROPERTY = "collect-am-api-key";
