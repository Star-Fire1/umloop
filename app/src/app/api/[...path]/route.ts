// File: app/src/app/api/[...path]/route.ts
// Production REST API using Firebase Admin SDK for atomic buyer receipt confirmation & global reuse counter

import crypto from "crypto";
import nodemailer from "nodemailer";
import { NextRequest, NextResponse } from "next/server";
import { FieldValue, FieldPath, type Transaction } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "../../../backend/firebaseAdmin";

export const runtime = "nodejs";

export interface Profile {
  uid: string;
  name: string;
  email: string;
  faculty: string;
  year: string;
  pickup: string;
  verified: boolean;
  loggedIn: boolean;
}

interface StoredListing {
  id: string;
  title: string;
  price: number;
  quantity?: number;
  type: "sell" | "donate" | "exchange";
  category: "Books" | "Tech" | "Fashion" | "Dorm" | "Textile";
  reuse_category: "Exchange" | "Donation" | "Affordable Resale" | "Recyclable";
  status: "Available" | "Reserved" | "Completed" | "Removed";
  is_test: boolean;
  is_paused: boolean;
  is_boosted: boolean;
  boosted_until: string | null;
  boosted_once?: boolean;
  owner_uid?: string | null;
  owner_email: string;
  condition: string;
  image: string;
  images: string[];
  thumbnail?: string;
  seller: string;
  location: string;
  description: string;
  tagline: string;
  created_at: string;
}

export interface PickupRequest {
  id: string;
  listingId?: string;
  listing_id?: string;
  listing_title?: string;
  quantity?: number;
  owner_uid?: string | null;
  owner_email: string;
  owner_name?: string;
  person: string;
  requester_uid?: string | null;
  requester_email: string;
  message: string;
  date: string;
  pickup_at: string | null;
  location: string;
  request_status: "Pending" | "Accepted" | "Rejected" | "Cancelled" | "Completed";
  is_test: boolean;
  confirmed_by_requester: boolean;
  confirmed_by_owner: boolean;
  created_at?: string;
  accepted_at?: string | null;
  accepted_by_uid?: string | null;
  accepted_by_role?: "owner" | null;
  rejected_at?: string | null;
  rejected_by_uid?: string | null;
  rejected_by_role?: "owner" | null;
  cancelled_at?: string | null;
  cancelled_by_uid?: string | null;
  cancelled_by_role?: "owner" | "requester" | null;
  owner_confirmed_at?: string | null;
  owner_confirmed_by_uid?: string | null;
  requester_confirmed_at?: string | null;
  requester_confirmed_by_uid?: string | null;
  completed_at?: unknown;
  completed_by_uid?: string | null;
  completed_by_role?: "owner" | "requester" | null;
}

interface StoredMessage {
  id: string;
  senderEmail: string;
  text: string;
  time: string;
}

interface StoredThread {
  id: string;
  listingId: string;
  participants: string[];
  participantNames: Record<string, string>;
  unreadBy: Record<string, number>;
  messages: StoredMessage[];
}

interface StoredWanted {
  id: string;
  title: string;
  category: string;
  budget: number;
  donation: boolean;
  faculty: string;
  year: string;
  posted: string;
  location: string;
  description: string;
  requester: string;
  owner_email: string;
  created_at?: string;
}

export interface BoostTransaction {
  id: string;
  listingId: string;
  userEmail: string;
  amount: number;
  currency: "MYR";
  paymentMethod: "QR_CODE";
  status: "Pending" | "Completed" | "Rejected";
  paymentReference?: string;
  createdAt: string;
  boostedUntil?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  rejectReason?: string | null;
}

interface StoredNotification {
  id: string;
  recipientUid: string;
  type: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  listingId: string | null;
}

type JsonObject = Record<string, unknown>;

const ALLOWED_CATEGORIES = ["Books", "Tech", "Fashion", "Dorm", "Textile"] as const;
const ALLOWED_REUSE_CATEGORIES = [
  "Exchange",
  "Donation",
  "Affordable Resale",
  "Recyclable",
] as const;
const ALLOWED_LISTING_TYPES = ["sell", "donate", "exchange"] as const;
const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "webp", "image/gif"].map((m) =>
  m === "webp" ? "image/webp" : m
);

const MAX_IMAGE_BYTES = 700 * 1024; // Aligns single-upload cap with Firestore 1 MB document limit
const MAX_IMAGES_PER_LISTING = 6;
const MAX_LISTING_DOC_BYTES = 950 * 1024; // Safety headroom under Firestore's 1 MiB limit
const MAX_JSON_BODY_BYTES = 1536 * 1024; // 1.5 MiB cap on incoming JSON payloads
const MAX_THUMBNAIL_BYTES = 30 * 1024; // Target ~30 KB raw thumbnail bytes (~40 KB base64)
const MAX_THUMBNAIL_DIMENSION = 400;
const MAX_SAVED_ITEMS = 200;
const MAX_MESSAGES_PER_THREAD = 500;
const MAX_THREAD_DOC_BYTES = 950 * 1024;
const MAX_LISTINGS_FETCH = 500;
const DEFAULT_LISTINGS_PAGE_LIMIT = 20;
const MAX_LISTINGS_PAGE_LIMIT = 30;
const MAX_WANTED_FETCH = 500;
const MAX_TRANSACTIONS_FETCH = 200;
const DEFAULT_NOTIFICATIONS_LIMIT = 50;
const MAX_NOTIFICATIONS_LIMIT = 100;
const FIRESTORE_GET_ALL_CHUNK = 100;

const MAX_PRICE_MYR = 10000;
const BOOST_PRICE_MYR = Number(process.env.BOOST_PRICE_MYR || "5") || 5;
const BOOST_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const ALLOWED_STUDY_YEARS_MAP: Record<string, string> = {
  foundation: "Foundation",
  "year 1": "Year 1",
  "year 2": "Year 2",
  "year 3": "Year 3",
  "year 4": "Year 4",
  "year 5": "Year 5",
  master: "Master",
  "master's": "Master's",
  masters: "Master's",
  postgraduate: "Postgraduate",
  phd: "PhD",
};
const MAX_PICKUP_FUTURE_MS = 365 * 24 * 60 * 60 * 1000;
const PICKUP_PAST_TOLERANCE_MS = 5 * 60 * 1000;

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_EMAIL_HOURLY_LIMIT = 5;
const OTP_EMAIL_WINDOW_MS = 60 * 60 * 1000;
const OTP_IP_WINDOW_LIMIT = Math.max(
  1,
  Number.parseInt(process.env.OTP_IP_WINDOW_LIMIT || "20", 10) || 20
);
const OTP_IP_WINDOW_MS = 15 * 60 * 1000;
const SMTP_TIMEOUT_MS = 10000;

const TIMEZONE_MY = "Asia/Kuala_Lumpur";

function isAllowedCategory(val: unknown): val is StoredListing["category"] {
  return typeof val === "string" && (ALLOWED_CATEGORIES as readonly string[]).includes(val);
}

function isAllowedReuseCategory(val: unknown): val is StoredListing["reuse_category"] {
  return (
    typeof val === "string" &&
    (ALLOWED_REUSE_CATEGORIES as readonly string[]).includes(val)
  );
}

function isAllowedListingType(val: unknown): val is StoredListing["type"] {
  return typeof val === "string" && (ALLOWED_LISTING_TYPES as readonly string[]).includes(val);
}

function isValidFirestoreDocId(id: string): boolean {
  if (!id || id !== id.trim()) return false;
  if (id === "." || id === "..") return false;
  if (id.includes("/") || id.includes("\\")) return false;
  if (/[\x00-\x1f\x7f]/.test(id)) return false;
  if (/^__.*__$/.test(id)) return false;
  if (Buffer.byteLength(id, "utf8") > 1200) return false;
  return true;
}

function decodePathId(raw: string): string | null {
  try {
    const decoded = decodeURIComponent(raw).trim();
    return isValidFirestoreDocId(decoded) ? decoded : null;
  } catch {
    return null;
  }
}

function getSessionSecretOrNull(): string | null {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    return null;
  }
  return secret;
}

function requireSessionSecret(): string {
  const secret = getSessionSecretOrNull();
  if (!secret) {
    throw new Error("SESSION_CONFIG_ERROR");
  }
  return secret;
}

function isValidUmEmail(email: string): boolean {
  const cleaned = email.trim().toLowerCase();
  if (!cleaned || cleaned.length > 254) return false;
  const parts = cleaned.split("@");
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (domain !== "siswa.um.edu.my") return false;
  if (!local || local.startsWith(".") || local.endsWith(".") || local.includes("..")) {
    return false;
  }
  if (!/^[a-z0-9._%+-]+$/.test(local)) return false;
  return isValidFirestoreDocId(cleaned);
}

function hasOwn(obj: JsonObject, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function getTestAccountEmailSet(): Set<string> {
  return new Set(
    (process.env.TEST_ACCOUNT_EMAILS || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

function isTestAccountEmail(email?: string | null): boolean {
  if (!email) return false;
  return getTestAccountEmailSet().has(email.trim().toLowerCase());
}

// BUG-22 & D6: Anything touched by a listed test account is forced to is_test: true.
// Regular students still cannot spoof is_test unless ALLOW_CLIENT_IS_TEST=true.
function resolveIsTestFlag(
  requested: unknown,
  ...emails: Array<string | null | undefined>
): boolean {
  if (emails.some((e) => isTestAccountEmail(e))) {
    return true;
  }
  if (process.env.ALLOW_CLIENT_IS_TEST === "true") {
    return requested === true;
  }
  return false;
}

function getAdminEmailSet(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return getAdminEmailSet().has(email.trim().toLowerCase());
}

function toIsoOrNull(val: unknown): string | null {
  if (!val) return null;
  if (typeof val === "string") {
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
  }
  if (
    typeof val === "object" &&
    val !== null &&
    "toDate" in val &&
    typeof (val as { toDate: unknown }).toDate === "function"
  ) {
    const d = (val as { toDate: () => Date }).toDate();
    return d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
  }
  return null;
}

function parseStudyYear(
  raw: unknown,
  opts: { required?: boolean } = {}
): { ok: true; value: string } | { ok: false; message: string } {
  const textRes = parseSafeText(raw, "Year", {
    maxLen: 30,
    required: opts.required,
  });
  if (!textRes.ok) return textRes;
  if (!textRes.value) return { ok: true, value: "" };
  const canonical = ALLOWED_STUDY_YEARS_MAP[textRes.value.toLowerCase()];
  if (!canonical) {
    return {
      ok: false,
      message:
        "Invalid year of study. Allowed values: Foundation, Year 1–Year 5, Master, Postgraduate, PhD.",
    };
  }
  return { ok: true, value: canonical };
}

function formatMalaysiaDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    timeZone: TIMEZONE_MY,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

function formatMalaysiaTime(date = new Date()): string {
  return new Intl.DateTimeFormat("en-MY", {
    timeZone: TIMEZONE_MY,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

function parseSafeText(
  raw: unknown,
  fieldName: string,
  opts: { maxLen: number; required?: boolean; allowNewlines?: boolean }
): { ok: true; value: string } | { ok: false; message: string } {
  if (raw === undefined || raw === null) {
    if (opts.required) {
      return { ok: false, message: `${fieldName} is required.` };
    }
    return { ok: true, value: "" };
  }
  if (typeof raw !== "string") {
    return { ok: false, message: `${fieldName} must be a string.` };
  }
  const controlPattern = opts.allowNewlines
    ? /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g
    : /[\x00-\x1f\x7f]/g;
  const cleaned = raw.replace(controlPattern, "").trim();
  if (opts.required && !cleaned) {
    return { ok: false, message: `${fieldName} is required.` };
  }
  if (cleaned.length > opts.maxLen) {
    return {
      ok: false,
      message: `${fieldName} cannot exceed ${opts.maxLen} characters.`,
    };
  }
  return { ok: true, value: cleaned };
}

function parseMoney(
  raw: unknown,
  fieldName: string,
  opts: { min?: number; max?: number } = {}
): { ok: true; value: number } | { ok: false; message: string } {
  const min = opts.min ?? 0;
  const max = opts.max ?? MAX_PRICE_MYR;

  let value: number;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) {
      return { ok: false, message: `${fieldName} must be a finite number.` };
    }
    value = raw;
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) {
      return {
        ok: false,
        message: `${fieldName} must be a valid non-negative number (up to 2 decimal places).`,
      };
    }
    value = Number(trimmed);
  } else {
    return { ok: false, message: `${fieldName} must be a valid number.` };
  }

  if (!Number.isFinite(value) || value < min || value > max) {
    if (min === max) {
      return { ok: false, message: `${fieldName} must be RM ${min}.` };
    }
    return {
      ok: false,
      message: `${fieldName} must be between RM ${min} and RM ${max}.`,
    };
  }

  // Normalize floating-point noise (e.g. 1.1000000000000001 -> 1.1)
  const rounded = Math.round(value * 100) / 100;
  if (Math.abs(value - rounded) > 1e-9) {
    return {
      ok: false,
      message: `${fieldName} can have at most 2 decimal places.`,
    };
  }
  return { ok: true, value: rounded };
}

function isValidImageUrl(raw: string): boolean {
  const u = raw.trim();
  if (!u || /[\x00-\x1f\x7f\s]/.test(u)) return false;

  if (u.startsWith("data:")) {
    const match = /^data:image\/(jpeg|png|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(u);
    if (!match) return false;
    const base64Data = match[2];
    const estimatedBytes = Math.floor((base64Data.length * 3) / 4);
    return estimatedBytes > 0 && estimatedBytes <= MAX_IMAGE_BYTES;
  }

  if (u.length > 2048) return false;
  try {
    const parsed = new URL(u);
    if (parsed.protocol === "https:") return true;
    if (
      process.env.NODE_ENV !== "production" &&
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function sniffImageMime(buf: Buffer): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }
  if (buf.length >= 6) {
    const head6 = buf.subarray(0, 6).toString("ascii");
    if (head6 === "GIF87a" || head6 === "GIF89a") {
      return "image/gif";
    }
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

// BUG-56 Option A: Generate a ~30 KB WebP thumbnail strictly from validated base64 data URLs.
// Never fetch arbitrary external https:// URLs to prevent SSRF.
async function generateThumbnailDataUrl(source: string): Promise<string | null> {
  const trimmed = source.trim();
  if (!trimmed.startsWith("data:")) {
    return null;
  }
  const match = /^data:image\/(jpeg|png|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(trimmed);
  if (!match) {
    return null;
  }

  const inputBuffer = Buffer.from(match[2], "base64");
  if (inputBuffer.byteLength === 0 || inputBuffer.byteLength > MAX_IMAGE_BYTES) {
    return null;
  }
  if (!sniffImageMime(inputBuffer)) {
    throw new Error("INVALID_IMAGE_DATA");
  }

  // Install `sharp` in app/package.json to enable server-side thumbnail compression.
  type SharpFn = (typeof import("sharp"))["default"];
  let sharpModule: SharpFn | null = null;
  try {
    const loaded = await import("sharp");
    sharpModule = loaded.default ?? (loaded as unknown as SharpFn);
  } catch (err) {
    console.warn(
      "[UMLoop Thumbnail] 'sharp' is not available; skipping thumbnail generation.",
      err
    );
    return null;
  }

  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: MAX_THUMBNAIL_DIMENSION, quality: 72 },
    { maxDim: MAX_THUMBNAIL_DIMENSION, quality: 65 },
    { maxDim: 320, quality: 60 },
    { maxDim: 260, quality: 55 },
  ];

  let out: Buffer | null = null;
  try {
    for (const { maxDim, quality } of attempts) {
      const candidate = await sharpModule(inputBuffer, { failOn: "none" })
        .rotate()
        .resize({
          width: maxDim,
          height: maxDim,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality })
        .toBuffer();
      out = candidate;
      if (candidate.byteLength <= MAX_THUMBNAIL_BYTES) {
        break;
      }
    }
  } catch (err) {
    console.error("[UMLoop Thumbnail] Failed to generate listing thumbnail:", err);
    throw new Error("INVALID_IMAGE_DATA");
  }

  if (!out || out.byteLength === 0) {
    throw new Error("INVALID_IMAGE_DATA");
  }
  // Skip storing a thumbnail when WebP ends up larger than the original image
  if (out.byteLength >= inputBuffer.byteLength) {
    return null;
  }

  return `data:image/webp;base64,${out.toString("base64")}`;
}

function isBoostActive(listing: Partial<StoredListing>, nowMs = Date.now()): boolean {
  if (!listing.is_boosted || !listing.boosted_until) return false;
  const untilMs = Date.parse(listing.boosted_until);
  if (!Number.isFinite(untilMs)) return false;
  return untilMs > nowMs;
}

async function readJsonObject(
  req: NextRequest
): Promise<{ ok: true; data: JsonObject } | { ok: false; status: number; message: string }> {
  const lenHeader = req.headers.get("content-length");
  if (lenHeader) {
    const parsedLen = Number.parseInt(lenHeader, 10);
    if (Number.isFinite(parsedLen) && parsedLen > MAX_JSON_BODY_BYTES) {
      return { ok: false, status: 413, message: "Request body is too large." };
    }
  }

  const rawText = await req.text().catch(() => null);
  if (rawText === null) {
    return { ok: false, status: 400, message: "Unable to read request body." };
  }
  if (Buffer.byteLength(rawText, "utf8") > MAX_JSON_BODY_BYTES) {
    return { ok: false, status: 413, message: "Request body is too large." };
  }
  if (rawText.trim() === "") {
    return { ok: true, data: {} };
  }
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, status: 400, message: "Request body must be a valid JSON object." };
    }
    return { ok: true, data: parsed as JsonObject };
  } catch {
    return { ok: false, status: 400, message: "Request body must be a valid JSON object." };
  }
}

function getAllowlist(): Set<string> {
  const envOrigins = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter((s) => Boolean(s) && !s.includes("*"));

  const defaults = ["https://umloop.vercel.app"];
  if (process.env.NODE_ENV !== "production") {
    defaults.push("http://localhost:3000", "http://localhost:3001");
  }

  return new Set([...defaults, ...envOrigins]);
}

function getSameOrigins(req: NextRequest): Set<string> {
  const same = new Set<string>();
  const protoRaw =
    req.headers.get("x-forwarded-proto") || req.nextUrl.protocol.replace(":", "");
  const proto = protoRaw.split(",")[0]?.trim() || "https";
  const hostRaw = req.headers.get("x-forwarded-host") || req.headers.get("host") || "";
  const host = hostRaw.split(",")[0]?.trim();
  if (host) {
    same.add(`${proto}://${host}`);
  }
  if (req.nextUrl.origin && req.nextUrl.origin !== "null") {
    same.add(req.nextUrl.origin);
  }
  return same;
}

// BUG-19: Strict exact-match CORS allowlist (no wildcard preview domains)
function getAllowedOrigin(req: NextRequest): string | null {
  const origin = req.headers.get("origin");
  if (!origin) return null;
  const normalized = origin.trim().replace(/\/+$/, "");
  return getAllowlist().has(normalized) ? normalized : null;
}

// BUG-18: Reject cross-site state-changing browser requests without a Bearer token
function isTrustedRequestOrigin(req: NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;

  const authHeader = req.headers.get("authorization");
  if (authHeader && /^bearer\s+/i.test(authHeader)) return true;

  const secFetchSite = req.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite === "cross-site") return false;

  const allowlist = getAllowlist();
  const sameOrigins = getSameOrigins(req);

  const origin = req.headers.get("origin");
  if (origin !== null) {
    const normalized = origin.trim().replace(/\/+$/, "");
    if (!normalized || normalized === "null") return false;
    return allowlist.has(normalized) || sameOrigins.has(normalized);
  }

  const referer = req.headers.get("referer");
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      return allowlist.has(refOrigin) || sameOrigins.has(refOrigin);
    } catch {
      return false;
    }
  }

  // Non-browser CLI/server requests with no Origin, Referer, or cross-site Sec-Fetch-Site
  return true;
}

function withCors(req: NextRequest, res: NextResponse): NextResponse {
  const allowedOrigin = getAllowedOrigin(req);
  if (allowedOrigin) {
    res.headers.set("Access-Control-Allow-Origin", allowedOrigin);
    res.headers.set("Access-Control-Allow-Credentials", "true");
    res.headers.set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
    res.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.headers.set("Vary", "Origin");
    res.headers.set("Access-Control-Expose-Headers", "X-Total-Count");
  }
  return res;
}

function errorResponse(req: NextRequest, message: string, status: number): NextResponse {
  return withCors(req, NextResponse.json({ message, error: message }, { status }));
}

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

function hashIpForRateLimit(ip: string): string {
  const secret = getSessionSecretOrNull();
  if (secret) {
    return crypto.createHmac("sha256", secret).update(ip).digest("hex").slice(0, 32);
  }
  return crypto.createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

function hashOtpCode(email: string, code: string): string {
  return crypto
    .createHmac("sha256", requireSessionSecret())
    .update(`otp:${email.toLowerCase()}:${code}`)
    .digest("hex");
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(email: string, sessionVersion: number): string {
  const payload = Buffer.from(
    JSON.stringify({
      email: email.toLowerCase(),
      v: sessionVersion,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    }),
    "utf-8"
  ).toString("base64url");

  const sig = crypto
    .createHmac("sha256", requireSessionSecret())
    .update(payload)
    .digest("base64url");

  return `${payload}.${sig}`;
}

function verifySessionToken(
  token: string
): { email: string; v: number; exp: number } | null {
  const secret = getSessionSecretOrNull();
  if (!secret) {
    console.error("[UMLoop API] SESSION_SECRET is missing or shorter than 32 characters.");
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");

  if (!timingSafeStringEqual(sig, expectedSig)) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8"));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    const obj = parsed as Record<string, unknown>;
    const email = typeof obj.email === "string" ? obj.email.trim().toLowerCase() : "";
    const exp = Number(obj.exp);
    const v = Number(obj.v ?? 1);
    if (!isValidUmEmail(email) || !Number.isFinite(exp) || Date.now() > exp) return null;
    if (!Number.isInteger(v) || v < 1) return null;
    return { email, v, exp };
  } catch {
    return null;
  }
}

function isHttpsRequest(req: NextRequest): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0]?.trim() === "https";
  return req.nextUrl.protocol === "https:";
}

function setSessionCookie(req: NextRequest, res: NextResponse, token: string) {
  res.cookies.set("umloop_session", token, {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: isHttpsRequest(req),
    maxAge: 7 * 24 * 60 * 60,
  });
}

// BUG-86: Validate stored UID values (non-empty string without "@")
function savedUid(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes("@")) return undefined;
  return trimmed;
}

