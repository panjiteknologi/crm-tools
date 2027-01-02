/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as associatesData from "../associatesData.js";
import type * as auth from "../auth.js";
import type * as catatanTambahan from "../catatanTambahan.js";
import type * as cleanNps from "../cleanNps.js";
import type * as clearAllConnections from "../clearAllConnections.js";
import type * as crmNewClient from "../crmNewClient.js";
import type * as crmTargets from "../crmTargets.js";
import type * as customerComplain from "../customerComplain.js";
import type * as flyers from "../flyers.js";
import type * as http from "../http.js";
import type * as importBatch from "../importBatch.js";
import type * as importCrmTargets from "../importCrmTargets.js";
import type * as initData from "../initData.js";
import type * as isuKendala from "../isuKendala.js";
import type * as kolaborasiCrm from "../kolaborasiCrm.js";
import type * as kpiAnnual from "../kpiAnnual.js";
import type * as kunjunganEngagementPartnership from "../kunjunganEngagementPartnership.js";
import type * as masterAssociate from "../masterAssociate.js";
import type * as masterSegmentKlien from "../masterSegmentKlien.js";
import type * as migrate from "../migrate.js";
import type * as monthlySummary from "../monthlySummary.js";
import type * as notifications from "../notifications.js";
import type * as nps from "../nps.js";
import type * as prmReferralPencapaian from "../prmReferralPencapaian.js";
import type * as roles from "../roles.js";
import type * as seed from "../seed.js";
import type * as sertifikat from "../sertifikat.js";
import type * as staffTargets from "../staffTargets.js";
import type * as strukturDivisi from "../strukturDivisi.js";
import type * as strukturDivisiCrp from "../strukturDivisiCrp.js";
import type * as targets from "../targets.js";
import type * as uploads from "../uploads.js";
import type * as utils_authHelpers from "../utils/authHelpers.js";
import type * as utils_password from "../utils/password.js";
import type * as utils_rateLimiter from "../utils/rateLimiter.js";
import type * as utils_simpleHash from "../utils/simpleHash.js";
import type * as visitHistory from "../visitHistory.js";
import type * as waAudit from "../waAudit.js";
import type * as waBlastContacts from "../waBlastContacts.js";
import type * as waKonfirmasi from "../waKonfirmasi.js";
import type * as waSuspend from "../waSuspend.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  associatesData: typeof associatesData;
  auth: typeof auth;
  catatanTambahan: typeof catatanTambahan;
  cleanNps: typeof cleanNps;
  clearAllConnections: typeof clearAllConnections;
  crmNewClient: typeof crmNewClient;
  crmTargets: typeof crmTargets;
  customerComplain: typeof customerComplain;
  flyers: typeof flyers;
  http: typeof http;
  importBatch: typeof importBatch;
  importCrmTargets: typeof importCrmTargets;
  initData: typeof initData;
  isuKendala: typeof isuKendala;
  kolaborasiCrm: typeof kolaborasiCrm;
  kpiAnnual: typeof kpiAnnual;
  kunjunganEngagementPartnership: typeof kunjunganEngagementPartnership;
  masterAssociate: typeof masterAssociate;
  masterSegmentKlien: typeof masterSegmentKlien;
  migrate: typeof migrate;
  monthlySummary: typeof monthlySummary;
  notifications: typeof notifications;
  nps: typeof nps;
  prmReferralPencapaian: typeof prmReferralPencapaian;
  roles: typeof roles;
  seed: typeof seed;
  sertifikat: typeof sertifikat;
  staffTargets: typeof staffTargets;
  strukturDivisi: typeof strukturDivisi;
  strukturDivisiCrp: typeof strukturDivisiCrp;
  targets: typeof targets;
  uploads: typeof uploads;
  "utils/authHelpers": typeof utils_authHelpers;
  "utils/password": typeof utils_password;
  "utils/rateLimiter": typeof utils_rateLimiter;
  "utils/simpleHash": typeof utils_simpleHash;
  visitHistory: typeof visitHistory;
  waAudit: typeof waAudit;
  waBlastContacts: typeof waBlastContacts;
  waKonfirmasi: typeof waKonfirmasi;
  waSuspend: typeof waSuspend;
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
