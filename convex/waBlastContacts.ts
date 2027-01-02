import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { internalQuery } from "./_generated/server";

// Daftar kontak customer untuk modul WA Blast di tsi-tools (audit-scheduler
// convex/mktBlast.ts). Diambil langsung saat preview/kirim lewat
// GET /whatsapp/blast-contacts (convex/http.ts), jadi tidak ada salinan kontak
// di tsi-tools yang bisa basi.
//
// Customer LOSS / SUSPEND tidak ikut. Satu perusahaan bisa punya banyak baris
// (per tahun × standar), jadi yang dinilai adalah tahun TERAKHIR-nya: ikut bila
// masih ada minimal satu baris yang bukan LOSS / SUSPEND.

const EXCLUDED = new Set(["LOSS", "SUSPEND"]);

export type ContactRow = {
  tahun: string;
  status: string;
  namaPerusahaan: string;
  noTelp?: string;
  picDirect?: string;
  noTelpKonsultan?: string;
  namaKonsultan?: string;
};

export type BlastContact = {
  rawPhone: string;
  name: string; // kosong bila tidak diketahui
  company: string;
  group: "customer" | "konsultan";
};

export const page = internalQuery({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const res = await ctx.db.query("crmTargets").paginate(paginationOpts);
    return {
      isDone: res.isDone,
      continueCursor: res.continueCursor,
      rows: res.page.map(
        (t): ContactRow => ({
          tahun: t.tahun,
          status: t.status,
          namaPerusahaan: t.namaPerusahaan,
          noTelp: t.noTelp,
          picDirect: t.picDirect,
          noTelpKonsultan: t.noTelpKonsultan,
          namaKonsultan: t.namaKonsultan,
        }),
      ),
    };
  },
});

const lines = (s?: string) =>
  (s ?? "").split(/\r?\n|;/).map((x) => x.replace(/^\s*\d{1,2}[.)]\s+/, "").trim());

// Nomor ke-n berpasangan dengan nama ke-n; satu baris boleh berisi beberapa nomor.
function pairs(phones?: string, names?: string): { rawPhone: string; name: string }[] {
  const nm = lines(names);
  return lines(phones).flatMap((line, i) =>
    line
      .split(/[/,|]/)
      .map((p) => p.trim())
      .filter((p) => /\d/.test(p))
      .map((rawPhone) => ({ rawPhone, name: nm[i] || nm.find(Boolean) || "" })),
  );
}

export function aggregateContacts(rows: ContactRow[]): { contacts: BlastContact[]; excludedCompanies: number; companiesWithoutPhone: number } {
  const byCompany = new Map<string, ContactRow[]>();
  for (const r of rows) {
    const key = r.namaPerusahaan.trim().replace(/\s+/g, " ").toUpperCase();
    if (!key) continue;
    const list = byCompany.get(key);
    if (list) list.push(r);
    else byCompany.set(key, [r]);
  }

  const contacts: BlastContact[] = [];
  let excludedCompanies = 0;
  let companiesWithoutPhone = 0;
  const ok = (r: ContactRow) => !EXCLUDED.has(r.status.trim().toUpperCase());
  for (const list of byCompany.values()) {
    const latest = Math.max(...list.map((r) => Number(r.tahun) || 0));
    if (!list.some((r) => (Number(r.tahun) || 0) === latest && ok(r))) {
      excludedCompanies += 1;
      continue;
    }
    // Terbaru dulu, supaya nama PIC terbaru yang menang saat nomor sama.
    const active = list.filter(ok).sort((a, b) => (Number(b.tahun) || 0) - (Number(a.tahun) || 0));
    const seen = new Set<string>();
    let hasPhone = false;
    for (const r of active) {
      const company = r.namaPerusahaan.trim();
      const add = (group: BlastContact["group"], list2: { rawPhone: string; name: string }[]) => {
        for (const p of list2) {
          if (group === "customer") hasPhone = true;
          const key = `${group}|${p.rawPhone.replace(/\D/g, "")}`;
          if (seen.has(key)) continue;
          seen.add(key);
          contacts.push({ ...p, company, group });
        }
      };
      add("customer", pairs(r.noTelp, r.picDirect));
      add("konsultan", pairs(r.noTelpKonsultan, r.namaKonsultan));
    }
    if (!hasPhone) companiesWithoutPhone += 1;
  }
  return { contacts, excludedCompanies, companiesWithoutPhone };
}
