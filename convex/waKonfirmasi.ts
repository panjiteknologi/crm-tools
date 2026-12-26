import { v } from "convex/values";
import { action, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

// ── Konfirmasi lanjut / tidak lanjut via WhatsApp Flow ───────────────────────
//
// Alur:
//   1. Admin menekan "Kirim Konfirmasi WA" pada data CRM berstatus WAITING
//      → kirimKonfirmasi mengirim template `template_lanjut_loss_crm` (Meta
//      Cloud API, nomor pengirim yang sama dengan tsi-tools) dengan tombol Flow.
//   2. Klien mengisi Flow (Lanjut / Tidak Lanjut, rencana audit, catatan).
//   3. Meta mengirim nfm_reply ke webhook tsi-tools (pemilik nomor). tsi-tools
//      meneruskan jawaban ber-flow_token "crm." ke
//      {CONVEX_SITE_URL}/whatsapp/crm-flow-reply (lihat convex/http.ts).
//   4. applyFlowReply: Lanjut → PROSES, Tidak Lanjut → LOSS (hanya bila masih WAITING
//      atau SUSPEND — template suspend memakai Flow yang sama).
//
// Env Convex crm-tools — `npx convex env set <NAME> <value>`:
//   WHATSAPP_ACCESS_TOKEN      — sama dengan tsi-tools
//   WHATSAPP_PHONE_NUMBER_ID   — sama dengan tsi-tools
//   CRM_WA_SECRET              — menandatangani flow_token dan memverifikasi
//                                forward dari tsi-tools (isi sama di tsi-tools)
//   WHATSAPP_TPL_CRM_KONFIRMASI — opsional, default "template_lanjut_loss_crm"
//   WHATSAPP_TPL_CRM_LANG       — opsional, default "id"
//   WHATSAPP_GRAPH_VERSION      — opsional, default "v21.0"

const TOKEN_PREFIX = "crm.";

export const TAHAPAN: Record<string, string> = {
  IA: "Initial Audit",
  RC: "Recertification",
  SV1: "Surveillance 1",
  SV2: "Surveillance 2",
  SV3: "Surveillance 3",
  SV4: "Surveillance 4",
  GAP: "Gap Analysis",
};

const BULAN = [
  "januari", "februari", "maret", "april", "mei", "juni",
  "juli", "agustus", "september", "oktober", "november", "desember",
];

// ── Token ────────────────────────────────────────────────────────────────────
// flow_token = "crm.<targetId>.<hmac>" — hmac = HMAC-SHA256(CRM_WA_SECRET, targetId),
// 32 hex pertama. Tanpa tanda tangan, siapa pun yang tahu URL forward bisa
// mengubah status data CRM mana pun.

async function hmacHex(secret: string, data: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function requireSecret(): string {
  const s = process.env.CRM_WA_SECRET;
  if (!s) throw new Error("CRM_WA_SECRET belum diisi di environment Convex");
  return s;
}

export async function makeFlowToken(targetId: string): Promise<string> {
  const sig = (await hmacHex(requireSecret(), `crm:${targetId}`)).slice(0, 32);
  return `${TOKEN_PREFIX}${targetId}.${sig}`;
}

/** targetId bila token valid, selain itu null. */
export async function verifyFlowToken(token: string): Promise<string | null> {
  if (!token.startsWith(TOKEN_PREFIX)) return null;
  const [id, sig] = token.slice(TOKEN_PREFIX.length).split(".");
  if (!id || !sig) return null;
  const expected = (await hmacHex(requireSecret(), `crm:${id}`)).slice(0, 32);
  return safeEqual(sig, expected) ? id : null;
}

// ── Format nilai template ────────────────────────────────────────────────────

export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  if (digits.startsWith("62")) return digits;
  return "62" + digits;
}

export function formatTanggal(dateStr?: string): string {
  if (!dateStr) return "-";
  const p = dateStr.split("-");
  if (p.length !== 3) return dateStr;
  const m = parseInt(p[1], 10) - 1;
  if (m < 0 || m > 11) return dateStr;
  const nama = BULAN[m][0].toUpperCase() + BULAN[m].slice(1);
  return `${parseInt(p[2], 10)} ${nama} ${p[0]}`;
}

function formatStandar(std?: string, produk?: string): string {
  const s = (std || produk || "").trim();
  if (!s) return "-";
  return /^\d/.test(s) ? `ISO ${s}` : s;
}

// Meta menolak parameter berisi newline/tab atau 4+ spasi berturut-turut (132018).
export function clean(s: string | undefined, fallback = "-"): string {
  const t = (s ?? "").replace(/[\r\n\t]+/g, " ").replace(/ {4,}/g, "   ").trim();
  return t || fallback;
}

function splitLines(value?: string): string[] {
  return (value ?? "").split(/\r?\n|;/).map((s) => s.replace(/^\s*\d+[.)]\s*/, "").trim());
}

