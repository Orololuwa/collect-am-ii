import { APPS_SCRIPT_KEY_PROPERTY } from "./bookings-constants";

/**
 * The Apps Script a Google Form needs to send its responses to CollectAm,
 * with this form's address filled in. The API key lives in Script
 * Properties, never in the code.
 */
export function buildAppsScript(endpointUrl: string) {
  return `// Form → Extensions → Apps Script. Paste this, then:
// 1. Project Settings → Script Properties → Add script property:
//    ${APPS_SCRIPT_KEY_PROPERTY} = your CollectAm API key (sk_live_…)
// 2. Triggers → Add trigger: sendToCollectAm, From form, On form submit.
var COLLECT_AM_URL = '${endpointUrl}';

function sendToCollectAm(e) {
  post(e.response);
}

// Run once by hand to send responses that came in before the trigger.
// Responses CollectAm already has are skipped.
function sendAllResponses() {
  FormApp.getActiveForm().getResponses().forEach(post);
}

function post(response) {
  var key = PropertiesService.getScriptProperties().getProperty('${APPS_SCRIPT_KEY_PROPERTY}');
  var answers = response.getItemResponses().map(function (r) {
    return {
      itemId: String(r.getItem().getId()),
      question: r.getItem().getTitle(),
      answer: r.getResponse()
    };
  });
  var res = UrlFetchApp.fetch(COLLECT_AM_URL, {
    method: 'post',
    contentType: 'application/json',
    headers: { '${APPS_SCRIPT_KEY_PROPERTY}': key },
    payload: JSON.stringify({
      responseId: response.getId(),
      submittedAt: response.getTimestamp().toISOString(),
      respondentEmail: response.getRespondentEmail() || null,
      answers: answers
    }),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() >= 300) {
    console.error('CollectAm said ' + res.getResponseCode() + ': ' + res.getContentText());
  }
}
`;
}
