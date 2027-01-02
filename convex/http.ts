import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { parseFlowReply, verifyFlowToken } from "./waKonfirmasi";
import { aggregateContacts } from "./waBlastContacts";
import type { ContactRow } from "./waBlastContacts";

const http = httpRouter();

// Proses satu jawaban Flow konfirmasi CRM (response_json dari nfm_reply).
async function processCrmFlowReply(
  ctx: ActionCtx,
  responseJson: string,
  from: string | undefined,
): Promise<{ status: number; result: unknown }> {
  // Payload mentah dicatat agar nama field Flow bisa dicek di log Convex.
  console.log(`[wa][crm] flow reply dari ${from}: ${responseJson}`);
  const parsed = parseFlowReply(responseJson);
  if (!parsed) {
    console.warn("[wa][crm] jawaban Lanjut/Tidak Lanjut tidak dikenali");
    return { status: 422, result: { ok: false, reason: "unparsed" } };
  }
  const id = await verifyFlowToken(parsed.flowToken);
  if (!id) {
    console.warn("[wa][crm] flow_token tidak valid — diabaikan");
    return { status: 403, result: { ok: false, reason: "bad_token" } };
  }
  const result = await ctx.runMutation(internal.waKonfirmasi.applyFlowReply, {
    id: id as Id<"crmTargets">,
    jawaban: parsed.jawaban,
    tahun: parsed.tahun,
    bulan: parsed.bulan,
    catatan: parsed.catatan,
    fromPhone: from,
  });
  console.log(`[wa][crm] applyFlowReply → ${JSON.stringify(result)}`);
  return { status: 200, result };
}

// ── Forward dari tsi-tools (cara yang dipakai sekarang) ──────────────────────
// Nomor WA milik tsi-tools, jadi webhook Meta masuk ke sana; tsi-tools
// meneruskan jawaban ber-flow_token "crm." ke sini (audit-scheduler
// convex/crmForward.ts).
//
//   POST {CONVEX_SITE_URL}/whatsapp/crm-flow-reply
//   Header  x-crm-wa-secret: <CRM_WA_SECRET>   (sama di kedua deployment)
//   Body    { "response_json": "<string dari nfm_reply>", "from": "628..." }
http.route({
  path: "/whatsapp/crm-flow-reply",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const secret = process.env.CRM_WA_SECRET;
    if (!secret || req.headers.get("x-crm-wa-secret") !== secret) {
      return new Response("Forbidden", { status: 403 });
    }
    let body: { response_json?: unknown; from?: unknown };
    try {
      body = await req.json();
    } catch {
      return new Response("Bad JSON", { status: 400 });
    }
    const responseJson = typeof body.response_json === "string" ? body.response_json : "";
    const from = typeof body.from === "string" ? body.from : undefined;
    const { status, result } = await processCrmFlowReply(ctx, responseJson, from);
    return Response.json(result, { status });
  }),
});

// ── Kontak customer untuk WA Blast tsi-tools ─────────────────────────────────
//   GET {CONVEX_SITE_URL}/whatsapp/blast-contacts
//   Header  x-crm-wa-secret: <CRM_WA_SECRET>   (secret yang sama dengan di atas)
http.route({
  path: "/whatsapp/blast-contacts",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const secret = process.env.CRM_WA_SECRET;
    if (!secret || req.headers.get("x-crm-wa-secret") !== secret) {
      return new Response("Forbidden", { status: 403 });
    }
    const rows: ContactRow[] = [];
    let cursor: string | null = null;
    for (;;) {
      const res: { isDone: boolean; continueCursor: string; rows: ContactRow[] } = await ctx.runQuery(
        internal.waBlastContacts.page,
        { paginationOpts: { numItems: 1000, cursor } },
      );
      rows.push(...res.rows);
      if (res.isDone) break;
      cursor = res.continueCursor;
    }
    return Response.json(aggregateContacts(rows), { headers: { "Cache-Control": "no-store" } });
  }),
});