// Nama penerima mengikuti nomor tujuan: nomor perusahaan → PIC direct pertama,
// nomor konsultan → nama konsultan pada baris yang sama.
export function namaPenerima(
  t: { noTelp?: string; picDirect?: string; noTelpKonsultan?: string; namaKonsultan?: string },
  phone: string,
): string {
  const target = formatPhone(phone);
  const telpKons = splitLines(t.noTelpKonsultan);
  const idx = telpKons.findIndex((p) => p && formatPhone(p) === target);
  if (idx >= 0) {
    const nama = splitLines(t.namaKonsultan)[idx];
    if (nama) return nama;
  }
  return splitLines(t.picDirect).find(Boolean) || "Pimpinan";
}

// ── Kirim ────────────────────────────────────────────────────────────────────

export const getForSend = internalQuery({
  args: { id: v.id("crmTargets") },
  handler: async (ctx, { id }) => {
    const t = await ctx.db.get(id);
    if (!t) return null;
    return {
      status: t.status,
      namaPerusahaan: t.namaPerusahaan,
      std: t.std,
      produk: t.produk,
      tahapAudit: t.tahapAudit,
      expDate: t.expDate,
      noTelp: t.noTelp,
      picDirect: t.picDirect,
      noTelpKonsultan: t.noTelpKonsultan,
      namaKonsultan: t.namaKonsultan,
    };
  },
});

export const markSent = internalMutation({
  args: {
    id: v.id("crmTargets"),
    to: v.string(),
    ok: v.boolean(),
    messageId: v.optional(v.string()),
    error: v.optional(v.string()),
  },
  handler: async (ctx, { id, to, ok, messageId, error }) => {
    await ctx.db.patch(id, {
      waKonfirmasiTo: to,
      waKonfirmasiSentAt: Date.now(),
      waKonfirmasiMessageId: ok ? messageId : undefined,
      waKonfirmasiError: ok ? undefined : error,
    });
  },
});

export function metaError(status: number, text: string): string {
  try {
    const e = JSON.parse(text)?.error;
    if (e) return `${e.code ?? status} ${e.message ?? ""}${e.error_data?.details ? ` — ${e.error_data.details}` : ""}`.trim();
  } catch {
    /* bukan JSON */
  }
  return `HTTP ${status} ${text.slice(0, 300)}`;
}

