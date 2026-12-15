// Multiple PIC Direct are stored in the single `picDirect` string field,
// one name per line. Old data (single name) stays compatible.

/** Split a stored picDirect value into a list of names (accepts newline or ";" separators). */
export function splitPics(value?: string | null): string[] {
  if (!value) return [];
  return value
    .split(/\r?\n|;/)
    .map(s => s.replace(/^\s*\d+[.)]\s*/, "").trim()) // strip "1. " / "2) " prefixes
    .filter(Boolean);
}

/** Join a list of names into the stored picDirect format, or null when empty. */
export function joinPics(list: string[]): string | null {
  const clean = list.map(s => s.trim()).filter(Boolean);
  return clean.length ? clean.join("\n") : null;
}

// ── Multiple konsultan ───────────────────────────────────────────────────────
// Each konsultan is stored index-aligned across namaKonsultan / noTelpKonsultan /
// emailKonsultan (one entry per line), so line N in every field = konsultan N.

export interface Konsultan { nama: string; telp: string; email: string }

/** Split keeping empty positions (needed to keep fields aligned). Newline or ";" separators. */
export function splitAligned(value?: string | null): string[] {
  if (!value) return [];
  return value.split(/\r?\n|;/).map(s => s.trim());
}

export function parseKonsultans(t: { namaKonsultan?: string | null; noTelpKonsultan?: string | null; emailKonsultan?: string | null }): Konsultan[] {
  const n = splitAligned(t.namaKonsultan), p = splitAligned(t.noTelpKonsultan), e = splitAligned(t.emailKonsultan);
  const len = Math.max(n.length, p.length, e.length);
  const list: Konsultan[] = [];
  for (let i = 0; i < len; i++) {
    const k = { nama: n[i] ?? "", telp: p[i] ?? "", email: e[i] ?? "" };
    if (k.nama || k.telp || k.email) list.push(k);
  }
  return list;
}

export function serializeKonsultans(list: Konsultan[]): { namaKonsultan: string | null; noTelpKonsultan: string | null; emailKonsultan: string | null } {
  const clean = list
    .map(k => ({ nama: k.nama.trim(), telp: k.telp.trim(), email: k.email.trim() }))
    .filter(k => k.nama || k.telp || k.email);
  const col = (key: keyof Konsultan) => {
    const vals = clean.map(k => k[key]);
    return vals.some(Boolean) ? vals.join("\n") : null;
  };
  return { namaKonsultan: col("nama"), noTelpKonsultan: col("telp"), emailKonsultan: col("email") };
}

// ── Multiple telp / email perusahaan ─────────────────────────────────────────
// Independent lists (not aligned), one entry per line. No number-prefix stripping
// here: phone numbers like "021.123456" must stay intact.

export function splitList(value?: string | null): string[] {
  return splitAligned(value).filter(Boolean);
}

export function joinList(list: string[]): string | null {
  const clean = list.map(s => s.trim()).filter(Boolean);
  return clean.length ? clean.join("\n") : null;
}