// BUG-86: Reuse existing Firebase Auth UID when available; otherwise generate a plain UUID
async function initialProfileUid(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  try {
    const userRecord = await adminAuth.getUserByEmail(normalized);
    const authUid = savedUid(userRecord.uid);
    if (authUid) return authUid;
  } catch (err: unknown) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code || "")
        : "";
    if (code !== "auth/user-not-found" && code !== "auth/configuration-not-found") {
      throw err;
    }
  }
  return crypto.randomUUID();
}

// BUG-86: Call only after all other tx.get() calls in the transaction have completed
async function ensureProfileUid(
  tx: Transaction,
  email: string,
  verifiedUid?: string
): Promise<string | undefined> {
  const key = email.trim().toLowerCase();
  if (!key || !isValidFirestoreDocId(key)) return undefined;

  const ref = adminDb.collection("profiles").doc(key);
  const snap = await tx.get(ref);
  const data = snap.exists ? snap.data() || {} : {};
  const existingUid = savedUid(data.uid);
  if (existingUid) return existingUid;

  const safeVerifiedUid = savedUid(verifiedUid);
  if (!snap.exists && !safeVerifiedUid) return undefined;

  const uid = safeVerifiedUid ?? (await initialProfileUid(key));
  tx.set(ref, { uid }, { merge: true });
  return uid;
}

// BUG-81: Batch-resolve seller_uid for legacy listings whose owner_uid is missing
async function resolveSellerUidsByEmail(
  items: Array<Partial<StoredListing>>
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const missingEmails = new Set<string>();

  for (const item of items) {
    if (savedUid(item.owner_uid)) continue;
    const ownerEmail = String(item.owner_email || "").trim().toLowerCase();
    if (ownerEmail && isValidFirestoreDocId(ownerEmail)) {
      missingEmails.add(ownerEmail);
    }
  }

  const emailList = Array.from(missingEmails);
  for (let i = 0; i < emailList.length; i += FIRESTORE_GET_ALL_CHUNK) {
    const chunk = emailList.slice(i, i + FIRESTORE_GET_ALL_CHUNK);
    const refs = chunk.map((email) => adminDb.collection("profiles").doc(email));
    const snaps = await adminDb.getAll(...refs);
    for (const snap of snaps) {
      if (!snap.exists) continue;
      const uid = savedUid(snap.data()?.uid);
      if (uid) {
        map.set(snap.id.toLowerCase(), uid);
      }
    }
  }

  return map;
}

function getFirestoreErrorCode(err: unknown): number | string | null {
  if (err && typeof err === "object" && "code" in err) {
    const raw = (err as { code?: unknown }).code;
    if (typeof raw === "number" || typeof raw === "string") return raw;
  }
  return null;
}

// Resolve authenticated caller from either Firebase ID Token (Bearer) or signed HTTP-only session cookie
async function getAuthenticatedProfile(req: NextRequest): Promise<Profile | null> {
  const authHeader = req.headers.get("authorization");
  if (authHeader && /^bearer\s+/i.test(authHeader)) {
    const idToken = authHeader.replace(/^bearer\s+/i, "").trim();
    try {
      const decoded = await adminAuth.verifyIdToken(idToken);
      const email = String(decoded.email || "").trim().toLowerCase();
      if (!isValidUmEmail(email) || decoded.email_verified !== true) return null;

      const snap = await adminDb.collection("profiles").doc(email).get();
      const data = snap.exists ? snap.data() || {} : {};
      const resolvedUid =
        savedUid(data.uid) ??
        (await adminDb.runTransaction((tx) =>
          ensureProfileUid(tx, email, decoded.uid)
        ));
      if (!resolvedUid) return null;

      return {
        uid: resolvedUid,
        name: String(data.name || decoded.name || email.split("@")[0]),
        email,
        faculty: String(data.faculty || "Faculty of Computer Science & IT"),
        year: String(data.year || "Year 2"),
        pickup: String(data.pickup || "Central Library"),
        verified: true,
        loggedIn: true,
      };
    } catch {
      return null;
    }
  }

  const cookieVal = req.cookies.get("umloop_session")?.value;
  if (!cookieVal) return null;

  const verifiedToken = verifySessionToken(cookieVal);
  if (!verifiedToken) return null;

  const snap = await adminDb.collection("profiles").doc(verifiedToken.email).get();
  if (!snap.exists) return null;

  const data = snap.data() || {};
  const currentVersion = Number(data.sessionVersion || 1);
  if (currentVersion !== verifiedToken.v || data.loggedIn === false) {
    return null;
  }

  const resolvedUid =
    savedUid(data.uid) ??
    (await adminDb.runTransaction((tx) => ensureProfileUid(tx, verifiedToken.email)));
  if (!resolvedUid) return null;

  return {
    uid: resolvedUid,
    name: String(data.name || verifiedToken.email.split("@")[0]),
    email: verifiedToken.email,
    faculty: String(data.faculty || "Faculty of Computer Science & IT"),
    year: String(data.year || "Year 2"),
    pickup: String(data.pickup || "Central Library"),
    verified: Boolean(data.verified),
    loggedIn: true,
  };
}

function getSmtpConfig(): { user: string; pass: string; from: string } | null {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.replace(/\s+/g, "");
  if (!user || !pass) {
    return null;
  }
  const from = process.env.OTP_FROM_EMAIL?.trim() || `UMLoop <${user}>`;
  return { user, pass, from };
}

async function dispatchOtpEmail(
  email: string,
  code: string
): Promise<{ ok: true } | { ok: false; status: number; message: string }> {
  const smtp = getSmtpConfig();
  if (!smtp) {
    console.error("[UMLoop OTP] SMTP_USER or SMTP_PASS is missing.");
    return {
      ok: false,
      status: 503,
      message: "Email verification service is temporarily unavailable.",
    };
  }

  const cleanSmtpValue = (value: string): string =>
    value
      .replace(/[\u0000-\u001F\u007F\u200B-\u200D\u2060\uFEFF\s]+/g, "")
      .replace(/^['"“”‘’]+|['"“”‘’]+$/g, "");

  const cleanSmtpFrom = (value: string, fallbackUser: string): string => {
    let trimmed = value
      .replace(/[\u0000-\u001F\u007F\u200B-\u200D\u2060\uFEFF]+/g, "")
      .trim();
    while (
      trimmed.length >= 2 &&
      ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
        (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
        (trimmed.startsWith("“") && trimmed.endsWith("”")) ||
        (trimmed.startsWith("‘") && trimmed.endsWith("’")))
    ) {
      trimmed = trimmed.slice(1, -1).trim();
    }
    if (!trimmed) return fallbackUser;
    const angleMatch = trimmed.match(/^(.*)<([^>]+)>(.*)$/);
    if (angleMatch) {
      const displayName = angleMatch[1].trim();
      const innerEmail = cleanSmtpValue(angleMatch[2]);
      if (!innerEmail) return fallbackUser;
      return displayName ? `${displayName} <${innerEmail}>` : innerEmail;
    }
    return cleanSmtpValue(trimmed) || fallbackUser;
  };

  const rawUser = process.env.SMTP_USER ?? "";
  const rawPass = process.env.SMTP_PASS ?? "";
  const smtpUser = cleanSmtpValue(smtp.user ?? "");
  const smtpPass = cleanSmtpValue(smtp.pass ?? "");
  const smtpFrom = cleanSmtpFrom(smtp.from ?? "", smtpUser);

  if (!smtpUser || !smtpPass) {
    console.error("[UMLoop OTP] SMTP_USER or SMTP_PASS is empty after sanitization.", {
      userRawLen: rawUser.length,
      userLen: smtpUser.length,
      passRawLen: rawPass.length,
      passLen: smtpPass.length,
    });
    return {
      ok: false,
      status: 503,
      message: "Email verification service is temporarily unavailable.",
    };
  }

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
    connectionTimeout: SMTP_TIMEOUT_MS,
    greetingTimeout: SMTP_TIMEOUT_MS,
    socketTimeout: SMTP_TIMEOUT_MS,
  });

  try {
    await transporter.sendMail({
      from: smtpFrom,
      to: email,
      subject: "Your UMLoop Verification Code",
      text: `Your UMLoop student verification code is ${code}. It expires in 10 minutes.`,
    });
    return { ok: true };
  } catch (err) {
    const smtpErr =
      err && typeof err === "object"
        ? (err as {
            name?: unknown;
            code?: unknown;
            responseCode?: unknown;
            command?: unknown;
            response?: unknown;
          })
        : null;
    console.error("[UMLoop OTP] Gmail SMTP send failed:", {
      name: typeof smtpErr?.name === "string" ? smtpErr.name : typeof err,
      code: typeof smtpErr?.code === "string" ? smtpErr.code : undefined,
      responseCode:
        typeof smtpErr?.responseCode === "number" ? smtpErr.responseCode : undefined,
      command: typeof smtpErr?.command === "string" ? smtpErr.command : undefined,
      response: typeof smtpErr?.response === "string" ? smtpErr.response : undefined,
      envCheck: {
        userJson: JSON.stringify(smtpUser),
        fromJson: JSON.stringify(smtpFrom),
        userRawLen: rawUser.length,
        userLen: smtpUser.length,
        userWasCleaned: rawUser !== smtpUser,
        userIsAscii: /^[\x21-\x7E]+$/.test(smtpUser),
        passRawLen: rawPass.length,
        passLen: smtpPass.length,
        passWasCleaned: rawPass !== smtpPass,
        passAllLowerAz: /^[a-z]{16}$/.test(smtpPass),
      },
    });
    return {
      ok: false,
      status: 502,
      message: "Failed to send verification email. Please try again later.",
    };
  } finally {
    transporter.close();
  }
}

function computeListingThreadId(listingId: string, emailA: string, emailB: string): string {
  const pair = [emailA.toLowerCase(), emailB.toLowerCase()].sort().join(":");
  const pairHash = crypto
    .createHash("sha256")
    .update(`${listingId}:${pair}`)
    .digest("hex")
    .slice(0, 24);
  return `thread-listing-${pairHash}`;
}

function isListingOwner(listing: Partial<StoredListing>, session: Profile): boolean {
  const emailMatch = Boolean(
    listing.owner_email &&
      listing.owner_email.toLowerCase() === session.email.toLowerCase()
  );
  const uidMatch = Boolean(session.uid && listing.owner_uid && listing.owner_uid === session.uid);
  return emailMatch || uidMatch;
}

// Normalize both new REST listings and legacy Firestore records into frontend shape without exposing owner_email
function toPublicListing(
  listing: Partial<StoredListing> & { id: string; owner_uid?: string | null },
  viewerEmail: string | null,
  options: { feedMode?: boolean; resolvedOwnerUid?: string | null } = {}
) {
  const rawCat = String(listing.category || "Books");
  const isUiCategory = (ALLOWED_CATEGORIES as readonly string[]).includes(rawCat);
  const uiCategory = isUiCategory ? rawCat : "Tech";
  const reuseCategory =
    listing.reuse_category ||
    ((ALLOWED_REUSE_CATEGORIES as readonly string[]).includes(rawCat)
      ? rawCat
      : "Affordable Resale");

  const defaultImg =
    "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=800&q=80";
  const images =
    Array.isArray(listing.images) && listing.images.length > 0
      ? listing.images
      : [listing.image || defaultImg];

  const ownerEmail = String(listing.owner_email || "");
  const activeBoost = isBoostActive(listing);
  const sellerUid = savedUid(listing.owner_uid) ?? savedUid(options.resolvedOwnerUid) ?? null;

  return {
    id: listing.id,
    title: String(listing.title || "Campus Item"),
    price: Number(listing.price ?? 0),
    type:
      listing.type ||
      (reuseCategory === "Donation"
        ? "donate"
        : reuseCategory === "Exchange"
        ? "exchange"
        : "sell"),
    category: uiCategory,
    reuse_category: reuseCategory,
    status: listing.status || "Available",
    is_test: Boolean(listing.is_test) || isTestAccountEmail(ownerEmail),
    is_paused: Boolean(listing.is_paused),
    is_boosted: activeBoost,
    boosted_until: activeBoost ? listing.boosted_until ?? null : null,
    boosted_once: Boolean(listing.boosted_once || listing.is_boosted),
    owner: Boolean(
      viewerEmail && ownerEmail && ownerEmail.toLowerCase() === viewerEmail.toLowerCase()
    ),
    seller_uid: sellerUid,
    condition: String(listing.condition || "Good"),
    image: options.feedMode ? listing.thumbnail || images[0] : images[0],
    images: options.feedMode ? [] : images,
    seller: String(listing.seller || "Verified UM student"),
    location: String(listing.location || "Central Library"),
    description: String(listing.description || "Available for campus handover."),
    tagline: String(listing.tagline || "Ready for another semester"),
    created_at: listing.created_at || null,
  };
}

// BUG-07 & BUG-73: Never expose the counterparty's email or UID in request payloads
function toPublicRequest(reqRecord: PickupRequest, viewerEmail: string) {
  const viewerLower = viewerEmail.toLowerCase();
  const isOwner = Boolean(
    reqRecord.owner_email && reqRecord.owner_email.toLowerCase() === viewerLower
  );
  const isRequester = Boolean(
    reqRecord.requester_email && reqRecord.requester_email.toLowerCase() === viewerLower
  );

  return {
    id: reqRecord.id,
    listingId: reqRecord.listingId || reqRecord.listing_id || "",
    listing_id: reqRecord.listing_id || reqRecord.listingId || "",
    listing_title: reqRecord.listing_title || "",
    owner_name: reqRecord.owner_name || "Verified UM student",
    owner_email: isOwner ? reqRecord.owner_email : "",
    requester_email: isRequester ? reqRecord.requester_email : "",
    person: reqRecord.person || "Verified UM student",
    message: reqRecord.message || "",
    date: reqRecord.date || "Time to be discussed",
    pickup_at: reqRecord.pickup_at ?? null,
    location: reqRecord.location || "Central Library",
    request_status: reqRecord.request_status,
    is_test:
      Boolean(reqRecord.is_test) ||
      isTestAccountEmail(reqRecord.owner_email) ||
      isTestAccountEmail(reqRecord.requester_email),
    confirmed_by_requester: Boolean(reqRecord.confirmed_by_requester),
    confirmed_by_owner: Boolean(reqRecord.confirmed_by_owner),
    created_at: toIsoOrNull(reqRecord.created_at),
    accepted_at: toIsoOrNull(reqRecord.accepted_at),
    accepted_by_role: reqRecord.accepted_by_role ?? null,
    rejected_at: toIsoOrNull(reqRecord.rejected_at),
    rejected_by_role: reqRecord.rejected_by_role ?? null,
    cancelled_at: toIsoOrNull(reqRecord.cancelled_at),
    cancelled_by_role: reqRecord.cancelled_by_role ?? null,
    owner_confirmed_at: toIsoOrNull(reqRecord.owner_confirmed_at),
    requester_confirmed_at: toIsoOrNull(reqRecord.requester_confirmed_at),
    completed_at: toIsoOrNull(reqRecord.completed_at),
    completed_by_role: reqRecord.completed_by_role ?? null,
    is_owner: isOwner,
    is_requester: isRequester,
  };
}

function toPublicTransaction(tx: BoostTransaction) {
  const { userEmail, reviewedBy, ...publicTx } = tx;
  void userEmail;
  void reviewedBy;
  return {
    ...publicTx,
    boostedUntil: publicTx.boostedUntil ?? null,
    reviewedAt: publicTx.reviewedAt ?? null,
    rejectReason: publicTx.rejectReason ?? null,
  };
}