export const kirimKonfirmasi = action({
  args: { id: v.id("crmTargets"), phone: v.string() },
  handler: async (ctx, { id, phone }): Promise<{ ok: boolean; error?: string }> => {
    const token = process.env.WHATSAPP_ACCESS_TOKEN;
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (!token || !phoneId) {
      return { ok: false, error: "WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID belum diisi di environment Convex" };
    }
    if (!process.env.CRM_WA_SECRET) {
      return { ok: false, error: "CRM_WA_SECRET belum diisi di environment Convex" };
    }

    const t = await ctx.runQuery(internal.waKonfirmasi.getForSend, { id });
    if (!t) return { ok: false, error: "Data CRM tidak ditemukan" };
    if ((t.status || "").toUpperCase() !== "WAITING") {
      return { ok: false, error: `Konfirmasi hanya untuk status WAITING (status sekarang: ${t.status})` };
    }
    const to = formatPhone(phone);
    if (to.length < 10) return { ok: false, error: `Nomor WhatsApp tidak valid: ${phone}` };

    const tahap = t.tahapAudit ? TAHAPAN[t.tahapAudit] || t.tahapAudit : undefined;
    const bodyParams = [
      clean(namaPenerima(t, phone)),       // {{1}} nama penerima
      clean(formatStandar(t.std, t.produk)), // {{2}} standar
      clean(t.namaPerusahaan),              // {{3}} perusahaan
      clean(tahap, "audit berikutnya"),     // {{4}} tahap audit
      clean(formatTanggal(t.expDate)),      // {{5}} masa berlaku
    ];

    const body = {
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: process.env.WHATSAPP_TPL_CRM_KONFIRMASI || "template_lanjut_loss_crm",
        language: { code: process.env.WHATSAPP_TPL_CRM_LANG || "id" },
        components: [
          { type: "body", parameters: bodyParams.map((text) => ({ type: "text", text })) },
          {
            type: "button",
            sub_type: "flow",
            index: "0",
            parameters: [{ type: "action", action: { flow_token: await makeFlowToken(id) } }],
          },
        ],
      },
    };

    const version = process.env.WHATSAPP_GRAPH_VERSION || "v21.0";
    let result: { ok: boolean; messageId?: string; error?: string };
    try {
      const res = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const text = await res.text().catch(() => "");
      if (res.ok) {
        let messageId: string | undefined;
        try {
          messageId = JSON.parse(text)?.messages?.[0]?.id;
        } catch {
          /* ignore */
        }
        console.log(`[wa][crm] konfirmasi ${id} → ${to} ok: ${text}`);
        result = { ok: true, messageId };
      } else {
        console.error(`[wa][crm] konfirmasi ${id} → ${to} gagal: ${res.status} ${text}`);
        result = { ok: false, error: metaError(res.status, text) };
      }
    } catch (e) {
      result = { ok: false, error: `Gagal menghubungi Meta: ${String(e).slice(0, 300)}` };
    }

    await ctx.runMutation(internal.waKonfirmasi.markSent, { id, to, ...result });
    return { ok: result.ok, error: result.error };
  },
});

// ── Terima jawaban Flow ──────────────────────────────────────────────────────

export type FlowReply = {
  flowToken: string;
  jawaban: "LANJUT" | "TIDAK_LANJUT";
  tahun?: string;
  bulan?: number; // 1..12
  catatan: string;
};

// Flow Builder memberi id opsi "<index>_<Label>" (mis. "1_Tidak_Lanjut") dan nama
// field otomatis (mis. "screen_0_Choose_one_0"), jadi nama field tidak dipercaya
// mentah-mentah: dicari lewat kata kunci, lalu lewat bentuk nilainya.
function optionText(s: string): string {
  return s.replace(/^\d+_/, "").replace(/_/g, " ").trim().toLowerCase();
}

function parseBulan(s: string): number | undefined {
  const t = optionText(s);
  const n = parseInt(t, 10);
  if (/^\d{1,2}$/.test(t) && n >= 1 && n <= 12) return n;
  const i = BULAN.findIndex((b) => t.startsWith(b.slice(0, 3)));
  return i >= 0 ? i + 1 : undefined;
}

