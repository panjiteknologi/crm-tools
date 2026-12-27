import { v } from "convex/values";
import { action, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { clean, formatPhone, formatTanggal, makeFlowToken, metaError } from "./waKonfirmasi";

// ── Pemberitahuan audit + surat PDF via WhatsApp ─────────────────────────────
//
// Konfirmasi lanjut/loss untuk data WAITING, dengan surat pemberitahuan audit
// sebagai lampiran. Alurnya sama dengan convex/waSuspend.ts: PDF dibuat di
// browser (lib/surat-audit.ts), diunggah ke storage, lalu dikirim di header
// template. Jejak kirim memakai field waKonfirmasi*.
//
// Env Convex (selain yang dipakai waKonfirmasi.ts):
//   WHATSAPP_TPL_CRM_AUDIT — opsional, default "surat_audit_crm"
//
// Template Meta (kategori UTILITY, bahasa id):
//   Header DOCUMENT
//   Body:
//     Yth. Manajemen {{1}},
//
//     Bersama ini kami informasikan bahwa sertifikat *{{2}}* perusahaan Bapak/Ibu
//     akan memasuki batas akhir pelaksanaan *Audit {{3}}*, yaitu paling lambat
//     tanggal *{{4}}*.
//
//     Surat pemberitahuan resmi terlampir. Mohon konfirmasi rencana kelanjutan
//     sertifikasi melalui tombol di bawah ini.
//
//     Terima kasih.
//   Button FLOW (index 0) — Flow yang sama dengan template_lanjut_loss_crm.
//        Jawaban masuk lewat /whatsapp/crm-flow-reply → applyFlowReply:
//        Lanjut → PROSES, Tidak Lanjut → LOSS.

export const getForSend = internalQuery({
  args: { id: v.id("crmTargets") },
  handler: async (ctx, { id }) => {
    const t = await ctx.db.get(id);
    if (!t) return null;
    return { status: t.status };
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
      await ctx.db.patch(id, { waKonfirmasiTo: to, waKonfirmasiSentAt: Date.now(), waKonfirmasiError: error });
      return;
    }
    // Simpan satu PDF per data (yang terakhir terkirim); yang lama dihapus.
    if (t.suratAuditStorageId && t.suratAuditStorageId !== storageId) {
      await ctx.storage.delete(t.suratAuditStorageId);
    }
    await ctx.db.patch(id, {
      waKonfirmasiTo: to,
      waKonfirmasiSentAt: Date.now(),
      waKonfirmasiMessageId: messageId,
      waKonfirmasiError: undefined,
      suratAuditStorageId: storageId,
      suratAuditNomor: nomorSurat,
    });
  },
});

export const kirimAudit = action({
  args: {
    id: v.id("crmTargets"),
    phone: v.string(),
    storageId: v.id("_storage"),
    fileName: v.string(),
    nomorSurat: v.string(),
    standar: v.string(),
    namaPerusahaan: v.string(),
    tahapAudit: v.string(), // "Surveillance 2" / "Resertifikasi", sama dengan di surat
    batasAudit: v.string(), // YYYY-MM-DD
  },
  handler: async (ctx, args): Promise<{ ok: boolean; error?: string }> => {
    const { id, phone, storageId } = args;
    const fail = async (error: string, to = phone) => {
      await ctx.runMutation(internal.waAudit.markSent, { id, to, ok: false, storageId, nomorSurat: args.nomorSurat, error });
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

    const t = await ctx.runQuery(internal.waAudit.getForSend, { id });
    if (!t) return fail("Data CRM tidak ditemukan");
    if ((t.status || "").toUpperCase() !== "WAITING") {
      return fail(`Pemberitahuan audit hanya untuk status WAITING (status sekarang: ${t.status})`);
    }
    const to = formatPhone(phone);
    if (to.length < 10) return fail(`Nomor WhatsApp tidak valid: ${phone}`, to);

    const link = await ctx.storage.getUrl(storageId);
    if (!link) return fail("File PDF surat tidak ditemukan di storage", to);

    const bodyParams = [
      clean(args.namaPerusahaan),            // {{1}} perusahaan
      clean(args.standar),                   // {{2}} standar
      clean(args.tahapAudit),                // {{3}} tahap audit
      clean(formatTanggal(args.batasAudit)), // {{4}} batas akhir audit
    ];

    const body = {
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: process.env.WHATSAPP_TPL_CRM_AUDIT || "surat_audit_crm",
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
        console.log(`[wa][crm] audit ${id} → ${to} ok: ${text}`);
        result = { ok: true, messageId };
      } else {
        console.error(`[wa][crm] audit ${id} → ${to} gagal: ${res.status} ${text}`);
        result = { ok: false, error: metaError(res.status, text) };
      }
    } catch (e) {
      result = { ok: false, error: `Gagal menghubungi Meta: ${String(e).slice(0, 300)}` };
    }

    await ctx.runMutation(internal.waAudit.markSent, {
      id, to, storageId, nomorSurat: args.nomorSurat, ...result,
    });
    return { ok: result.ok, error: result.error };
  },
});
