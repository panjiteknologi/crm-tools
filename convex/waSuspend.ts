import { v } from "convex/values";
import { action, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { TAHAPAN, clean, formatPhone, formatTanggal, makeFlowToken, metaError } from "./waKonfirmasi";

// ── Notifikasi suspend + surat PDF via WhatsApp ──────────────────────────────
//
// Alur:
//   1. Di tabel CRM, data berstatus SUSPEND punya tombol WA di kolom Status.
//   2. Dialog membuat PDF surat suspend di browser (lib/surat-suspend.ts),
//      mengunggahnya ke Convex storage (generateUploadUrl).
//   3. kirimSuspend mengirim template `surat_suspend_crm` (header DOCUMENT =
//      link PDF dari storage) lewat Meta Cloud API, nomor yang sama dengan
//      konfirmasi lanjut/loss.
//
// Env Convex (selain yang dipakai waKonfirmasi.ts):
//   WHATSAPP_TPL_CRM_SUSPEND — opsional, default "surat_suspend_crm"
//
// Template Meta (kategori UTILITY, bahasa id):
//   Header DOCUMENT
//   Body {{1}} perusahaan, {{2}} standar, {{3}} tahap audit ("Surveillance 1"),
//        {{4}} akhir masa suspend
//   Button FLOW (index 0) — Flow yang sama dengan template_lanjut_loss_crm.
//        Jawaban masuk lewat /whatsapp/crm-flow-reply → applyFlowReply:
//        Lanjut → PROSES, Tidak Lanjut → LOSS.

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => ctx.storage.generateUploadUrl(),
});

export const getForSend = internalQuery({
  args: { id: v.id("crmTargets") },
  handler: async (ctx, { id }) => {
    const t = await ctx.db.get(id);
    if (!t) return null;
    return {
      status: t.status,
      namaPerusahaan: t.namaPerusahaan,
      tahapAudit: t.tahapAudit,
    };
  },
});

export const markSent = internalMutation({
  args: {
    id: v.id("crmTargets"),
    to: v.string(),
    ok: v.boolean(),
    storageId: v.id("_storage"),
    nomorSurat: v.string(),
    messageId: v.optional(v.string()),
    error: v.optional(v.string()),
  },
  handler: async (ctx, { id, to, ok, storageId, nomorSurat, messageId, error }) => {
    const t = await ctx.db.get(id);
    if (!t) return;
    if (!ok) {
      // Gagal kirim: PDF baru tidak dipakai, surat terakhir yang terkirim tetap disimpan.
      await ctx.storage.delete(storageId);
      await ctx.db.patch(id, { waSuspendTo: to, waSuspendSentAt: Date.now(), waSuspendError: error });
      return;
    }
    // Simpan satu PDF per data (yang terakhir terkirim); yang lama dihapus.
    if (t.suratSuspendStorageId && t.suratSuspendStorageId !== storageId) {
      await ctx.storage.delete(t.suratSuspendStorageId);
    }
    await ctx.db.patch(id, {
      waSuspendTo: to,
      waSuspendSentAt: Date.now(),
      waSuspendMessageId: messageId,
      waSuspendError: undefined,
      suratSuspendStorageId: storageId,
      suratSuspendNomor: nomorSurat,
    });
  },
});

export const getSuratUrl = query({
  args: { id: v.id("crmTargets") },
  handler: async (ctx, { id }) => {
    const t = await ctx.db.get(id);
    return t?.suratSuspendStorageId ? await ctx.storage.getUrl(t.suratSuspendStorageId) : null;
  },
});

export const kirimSuspend = action({
  args: {
    id: v.id("crmTargets"),
    phone: v.string(),
    storageId: v.id("_storage"),
    fileName: v.string(),
    nomorSurat: v.string(),
    standar: v.string(),
    tahapAudit: v.string(), // teks tahap di surat, cadangan bila kode tahap kosong
    suspendSampai: v.string(), // YYYY-MM-DD
  },
  handler: async (ctx, args): Promise<{ ok: boolean; error?: string }> => {
    const { id, phone, storageId } = args;
    const fail = async (error: string, to = phone) => {
      await ctx.runMutation(internal.waSuspend.markSent, { id, to, ok: false, storageId, nomorSurat: args.nomorSurat, error });
      return { ok: false, error };
    };

    const token = process.env.WHATSAPP_ACCESS_TOKEN;
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (!token || !phoneId) {
      return fail("WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID belum diisi di environment Convex");
    }
    if (!process.env.CRM_WA_SECRET) {
      return fail("CRM_WA_SECRET belum diisi di environment Convex");
    }

    const t = await ctx.runQuery(internal.waSuspend.getForSend, { id });
    if (!t) return fail("Data CRM tidak ditemukan");
    if ((t.status || "").toUpperCase() !== "SUSPEND") {
      return fail(`Notifikasi suspend hanya untuk status SUSPEND (status sekarang: ${t.status})`);
    }
    const to = formatPhone(phone);
    if (to.length < 10) return fail(`Nomor WhatsApp tidak valid: ${phone}`, to);

    const link = await ctx.storage.getUrl(storageId);
    if (!link) return fail("File PDF surat tidak ditemukan di storage", to);

    const kode = (t.tahapAudit ?? "").trim().toUpperCase();
    const tahap = clean(TAHAPAN[kode] || TAHAPAN[kode.replace(/^TF/, "")] || args.tahapAudit);
    const bodyParams = [
      clean(t.namaPerusahaan.trim().replace(/\s+/g, " ")), // {{1}} perusahaan
      clean(args.standar),                                // {{2}} standar
      tahap,                                              // {{3}} tahap audit
      clean(formatTanggal(args.suspendSampai)),           // {{4}} akhir masa suspend
    ];

    const body = {
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: process.env.WHATSAPP_TPL_CRM_SUSPEND || "surat_suspend_crm",
        language: { code: process.env.WHATSAPP_TPL_CRM_LANG || "id" },
        components: [
          {
            type: "header",
            parameters: [{ type: "document", document: { link, filename: args.fileName } }],
          },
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
        console.log(`[wa][crm] suspend ${id} → ${to} ok: ${text}`);
        result = { ok: true, messageId };
      } else {
        console.error(`[wa][crm] suspend ${id} → ${to} gagal: ${res.status} ${text}`);
        result = { ok: false, error: metaError(res.status, text) };
      }
    } catch (e) {
      result = { ok: false, error: `Gagal menghubungi Meta: ${String(e).slice(0, 300)}` };
    }

    await ctx.runMutation(internal.waSuspend.markSent, {
      id, to, storageId, nomorSurat: args.nomorSurat, ...result,
    });
    return { ok: result.ok, error: result.error };
  },
});
