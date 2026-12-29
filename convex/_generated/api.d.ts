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
import type * as crons from "../crons.js";
import type * as automation from "../automation.js";
import type * as automationHttp from "../automationHttp.js";
import type * as http from "../http.js";
import type * as kyc from "../kyc.js";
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
  crons: typeof crons;
  automation: typeof automation;
  automationHttp: typeof automationHttp;
  http: typeof http;
  kyc: typeof kyc;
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