function buildNotificationRecord(params: {
  recipientUid: string;
  type: string;
  title: string;
  message: string;
  timestamp: string;
  listingId?: string | null;
}): StoredNotification {
  return {
    id: crypto.randomUUID(),
    recipientUid: params.recipientUid,
    type: params.type,
    title: params.title,
    message: params.message,
    timestamp: params.timestamp,
    read: false,
    listingId: params.listingId ?? null,
  };
}

function toPublicNotification(notif: StoredNotification) {
  return {
    id: notif.id,
    type: String(notif.type || ""),
    title: String(notif.title || ""),
    message: String(notif.message || ""),
    timestamp: toIsoOrNull(notif.timestamp) || "",
    read: Boolean(notif.read),
    listingId: notif.listingId ?? null,
  };
}

function toPublicWanted(wanted: StoredWanted) {
  const { owner_email, ...publicFields } = wanted;
  void owner_email;
  return publicFields;
}

function toFrontendThread(thread: StoredThread, viewerEmail: string) {
  const viewerLower = viewerEmail.toLowerCase();
  const participants = Array.isArray(thread.participants) ? thread.participants : [];
  const otherEmail =
    participants.find((p) => p.toLowerCase() !== viewerLower) || viewerLower;
  const messages = Array.isArray(thread.messages) ? thread.messages : [];
  const names = thread.participantNames || {};
  const unreadBy = thread.unreadBy || {};

  return {
    id: thread.id,
    listingId: thread.listingId,
    person: names[otherEmail] || names[otherEmail.toLowerCase()] || "UM student",
    unread: Number(unreadBy[viewerLower] || 0),
    messages: messages.map((m) => ({
      id: m.id,
      text: m.text,
      time: m.time,
      byMe: String(m.senderEmail || "").toLowerCase() === viewerLower,
    })),
  };
}

function parsePaginationParams(
  searchParams: URLSearchParams,
  maxLimit: number,
  defaultLimit = maxLimit
): { limit: number; offset: number } {
  const rawLimit = searchParams.get("limit");
  const rawOffset = searchParams.get("offset");
  const limitNum = rawLimit ? Number.parseInt(rawLimit, 10) : defaultLimit;
  const offsetNum = rawOffset ? Number.parseInt(rawOffset, 10) : 0;
  const limit =
    Number.isFinite(limitNum) && limitNum > 0
      ? Math.min(limitNum, maxLimit)
      : defaultLimit;
  const offset = Number.isFinite(offsetNum) && offsetNum >= 0 ? offsetNum : 0;
  return { limit, offset };
}

export async function OPTIONS(req: NextRequest) {
  return withCors(req, new NextResponse(null, { status: 204 }));
}

