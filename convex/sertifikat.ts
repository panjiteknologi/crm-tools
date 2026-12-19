import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

// ── Sertifikat (PDF) per data CRM ────────────────────────────────────────────
//
// Alur upload (UI crm-data maupun skrip luar):
//   1. sertifikat:generateUploadUrl            → URL upload Convex Storage
//   2. POST file PDF ke URL tsb                → { storageId }
//   3. sertifikat:attach { id, storageId }     → disimpan di crmTargets.sertifikatFileId
// Preview: sertifikat:getUrl { id } → URL file (null bila belum ada).
// Konvensi nama file: "<nomorSertifikat> <namaPerusahaan>.pdf" (lihat namaFileSertifikat
// di components/sertifikat-dialog.tsx) — Convex Storage tidak menyimpan nama file, jadi nama ini
// dipakai saat file diunduh.

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => ctx.storage.generateUploadUrl(),
});

export const attach = mutation({
  args: { id: v.id("crmTargets"), storageId: v.id("_storage") },
  handler: async (ctx, { id, storageId }) => {
    const t = await ctx.db.get(id);
    const file = await ctx.db.system.get(storageId);
    if (!t || !file) {
      if (file) await ctx.storage.delete(storageId);
      throw new Error(!t ? "Data CRM tidak ditemukan" : "File tidak ditemukan di storage");
    }
    if (file.contentType && file.contentType !== "application/pdf") {
      await ctx.storage.delete(storageId);
      throw new Error(`Sertifikat harus PDF (file: ${file.contentType})`);
    }
    // Satu file per data: yang lama dihapus supaya storage tidak menumpuk.
    if (t.sertifikatFileId && t.sertifikatFileId !== storageId) {
      await ctx.storage.delete(t.sertifikatFileId);
    }
    await ctx.db.patch(id, { sertifikatFileId: storageId, updatedAt: Date.now() });
    return { ok: true, size: file.size };
  },
});

export const getUrl = query({
  args: { id: v.id("crmTargets") },
  handler: async (ctx, { id }) => {
    const t = await ctx.db.get(id);
    return t?.sertifikatFileId ? await ctx.storage.getUrl(t.sertifikatFileId) : null;
  },
});

export const remove = mutation({
  args: { id: v.id("crmTargets") },
  handler: async (ctx, { id }) => {
    const t = await ctx.db.get(id);
    if (!t?.sertifikatFileId) return { ok: false };
    await ctx.storage.delete(t.sertifikatFileId);
    await ctx.db.patch(id, { sertifikatFileId: undefined, updatedAt: Date.now() });
    return { ok: true };
  },
});
