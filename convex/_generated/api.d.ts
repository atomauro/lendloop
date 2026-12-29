/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as automation from "../automation.js";
import type * as automationHttp from "../automationHttp.js";
import type * as crons from "../crons.js";
import type * as http from "../http.js";
import type * as kyc from "../kyc.js";
import type * as lib_audit from "../lib/audit.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_dates from "../lib/dates.js";
import type * as lib_didit from "../lib/didit.js";
import type * as lib_loanTiming from "../lib/loanTiming.js";
import type * as lib_media from "../lib/media.js";
import type * as lib_notificationTemplates from "../lib/notificationTemplates.js";
import type * as lib_signing from "../lib/signing.js";
import type * as lib_starterActivity from "../lib/starterActivity.js";
import type * as lib_validate from "../lib/validate.js";
import type * as lib_webhookDelivery from "../lib/webhookDelivery.js";
import type * as lib_webhookUrl from "../lib/webhookUrl.js";
import type * as lib_wikimedia from "../lib/wikimedia.js";
import type * as loans from "../loans.js";
import type * as notifications from "../notifications.js";
import type * as requests from "../requests.js";
import type * as seed from "../seed.js";
import type * as social from "../social.js";
import type * as tools from "../tools.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  automation: typeof automation;
  automationHttp: typeof automationHttp;
  crons: typeof crons;
  http: typeof http;
  kyc: typeof kyc;
  "lib/audit": typeof lib_audit;
  "lib/auth": typeof lib_auth;
  "lib/dates": typeof lib_dates;
  "lib/didit": typeof lib_didit;
  "lib/loanTiming": typeof lib_loanTiming;
  "lib/media": typeof lib_media;
  "lib/notificationTemplates": typeof lib_notificationTemplates;
  "lib/signing": typeof lib_signing;
  "lib/starterActivity": typeof lib_starterActivity;
  "lib/validate": typeof lib_validate;
  "lib/webhookDelivery": typeof lib_webhookDelivery;
  "lib/webhookUrl": typeof lib_webhookUrl;
  "lib/wikimedia": typeof lib_wikimedia;
  loans: typeof loans;
  notifications: typeof notifications;
  requests: typeof requests;
  seed: typeof seed;
  social: typeof social;
  tools: typeof tools;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