async function handleRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const segments = path || [];
  const method = req.method.toUpperCase();
  const routePath = "/" + segments.join("/");

  // BUG-18: Enforce same-origin / allowlisted Origin on cookie-authenticated mutations
  if (!isTrustedRequestOrigin(req)) {
    return errorResponse(req, "Forbidden: Cross-site request blocked.", 403);
  }

  try {
    // =========================================================================
    // 1. AUTHENTICATION & PROFILES
    // =========================================================================
    if (method === "POST" && routePath === "/auth/otp/request") {
      const parsedBody = await readJsonObject(req);
      if (!parsedBody.ok) return errorResponse(req, parsedBody.message, parsedBody.status);
      const body = parsedBody.data;

      if (typeof body.email !== "string" || !body.email.trim()) {
        return errorResponse(req, "A valid @siswa.um.edu.my email is required.", 400);
      }
      const email = body.email.trim().toLowerCase();
      if (!isValidUmEmail(email)) {
        return errorResponse(req, "Only @siswa.um.edu.my student emails are eligible.", 403);
      }

      if (!getSmtpConfig()) {
        console.error("[UMLoop OTP] SMTP_USER or SMTP_PASS is missing.");
        return errorResponse(
          req,
          "Email verification service is temporarily unavailable.",
          503
        );
      }

      const code = String(crypto.randomInt(100000, 999999));
      const codeHash = hashOtpCode(email, code);
      const now = Date.now();
      const clientIp = getClientIp(req);

      const otpRef = adminDb.collection("otp_codes").doc(email);
      const emailLimitRef = adminDb
        .collection("rate_limits")
        .doc(`otp_email_${hashIpForRateLimit(email)}`);
      const ipLimitRef =
        clientIp !== "unknown"
          ? adminDb.collection("rate_limits").doc(`otp_ip_${hashIpForRateLimit(clientIp)}`)
          : null;

      // Atomic cooldown + per-email hourly cap + per-IP window cap
      const rateResult = await adminDb.runTransaction(async (tx) => {
        const [otpSnap, emailLimitSnap, ipLimitSnap] = await Promise.all([
          tx.get(otpRef),
          tx.get(emailLimitRef),
          ipLimitRef ? tx.get(ipLimitRef) : Promise.resolve(null),
        ]);

        if (otpSnap.exists) {
          const lastSentAt = Number(otpSnap.data()?.lastSentAt || 0);
          if (now - lastSentAt < OTP_RESEND_COOLDOWN_MS) {
            return { ok: false as const, error: "OTP_COOLDOWN" as const };
          }
        }

        const emailData = emailLimitSnap.exists ? emailLimitSnap.data() || {} : {};
        const emailResetAt = Number(emailData.resetAt || 0);
        const emailCount = emailResetAt > now ? Number(emailData.count || 0) : 0;
        if (emailCount >= OTP_EMAIL_HOURLY_LIMIT) {
          return { ok: false as const, error: "OTP_HOURLY_LIMIT" as const };
        }

        let nextIpCount = 1;
        let nextIpResetAt = now + OTP_IP_WINDOW_MS;
        if (ipLimitRef && ipLimitSnap) {
          const ipData = ipLimitSnap.exists ? ipLimitSnap.data() || {} : {};
          const ipResetAt = Number(ipData.resetAt || 0);
          const ipCount = ipResetAt > now ? Number(ipData.count || 0) : 0;
          if (ipCount >= OTP_IP_WINDOW_LIMIT) {
            return { ok: false as const, error: "OTP_IP_LIMIT" as const };
          }
          nextIpCount = ipCount + 1;
          nextIpResetAt = ipResetAt > now ? ipResetAt : now + OTP_IP_WINDOW_MS;
        }

        tx.set(otpRef, {
          email,
          codeHash,
          expiresAt: now + OTP_TTL_MS,
          attempts: 0,
          lastSentAt: now,
          used: false,
        });
        tx.set(emailLimitRef, {
          count: emailCount + 1,
          resetAt: emailResetAt > now ? emailResetAt : now + OTP_EMAIL_WINDOW_MS,
        });
        if (ipLimitRef) {
          tx.set(ipLimitRef, { count: nextIpCount, resetAt: nextIpResetAt });
        }

        return { ok: true as const };
      });

      if (!rateResult.ok) {
        if (rateResult.error === "OTP_COOLDOWN") {
          return errorResponse(
            req,
            "Please wait 60 seconds before requesting another verification code.",
            429
          );
        }
        return errorResponse(
          req,
          "Too many verification code requests. Please try again later.",
          429
        );
      }

      const sent = await dispatchOtpEmail(email, code);
      if (!sent.ok) {
        // Invalidate undelivered code so it can never be verified
        await otpRef.set({ used: true, expiresAt: 0 }, { merge: true }).catch(() => undefined);
        return errorResponse(req, sent.message, sent.status);
      }

      return withCors(req, new NextResponse(null, { status: 204 }));
    }

    if (method === "POST" && routePath === "/auth/otp/verify") {
      const parsedBody = await readJsonObject(req);
      if (!parsedBody.ok) return errorResponse(req, parsedBody.message, parsedBody.status);
      const body = parsedBody.data;

      if (typeof body.email !== "string" || !body.email.trim()) {
        return errorResponse(req, "Email is required.", 400);
      }
      const email = body.email.trim().toLowerCase();
      if (!isValidUmEmail(email)) {
        return errorResponse(
          req,
          "Verification failed: Must be a valid @siswa.um.edu.my email.",
          403
        );
      }

      const code = typeof body.code === "string" ? body.code.trim() : "";
      if (!/^\d{6}$/.test(code)) {
        return errorResponse(req, "Please enter a valid 6-digit verification code.", 400);
      }

      const nameRes = hasOwn(body, "name")
        ? parseSafeText(body.name, "Name", { maxLen: 80, required: true })
        : { ok: true as const, value: "" };
      if (!nameRes.ok) return errorResponse(req, nameRes.message, 400);
      const facultyRes = hasOwn(body, "faculty")
        ? parseSafeText(body.faculty, "Faculty", { maxLen: 100, required: true })
        : { ok: true as const, value: "" };
      if (!facultyRes.ok) return errorResponse(req, facultyRes.message, 400);
      const yearRes = hasOwn(body, "year")
        ? parseStudyYear(body.year, { required: true })
        : { ok: true as const, value: "" };
      if (!yearRes.ok) return errorResponse(req, yearRes.message, 400);
      const pickupRes = hasOwn(body, "pickup")
        ? parseSafeText(body.pickup, "Pickup location", { maxLen: 120, required: true })
        : { ok: true as const, value: "" };
      if (!pickupRes.ok) return errorResponse(req, pickupRes.message, 400);

      const expectedHash = hashOtpCode(email, code);
      const otpRef = adminDb.collection("otp_codes").doc(email);
      const profileRef = adminDb.collection("profiles").doc(email);
      const now = Date.now();

      // Return discriminated results instead of throwing so attempt increments actually commit!
      const verifyResult = await adminDb.runTransaction(async (tx) => {
        const [otpSnap, profileSnap] = await Promise.all([
          tx.get(otpRef),
          tx.get(profileRef),
        ]);

        if (!otpSnap.exists) {
          return {
            ok: false as const,
            status: 400,
            message: "No verification code requested for this email.",
          };
        }

        const otpData = otpSnap.data() || {};
        if (otpData.used) {
          return {
            ok: false as const,
            status: 400,
            message: "This verification code has already been used.",
          };
        }
        if (now > Number(otpData.expiresAt || 0)) {
          return {
            ok: false as const,
            status: 400,
            message: "Verification code has expired. Please request a new one.",
          };
        }
        const attempts = Number(otpData.attempts || 0);
        if (attempts >= OTP_MAX_ATTEMPTS) {
          return {
            ok: false as const,
            status: 429,
            message: "Too many failed attempts. Please request a new code.",
          };
        }

        const hashMatch =
          typeof otpData.codeHash === "string" &&
          timingSafeStringEqual(otpData.codeHash, expectedHash);
        const legacyPlainMatch =
          !otpData.codeHash &&
          typeof otpData.code === "string" &&
          timingSafeStringEqual(otpData.code, code);

        if (!hashMatch && !legacyPlainMatch) {
          tx.update(otpRef, { attempts: attempts + 1 });
          return { ok: false as const, status: 401, message: "Incorrect verification code." };
        }

        const existing = profileSnap.exists ? profileSnap.data() || {} : {};
        const nextSessionVersion = Number(existing.sessionVersion || 0) + 1;
        const uid = savedUid(existing.uid) ?? (await initialProfileUid(email));

        const profile: Profile = {
          uid,
          name: nameRes.value || String(existing.name || email.split("@")[0]),
          email,
          faculty:
            facultyRes.value ||
            String(existing.faculty || "Faculty of Computer Science & IT"),
          year: yearRes.value || String(existing.year || "Year 2"),
          pickup: pickupRes.value || String(existing.pickup || "Central Library"),
          verified: true,
          loggedIn: true,
        };

        tx.update(otpRef, {
          used: true,
          codeHash: FieldValue.delete(),
          code: FieldValue.delete(),
        });

        tx.set(
          profileRef,
          {
            ...profile,
            sessionVersion: nextSessionVersion,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );

        return { ok: true as const, profile, nextSessionVersion };
      });

      if (!verifyResult.ok) {
        return errorResponse(req, verifyResult.message, verifyResult.status);
      }

      const token = signSessionToken(email, verifyResult.nextSessionVersion);
      const res = NextResponse.json(verifyResult.profile, { status: 200 });
      setSessionCookie(req, res, token);
      return withCors(req, res);
    }

    if (method === "POST" && routePath === "/auth/logout") {
      const session = await getAuthenticatedProfile(req);
      if (session) {
        const profileRef = adminDb.collection("profiles").doc(session.email);
        await adminDb.runTransaction(async (tx) => {
          const snap = await tx.get(profileRef);
          const nextVersion = Number(snap.data()?.sessionVersion || 1) + 1;
          tx.set(
            profileRef,
            { loggedIn: false, sessionVersion: nextVersion },
            { merge: true }
          );
        });
      }

      const res = new NextResponse(null, { status: 204 });
      res.cookies.set("umloop_session", "", {
        httpOnly: true,
        path: "/",
        sameSite: "lax",
        secure: isHttpsRequest(req),
        maxAge: 0,
      });
      return withCors(req, res);
    }

    // BUG-81: Public student profile lookup by plain UUID (never exposes email or pickup)
    if (method === "GET" && segments.length === 2 && segments[0] === "public-profile") {
      const uid = decodePathId(segments[1]);
      if (!uid || uid.includes("@") || !/^[A-Za-z0-9-]+$/.test(uid)) {
        return errorResponse(req, "Profile not found.", 404);
      }

      const snap = await adminDb
        .collection("profiles")
        .where("uid", "==", uid)
        .limit(1)
        .get();
      if (snap.empty) {
        return errorResponse(req, "Profile not found.", 404);
      }

      const profDoc = snap.docs[0];
      const profData = profDoc.data() || {};
      const ownerEmail = profDoc.id.toLowerCase();

      const listingsSnap = await adminDb
        .collection("listings")
        .where("owner_email", "==", ownerEmail)
        .get();
      let listingCount = 0;
      listingsSnap.forEach((docSnap) => {
        const l = docSnap.data() as Partial<StoredListing>;
        if (l.status === "Available" && !l.is_paused) {
          listingCount += 1;
        }
      });

      const avatarUrl =
        typeof profData.avatar_url === "string" && profData.avatar_url.trim()
          ? profData.avatar_url.trim()
          : null;
      const bio =
        typeof profData.bio === "string" && profData.bio.trim()
          ? profData.bio.trim()
          : null;

      return withCors(
        req,
        NextResponse.json(
          {
            uid: savedUid(profData.uid) ?? uid,
            name: String(profData.name || "UM student"),
            faculty: String(profData.faculty || ""),
            year: String(profData.year || ""),
            verified: Boolean(profData.verified),
            avatar_url: avatarUrl,
            bio,
            listing_count: listingCount,
          },
          { status: 200 }
        )
      );
    }

    const session = await getAuthenticatedProfile(req);

    if (routePath === "/me") {
      if (!session) {
        return errorResponse(req, "Please sign in with your @siswa.um.edu.my account.", 401);
      }
      if (method === "GET") {
        return withCors(req, NextResponse.json(session, { status: 200 }));
      }
      if (method === "PATCH") {
        const parsedBody = await readJsonObject(req);
        if (!parsedBody.ok) return errorResponse(req, parsedBody.message, parsedBody.status);
        const body = parsedBody.data;

        const nameRes = hasOwn(body, "name")
          ? parseSafeText(body.name, "Name", { maxLen: 80, required: true })
          : { ok: true as const, value: session.name };
        if (!nameRes.ok) return errorResponse(req, nameRes.message, 400);

        const facultyRes = hasOwn(body, "faculty")
          ? parseSafeText(body.faculty, "Faculty", { maxLen: 100, required: true })
          : { ok: true as const, value: session.faculty };
        if (!facultyRes.ok) return errorResponse(req, facultyRes.message, 400);

        const yearRes = hasOwn(body, "year")
          ? parseStudyYear(body.year, { required: true })
          : { ok: true as const, value: session.year };
        if (!yearRes.ok) return errorResponse(req, yearRes.message, 400);

        const pickupRes = hasOwn(body, "pickup")
          ? parseSafeText(body.pickup, "Pickup location", { maxLen: 120, required: true })
          : { ok: true as const, value: session.pickup };
        if (!pickupRes.ok) return errorResponse(req, pickupRes.message, 400);

        const updated: Profile = {
          ...session,
          name: nameRes.value,
          faculty: facultyRes.value,
          year: yearRes.value,
          pickup: pickupRes.value,
        };

        await adminDb.collection("profiles").doc(session.email).set(
          {
            name: updated.name,
            faculty: updated.faculty,
            year: updated.year,
            pickup: updated.pickup,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        return withCors(req, NextResponse.json(updated, { status: 200 }));
      }
    }

    // =========================================================================
    // 2. SAVED LISTINGS
    // =========================================================================
    if (method === "GET" && routePath === "/me/saved") {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      const snap = await adminDb.collection("saved_items").doc(session.email).get();
      const rawIds: unknown[] =
        snap.exists && Array.isArray(snap.data()?.listingIds)
          ? snap.data()?.listingIds
          : [];
      const ids = rawIds.filter((id): id is string => typeof id === "string");
      return withCors(req, NextResponse.json(ids, { status: 200 }));
    }

    // BUG-82: Hydrated saved listings endpoint (placed before /me/saved/:id)
    if (method === "GET" && routePath === "/me/saved/listings") {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      if (!session.verified || !isValidUmEmail(session.email)) {
        return errorResponse(req, "Forbidden: Verified @siswa.um.edu.my email required.", 403);
      }

      const { limit, offset } = parsePaginationParams(
        req.nextUrl.searchParams,
        MAX_LISTINGS_PAGE_LIMIT,
        DEFAULT_LISTINGS_PAGE_LIMIT
      );

      const savedSnap = await adminDb.collection("saved_items").doc(session.email).get();
      const rawIds: unknown[] =
        savedSnap.exists && Array.isArray(savedSnap.data()?.listingIds)
          ? savedSnap.data()?.listingIds
          : [];

      const uniqueIds: string[] = [];
      const seen = new Set<string>();
      for (const id of rawIds) {
        if (typeof id !== "string") continue;
        const trimmed = id.trim();
        if (!isValidFirestoreDocId(trimmed) || seen.has(trimmed)) continue;
        seen.add(trimmed);
        uniqueIds.push(trimmed);
      }

      const items: Array<Partial<StoredListing> & { id: string }> = [];
      for (let i = 0; i < uniqueIds.length; i += FIRESTORE_GET_ALL_CHUNK) {
        const chunk = uniqueIds.slice(i, i + FIRESTORE_GET_ALL_CHUNK);
        const refs = chunk.map((id) => adminDb.collection("listings").doc(id));
        const snaps = await adminDb.getAll(...refs);
        for (const snap of snaps) {
          if (!snap.exists) continue;
          const d = snap.data() as Partial<StoredListing>;
          if (d.status === "Removed" && !isListingOwner(d, session)) continue;
          items.push({ ...d, id: snap.id });
        }
      }

      const pageItems = items.slice(offset, offset + limit);
      const sellerUidMap = await resolveSellerUidsByEmail(pageItems);

      const res = NextResponse.json(
        pageItems.map((item) => {
          const ownerEmail = String(item.owner_email || "").trim().toLowerCase();
          return toPublicListing(item, session.email, {
            feedMode: true,
            resolvedOwnerUid: sellerUidMap.get(ownerEmail) ?? null,
          });
        }),
        { status: 200 }
      );
      res.headers.set("X-Total-Count", String(items.length));
      return withCors(req, res);
    }

    if (segments.length === 3 && segments[0] === "me" && segments[1] === "saved") {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      const listingId = decodePathId(segments[2]);
      if (!listingId) return errorResponse(req, "Listing not found.", 404);

      const savedRef = adminDb.collection("saved_items").doc(session.email);

      if (method === "POST") {
        await adminDb.runTransaction(async (tx) => {
          const listingRef = adminDb.collection("listings").doc(listingId);
          const [listingSnap, savedSnap] = await Promise.all([
            tx.get(listingRef),
            tx.get(savedRef),
          ]);
          if (!listingSnap.exists) throw new Error("NOT_FOUND");
          const lData = listingSnap.data() as Partial<StoredListing>;
          if (lData.status === "Removed" && !isListingOwner(lData, session)) {
            throw new Error("NOT_FOUND");
          }

          const currentIds: string[] =
            savedSnap.exists && Array.isArray(savedSnap.data()?.listingIds)
              ? savedSnap.data()?.listingIds
              : [];
          if (!currentIds.includes(listingId) && currentIds.length >= MAX_SAVED_ITEMS) {
            throw new Error("CONFLICT_SAVED_LIMIT");
          }

          tx.set(savedRef, { listingIds: FieldValue.arrayUnion(listingId) }, { merge: true });
        });
        return withCors(req, new NextResponse(null, { status: 204 }));
      }

      if (method === "DELETE") {
        await savedRef.set({ listingIds: FieldValue.arrayRemove(listingId) }, { merge: true });
        return withCors(req, new NextResponse(null, { status: 204 }));
      }
    }

    // =========================================================================
    // 3. IMAGE UPLOADS
    // =========================================================================
    if (method === "POST" && routePath === "/uploads/listing-images") {
      if (!session) {
        return errorResponse(req, "Please sign in before uploading item photos.", 401);
      }

      const formData = await req.formData().catch(() => null);
      const file = formData?.get("file");
      if (!file || typeof file === "string" || !("arrayBuffer" in file)) {
        return errorResponse(req, "No image file provided in 'file' field.", 400);
      }

      const reportedSize = typeof file.size === "number" ? file.size : 0;
      if (reportedSize > MAX_IMAGE_BYTES) {
        return errorResponse(req, "Please upload an image smaller than 700 KB.", 400);
      }

      const arrayBuffer = await file.arrayBuffer();
      if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
        return errorResponse(req, "Image size must be between 1 byte and 700 KB.", 400);
      }

      const buf = Buffer.from(arrayBuffer);
      const sniffedMime = sniffImageMime(buf);
      if (!sniffedMime || !ALLOWED_IMAGE_MIME_TYPES.includes(sniffedMime)) {
        return errorResponse(
          req,
          "Unsupported image format. Only JPEG, PNG, WebP, and GIF images are allowed.",
          400
        );
      }

      const declaredType = (file.type || "").toLowerCase().replace("image/jpg", "image/jpeg");
      if (declaredType && declaredType !== sniffedMime) {
        return errorResponse(
          req,
          "Image file content does not match its declared MIME type.",
          400
        );
      }

      const base64 = buf.toString("base64");
      const publicUrl = `data:${sniffedMime};base64,${base64}`;
      return withCors(req, NextResponse.json({ url: publicUrl }, { status: 200 }));
    }

    // =========================================================================
    // 4. LISTINGS
    // =========================================================================
    if (method === "GET" && routePath === "/listings") {
      const viewerEmail = session?.email || null;
      const viewerRequestedIds = new Set<string>();

      const [snap, reqSnap] = await Promise.all([
        adminDb.collection("listings").limit(MAX_LISTINGS_FETCH).get(),
        viewerEmail
          ? adminDb
              .collection("requests")
              .where("requester_email", "==", viewerEmail.toLowerCase())
              .get()
          : Promise.resolve(null),
      ]);

      if (reqSnap) {
        reqSnap.forEach((docSnap) => {
          const r = docSnap.data() as Partial<PickupRequest>;
          const lid = String(r.listingId || r.listing_id || "");
          if (
            lid &&
            (r.request_status === "Pending" ||
              r.request_status === "Accepted" ||
              r.request_status === "Completed")
          ) {
            viewerRequestedIds.add(lid);
          }
        });
      }

      const sp = req.nextUrl.searchParams;
      const categoryFilter = sp.get("category")?.trim() || "";
      const typeFilter = sp.get("type")?.trim() || "";
      const searchFilter = sp.get("q")?.trim().toLowerCase() || "";
      const { limit, offset } = parsePaginationParams(
        sp,
        MAX_LISTINGS_PAGE_LIMIT,
        DEFAULT_LISTINGS_PAGE_LIMIT
      );

      const nowMs = Date.now();
      const items: Array<Partial<StoredListing> & { id: string }> = [];

      snap.forEach((docSnap) => {
        const d = docSnap.data() as Partial<StoredListing>;
        const isOwner = Boolean(
          viewerEmail && d.owner_email?.toLowerCase() === viewerEmail.toLowerCase()
        );
        const isReservedForSignedIn = Boolean(
          session && d.status === "Reserved" && !d.is_paused
        );
        const isViewerRequested =
          d.status !== "Removed" && viewerRequestedIds.has(docSnap.id);

        if (
          (d.status === "Available" && !d.is_paused) ||
          isOwner ||
          isViewerRequested ||
          isReservedForSignedIn
        ) {
          if (categoryFilter && d.category !== categoryFilter) return;
          if (typeFilter && d.type !== typeFilter) return;
          if (searchFilter) {
            const hay = `${d.title || ""} ${d.description || ""} ${d.location || ""}`.toLowerCase();
            if (!hay.includes(searchFilter)) return;
          }
          items.push({ ...d, id: docSnap.id });
        }
      });

      items.sort((a, b) => {
        const boostDiff =
          Number(isBoostActive(b, nowMs)) - Number(isBoostActive(a, nowMs));
        if (boostDiff !== 0) return boostDiff;
        const tA = a.created_at ? Date.parse(a.created_at) || 0 : 0;
        const tB = b.created_at ? Date.parse(b.created_at) || 0 : 0;
        return tB - tA;
      });

      const pageItems = items.slice(offset, offset + limit);
      const sellerUidMap = await resolveSellerUidsByEmail(pageItems);

      const res = NextResponse.json(
        pageItems.map((item) => {
          const ownerEmail = String(item.owner_email || "").trim().toLowerCase();
          return toPublicListing(item, viewerEmail, {
            feedMode: true,
            resolvedOwnerUid: sellerUidMap.get(ownerEmail) ?? null,
          });
        }),
        { status: 200 }
      );
      res.headers.set("X-Total-Count", String(items.length));
      return withCors(req, res);
    }

    // BUG-82: Seller's own listings across all statuses (placed before /listings/:id)
    if (method === "GET" && routePath === "/listings/mine") {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      if (!session.verified || !isValidUmEmail(session.email)) {
        return errorResponse(req, "Forbidden: Verified @siswa.um.edu.my email required.", 403);
      }

      const { limit, offset } = parsePaginationParams(
        req.nextUrl.searchParams,
        MAX_LISTINGS_PAGE_LIMIT,
        DEFAULT_LISTINGS_PAGE_LIMIT
      );

      const snap = await adminDb
        .collection("listings")
        .where("owner_email", "==", session.email.toLowerCase())
        .get();

      const allItems: Array<Partial<StoredListing> & { id: string }> = snap.docs
        .map((docSnap) => ({
          ...(docSnap.data() as Partial<StoredListing>),
          id: docSnap.id,
        }))
        .sort((a, b) => {
          const tA = a.created_at ? Date.parse(a.created_at) || 0 : 0;
          const tB = b.created_at ? Date.parse(b.created_at) || 0 : 0;
          return tB - tA;
        });

      const pageItems = allItems.slice(offset, offset + limit);
      const res = NextResponse.json(
        pageItems.map((item) =>
          toPublicListing(item, session.email, {
            feedMode: true,
            resolvedOwnerUid: session.uid,
          })
        ),
        { status: 200 }
      );
      res.headers.set("X-Total-Count", String(allItems.length));
      return withCors(req, res);
    }

    if (method === "GET" && segments.length === 2 && segments[0] === "listings") {
      const listingId = decodePathId(segments[1]);
      if (!listingId) return errorResponse(req, "Listing not found.", 404);

      const snap = await adminDb.collection("listings").doc(listingId).get();
      if (!snap.exists) return errorResponse(req, "Listing not found.", 404);

      const d = { ...(snap.data() as Partial<StoredListing>), id: snap.id };
      const viewerEmail = session?.email || null;
      const isOwner = Boolean(session && isListingOwner(d, session));
      // BUG-04: Signed-in students can view Reserved (non-paused) listings
      const isReservedForSignedIn = Boolean(
        session && d.status === "Reserved" && !d.is_paused
      );

      let isViewerAllowed =
        (d.status === "Available" && !d.is_paused) || isOwner || isReservedForSignedIn;
      if (!isViewerAllowed && session && d.status !== "Removed") {
        const [r1, r2] = await Promise.all([
          adminDb
            .collection("requests")
            .where("listingId", "==", listingId)
            .where("requester_email", "==", session.email.toLowerCase())
            .limit(1)
            .get(),
          adminDb
            .collection("requests")
            .where("listing_id", "==", listingId)
            .where("requester_email", "==", session.email.toLowerCase())
            .limit(1)
            .get(),
        ]);
        if (!r1.empty || !r2.empty) {
          isViewerAllowed = true;
        }
      }

      if (!isViewerAllowed) {
        return errorResponse(req, "Listing not found.", 404);
      }

      const sellerUidMap = await resolveSellerUidsByEmail([d]);
      const ownerEmail = String(d.owner_email || "").trim().toLowerCase();

      return withCors(
        req,
        NextResponse.json(
          toPublicListing(d, viewerEmail, {
            resolvedOwnerUid: sellerUidMap.get(ownerEmail) ?? null,
          }),
          { status: 200 }
        )
      );
    }

    if (method === "POST" && routePath === "/listings") {
      if (!session) return errorResponse(req, "Sign-in required to post a listing.", 401);
      if (!session.verified || !isValidUmEmail(session.email)) {
        return errorResponse(req, "Forbidden: Verified @siswa.um.edu.my email required.", 403);
      }

      const parsedBody = await readJsonObject(req);
      if (!parsedBody.ok) return errorResponse(req, parsedBody.message, parsedBody.status);
      const body = parsedBody.data;

      const titleRes = parseSafeText(body.title, "Listing title", {
        maxLen: 120,
        required: true,
      });
      if (!titleRes.ok) return errorResponse(req, titleRes.message, 400);

      if (body.type !== undefined && body.type !== null && body.type !== "") {
        if (!isAllowedListingType(body.type)) {
          return errorResponse(
            req,
            "Invalid listing type. Must be sell, donate, or exchange.",
            400
          );
        }
      }
      const type: StoredListing["type"] = isAllowedListingType(body.type) ? body.type : "sell";

      if (body.category !== undefined && body.category !== null && body.category !== "") {
        if (!isAllowedCategory(body.category)) {
          return errorResponse(
            req,
            "Invalid category. Must be Books, Tech, Fashion, Dorm, or Textile.",
            400
          );
        }
      }
      const category: StoredListing["category"] = isAllowedCategory(body.category)
        ? body.category
        : "Books";

      if (
        body.reuse_category !== undefined &&
        body.reuse_category !== null &&
        body.reuse_category !== ""
      ) {
        if (!isAllowedReuseCategory(body.reuse_category)) {
          return errorResponse(
            req,
            "Invalid reuse category. Must be Exchange, Donation, Affordable Resale, or Recyclable.",
            400
          );
        }
      }
      const reuseCategory: StoredListing["reuse_category"] = isAllowedReuseCategory(
        body.reuse_category
      )
        ? body.reuse_category
        : type === "donate"
        ? "Donation"
        : type === "exchange"
        ? "Exchange"
        : "Affordable Resale";

      const priceRes =
        body.price === undefined || body.price === null
          ? { ok: true as const, value: 0 }
          : parseMoney(body.price, "Price");
      if (!priceRes.ok) return errorResponse(req, priceRes.message, 400);
      const price = priceRes.value;

      if (
        (type === "donate" ||
          type === "exchange" ||
          reuseCategory === "Donation" ||
          reuseCategory === "Exchange") &&
        price !== 0
      ) {
        return errorResponse(req, "Donations and exchanges must have a price of 0.", 400);
      }

      if (
        type === "sell" &&
        reuseCategory !== "Donation" &&
        reuseCategory !== "Exchange" &&
        (body.price === undefined || body.price === null || price <= 0)
      ) {
        return errorResponse(req, "Sell listings must have a price greater than RM 0.", 400);
      }

      const conditionRes = parseSafeText(body.condition, "Condition", { maxLen: 60 });
      if (!conditionRes.ok) return errorResponse(req, conditionRes.message, 400);
      const locationRes = parseSafeText(body.location, "Location", { maxLen: 120 });
      if (!locationRes.ok) return errorResponse(req, locationRes.message, 400);
      const descriptionRes = parseSafeText(body.description, "Description", {
        maxLen: 2000,
        allowNewlines: true,
      });
      if (!descriptionRes.ok) return errorResponse(req, descriptionRes.message, 400);
      const taglineRes = parseSafeText(body.tagline, "Tagline", { maxLen: 160 });
      if (!taglineRes.ok) return errorResponse(req, taglineRes.message, 400);

      let imagesArr: string[] = [];
      if (body.images !== undefined) {
        if (!Array.isArray(body.images)) {
          return errorResponse(req, "images must be an array of image URLs.", 400);
        }
        if (body.images.length > MAX_IMAGES_PER_LISTING) {
          return errorResponse(
            req,
            `A listing can include at most ${MAX_IMAGES_PER_LISTING} images.`,
            400
          );
        }
        for (const item of body.images) {
          if (typeof item !== "string" || !isValidImageUrl(item)) {
            return errorResponse(req, "One or more listing image URLs are invalid.", 400);
          }
          imagesArr.push(item.trim());
        }
      } else if (body.image !== undefined) {
        if (typeof body.image !== "string" || !isValidImageUrl(body.image)) {
          return errorResponse(req, "Listing image URL is invalid.", 400);
        }
        imagesArr = [body.image.trim()];
      }

      if (imagesArr.length === 0) {
        return errorResponse(req, "At least one valid listing image URL is required.", 400);
      }

      const thumbnail = await generateThumbnailDataUrl(imagesArr[0]);
      const id = crypto.randomUUID();
      const newListing: StoredListing = {
        id,
        title: titleRes.value,
        price,
        type,
        category,
        reuse_category: reuseCategory,
        status: "Available",
        is_test: resolveIsTestFlag(body.is_test, session.email),
        is_paused: false,
        is_boosted: false,
        boosted_until: null,
        owner_uid: session.uid,
        owner_email: session.email,
        condition: conditionRes.value || "Good",
        image: imagesArr[0],
        images: imagesArr,
        ...(thumbnail ? { thumbnail } : {}),
        seller: session.name || "Verified UM student",
        location: locationRes.value || session.pickup || "Central Library",
        description: descriptionRes.value,
        tagline: taglineRes.value || "Ready for campus handover",
        created_at: new Date().toISOString(),
      };

      if (Buffer.byteLength(JSON.stringify(newListing), "utf8") > MAX_LISTING_DOC_BYTES) {
        return errorResponse(
          req,
          "Listing data exceeds the maximum allowed size. Please use fewer or smaller images.",
          413
        );
      }

      await adminDb.collection("listings").doc(id).set(newListing);
      return withCors(
        req,
        NextResponse.json(
          toPublicListing(newListing, session.email, { resolvedOwnerUid: session.uid }),
          { status: 201 }
        )
      );
    }

    if (method === "PATCH" && segments.length === 2 && segments[0] === "listings") {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      const listingId = decodePathId(segments[1]);
      if (!listingId) return errorResponse(req, "Listing not found.", 404);

      const parsedBody = await readJsonObject(req);
      if (!parsedBody.ok) return errorResponse(req, parsedBody.message, parsedBody.status);
      const body = parsedBody.data;

      // Pre-validate field types & values before opening transaction
      const titleRes =
        body.title !== undefined
          ? parseSafeText(body.title, "Listing title", { maxLen: 120, required: true })
          : null;
      if (titleRes && !titleRes.ok) return errorResponse(req, titleRes.message, 400);

      if (body.type !== undefined && !isAllowedListingType(body.type)) {
        return errorResponse(
          req,
          "Invalid listing type. Must be sell, donate, or exchange.",
          400
        );
      }
      if (body.category !== undefined && !isAllowedCategory(body.category)) {
        return errorResponse(
          req,
          "Invalid category. Must be Books, Tech, Fashion, Dorm, or Textile.",
          400
        );
      }
      if (body.reuse_category !== undefined && !isAllowedReuseCategory(body.reuse_category)) {
        return errorResponse(
          req,
          "Invalid reuse category. Must be Exchange, Donation, Affordable Resale, or Recyclable.",
          400
        );
      }

      const priceRes = body.price !== undefined ? parseMoney(body.price, "Price") : null;
      if (priceRes && !priceRes.ok) return errorResponse(req, priceRes.message, 400);

      const conditionRes =
        body.condition !== undefined
          ? parseSafeText(body.condition, "Condition", { maxLen: 60 })
          : null;
      if (conditionRes && !conditionRes.ok) return errorResponse(req, conditionRes.message, 400);

      const locationRes =
        body.location !== undefined
          ? parseSafeText(body.location, "Location", { maxLen: 120 })
          : null;
      if (locationRes && !locationRes.ok) return errorResponse(req, locationRes.message, 400);

      const descriptionRes =
        body.description !== undefined
          ? parseSafeText(body.description, "Description", {
              maxLen: 2000,
              allowNewlines: true,
            })
          : null;
      if (descriptionRes && !descriptionRes.ok) {
        return errorResponse(req, descriptionRes.message, 400);
      }

      const taglineRes =
        body.tagline !== undefined
          ? parseSafeText(body.tagline, "Tagline", { maxLen: 160 })
          : null;
      if (taglineRes && !taglineRes.ok) return errorResponse(req, taglineRes.message, 400);

      if (body.is_paused !== undefined && typeof body.is_paused !== "boolean") {
        return errorResponse(req, "is_paused must be a boolean.", 400);
      }

      let validatedImages: string[] | null = null;
      if (body.images !== undefined) {
        if (!Array.isArray(body.images) || body.images.length === 0) {
          return errorResponse(req, "images must be a non-empty array of image URLs.", 400);
        }
        if (body.images.length > MAX_IMAGES_PER_LISTING) {
          return errorResponse(
            req,
            `A listing can include at most ${MAX_IMAGES_PER_LISTING} images.`,
            400
          );
        }
        validatedImages = [];
        for (const item of body.images) {
          if (typeof item !== "string" || !isValidImageUrl(item)) {
            return errorResponse(req, "One or more listing image URLs are invalid.", 400);
          }
          validatedImages.push(item.trim());
        }
      }

      let validatedImage: string | null = null;
      if (body.image !== undefined) {
        if (typeof body.image !== "string" || !isValidImageUrl(body.image)) {
          return errorResponse(req, "Listing image URL is invalid.", 400);
        }
        validatedImage = body.image.trim();
      }

      const listingRef = adminDb.collection("listings").doc(listingId);

      // BUG-56: Pre-check and compute thumbnail outside the transaction to avoid CPU work on retries
      let precomputedCover: string | null = null;
      let precomputedThumbnail: string | null = null;
      const preSnap = await listingRef.get();
      if (!preSnap.exists) return errorResponse(req, "Listing not found.", 404);
      const preData = preSnap.data() as Partial<StoredListing>;
      if (!isListingOwner(preData, session)) {
        return errorResponse(req, "You do not have permission to perform this action.", 403);
      }
      if (preData.status !== "Completed" && preData.status !== "Removed") {
        const preExistingImages = Array.isArray(preData.images) ? preData.images : [];
        const candidateImages = validatedImages
          ? validatedImages
          : validatedImage
          ? [validatedImage, ...preExistingImages.filter((u) => u !== validatedImage)].slice(
              0,
              MAX_IMAGES_PER_LISTING
            )
          : preExistingImages;
        const candidateCover = validatedImage ?? candidateImages[0] ?? preData.image ?? "";
        if (candidateCover && (candidateCover !== preData.image || !preData.thumbnail)) {
          precomputedCover = candidateCover;
          precomputedThumbnail = await generateThumbnailDataUrl(candidateCover);
        }
      }

      // Atomic transaction + selective tx.update so concurrent reservation status is never overwritten
      const updated = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(listingRef);
        if (!snap.exists) throw new Error("NOT_FOUND");
        const existing = { ...(snap.data() as StoredListing), id: snap.id };
        if (!isListingOwner(existing, session)) throw new Error("FORBIDDEN");
        if (existing.status === "Completed" || existing.status === "Removed") {
          throw new Error("CONFLICT_EDIT_CLOSED");
        }

        const nextTitle = titleRes ? titleRes.value : existing.title;
        const nextType = (body.type as StoredListing["type"]) ?? existing.type;
        const nextPrice = priceRes ? priceRes.value : existing.price;
        const nextCategory =
          (body.category as StoredListing["category"]) ?? existing.category;
        const nextReuseCategory =
          (body.reuse_category as StoredListing["reuse_category"]) ?? existing.reuse_category;
        const nextCondition = conditionRes ? conditionRes.value || "Good" : existing.condition;
        const nextLocation = locationRes ? locationRes.value || existing.location : existing.location;
        const nextDescription = descriptionRes ? descriptionRes.value : existing.description;
        const nextTagline = taglineRes ? taglineRes.value : existing.tagline;
        const nextPaused =
          typeof body.is_paused === "boolean" ? body.is_paused : existing.is_paused;

        const existingImages = Array.isArray(existing.images) ? existing.images : [];
        const nextImages = validatedImages
          ? validatedImages
          : validatedImage
          ? [validatedImage, ...existingImages.filter((u) => u !== validatedImage)].slice(
              0,
              MAX_IMAGES_PER_LISTING
            )
          : existingImages;
        const nextImage = validatedImage ?? nextImages[0] ?? existing.image;

        // Lock terms & pause state once a buyer's request has been accepted
        if (existing.status === "Reserved") {
          const imagesChanged =
            validatedImages !== null &&
            JSON.stringify(validatedImages) !== JSON.stringify(existingImages);
          const imageChanged = validatedImage !== null && validatedImage !== existing.image;
          if (
            nextTitle !== existing.title ||
            nextType !== existing.type ||
            nextPrice !== existing.price ||
            nextCategory !== existing.category ||
            nextReuseCategory !== existing.reuse_category ||
            nextCondition !== existing.condition ||
            nextLocation !== existing.location ||
            nextPaused !== existing.is_paused ||
            imagesChanged ||
            imageChanged
          ) {
            throw new Error("CONFLICT_EDIT_LOCKED");
          }
        }

        if (
          (nextType === "donate" ||
            nextType === "exchange" ||
            nextReuseCategory === "Donation" ||
            nextReuseCategory === "Exchange") &&
          nextPrice !== 0
        ) {
          throw new Error("DONATE_PRICE_NONZERO");
        }

        if (
          nextType === "sell" &&
          nextReuseCategory !== "Donation" &&
          nextReuseCategory !== "Exchange" &&
          nextPrice <= 0
        ) {
          throw new Error("SELL_PRICE_ZERO");
        }

        const nextIsTest =
          Boolean(existing.is_test) ||
          resolveIsTestFlag(body.is_test, session.email, existing.owner_email);
        const nextOwnerUid = savedUid(existing.owner_uid) ?? session.uid;

        const coverChanged = nextImage !== existing.image;
        const shouldApplyThumbnail =
          (coverChanged || !existing.thumbnail) && precomputedCover === nextImage;
        const nextThumbnail = shouldApplyThumbnail
          ? precomputedThumbnail ?? undefined
          : existing.thumbnail;

        const merged: StoredListing = {
          ...existing,
          owner_uid: nextOwnerUid,
          title: nextTitle,
          type: nextType,
          price: nextPrice,
          category: nextCategory,
          reuse_category: nextReuseCategory,
          condition: nextCondition,
          image: nextImage,
          images: nextImages,
          location: nextLocation,
          description: nextDescription,
          tagline: nextTagline,
          is_paused: nextPaused,
          is_test: nextIsTest,
        };
        if (nextThumbnail) {
          merged.thumbnail = nextThumbnail;
        } else {
          delete merged.thumbnail;
        }

        if (Buffer.byteLength(JSON.stringify(merged), "utf8") > MAX_LISTING_DOC_BYTES) {
          throw new Error("PAYLOAD_TOO_LARGE");
        }

        const updatePayload: Record<string, unknown> = {
          owner_uid: nextOwnerUid,
          title: merged.title,
          type: merged.type,
          price: merged.price,
          category: merged.category,
          reuse_category: merged.reuse_category,
          condition: merged.condition,
          image: merged.image,
          images: merged.images,
          location: merged.location,
          description: merged.description,
          tagline: merged.tagline,
          is_paused: merged.is_paused,
          is_test: merged.is_test,
        };
        if (shouldApplyThumbnail) {
          updatePayload.thumbnail = precomputedThumbnail ?? FieldValue.delete();
        }

        tx.update(listingRef, updatePayload);

        return merged;
      });

      return withCors(
        req,
        NextResponse.json(
          toPublicListing(updated, session.email, { resolvedOwnerUid: session.uid }),
          { status: 200 }
        )
      );
    }

    if (
      method === "POST" &&
      segments.length === 3 &&
      segments[0] === "listings" &&
      segments[2] === "withdraw"
    ) {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      const listingId = decodePathId(segments[1]);
      if (!listingId) return errorResponse(req, "Listing not found.", 404);

      const listingRef = adminDb.collection("listings").doc(listingId);

      const updatedListing = await adminDb.runTransaction(async (tx) => {
        const lSnap = await tx.get(listingRef);
        if (!lSnap.exists) throw new Error("NOT_FOUND");
        const listing = { ...(lSnap.data() as StoredListing), id: lSnap.id };
        if (!isListingOwner(listing, session)) throw new Error("FORBIDDEN");
        if (listing.status === "Completed") throw new Error("CONFLICT_COMPLETED");
        if (listing.status === "Removed") return listing;

        const [reqSnaps1, reqSnaps2] = await Promise.all([
          tx.get(adminDb.collection("requests").where("listingId", "==", listingId)),
          tx.get(adminDb.collection("requests").where("listing_id", "==", listingId)),
        ]);

        const nowIso = new Date().toISOString();
        const nextIsTest = Boolean(listing.is_test) || isTestAccountEmail(session.email);
        listing.status = "Removed";
        listing.is_boosted = false;
        listing.boosted_until = null;
        listing.is_test = nextIsTest;
        tx.update(listingRef, {
          status: "Removed",
          is_boosted: false,
          boosted_until: null,
          is_test: nextIsTest,
        });

        const seen = new Set<string>();
        for (const rDoc of [...reqSnaps1.docs, ...reqSnaps2.docs]) {
          if (seen.has(rDoc.id)) continue;
          seen.add(rDoc.id);
          const rData = rDoc.data();
          if (rData.request_status === "Pending" || rData.request_status === "Accepted") {
            tx.update(rDoc.ref, {
              request_status: "Cancelled",
              cancelled_at: nowIso,
              cancelled_by_uid: session.uid,
              cancelled_by_role: "owner",
              is_test:
                Boolean(rData.is_test) ||
                nextIsTest ||
                isTestAccountEmail(String(rData.requester_email || "")),
            });
            const requester = String(rData.requester_email || "").toLowerCase();
            if (requester) {
              const lockId = `${listingId}_${requester}`;
              if (isValidFirestoreDocId(lockId)) {
                tx.set(
                  adminDb.collection("request_locks").doc(lockId),
                  { active: false },
                  { merge: true }
                );
              }
            }
          }
        }

        return listing;
      });

      return withCors(
        req,
        NextResponse.json(
          toPublicListing(updatedListing, session.email, { resolvedOwnerUid: session.uid }),
          { status: 200 }
        )
      );
    }

    if (
      method === "POST" &&
      segments.length === 3 &&
      segments[0] === "listings" &&
      segments[2] === "reset-reservation"
    ) {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      const listingId = decodePathId(segments[1]);
      if (!listingId) return errorResponse(req, "Listing not found.", 404);

      const listingRef = adminDb.collection("listings").doc(listingId);

      const updatedListing = await adminDb.runTransaction(async (tx) => {
        const lSnap = await tx.get(listingRef);
        if (!lSnap.exists) throw new Error("NOT_FOUND");
        const listing = { ...(lSnap.data() as StoredListing), id: lSnap.id };
        if (!isListingOwner(listing, session)) throw new Error("FORBIDDEN");
        if (listing.status !== "Reserved") throw new Error("CONFLICT_NOT_RESERVED");

        const [reqSnaps1, reqSnaps2] = await Promise.all([
          tx.get(
            adminDb
              .collection("requests")
              .where("listingId", "==", listingId)
              .where("request_status", "==", "Accepted")
          ),
          tx.get(
            adminDb
              .collection("requests")
              .where("listing_id", "==", listingId)
              .where("request_status", "==", "Accepted")
          ),
        ]);

        const nowIso = new Date().toISOString();
        const nextIsTest = Boolean(listing.is_test) || isTestAccountEmail(session.email);
        listing.status = "Available";
        listing.is_test = nextIsTest;
        tx.update(listingRef, { status: "Available", is_test: nextIsTest });

        const seen = new Set<string>();
        for (const rDoc of [...reqSnaps1.docs, ...reqSnaps2.docs]) {
          if (seen.has(rDoc.id)) continue;
          seen.add(rDoc.id);
          const rData = rDoc.data();
          tx.update(rDoc.ref, {
            request_status: "Cancelled",
            cancelled_at: nowIso,
            cancelled_by_uid: session.uid,
            cancelled_by_role: "owner",
            is_test:
              Boolean(rData.is_test) ||
              nextIsTest ||
              isTestAccountEmail(String(rData.requester_email || "")),
          });
          const requester = String(rData.requester_email || "").toLowerCase();
          if (requester) {
            const lockId = `${listingId}_${requester}`;
            if (isValidFirestoreDocId(lockId)) {
              tx.set(
                adminDb.collection("request_locks").doc(lockId),
                { active: false },
                { merge: true }
              );
            }
          }
        }

        return listing;
      });

      return withCors(
        req,
        NextResponse.json(
          toPublicListing(updatedListing, session.email, { resolvedOwnerUid: session.uid }),
          { status: 200 }
        )
      );
    }

    // =========================================================================
    // 5. REQUESTS & BUYER RECEIPT CONFIRMATION (Atomic Admin SDK Transactions)
    // =========================================================================
    if (method === "GET" && routePath === "/requests/mine") {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      const userEmail = session.email.toLowerCase();

      // Indexed per-user queries instead of scanning the entire requests collection
      const [asRequesterSnap, asOwnerSnap] = await Promise.all([
        adminDb.collection("requests").where("requester_email", "==", userEmail).get(),
        adminDb.collection("requests").where("owner_email", "==", userEmail).get(),
      ]);

      const seen = new Set<string>();
      const mine: PickupRequest[] = [];
      for (const d of [...asRequesterSnap.docs, ...asOwnerSnap.docs]) {
        if (seen.has(d.id)) continue;
        seen.add(d.id);
        const raw = d.data() as PickupRequest;
        mine.push({
          ...raw,
          id: d.id,
          listingId: raw.listingId || raw.listing_id || "",
        });
      }

      mine.sort((a, b) => {
        const tA = a.created_at
          ? Date.parse(a.created_at) || 0
          : a.pickup_at
          ? Date.parse(a.pickup_at) || 0
          : 0;
        const tB = b.created_at
          ? Date.parse(b.created_at) || 0
          : b.pickup_at
          ? Date.parse(b.pickup_at) || 0
          : 0;
        return tB - tA;
      });

      return withCors(
        req,
        NextResponse.json(
          mine.map((r) => toPublicRequest(r, userEmail)),
          { status: 200 }
        )
      );
    }

    if (method === "POST" && routePath === "/requests") {
      if (!session) return errorResponse(req, "Please sign in to request an item.", 401);
      if (!session.verified || !isValidUmEmail(session.email)) {
        return errorResponse(req, "Forbidden: Verified UM student account required.", 403);
      }

      const parsedBody = await readJsonObject(req);
      if (!parsedBody.ok) return errorResponse(req, parsedBody.message, parsedBody.status);
      const body = parsedBody.data;

      const rawListingId = body.listing_id ?? body.listingId;
      const listingId = typeof rawListingId === "string" ? rawListingId.trim() : "";
      if (!listingId) return errorResponse(req, "listing_id is required.", 400);
      if (!isValidFirestoreDocId(listingId)) {
        return errorResponse(req, "Listing not found.", 404);
      }

      let pickupAt: string | null = null;
      if (body.pickup_at !== undefined && body.pickup_at !== null && body.pickup_at !== "") {
        if (typeof body.pickup_at !== "string") {
          return errorResponse(req, "Invalid pickup_at ISO date format.", 400);
        }
        const parsedDate = Date.parse(body.pickup_at);
        if (Number.isNaN(parsedDate)) {
          return errorResponse(req, "Invalid pickup_at ISO date format.", 400);
        }
        const nowMs = Date.now();
        if (parsedDate < nowMs - PICKUP_PAST_TOLERANCE_MS) {
          return errorResponse(req, "Pickup time cannot be in the past.", 400);
        }
        if (parsedDate > nowMs + MAX_PICKUP_FUTURE_MS) {
          return errorResponse(req, "Pickup time cannot be more than 1 year ahead.", 400);
        }
        pickupAt = new Date(parsedDate).toISOString();
      }

      const messageRes = parseSafeText(body.message, "Message", {
        maxLen: 1000,
        allowNewlines: true,
      });
      if (!messageRes.ok) return errorResponse(req, messageRes.message, 400);

      const rawLocation = body.pickup_location ?? body.location;
      const locationRes = parseSafeText(rawLocation, "Pickup location", { maxLen: 120 });
      if (!locationRes.ok) return errorResponse(req, locationRes.message, 400);

      const callerEmail = session.email.toLowerCase();
      const lockId = `${listingId}_${callerEmail}`;
      if (!isValidFirestoreDocId(lockId)) {
        return errorResponse(req, "Listing not found.", 404);
      }

      const lockRef = adminDb.collection("request_locks").doc(lockId);
      const listingRef = adminDb.collection("listings").doc(listingId);
      const newReqId = crypto.randomUUID();
      const newReqRef = adminDb.collection("requests").doc(newReqId);
      const requestMsg = messageRes.value || "Hi, I would like to request this item.";

      const createdRequest = await adminDb.runTransaction(async (tx) => {
        const [lSnap, lockSnap] = await Promise.all([tx.get(listingRef), tx.get(lockRef)]);
        if (!lSnap.exists) throw new Error("NOT_FOUND");
        const listing = lSnap.data() as StoredListing;

        if (isListingOwner(listing, session)) {
          throw new Error("SELF_REQUEST");
        }
        if (listing.status !== "Available" || listing.is_paused) {
          throw new Error("UNAVAILABLE");
        }
        if (lockSnap.exists && lockSnap.data()?.active === true) {
          throw new Error("DUPLICATE_REQUEST");
        }

        const ownerEmail = (listing.owner_email || "").trim().toLowerCase();
        const canCreateThread = Boolean(ownerEmail && ownerEmail !== callerEmail);
        const threadRef = canCreateThread
          ? adminDb
              .collection("threads")
              .doc(computeListingThreadId(listingId, ownerEmail, callerEmail))
          : null;
        // Read thread BEFORE any tx.set / tx.update call
        const threadSnap = threadRef ? await tx.get(threadRef) : null;

        // BUG-86: Resolve seller UID after all other transaction reads
        const ownerUid =
          savedUid(listing.owner_uid) ??
          (ownerEmail ? await ensureProfileUid(tx, ownerEmail) : undefined);

        if (ownerUid && ownerUid !== listing.owner_uid) {
          tx.update(listingRef, { owner_uid: ownerUid });
        }

        const nowIso = new Date().toISOString();
        const reqRecord: PickupRequest = {
          id: newReqId,
          listingId,
          listing_id: listingId,
          listing_title: String(listing.title || "Campus Item"),
          owner_uid: ownerUid ?? null,
          owner_email: ownerEmail,
          owner_name: String(listing.seller || "Verified UM student"),
          person: session.name || "Verified UM student",
          requester_uid: session.uid,
          requester_email: callerEmail,
          message: requestMsg,
          date: pickupAt ? formatMalaysiaDateTime(pickupAt) : "Time to be discussed",
          pickup_at: pickupAt,
          location: locationRes.value || String(listing.location || "Central Library"),
          request_status: "Pending",
          is_test:
            Boolean(listing.is_test) ||
            resolveIsTestFlag(body.is_test, ownerEmail, callerEmail),
          confirmed_by_requester: false,
          confirmed_by_owner: false,
          created_at: nowIso,
        };

        tx.set(newReqRef, reqRecord);
        tx.set(lockRef, { active: true, requestId: newReqId, updatedAt: nowIso });

        // BUG-26: Automatically open/append a chat thread between requester and owner
        if (threadRef && threadSnap) {
          const baseThread: StoredThread = threadSnap.exists
            ? { ...(threadSnap.data() as StoredThread), id: threadSnap.id }
            : {
                id: threadRef.id,
                listingId,
                participants: [ownerEmail, callerEmail],
                participantNames: {
                  [ownerEmail]: String(listing.seller || "UM student"),
                  [callerEmail]: session.name || "UM student",
                },
                unreadBy: { [ownerEmail]: 0, [callerEmail]: 0 },
                messages: [],
              };

          const participants = Array.isArray(baseThread.participants)
            ? baseThread.participants.map((p) => p.toLowerCase())
            : [];
          if (participants.includes(callerEmail)) {
            const messages = Array.isArray(baseThread.messages) ? [...baseThread.messages] : [];
            const unreadBy = { ...(baseThread.unreadBy || {}) };
            if (messages.length < MAX_MESSAGES_PER_THREAD) {
              messages.push({
                id: crypto.randomUUID(),
                senderEmail: callerEmail,
                text: requestMsg,
                time: formatMalaysiaTime(),
              });
              unreadBy[ownerEmail] = Number(unreadBy[ownerEmail] || 0) + 1;
              const nextThread: StoredThread = { ...baseThread, messages, unreadBy };
              if (Buffer.byteLength(JSON.stringify(nextThread), "utf8") <= MAX_THREAD_DOC_BYTES) {
                tx.set(threadRef, nextThread);
              }
            }
          }
        }

        return reqRecord;
      });

      return withCors(
        req,
        NextResponse.json(toPublicRequest(createdRequest, callerEmail), { status: 201 })
      );
    }

    if (method === "POST" && segments.length === 3 && segments[0] === "requests") {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      const reqId = decodePathId(segments[1]);
      if (!reqId) return errorResponse(req, "Requested resource not found.", 404);

      const action = segments[2];
      const reqRef = adminDb.collection("requests").doc(reqId);

      if (action === "accept") {
        const result = await adminDb.runTransaction(async (tx) => {
          const rSnap = await tx.get(reqRef);
          if (!rSnap.exists) throw new Error("NOT_FOUND");
          const reqData = { ...(rSnap.data() as PickupRequest), id: rSnap.id };
          const targetListingId = String(reqData.listingId || reqData.listing_id || "");
          if (!isValidFirestoreDocId(targetListingId)) throw new Error("NOT_FOUND");

          const listingRef = adminDb.collection("listings").doc(targetListingId);
          const lSnap = await tx.get(listingRef);
          if (!lSnap.exists) throw new Error("NOT_FOUND");
          const listingData = { ...(lSnap.data() as StoredListing), id: lSnap.id };

          if (!isListingOwner(listingData, session)) throw new Error("FORBIDDEN");

          if (
            listingData.status !== "Available" ||
            listingData.is_paused ||
            reqData.request_status !== "Pending"
          ) {
            throw new Error("CONFLICT");
          }

          const nowIso = new Date().toISOString();
          const effectiveIsTest = Boolean(
            reqData.is_test ||
              listingData.is_test ||
              isTestAccountEmail(listingData.owner_email) ||
              isTestAccountEmail(reqData.owner_email) ||
              isTestAccountEmail(reqData.requester_email) ||
              isTestAccountEmail(session.email)
          );
          reqData.request_status = "Accepted";
          reqData.owner_uid = session.uid;
          reqData.is_test = effectiveIsTest;
          reqData.accepted_at = nowIso;
          reqData.accepted_by_uid = session.uid;
          reqData.accepted_by_role = "owner";
          listingData.status = "Reserved";
          listingData.owner_uid = session.uid;
          listingData.is_test = Boolean(listingData.is_test) || effectiveIsTest;
          tx.update(reqRef, {
            request_status: "Accepted",
            owner_uid: session.uid,
            is_test: effectiveIsTest,
            accepted_at: nowIso,
            accepted_by_uid: session.uid,
            accepted_by_role: "owner",
          });
          tx.update(listingRef, {
            status: "Reserved",
            owner_uid: session.uid,
            is_test: listingData.is_test,
          });

          return {
            listing: toPublicListing(listingData, session.email, {
              resolvedOwnerUid: session.uid,
            }),
            request: toPublicRequest(
              { ...reqData, owner_name: reqData.owner_name || listingData.seller },
              session.email
            ),
          };
        });
        return withCors(req, NextResponse.json(result, { status: 200 }));
      }

      if (action === "reject") {
        const updatedReq = await adminDb.runTransaction(async (tx) => {
          const rSnap = await tx.get(reqRef);
          if (!rSnap.exists) throw new Error("NOT_FOUND");
          const reqData = { ...(rSnap.data() as PickupRequest), id: rSnap.id };
          const targetListingId = String(reqData.listingId || reqData.listing_id || "");
          if (!isValidFirestoreDocId(targetListingId)) throw new Error("NOT_FOUND");

          const lSnap = await tx.get(adminDb.collection("listings").doc(targetListingId));
          if (!lSnap.exists) throw new Error("NOT_FOUND");
          const listingData = lSnap.data() as StoredListing;

          if (!isListingOwner(listingData, session)) throw new Error("FORBIDDEN");
          if (reqData.request_status !== "Pending") throw new Error("CONFLICT_NOT_PENDING");

          const nowIso = new Date().toISOString();
          const effectiveIsTest = Boolean(
            reqData.is_test ||
              listingData.is_test ||
              isTestAccountEmail(listingData.owner_email) ||
              isTestAccountEmail(reqData.owner_email) ||
              isTestAccountEmail(reqData.requester_email) ||
              isTestAccountEmail(session.email)
          );
          reqData.request_status = "Rejected";
          reqData.is_test = effectiveIsTest;
          reqData.rejected_at = nowIso;
          reqData.rejected_by_uid = session.uid;
          reqData.rejected_by_role = "owner";
          tx.update(reqRef, {
            request_status: "Rejected",
            is_test: effectiveIsTest,
            rejected_at: nowIso,
            rejected_by_uid: session.uid,
            rejected_by_role: "owner",
          });
          if (reqData.requester_email) {
            const lockId = `${targetListingId}_${reqData.requester_email.toLowerCase()}`;
            if (isValidFirestoreDocId(lockId)) {
              tx.set(
                adminDb.collection("request_locks").doc(lockId),
                { active: false },
                { merge: true }
              );
            }
          }
          return toPublicRequest(
            { ...reqData, owner_name: reqData.owner_name || listingData.seller },
            session.email
          );
        });
        return withCors(req, NextResponse.json(updatedReq, { status: 200 }));
      }

      if (action === "cancel") {
        const result = await adminDb.runTransaction(async (tx) => {
          const rSnap = await tx.get(reqRef);
          if (!rSnap.exists) throw new Error("NOT_FOUND");
          const reqData = { ...(rSnap.data() as PickupRequest), id: rSnap.id };
          const targetListingId = String(reqData.listingId || reqData.listing_id || "");
          if (!isValidFirestoreDocId(targetListingId)) throw new Error("NOT_FOUND");

          const listingRef = adminDb.collection("listings").doc(targetListingId);
          const lSnap = await tx.get(listingRef);
          if (!lSnap.exists) throw new Error("NOT_FOUND");
          const listingData = { ...(lSnap.data() as StoredListing), id: lSnap.id };

          const isOwner = isListingOwner(listingData, session);
          const isRequester =
            reqData.requester_email?.toLowerCase() === session.email.toLowerCase() ||
            Boolean(session.uid && reqData.requester_uid === session.uid);
          if (!isOwner && !isRequester) throw new Error("FORBIDDEN");

          if (
            reqData.request_status !== "Pending" &&
            reqData.request_status !== "Accepted"
          ) {
            throw new Error("CONFLICT_INVALID_CANCEL");
          }

          const nowIso = new Date().toISOString();
          const actorRole: "owner" | "requester" = isOwner ? "owner" : "requester";
          const effectiveIsTest = Boolean(
            reqData.is_test ||
              listingData.is_test ||
              isTestAccountEmail(listingData.owner_email) ||
              isTestAccountEmail(reqData.owner_email) ||
              isTestAccountEmail(reqData.requester_email) ||
              isTestAccountEmail(session.email)
          );
          const wasAccepted = reqData.request_status === "Accepted";
          reqData.request_status = "Cancelled";
          reqData.is_test = effectiveIsTest;
          reqData.cancelled_at = nowIso;
          reqData.cancelled_by_uid = session.uid;
          reqData.cancelled_by_role = actorRole;
          tx.update(reqRef, {
            request_status: "Cancelled",
            is_test: effectiveIsTest,
            cancelled_at: nowIso,
            cancelled_by_uid: session.uid,
            cancelled_by_role: actorRole,
          });

          if (reqData.requester_email) {
            const lockId = `${targetListingId}_${reqData.requester_email.toLowerCase()}`;
            if (isValidFirestoreDocId(lockId)) {
              tx.set(
                adminDb.collection("request_locks").doc(lockId),
                { active: false },
                { merge: true }
              );
            }
          }

          if (wasAccepted && listingData.status === "Reserved") {
            listingData.status = "Available";
            listingData.is_test = Boolean(listingData.is_test) || effectiveIsTest;
            tx.update(listingRef, {
              status: "Available",
              is_test: listingData.is_test,
            });
          }

          return {
            listing: toPublicListing(listingData, session.email, {
              resolvedOwnerUid: isOwner ? session.uid : savedUid(listingData.owner_uid) ?? null,
            }),
            request: toPublicRequest(
              { ...reqData, owner_name: reqData.owner_name || listingData.seller },
              session.email
            ),
          };
        });
        return withCors(req, NextResponse.json(result, { status: 200 }));
      }

      // Buyer Receipt Confirmation & Handover Completion (Atomically updates statistics/global)
      if (action === "confirm-receipt" || action === "confirm-handover") {
        const result = await adminDb.runTransaction(async (tx) => {
          const rSnap = await tx.get(reqRef);
          if (!rSnap.exists) throw new Error("NOT_FOUND");
          const reqData = { ...(rSnap.data() as PickupRequest), id: rSnap.id };
          const targetListingId = String(reqData.listingId || reqData.listing_id || "");
          if (!isValidFirestoreDocId(targetListingId)) throw new Error("NOT_FOUND");

          if (reqData.request_status === "Completed") {
            throw new Error("ALREADY_COMPLETED");
          }
          if (reqData.request_status !== "Accepted") {
            throw new Error("CONFLICT_HANDOVER");
          }

          const listingRef = adminDb.collection("listings").doc(targetListingId);
          const statsRef = adminDb.collection("statistics").doc("global");
          const [lSnap, statsSnap] = await Promise.all([
            tx.get(listingRef),
            tx.get(statsRef),
          ]);
          if (!lSnap.exists) throw new Error("NOT_FOUND");
          const listingData = { ...(lSnap.data() as StoredListing), id: lSnap.id };

          if (listingData.status !== "Reserved") {
            throw new Error("CONFLICT_HANDOVER");
          }

          const isBuyerByUid = Boolean(
            session.uid && reqData.requester_uid && session.uid === reqData.requester_uid
          );
          const isBuyerByEmail = Boolean(
            reqData.requester_email &&
              session.email.toLowerCase() === reqData.requester_email.toLowerCase()
          );
          const isBuyer = isBuyerByUid || isBuyerByEmail;
          const isOwner = isListingOwner(listingData, session);

          if (isOwner && isBuyer) {
            throw new Error("CONFLICT_HANDOVER");
          }
          if (action === "confirm-receipt" && !isBuyer) {
            throw new Error("FORBIDDEN_BUYER_ONLY");
          }
          if (!isBuyer && !isOwner) {
            throw new Error("FORBIDDEN");
          }

          const nowIso = new Date().toISOString();
          const actorRole: "owner" | "requester" = isOwner ? "owner" : "requester";
          const finalIsTest = Boolean(
            reqData.is_test ||
              listingData.is_test ||
              isTestAccountEmail(listingData.owner_email) ||
              isTestAccountEmail(reqData.owner_email) ||
              isTestAccountEmail(reqData.requester_email) ||
              isTestAccountEmail(session.email)
          );
          const shouldCountReal = reqData.is_test === false && !finalIsTest;

          reqData.is_test = finalIsTest;
          if (finalIsTest) listingData.is_test = true;

          if (isOwner && !reqData.confirmed_by_owner) {
            reqData.confirmed_by_owner = true;
            reqData.owner_confirmed_at = nowIso;
            reqData.owner_confirmed_by_uid = session.uid;
            reqData.owner_uid = session.uid;
          }
          if (isBuyer && !reqData.confirmed_by_requester) {
            reqData.confirmed_by_requester = true;
            reqData.requester_confirmed_at = nowIso;
            reqData.requester_confirmed_by_uid = session.uid;
            reqData.requester_uid = session.uid;
          }

          // BUG-66: Both legacy confirm-receipt and confirm-handover require two-sided confirmation
          const shouldComplete = Boolean(
            reqData.confirmed_by_owner && reqData.confirmed_by_requester
          );

          if (shouldComplete) {
            // BUG-86: Resolve owner_uid & requester_uid before writing anything in the transaction
            let ownerUid =
              savedUid(listingData.owner_uid) ??
              savedUid(reqData.owner_uid) ??
              savedUid(reqData.owner_confirmed_by_uid) ??
              (isOwner ? session.uid : undefined);
            let requesterUid =
              savedUid(reqData.requester_uid) ??
              savedUid(reqData.requester_confirmed_by_uid) ??
              (isBuyer ? session.uid : undefined);

            const ownerEmailKey = String(listingData.owner_email || reqData.owner_email || "")
              .trim()
              .toLowerCase();
            const requesterEmailKey = String(reqData.requester_email || "")
              .trim()
              .toLowerCase();

            // Pre-read any needed profile docs in parallel before calling tx.set/tx.update/tx.create
            const ownerProfRef =
              !ownerUid && ownerEmailKey && isValidFirestoreDocId(ownerEmailKey)
                ? adminDb.collection("profiles").doc(ownerEmailKey)
                : null;
            const reqProfRef =
              !requesterUid && requesterEmailKey && isValidFirestoreDocId(requesterEmailKey)
                ? adminDb.collection("profiles").doc(requesterEmailKey)
                : null;

            const [ownerProfSnap, reqProfSnap] = await Promise.all([
              ownerProfRef ? tx.get(ownerProfRef) : Promise.resolve(null),
              reqProfRef ? tx.get(reqProfRef) : Promise.resolve(null),
            ]);

            const profileUidWrites: Array<{ ref: FirebaseFirestore.DocumentReference; uid: string }> = [];

            if (!ownerUid && ownerProfRef && ownerProfSnap && ownerProfSnap.exists) {
              const existingOwnerUid = savedUid(ownerProfSnap.data()?.uid);
              if (existingOwnerUid) {
                ownerUid = existingOwnerUid;
              } else {
                ownerUid = await initialProfileUid(ownerEmailKey);
                profileUidWrites.push({ ref: ownerProfRef, uid: ownerUid });
              }
            }

            if (!requesterUid && reqProfRef && reqProfSnap && reqProfSnap.exists) {
              const existingReqUid = savedUid(reqProfSnap.data()?.uid);
              if (existingReqUid) {
                requesterUid = existingReqUid;
              } else {
                requesterUid = await initialProfileUid(requesterEmailKey);
                profileUidWrites.push({ ref: reqProfRef, uid: requesterUid });
              }
            }

            if (!ownerUid || !requesterUid || ownerUid === requesterUid) {
              throw new Error("CONFLICT_HANDOVER");
            }

            const listedAt =
              toIsoOrNull(listingData.created_at) ?? toIsoOrNull(lSnap.createTime);
            const quantity = reqData.quantity ?? listingData.quantity ?? 1;
            const priceRes = parseMoney(listingData.price, "Price");
            if (
              !listedAt ||
              !priceRes.ok ||
              !Number.isSafeInteger(quantity) ||
              quantity < 1
            ) {
              throw new Error("CONFLICT_HANDOVER");
            }

            for (const w of profileUidWrites) {
              tx.set(w.ref, { uid: w.uid }, { merge: true });
            }

            reqData.owner_uid = ownerUid;
            reqData.requester_uid = requesterUid;
            reqData.owner_confirmed_by_uid = ownerUid;
            reqData.requester_confirmed_by_uid = requesterUid;
            reqData.request_status = "Completed";
            reqData.completed_at = nowIso;
            reqData.completed_by_uid = session.uid;
            reqData.completed_by_role = actorRole;
            if (reqData.accepted_by_role === "owner" && !savedUid(reqData.accepted_by_uid)) {
              reqData.accepted_by_uid = ownerUid;
            }
            listingData.status = "Completed";
            listingData.owner_uid = ownerUid;

            const categoryKey: StoredListing["reuse_category"] = isAllowedReuseCategory(
              listingData.reuse_category
            )
              ? listingData.reuse_category
              : isAllowedReuseCategory(listingData.category)
              ? listingData.category
              : "Exchange";

            const reqUpdatePayload: Record<string, unknown> = {
              is_test: finalIsTest,
              owner_uid: ownerUid,
              requester_uid: requesterUid,
              confirmed_by_owner: Boolean(reqData.confirmed_by_owner),
              confirmed_by_requester: Boolean(reqData.confirmed_by_requester),
              owner_confirmed_at: reqData.owner_confirmed_at ?? null,
              owner_confirmed_by_uid: ownerUid,
              requester_confirmed_at: reqData.requester_confirmed_at ?? null,
              requester_confirmed_by_uid: requesterUid,
              request_status: "Completed",
              completed_by_uid: session.uid,
              completed_by_role: actorRole,
              completed_at: nowIso,
            };
            if (reqData.accepted_by_role === "owner" && reqData.accepted_by_uid) {
              reqUpdatePayload.accepted_by_uid = reqData.accepted_by_uid;
            }
            tx.update(reqRef, reqUpdatePayload);

            tx.update(listingRef, {
              status: "Completed",
              owner_uid: ownerUid,
              is_test: Boolean(listingData.is_test) || finalIsTest,
              completed_at: nowIso,
            });

            // BUG-86 / D1: Write anonymized handover sustainability record atomically with tx.create
            tx.create(adminDb.collection("handovers").doc(reqId), {
              request_id: reqId,
              listing_id: targetListingId,
              owner_uid: ownerUid,
              requester_uid: requesterUid,
              price: priceRes.value,
              quantity,
              listed_at: listedAt,
              reuse_category: categoryKey,
              category: isAllowedCategory(listingData.category)
                ? listingData.category
                : "Books",
              type: isAllowedListingType(listingData.type) ? listingData.type : "sell",
              is_test: finalIsTest,
              counted_in_reuse: shouldCountReal && categoryKey !== "Recyclable",
              created_at: toIsoOrNull(reqData.created_at),
              accepted_at: toIsoOrNull(reqData.accepted_at),
              owner_confirmed_at: toIsoOrNull(reqData.owner_confirmed_at),
              requester_confirmed_at: toIsoOrNull(reqData.requester_confirmed_at),
              completed_at: nowIso,
              completed_by_uid: session.uid,
              completed_by_role: actorRole,
            });

            if (reqData.requester_email) {
              const lockId = `${targetListingId}_${reqData.requester_email.toLowerCase()}`;
              if (isValidFirestoreDocId(lockId)) {
                tx.set(
                  adminDb.collection("request_locks").doc(lockId),
                  { active: false },
                  { merge: true }
                );
              }
            }

            // BUG-63 / D3 & D6: Exclude test handovers and keep Recyclable out of reuseCount
            if (shouldCountReal) {
              if (categoryKey === "Recyclable") {
                if (!statsSnap.exists) {
                  tx.set(statsRef, {
                    reuseCount: 0,
                    recycledCount: 1,
                    Recyclable: 1,
                    updatedAt: FieldValue.serverTimestamp(),
                  });
                } else {
                  tx.update(statsRef, {
                    recycledCount: FieldValue.increment(1),
                    Recyclable: FieldValue.increment(1),
                    updatedAt: FieldValue.serverTimestamp(),
                  });
                }
              } else {
                if (!statsSnap.exists) {
                  tx.set(statsRef, {
                    reuseCount: 1,
                    [categoryKey]: 1,
                    updatedAt: FieldValue.serverTimestamp(),
                  });
                } else {
                  tx.update(statsRef, {
                    reuseCount: FieldValue.increment(1),
                    [categoryKey]: FieldValue.increment(1),
                    updatedAt: FieldValue.serverTimestamp(),
                  });
                }
              }
            }
          } else {
            tx.update(reqRef, {
              ...(isOwner ? { owner_uid: session.uid } : { requester_uid: session.uid }),
              is_test: finalIsTest,
              confirmed_by_owner: Boolean(reqData.confirmed_by_owner),
              confirmed_by_requester: Boolean(reqData.confirmed_by_requester),
              owner_confirmed_at: reqData.owner_confirmed_at ?? null,
              owner_confirmed_by_uid: reqData.owner_confirmed_by_uid ?? null,
              requester_confirmed_at: reqData.requester_confirmed_at ?? null,
              requester_confirmed_by_uid: reqData.requester_confirmed_by_uid ?? null,
            });
            if (finalIsTest && listingData.is_test !== true) {
              tx.update(listingRef, { is_test: true });
            }
          }

          return {
            listing: toPublicListing(listingData, session.email, {
              resolvedOwnerUid: savedUid(listingData.owner_uid) ?? null,
            }),
            request: toPublicRequest(
              { ...reqData, owner_name: reqData.owner_name || listingData.seller },
              session.email
            ),
          };
        });
        return withCors(req, NextResponse.json(result, { status: 200 }));
      }
    }

    // =========================================================================
    // 6. CHATS & INBOX
    // =========================================================================
    if (method === "POST" && routePath === "/threads") {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      const parsedBody = await readJsonObject(req);
      if (!parsedBody.ok) return errorResponse(req, parsedBody.message, parsedBody.status);
      const body = parsedBody.data;

      const rawListingId = body.listingId ?? body.listing_id;
      const listingId = typeof rawListingId === "string" ? rawListingId.trim() : "";
      if (!listingId) return errorResponse(req, "Listing ID is required.", 400);
      if (!isValidFirestoreDocId(listingId)) {
        return errorResponse(req, "Listing not found.", 404);
      }

      const msgRes = parseSafeText(body.message, "Message", {
        maxLen: 1000,
        allowNewlines: true,
      });
      if (!msgRes.ok) return errorResponse(req, msgRes.message, 400);
      const newMessage = msgRes.value;

      const listingSnap = await adminDb.collection("listings").doc(listingId).get();
      if (!listingSnap.exists) return errorResponse(req, "Listing not found.", 404);
      const listing = listingSnap.data() as StoredListing;
      if (listing.status === "Removed") {
        return errorResponse(req, "Cannot start a chat for a removed listing.", 409);
      }

      const owner = (listing.owner_email || "").trim().toLowerCase();
      const caller = session.email.toLowerCase();
      if (!owner) return errorResponse(req, "Listing owner information is unavailable.", 409);
      if (owner === caller) return errorResponse(req, "You cannot chat with yourself.", 403);

      const threadId = computeListingThreadId(listingId, owner, caller);
      const threadRef = adminDb.collection("threads").doc(threadId);

      const thread = await adminDb.runTransaction(async (tx) => {
        const existing = await tx.get(threadRef);
        const item: StoredThread = existing.exists
          ? { ...(existing.data() as StoredThread), id: existing.id }
          : {
              id: threadId,
              listingId,
              participants: [owner, caller],
              participantNames: {
                [owner]: String(listing.seller || "UM student"),
                [caller]: session.name || "UM student",
              },
              unreadBy: { [owner]: 0, [caller]: 0 },
              messages: [],
            };

        const participants = Array.isArray(item.participants) ? item.participants : [];
        if (!participants.map((p) => p.toLowerCase()).includes(caller)) {
          throw new Error("FORBIDDEN");
        }

        const messages = Array.isArray(item.messages) ? [...item.messages] : [];
        const unreadBy = { ...(item.unreadBy || {}) };

        if (newMessage) {
          if (messages.length >= MAX_MESSAGES_PER_THREAD) {
            throw new Error("THREAD_LIMIT");
          }
          messages.push({
            id: crypto.randomUUID(),
            senderEmail: caller,
            text: newMessage,
            time: formatMalaysiaTime(),
          });
          unreadBy[owner] = Number(unreadBy[owner] || 0) + 1;
        }

        const nextThread: StoredThread = { ...item, messages, unreadBy };
        if (Buffer.byteLength(JSON.stringify(nextThread), "utf8") > MAX_THREAD_DOC_BYTES) {
          throw new Error("THREAD_LIMIT");
        }
        tx.set(threadRef, nextThread);
        return toFrontendThread(nextThread, caller);
      });
      return withCors(req, NextResponse.json(thread, { status: 201 }));
    }

    if (method === "GET" && routePath === "/threads") {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      const snap = await adminDb
        .collection("threads")
        .where("participants", "array-contains", session.email.toLowerCase())
        .get();
      const threads = snap.docs.map((d) =>
        toFrontendThread({ ...(d.data() as StoredThread), id: d.id }, session.email)
      );
      return withCors(req, NextResponse.json(threads, { status: 200 }));
    }

    if (
      method === "POST" &&
      segments.length === 3 &&
      segments[0] === "threads" &&
      segments[2] === "messages"
    ) {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      const threadId = decodePathId(segments[1]);
      if (!threadId) return errorResponse(req, "Requested resource not found.", 404);

      const parsedBody = await readJsonObject(req);
      if (!parsedBody.ok) return errorResponse(req, parsedBody.message, parsedBody.status);
      const body = parsedBody.data;

      const rawText = body.text !== undefined ? body.text : body.message;
      const textRes = parseSafeText(rawText, "Message text", {
        maxLen: 1000,
        required: true,
        allowNewlines: true,
      });
      if (!textRes.ok) return errorResponse(req, textRes.message, 400);
      const text = textRes.value;

      const threadRef = adminDb.collection("threads").doc(threadId);
      const updated = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(threadRef);
        if (!snap.exists) throw new Error("NOT_FOUND");
        const thread = { ...(snap.data() as StoredThread), id: snap.id };
        const caller = session.email.toLowerCase();
        const participants = Array.isArray(thread.participants) ? thread.participants : [];

        if (!participants.map((p) => p.toLowerCase()).includes(caller)) {
          throw new Error("FORBIDDEN");
        }

        const messages = Array.isArray(thread.messages) ? [...thread.messages] : [];
        if (messages.length >= MAX_MESSAGES_PER_THREAD) {
          throw new Error("THREAD_LIMIT");
        }

        messages.push({
          id: crypto.randomUUID(),
          senderEmail: caller,
          text,
          time: formatMalaysiaTime(),
        });

        const unreadBy = { ...(thread.unreadBy || {}) };
        for (const p of participants) {
          const pLower = p.toLowerCase();
          if (pLower !== caller) {
            unreadBy[pLower] = Number(unreadBy[pLower] || 0) + 1;
          }
        }

        const nextThread: StoredThread = { ...thread, messages, unreadBy };
        if (Buffer.byteLength(JSON.stringify(nextThread), "utf8") > MAX_THREAD_DOC_BYTES) {
          throw new Error("THREAD_LIMIT");
        }

        tx.update(threadRef, { messages, unreadBy });
        return toFrontendThread(nextThread, caller);
      });

      return withCors(req, NextResponse.json(updated, { status: 200 }));
    }

    if (
      method === "POST" &&
      segments.length === 3 &&
      segments[0] === "threads" &&
      segments[2] === "read"
    ) {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      const threadId = decodePathId(segments[1]);
      if (!threadId) return errorResponse(req, "Requested resource not found.", 404);

      const threadRef = adminDb.collection("threads").doc(threadId);

      await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(threadRef);
        if (!snap.exists) throw new Error("NOT_FOUND");
        const thread = snap.data() as StoredThread;
        const caller = session.email.toLowerCase();
        const participants = Array.isArray(thread.participants) ? thread.participants : [];
        if (!participants.map((p) => p.toLowerCase()).includes(caller)) {
          throw new Error("FORBIDDEN");
        }
        tx.update(threadRef, new FieldPath("unreadBy", caller), 0);
      });

      return withCors(req, new NextResponse(null, { status: 204 }));
    }

    // =========================================================================
    // 7. WANTED POSTS
    // =========================================================================
    if (method === "GET" && routePath === "/wanted") {
      const { limit, offset } = parsePaginationParams(
        req.nextUrl.searchParams,
        MAX_WANTED_FETCH
      );
      const snap = await adminDb.collection("wanted_posts").limit(MAX_WANTED_FETCH).get();
      const posts = snap.docs
        .map((d) => toPublicWanted({ ...(d.data() as StoredWanted), id: d.id }))
        .sort((a, b) => {
          const tA = a.created_at ? Date.parse(a.created_at) || 0 : 0;
          const tB = b.created_at ? Date.parse(b.created_at) || 0 : 0;
          return tB - tA;
        });

      const pagePosts = posts.slice(offset, offset + limit);
      const res = NextResponse.json(pagePosts, { status: 200 });
      res.headers.set("X-Total-Count", String(posts.length));
      return withCors(req, res);
    }

    if (method === "POST" && routePath === "/wanted") {
      if (!session || !isValidUmEmail(session.email)) {
        return errorResponse(req, "Verified UM student account required.", 401);
      }
      const parsedBody = await readJsonObject(req);
      if (!parsedBody.ok) return errorResponse(req, parsedBody.message, parsedBody.status);
      const body = parsedBody.data;

      const titleRes = parseSafeText(body.title, "Wanted post title", {
        maxLen: 120,
        required: true,
      });
      if (!titleRes.ok) return errorResponse(req, titleRes.message, 400);

      if (body.category !== undefined && body.category !== null && body.category !== "") {
        if (!isAllowedCategory(body.category)) {
          return errorResponse(
            req,
            "Invalid category. Must be Books, Tech, Fashion, Dorm, or Textile.",
            400
          );
        }
      }
      const category = isAllowedCategory(body.category) ? body.category : "Books";

      const budgetRes =
        body.budget === undefined || body.budget === null
          ? { ok: true as const, value: 0 }
          : parseMoney(body.budget, "Budget");
      if (!budgetRes.ok) return errorResponse(req, budgetRes.message, 400);
      const budget = budgetRes.value;

      if (body.donation !== undefined && typeof body.donation !== "boolean") {
        return errorResponse(req, "donation must be a boolean.", 400);
      }
      const donation = body.donation !== undefined ? body.donation : budget === 0;
      if (donation && budget !== 0) {
        return errorResponse(req, "Donation requests must have a budget of 0.", 400);
      }

      const facultyRes = parseSafeText(body.faculty, "Faculty", { maxLen: 100 });
      if (!facultyRes.ok) return errorResponse(req, facultyRes.message, 400);
      const yearRes = parseSafeText(body.year, "Year", { maxLen: 30 });
      if (!yearRes.ok) return errorResponse(req, yearRes.message, 400);
      const locationRes = parseSafeText(body.location, "Location", { maxLen: 120 });
      if (!locationRes.ok) return errorResponse(req, locationRes.message, 400);
      const descriptionRes = parseSafeText(body.description, "Description", {
        maxLen: 2000,
        allowNewlines: true,
      });
      if (!descriptionRes.ok) return errorResponse(req, descriptionRes.message, 400);

      const id = crypto.randomUUID();
      const post: StoredWanted = {
        id,
        title: titleRes.value,
        category,
        budget,
        donation,
        faculty: facultyRes.value || session.faculty || "Faculty of Computer Science & IT",
        year: yearRes.value || session.year || "Year 2",
        posted: "Just now",
        location: locationRes.value || session.pickup || "Central Library",
        description: descriptionRes.value,
        requester: session.name || "Verified UM student",
        owner_email: session.email,
        created_at: new Date().toISOString(),
      };

      await adminDb.collection("wanted_posts").doc(id).set(post);
      return withCors(req, NextResponse.json(toPublicWanted(post), { status: 201 }));
    }

    if (
      method === "POST" &&
      segments.length === 3 &&
      segments[0] === "wanted" &&
      segments[2] === "offers"
    ) {
      if (!session || !isValidUmEmail(session.email)) {
        return errorResponse(req, "Verified UM student account required.", 401);
      }
      const wantedId = decodePathId(segments[1]);
      if (!wantedId) return errorResponse(req, "Wanted post not found.", 404);

      const parsedBody = await readJsonObject(req);
      if (!parsedBody.ok) return errorResponse(req, parsedBody.message, parsedBody.status);
      const body = parsedBody.data;

      const msgRes = parseSafeText(body.message, "Offer message", {
        maxLen: 1000,
        allowNewlines: true,
      });
      if (!msgRes.ok) return errorResponse(req, msgRes.message, 400);
      if (body.message !== undefined && !msgRes.value) {
        return errorResponse(req, "Offer message cannot be empty.", 400);
      }
      const offerText = msgRes.value || "Hi! I have this item available for you.";

      const rawOfferedListingId = body.listing_id ?? body.listingId;
      let offeredListingId: string | null = null;
      if (
        rawOfferedListingId !== undefined &&
        rawOfferedListingId !== null &&
        rawOfferedListingId !== ""
      ) {
        if (typeof rawOfferedListingId !== "string") {
          return errorResponse(req, "listing_id must be a string.", 400);
        }
        const trimmedListingId = rawOfferedListingId.trim();
        if (!isValidFirestoreDocId(trimmedListingId)) {
          return errorResponse(req, "Listing not found.", 404);
        }
        offeredListingId = trimmedListingId;
      }

      const offererEmail = session.email.toLowerCase();
      const pairHash = crypto
        .createHash("sha256")
        .update(`${wantedId}:${offererEmail}`)
        .digest("hex")
        .slice(0, 16);
      const threadId = `thread-wanted-${pairHash}`;
      const threadRef = adminDb.collection("threads").doc(threadId);
      const wantedRef = adminDb.collection("wanted_posts").doc(wantedId);
      const offeredListingRef = offeredListingId
        ? adminDb.collection("listings").doc(offeredListingId)
        : null;

      const frontendThread = await adminDb.runTransaction(async (tx) => {
        const [wSnap, tSnap, offeredSnap] = await Promise.all([
          tx.get(wantedRef),
          tx.get(threadRef),
          offeredListingRef ? tx.get(offeredListingRef) : Promise.resolve(null),
        ]);

        if (!wSnap.exists) throw new Error("NOT_FOUND");
        const wantedPost = wSnap.data() as StoredWanted;
        const posterEmail = (wantedPost.owner_email || "").trim().toLowerCase();
        if (!posterEmail) throw new Error("NOT_FOUND");
        if (offererEmail === posterEmail) throw new Error("SELF_OFFER");

        // Validate that any attached listing exists, belongs to the offerer, and is available
        if (offeredListingRef && offeredSnap) {
          if (!offeredSnap.exists) throw new Error("OFFER_LISTING_NOT_FOUND");
          const offeredListing = offeredSnap.data() as StoredListing;
          if (!isListingOwner(offeredListing, session)) {
            throw new Error("FORBIDDEN_OFFER_LISTING");
          }
          if (offeredListing.status !== "Available" || offeredListing.is_paused) {
            throw new Error("CONFLICT_OFFER_UNAVAILABLE");
          }
        }

        let thread: StoredThread;
        if (tSnap.exists) {
          thread = { ...(tSnap.data() as StoredThread), id: tSnap.id };
          const participants = Array.isArray(thread.participants)
            ? thread.participants.map((p) => p.toLowerCase())
            : [];
          if (!participants.includes(offererEmail)) {
            throw new Error("FORBIDDEN");
          }
        } else {
          thread = {
            id: threadId,
            listingId: offeredListingId || wantedId,
            participants: [posterEmail, offererEmail],
            participantNames: {
              [posterEmail]: String(wantedPost.requester || "UM student"),
              [offererEmail]: session.name || "UM student",
            },
            unreadBy: {
              [posterEmail]: 0,
              [offererEmail]: 0,
            },
            messages: [],
          };
        }

        const messages = Array.isArray(thread.messages) ? [...thread.messages] : [];
        if (messages.length >= MAX_MESSAGES_PER_THREAD) {
          throw new Error("THREAD_LIMIT");
        }

        messages.push({
          id: crypto.randomUUID(),
          senderEmail: offererEmail,
          text: offerText,
          time: formatMalaysiaTime(),
        });

        const unreadBy = { ...(thread.unreadBy || {}) };
        unreadBy[posterEmail] = Number(unreadBy[posterEmail] || 0) + 1;

        const nextThread: StoredThread = {
          ...thread,
          listingId: offeredListingId || thread.listingId,
          messages,
          unreadBy,
        };
        if (Buffer.byteLength(JSON.stringify(nextThread), "utf8") > MAX_THREAD_DOC_BYTES) {
          throw new Error("THREAD_LIMIT");
        }

        tx.set(threadRef, nextThread);
        return toFrontendThread(nextThread, offererEmail);
      });

      return withCors(req, NextResponse.json(frontendThread, { status: 201 }));
    }

    // =========================================================================
    // 8. REUSE METRICS (Reads single `statistics/global` counter doc)
    // =========================================================================
    if (method === "GET" && routePath === "/metrics/reuse") {
      const statsSnap = await adminDb.collection("statistics").doc("global").get();
      const data = statsSnap.exists ? statsSnap.data() || {} : {};
      const toSafeCount = (val: unknown) => {
        const n = Number(val ?? 0);
        return Number.isFinite(n) && n >= 0 ? n : 0;
      };
      const counts: Record<
        "Exchange" | "Donation" | "Affordable Resale" | "Recyclable",
        number
      > = {
        Exchange: toSafeCount(data.Exchange),
        Donation: toSafeCount(data.Donation),
        "Affordable Resale": toSafeCount(data["Affordable Resale"]),
        Recyclable: toSafeCount(data.Recyclable),
      };

      return withCors(req, NextResponse.json(counts, { status: 200 }));
    }

    // =========================================================================
    // 9. QR PAYMENT TRANSACTIONS & PRODUCT BOOSTING
    // =========================================================================
    if (method === "GET" && routePath === "/transactions") {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      const snap = await adminDb
        .collection("transactions")
        .where("userEmail", "==", session.email.toLowerCase())
        .limit(MAX_TRANSACTIONS_FETCH)
        .get();
      const txList = snap.docs
        .map((d) => toPublicTransaction({ ...(d.data() as BoostTransaction), id: d.id }))
        .sort((a, b) => {
          const tA = a.createdAt ? Date.parse(a.createdAt) || 0 : 0;
          const tB = b.createdAt ? Date.parse(b.createdAt) || 0 : 0;
          return tB - tA;
        });
      return withCors(req, NextResponse.json(txList, { status: 200 }));
    }

    if (method === "POST" && routePath === "/transactions/boost") {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      if (!session.verified || !isValidUmEmail(session.email)) {
        return errorResponse(req, "Forbidden: Verified @siswa.um.edu.my email required.", 403);
      }

      const parsedBody = await readJsonObject(req);
      if (!parsedBody.ok) return errorResponse(req, parsedBody.message, parsedBody.status);
      const body = parsedBody.data;

      const rawListingId = body.listingId ?? body.listing_id;
      const listingId = typeof rawListingId === "string" ? rawListingId.trim() : "";
      if (!listingId) return errorResponse(req, "listingId is required.", 400);
      if (!isValidFirestoreDocId(listingId)) {
        return errorResponse(req, "Listing not found.", 404);
      }

      if (body.paymentMethod !== undefined && body.paymentMethod !== "QR_CODE") {
        return errorResponse(req, "Invalid payment method. Must be QR_CODE.", 400);
      }

      const refRes = parseSafeText(body.paymentReference, "Payment reference", {
        maxLen: 120,
        required: true,
      });
      if (!refRes.ok) return errorResponse(req, refRes.message, 400);
      if (refRes.value.length < 4) {
        return errorResponse(
          req,
          "Payment reference must be between 4 and 120 characters.",
          400
        );
      }

      const amountRes =
        body.amount === undefined || body.amount === null
          ? { ok: true as const, value: BOOST_PRICE_MYR }
          : parseMoney(body.amount, "Boost amount", {
              min: BOOST_PRICE_MYR,
              max: BOOST_PRICE_MYR,
            });
      if (!amountRes.ok) return errorResponse(req, amountRes.message, 400);

      const listingRef = adminDb.collection("listings").doc(listingId);
      const txId = crypto.randomUUID();
      const txRef = adminDb.collection("transactions").doc(txId);

      const boostRecord = await adminDb.runTransaction(async (tx) => {
        const [lSnap, existingBoostsSnap] = await Promise.all([
          tx.get(listingRef),
          tx.get(adminDb.collection("transactions").where("listingId", "==", listingId)),
        ]);

        if (!lSnap.exists) throw new Error("NOT_FOUND");
        const listing = lSnap.data() as StoredListing;
        if (!isListingOwner(listing, session)) throw new Error("FORBIDDEN");
        if (listing.status !== "Available" || listing.is_paused) {
          throw new Error("CONFLICT_BOOST_UNAVAILABLE");
        }
        if (listing.boosted_once || listing.is_boosted) {
          throw new Error("ALREADY_BOOSTED");
        }

        for (const docSnap of existingBoostsSnap.docs) {
          const existingStatus = docSnap.data()?.status;
          if (existingStatus === "Pending") {
            throw new Error("BOOST_PENDING");
          }
          if (existingStatus === "Completed") {
            throw new Error("ALREADY_BOOSTED");
          }
        }

        const nowIso = new Date().toISOString();
        const record: BoostTransaction = {
          id: txId,
          listingId,
          userEmail: session.email.toLowerCase(),
          amount: amountRes.value,
          currency: "MYR",
          paymentMethod: "QR_CODE",
          status: "Pending",
          paymentReference: refRes.value,
          createdAt: nowIso,
          boostedUntil: null,
        };

        // Leave listing unboosted until manually approved after verifying payment
        tx.set(txRef, record);
        return record;
      });

      return withCors(req, NextResponse.json(toPublicTransaction(boostRecord), { status: 201 }));
    }

    // BUG-88: Include seller email & listing context strictly on the admin-only pending queue
    if (method === "GET" && routePath === "/transactions/pending") {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      if (
        !session.verified ||
        !isValidUmEmail(session.email) ||
        !isAdminEmail(session.email)
      ) {
        return errorResponse(req, "Forbidden: Admin access required.", 403);
      }

      const snap = await adminDb
        .collection("transactions")
        .where("status", "==", "Pending")
        .limit(MAX_TRANSACTIONS_FETCH)
        .get();

      const rawPending = snap.docs
        .map((d) => ({ ...(d.data() as BoostTransaction), id: d.id }))
        .sort((a, b) => {
          const tA = a.createdAt ? Date.parse(a.createdAt) || 0 : 0;
          const tB = b.createdAt ? Date.parse(b.createdAt) || 0 : 0;
          return tB - tA;
        });

      const listingMetaMap = new Map<
        string,
        { title: string | null; status: string | null; isPaused: boolean | null }
      >();
      const uniqueListingIds = Array.from(
        new Set(
          rawPending
            .map((tx) => String(tx.listingId || "").trim())
            .filter((id) => isValidFirestoreDocId(id))
        )
      );

      for (let i = 0; i < uniqueListingIds.length; i += FIRESTORE_GET_ALL_CHUNK) {
        const chunk = uniqueListingIds.slice(i, i + FIRESTORE_GET_ALL_CHUNK);
        const refs = chunk.map((id) => adminDb.collection("listings").doc(id));
        const lSnaps = await adminDb.getAll(...refs);
        for (const lSnap of lSnaps) {
          if (!lSnap.exists) continue;
          const lData = lSnap.data() as Partial<StoredListing>;
          listingMetaMap.set(lSnap.id, {
            title: typeof lData.title === "string" && lData.title.trim() ? lData.title.trim() : null,
            status: typeof lData.status === "string" ? lData.status : null,
            isPaused: typeof lData.is_paused === "boolean" ? lData.is_paused : null,
          });
        }
      }

      const pendingList = rawPending.map((tx) => {
        const { reviewedBy, ...rest } = tx;
        void reviewedBy;
        const meta = listingMetaMap.get(tx.listingId);
        return {
          ...rest,
          userEmail: tx.userEmail,
          boostedUntil: tx.boostedUntil ?? null,
          reviewedAt: tx.reviewedAt ?? null,
          rejectReason: tx.rejectReason ?? null,
          listingTitle: meta?.title ?? null,
          listingStatus: meta?.status ?? null,
          listingIsPaused: meta?.isPaused ?? null,
        };
      });

      return withCors(req, NextResponse.json(pendingList, { status: 200 }));
    }

    if (
      method === "POST" &&
      segments.length === 3 &&
      segments[0] === "transactions" &&
      (segments[2] === "approve" || segments[2] === "reject")
    ) {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      if (
        !session.verified ||
        !isValidUmEmail(session.email) ||
        !isAdminEmail(session.email)
      ) {
        return errorResponse(req, "Forbidden: Admin access required.", 403);
      }

      const txId = decodePathId(segments[1]);
      if (!txId) return errorResponse(req, "Requested resource not found.", 404);
      const txAction = segments[2];

      let rejectReason = "";
      if (txAction === "reject") {
        const parsedBody = await readJsonObject(req);
        if (!parsedBody.ok) return errorResponse(req, parsedBody.message, parsedBody.status);
        const reasonRes = parseSafeText(parsedBody.data.reason, "Reject reason", {
          maxLen: 240,
        });
        if (!reasonRes.ok) return errorResponse(req, reasonRes.message, 400);
        rejectReason = reasonRes.value;
      }

      const txRef = adminDb.collection("transactions").doc(txId);
      const updatedTx = await adminDb.runTransaction(async (tx) => {
        const txSnap = await tx.get(txRef);
        if (!txSnap.exists) throw new Error("NOT_FOUND");
        const txData = { ...(txSnap.data() as BoostTransaction), id: txSnap.id };
        if (txData.status !== "Pending") throw new Error("CONFLICT_TX_NOT_PENDING");

        const validListingId = isValidFirestoreDocId(txData.listingId);
        if (txAction === "approve" && !validListingId) throw new Error("NOT_FOUND");

        const listingRef = validListingId
          ? adminDb.collection("listings").doc(txData.listingId)
          : null;
        const lSnap = listingRef ? await tx.get(listingRef) : null;

        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();
        const reviewerEmail = session.email.toLowerCase();
        const listingData = lSnap && lSnap.exists ? (lSnap.data() as StoredListing) : null;
        const listingTitleLabel = listingData?.title ? `"${listingData.title}"` : "your listing";

        if (txAction === "approve") {
          if (!listingRef || !listingData) throw new Error("NOT_FOUND");
          if (listingData.status !== "Available" || listingData.is_paused) {
            throw new Error("CONFLICT_BOOST_UNAVAILABLE");
          }
          if (listingData.boosted_once || listingData.is_boosted) {
            throw new Error("ALREADY_BOOSTED");
          }

          // BUG-88: Resolve seller recipientUid after reading tx & listing docs, falling back to listing owner_uid
          const recipientUid =
            (await ensureProfileUid(tx, txData.userEmail)) ?? savedUid(listingData.owner_uid);
          const boostedUntil = new Date(nowMs + BOOST_DURATION_MS).toISOString();
          tx.update(txRef, {
            status: "Completed",
            boostedUntil,
            reviewedBy: reviewerEmail,
            reviewedAt: nowIso,
            rejectReason: null,
          });
          tx.update(listingRef, {
            is_boosted: true,
            boosted_until: boostedUntil,
            boosted_once: true,
          });

          if (recipientUid) {
            const notif = buildNotificationRecord({
              recipientUid,
              type: "boost_approved",
              title: "Boost approved",
              message: `Your boost payment for ${listingTitleLabel} has been approved. It will stay boosted for 7 days until ${formatMalaysiaDateTime(boostedUntil)}.`,
              timestamp: nowIso,
              listingId: txData.listingId,
            });
            tx.set(adminDb.collection("notifications").doc(notif.id), notif);
          }

          return {
            ...txData,
            status: "Completed" as const,
            boostedUntil,
            reviewedBy: reviewerEmail,
            reviewedAt: nowIso,
            rejectReason: null,
          };
        }

        const recipientUid =
          (await ensureProfileUid(tx, txData.userEmail)) ?? savedUid(listingData?.owner_uid);

        tx.update(txRef, {
          status: "Rejected",
          boostedUntil: null,
          reviewedBy: reviewerEmail,
          reviewedAt: nowIso,
          rejectReason: rejectReason || null,
        });

        if (recipientUid) {
          const reasonSuffix = rejectReason
            ? ` Reason: ${rejectReason}`
            : " Please verify your payment reference and contact support if needed.";
          const notif = buildNotificationRecord({
            recipientUid,
            type: "boost_rejected",
            title: "Boost rejected",
            message: `Your boost payment for ${listingTitleLabel} was rejected.${reasonSuffix}`,
            timestamp: nowIso,
            listingId: txData.listingId || null,
          });
          tx.set(adminDb.collection("notifications").doc(notif.id), notif);
        }

        return {
          ...txData,
          status: "Rejected" as const,
          boostedUntil: null,
          reviewedBy: reviewerEmail,
          reviewedAt: nowIso,
          rejectReason: rejectReason || null,
        };
      });

      return withCors(req, NextResponse.json(toPublicTransaction(updatedTx), { status: 200 }));
    }

    // =========================================================================
    // 10. NOTIFICATIONS (BUG-88)
    // =========================================================================
    if (method === "GET" && routePath === "/notifications") {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      if (!session.verified || !isValidUmEmail(session.email)) {
        return errorResponse(req, "Forbidden: Verified @siswa.um.edu.my email required.", 403);
      }

      const { limit, offset } = parsePaginationParams(
        req.nextUrl.searchParams,
        MAX_NOTIFICATIONS_LIMIT,
        DEFAULT_NOTIFICATIONS_LIMIT
      );

      // Avoid .orderBy("timestamp") so no Firestore composite index is required
      const snap = await adminDb
        .collection("notifications")
        .where("recipientUid", "==", session.uid)
        .get();

      const sorted = snap.docs
        .map((d) => toPublicNotification({ ...(d.data() as StoredNotification), id: d.id }))
        .sort((a, b) => {
          const tA = a.timestamp ? Date.parse(a.timestamp) || 0 : 0;
          const tB = b.timestamp ? Date.parse(b.timestamp) || 0 : 0;
          return tB - tA;
        });

      const pageItems = sorted.slice(offset, offset + limit);
      const res = NextResponse.json(pageItems, { status: 200 });
      res.headers.set("X-Total-Count", String(sorted.length));
      return withCors(req, res);
    }

    if (
      method === "POST" &&
      segments.length === 3 &&
      segments[0] === "notifications" &&
      segments[2] === "read"
    ) {
      if (!session) return errorResponse(req, "Authentication required.", 401);
      if (!session.verified || !isValidUmEmail(session.email)) {
        return errorResponse(req, "Forbidden: Verified @siswa.um.edu.my email required.", 403);
      }

      const notifId = decodePathId(segments[1]);
      if (!notifId) return errorResponse(req, "Notification not found.", 404);

      const notifRef = adminDb.collection("notifications").doc(notifId);
      await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(notifRef);
        if (!snap.exists) throw new Error("NOT_FOUND");
        const data = snap.data() as Partial<StoredNotification>;
        if (data.recipientUid !== session.uid) {
          throw new Error("FORBIDDEN");
        }
        if (data.read !== true) {
          tx.update(notifRef, { read: true });
        }
      });

      return withCors(
        req,
        NextResponse.json({ id: notifId, read: true }, { status: 200 })
      );
    }

    return errorResponse(req, `Endpoint ${method} ${routePath} not found`, 404);
  } catch (err: unknown) {
    const isHandoverConfirm =
      method === "POST" &&
      segments.length === 3 &&
      segments[0] === "requests" &&
      (segments[2] === "confirm-handover" || segments[2] === "confirm-receipt");
    if (isHandoverConfirm && getFirestoreErrorCode(err) === 6) {
      return errorResponse(req, "This request has already been completed.", 409);
    }

    const code = err instanceof Error ? err.message : "INTERNAL_ERROR";
    if (code === "NOT_FOUND" || code === "OFFER_LISTING_NOT_FOUND") {
      return errorResponse(req, "Requested resource not found.", 404);
    }
    if (code === "FORBIDDEN") {
      return errorResponse(req, "You do not have permission to perform this action.", 403);
    }
    if (code === "FORBIDDEN_BUYER_ONLY") {
      return errorResponse(req, "Only the authenticated buyer can confirm item receipt.", 403);
    }
    if (code === "FORBIDDEN_OFFER_LISTING") {
      return errorResponse(req, "You can only offer a listing that you own.", 403);
    }
    if (code === "SELF_REQUEST") {
      return errorResponse(req, "You cannot request your own listing.", 403);
    }
    if (code === "SELF_OFFER") {
      return errorResponse(req, "You cannot submit an offer on your own wanted post.", 403);
    }
    if (code === "UNAVAILABLE") {
      return errorResponse(req, "Listing is already reserved, paused, or unavailable.", 409);
    }
    if (code === "DUPLICATE_REQUEST") {
      return errorResponse(req, "You already have an active request for this listing.", 409);
    }
    if (code === "ALREADY_COMPLETED") {
      return errorResponse(req, "This request has already been completed.", 409);
    }
    if (code === "ALREADY_BOOSTED") {
      return errorResponse(req, "This listing has already been boosted.", 409);
    }
    if (code === "BOOST_PENDING") {
      return errorResponse(
        req,
        "This listing already has a boost payment awaiting review.",
        409
      );
    }
    if (code === "CONFLICT_TX_NOT_PENDING") {
      return errorResponse(req, "Only pending boost transactions can be reviewed.", 409);
    }
    if (code === "THREAD_LIMIT") {
      return errorResponse(req, "This conversation has reached the maximum message limit.", 409);
    }
    if (code === "DONATE_PRICE_NONZERO") {
      return errorResponse(req, "Donations and exchanges must have a price of 0.", 400);
    }
    if (code === "SELL_PRICE_ZERO") {
      return errorResponse(req, "Sell listings must have a price greater than RM 0.", 400);
    }
    if (code === "INVALID_IMAGE_DATA") {
      return errorResponse(req, "Unable to process listing cover image.", 400);
    }
    if (code === "PAYLOAD_TOO_LARGE") {
      return errorResponse(
        req,
        "Listing data exceeds the maximum allowed size. Please use fewer or smaller images.",
        413
      );
    }
    if (code === "CONFLICT") {
      return errorResponse(req, "This listing or request can no longer be accepted.", 409);
    }
    if (code === "CONFLICT_NOT_PENDING") {
      return errorResponse(req, "Only pending requests can be rejected.", 409);
    }
    if (code === "CONFLICT_NOT_RESERVED") {
      return errorResponse(req, "Only reserved listings can have their reservation reset.", 409);
    }
    if (code === "CONFLICT_INVALID_CANCEL") {
      return errorResponse(req, "Only pending or accepted requests can be cancelled.", 409);
    }
    if (code === "CONFLICT_HANDOVER") {
      return errorResponse(req, "This handover cannot be confirmed in its current state.", 409);
    }
    if (code === "CONFLICT_COMPLETED") {
      return errorResponse(req, "Completed listings cannot be withdrawn.", 409);
    }
    if (code === "CONFLICT_EDIT_LOCKED") {
      return errorResponse(
        req,
        "Cannot edit listing terms, location, or pause state while it is reserved. Cancel or reset the reservation first.",
        409
      );
    }
    if (code === "CONFLICT_EDIT_CLOSED") {
      return errorResponse(req, "Completed or removed listings cannot be edited.", 409);
    }
    if (code === "CONFLICT_BOOST_UNAVAILABLE") {
      return errorResponse(req, "Only available, active listings can be boosted.", 409);
    }
    if (code === "CONFLICT_OFFER_UNAVAILABLE") {
      return errorResponse(req, "Only available, active listings can be offered.", 409);
    }
    if (code === "CONFLICT_LISTING_REMOVED") {
      return errorResponse(req, "Cannot start a chat for a removed listing.", 409);
    }
    if (code === "CONFLICT_SAVED_LIMIT") {
      return errorResponse(req, "You have reached the maximum number of saved listings.", 409);
    }
    if (code === "SESSION_CONFIG_ERROR") {
      console.error("[UMLoop API] SESSION_SECRET is missing or shorter than 32 characters.");
      return errorResponse(req, "Authentication service is temporarily unavailable.", 500);
    }

    console.error("[UMLoop API Error]", err);
    return errorResponse(req, "Database or server error while processing request.", 500);
  }
}

export const GET = handleRequest;
export const POST = handleRequest;
export const PATCH = handleRequest;
export const DELETE = handleRequest;