export function parseFlowReply(responseJson: string): FlowReply | null {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(responseJson) as Record<string, unknown>;
  } catch {
    return null;
  }
  const flowToken = typeof data.flow_token === "string" ? data.flow_token : "";
  if (!flowToken) return null;

  const entries = Object.entries(data).filter(
    ([k, v]) => k !== "flow_token" && typeof v === "string" && v.trim(),
  ) as [string, string][];

  const used = new Set<string>();
  let jawaban: FlowReply["jawaban"] | null = null;
  for (const [k, v] of entries) {
    const t = optionText(v);
    // "tidak lanjut" mengandung "lanjut" — cek "tidak" lebih dulu.
    if (/^tidak\b/.test(t)) jawaban = "TIDAK_LANJUT";
    else if (/^(ya\b|lanjut\b)/.test(t)) jawaban = "LANJUT";
    if (jawaban) {
      used.add(k);
      break;
    }
  }
  if (!jawaban) return null;

  let tahun: string | undefined;
  let bulan: number | undefined;
  let catatan = "";
  for (const [k, v] of entries) {
    if (used.has(k)) continue;
    const key = k.toLowerCase();
    if (/catatan|note|alasan|keterangan/.test(key)) continue;
    // Nilai dropdown pendek ("0_2027", "2_Maret"); teks bebas tidak ikut ditebak.
    const short = /^\d+_/.test(v) || v.trim().length <= 12;
    const yearMatch = optionText(v).match(/^(20\d{2})$/);
    if (!tahun && yearMatch && (key.includes("tahun") || short)) {
      tahun = yearMatch[1];
      used.add(k);
      continue;
    }
    const b = parseBulan(v);
    if (bulan === undefined && b !== undefined && (key.includes("bulan") || short)) {
      bulan = b;
      used.add(k);
    }
  }
  const catatanEntry =
    entries.find(([k]) => !used.has(k) && /catatan|note|alasan|keterangan/i.test(k)) ??
    entries.find(([k]) => !used.has(k));
  if (catatanEntry) catatan = catatanEntry[1].trim();

  return { flowToken, jawaban, tahun, bulan, catatan };
}

export const applyFlowReply = internalMutation({
  args: {
    id: v.id("crmTargets"),
    jawaban: v.union(v.literal("LANJUT"), v.literal("TIDAK_LANJUT")),
    tahun: v.optional(v.string()),
    bulan: v.optional(v.number()),
    catatan: v.string(),
    fromPhone: v.optional(v.string()),
  },
  handler: async (ctx, { id, jawaban, tahun, bulan, catatan, fromPhone }) => {
    const t = await ctx.db.get(id as Id<"crmTargets">);
    if (!t) return { ok: false, reason: "not_found" };

    const now = Date.now();
    const jejak = { waKonfirmasiJawaban: jawaban, waKonfirmasiRespondedAt: now };

    // Flow yang sama dipakai template konfirmasi (WAITING) dan notifikasi suspend
    // (SUSPEND, convex/waSuspend.ts). Klik ganda / jawaban terlambat tidak boleh
    // menimpa status yang sudah diubah tim.
    const statusAwal = (t.status || "").toUpperCase();
    if (statusAwal !== "WAITING" && statusAwal !== "SUSPEND") {
      await ctx.db.patch(id, jejak);
      console.log(`[wa][crm] ${id}: jawaban ${jawaban} diabaikan, status sudah ${t.status}`);
      return { ok: false, reason: "not_waiting", status: t.status };
    }

    const rencana =
      tahun && bulan
        ? `${BULAN[bulan - 1][0].toUpperCase()}${BULAN[bulan - 1].slice(1)} ${tahun}`
        : tahun || (bulan ? BULAN[bulan - 1] : "");
    const sumber = `Konfirmasi ${statusAwal === "SUSPEND" ? "suspend " : ""}via WhatsApp${fromPhone ? ` (${fromPhone})` : ""}`;

    if (jawaban === "LANJUT") {
      const catatanBaru = [`${sumber}: LANJUT`, rencana && `rencana audit ${rencana}`, catatan]
        .filter(Boolean)
        .join(" — ");
      await ctx.db.patch(id, {
        ...jejak,
        status: "PROSES",
        ...(tahun && bulan ? { bulanAudit: `${tahun}-${String(bulan).padStart(2, "0")}-01` } : {}),
        keterangan: t.keterangan ? `${t.keterangan}\n${catatanBaru}` : catatanBaru,
        updatedAt: now,
      });
    } else {
      await ctx.db.patch(id, {
        ...jejak,
        status: "LOSS",
        alasan: catatan || `Tidak lanjut (${sumber.toLowerCase()})`,
        updatedAt: now,
      });
    }
    console.log(`[wa][crm] ${id} (${t.namaPerusahaan}): ${jawaban} via WhatsApp`);
    return { ok: true };
  },
});
