import { v } from "convex/values";
import { internalMutation, mutation, query, MutationCtx } from "./_generated/server";

const normalizeKode = (kode: string) => kode.trim().toUpperCase();

// Buat kode unik dari nama segment: 3 huruf pertama (huruf/angka), tambah angka jika bentrok.
const generateKode = (nama: string, usedKodes: Set<string>) => {
  const letters = nama.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const base = (letters.slice(0, 3) || "SEG").padEnd(3, "X");
  if (!usedKodes.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}${n}`;
    if (!usedKodes.has(candidate)) return candidate;
  }
};

/**
 * Pastikan segment ada di master. Dipanggil dari mutation CRM saat menyimpan data.
 * - Cocok dengan nama (tidak peka huruf besar/kecil) atau kode -> pakai nama dari master.
 * - Tidak ada -> otomatis ditambahkan ke master dengan kode yang dibuat otomatis.
 * Mengembalikan nama segment yang dipakai (atau undefined jika kosong).
 */
export async function ensureSegmentInMaster(
  ctx: MutationCtx,
  raw: string | null | undefined
): Promise<string | undefined> {
  const nama = (raw ?? "").trim().replace(/\s+/g, " ");
  if (!nama) return undefined;

  const all = await ctx.db.query("masterSegmentKlien").collect();
  const lower = nama.toLowerCase();
  const match =
    all.find((s) => s.nama.trim().toLowerCase() === lower) ??
    all.find((s) => s.kode === nama.toUpperCase());
  if (match) return match.nama;

  const now = Date.now();
  await ctx.db.insert("masterSegmentKlien", {
    kode: generateKode(nama, new Set(all.map((s) => s.kode))),
    nama,
    createdAt: now,
    updatedAt: now,
  });
  return nama;
}

export const getSegments = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("masterSegmentKlien").withIndex("by_created").order("asc").collect();
  },
});

export const addSegment = mutation({
  args: { kode: v.string(), nama: v.string(), deskripsi: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const kode = normalizeKode(args.kode);
    const nama = args.nama.trim();
    if (!kode || !nama) return { success: false, message: "Kode dan Nama Segment wajib diisi" };

    const existing = await ctx.db
      .query("masterSegmentKlien")
      .withIndex("by_kode", (q) => q.eq("kode", kode))
      .first();
    if (existing) return { success: false, message: `Kode "${kode}" sudah digunakan` };

    const now = Date.now();
    await ctx.db.insert("masterSegmentKlien", {
      kode,
      nama,
      deskripsi: args.deskripsi?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    });
    return { success: true, message: "Segment berhasil ditambahkan" };
  },
});

export const updateSegment = mutation({
  args: {
    id: v.id("masterSegmentKlien"),
    kode: v.string(),
    nama: v.string(),
    deskripsi: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const kode = normalizeKode(args.kode);
    const nama = args.nama.trim();
    if (!kode || !nama) return { success: false, message: "Kode dan Nama Segment wajib diisi" };

    const current = await ctx.db.get(args.id);
    if (!current) return { success: false, message: "Segment tidak ditemukan" };

    const duplicate = await ctx.db
      .query("masterSegmentKlien")
      .withIndex("by_kode", (q) => q.eq("kode", kode))
      .first();
    if (duplicate && duplicate._id !== args.id) {
      return { success: false, message: `Kode "${kode}" sudah digunakan` };
    }

    await ctx.db.patch(args.id, {
      kode,
      nama,
      deskripsi: args.deskripsi?.trim() || undefined,
      updatedAt: Date.now(),
    });
    return { success: true, message: "Segment berhasil diupdate" };
  },
});

export const deleteSegment = mutation({
  args: { id: v.id("masterSegmentKlien") },
  handler: async (ctx, args) => {
    const current = await ctx.db.get(args.id);
    if (!current) return { success: false, message: "Segment tidak ditemukan" };
    await ctx.db.delete(args.id);
    return { success: true, message: "Segment berhasil dihapus" };
  },
});

// Import dari sales-tools (upsert berdasarkan kode). Jalankan via:
// npx convex run masterSegmentKlien:importSegments '{"segments":[...]}'
export const importSegments = internalMutation({
  args: {
    segments: v.array(
      v.object({ kode: v.string(), nama: v.string(), deskripsi: v.optional(v.string()) })
    ),
  },
  handler: async (ctx, args) => {
    let added = 0;
    let updated = 0;
    const base = Date.now();
    for (const [i, seg] of args.segments.entries()) {
      const kode = normalizeKode(seg.kode);
      const nama = seg.nama.trim();
      if (!kode || !nama) continue;
      const deskripsi = seg.deskripsi?.trim() || undefined;
      const existing = await ctx.db
        .query("masterSegmentKlien")
        .withIndex("by_kode", (q) => q.eq("kode", kode))
        .first();
      if (existing) {
        await ctx.db.patch(existing._id, { nama, deskripsi, updatedAt: base });
        updated++;
      } else {
        await ctx.db.insert("masterSegmentKlien", { kode, nama, deskripsi, createdAt: base + i, updatedAt: base + i });
        added++;
      }
    }
    return { added, updated };
  },
});
