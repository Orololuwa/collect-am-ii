import type { ResourceLanguage } from "i18next";

import assistant from "./assistant";
import billing from "./billing";
import bookings from "./bookings";
import colorScheme from "./color-scheme";
import customers from "./customers";
import dealRoom from "./deal-room";
import deals from "./deals";
import docs from "./docs";
import documents from "./documents";
import dragAndDrop from "./drag-and-drop";
import landing from "./landing";
import notifications from "./notifications";
import onboarding from "./onboarding";
import organizations from "./organizations";
import products from "./products";
import settings from "./settings";
import terms from "./terms";
import translation from "./translation";
import userAuthentication from "./user-authentication";
import workflows from "./workflows";

export default {
  assistant,
  billing,
  bookings,
  colorScheme,
  customers,
  dealRoom,
  deals,
  docs,
  documents,
  dragAndDrop,
  landing,
  notifications,
  onboarding,
  organizations,
  products,
  settings,
  terms,
  translation,
  userAuthentication,
  workflows,
} satisfies ResourceLanguage;