// ── Alternatif: webhook Meta langsung (Meta App kedua) ───────────────────────
// Tidak dipakai selama forward aktif. Disiapkan bila nanti CRM Tools memakai
// Meta App sendiri. Nomor WA-nya sama dengan tsi-tools, tapi webhook-nya terpisah: Meta mengirim
// webhook ke SETIAP Meta App yang ter-subscribe ke WABA yang sama, jadi CRM
// Tools memakai Meta App sendiri dengan Callback URL ke sini. Pesan apa pun
// yang bukan jawaban konfirmasi CRM (flow_token "crm.") diabaikan, karena
// pesan yang sama juga diterima dan diproses oleh tsi-tools.
//
// Setup di Meta App (milik CRM Tools) → WhatsApp → Configuration:
//   Callback URL  = {CONVEX_SITE_URL}/whatsapp/webhook
//   Verify token  = nilai WHATSAPP_WEBHOOK_VERIFY_TOKEN
//   Webhook field = messages (Subscribe)
// Opsional: WHATSAPP_APP_SECRET (App secret Meta App itu) → setiap POST dicek
// X-Hub-Signature-256-nya. Tanpa itu, flow_token yang ditandatangani tetap
// menjadi pengaman.

const WA_WEBHOOK_PATH = "/whatsapp/webhook";

async function hmacSha256Hex(secret: string, data: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function metaSignatureOk(raw: string, header: string | null): Promise<boolean> {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret) return true;
  const provided = header?.startsWith("sha256=") ? header.slice(7) : "";
  const expected = await hmacSha256Hex(appSecret, raw);
  if (provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

// GET — verifikasi Callback URL oleh Meta.
http.route({
  path: WA_WEBHOOK_PATH,
  method: "GET",
  handler: httpAction(async (_ctx, req) => {
    const url = new URL(req.url);
    const expected = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
    const challenge = url.searchParams.get("hub.challenge");
    if (
      url.searchParams.get("hub.mode") === "subscribe" &&
      expected &&
      url.searchParams.get("hub.verify_token") === expected &&
      challenge
    ) {
      return new Response(challenge, { status: 200 });
    }
    return new Response("Forbidden", { status: 403 });
  }),
});

// POST — pesan masuk. Hanya jawaban Flow konfirmasi CRM yang diproses.
// Selalu balas 200 agar Meta tidak mengulang kiriman.
http.route({
  path: WA_WEBHOOK_PATH,
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const raw = await req.text();
    if (!(await metaSignatureOk(raw, req.headers.get("x-hub-signature-256")))) {
      console.warn("[wa][crm] X-Hub-Signature-256 tidak valid — ditolak");
      return new Response("Invalid signature", { status: 403 });
    }

    let body: any = null;
    try {
      body = JSON.parse(raw);
    } catch {
      return new Response("EVENT_RECEIVED", { status: 200 });
    }

    for (const entry of body?.entry ?? []) {
      for (const change of entry?.changes ?? []) {
        for (const msg of change?.value?.messages ?? []) {
          const nfm =
            msg?.type === "interactive" && msg.interactive?.type === "nfm_reply"
              ? msg.interactive.nfm_reply
              : null;
          const responseJson: string | undefined = nfm?.response_json;
          if (!responseJson) continue;

          let token: unknown;
          try {
            token = JSON.parse(responseJson)?.flow_token;
          } catch {
            continue;
          }
          // Jawaban Flow milik tsi-tools (cuti, RAB, dst.) — bukan urusan CRM.
          if (typeof token !== "string" || !token.startsWith("crm.")) continue;

          try {
            await processCrmFlowReply(ctx, responseJson, msg.from);
          } catch (e) {
            console.error("[wa][crm] gagal memproses jawaban:", e);
          }
        }
      }
    }
    return new Response("EVENT_RECEIVED", { status: 200 });
  }),
});

export default http;
