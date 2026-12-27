// Surat pemberitahuan suspend sertifikat — PDF dibuat di browser dengan pdf-lib.
// Layout meniru templates/surat_suspend/0960 - PT Intitirta Sarimakmur.docx
// (A4, kop logo TSI, isi 10pt, tanda tangan CRP Manager, footer alamat).
// Gambar kop / stempel / tanda tangan ada di public/surat-suspend/.

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { CrmTarget } from "@/lib/crm-types";

export type SuratSuspendData = {
  nomorSurat: string;
  namaPerusahaan: string;
  standar: string; // "ISO 45001:2018"
  nomorSertifikat: string;
  berlakuDari: string; // YYYY-MM-DD
  berlakuSampai: string; // YYYY-MM-DD
  tahapAudit: string; // "1st Surveillance Audit"
  batasAudit: string; // YYYY-MM-DD — audit harus dilakukan sebelum tanggal ini
  suspendDari: string; // YYYY-MM-DD
  lamaBulan: number; // lama suspend (bulan)
  penandatangan: string;
  jabatan: string;
};

// ── Tanggal ──────────────────────────────────────────────────────────────────

const MONTHS_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const ANGKA_EN = [
  "zero", "one", "two", "three", "four", "five", "six",
  "seven", "eight", "nine", "ten", "eleven", "twelve",
];

export function parseYmd(s?: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? "");
  if (!m) return null;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
}

function toYmd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Tambah bulan/tahun; tanggal 31 di bulan pendek jatuh ke akhir bulan. */
export function addMonths(ymd: string, months: number): string {
  const d = parseYmd(ymd);
  if (!d) return ymd;
  const day = d.getUTCDate();
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return toYmd(target);
}

/** "17 November 2026" */
export function formatTanggalEn(ymd?: string): string {
  const d = parseYmd(ymd);
  if (!d) return ymd || "-";
  return `${d.getUTCDate()} ${MONTHS_EN[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function suspendSampai(data: Pick<SuratSuspendData, "suspendDari" | "lamaBulan">): string {
  return addMonths(data.suspendDari, data.lamaBulan);
}

// ── Nilai default dari data CRM ──────────────────────────────────────────────

// Versi standar yang dipakai di sertifikat; standar di luar daftar ditulis apa adanya.
const ISO_VERSI: Record<string, string> = {
  "9001": "2015",
  "14001": "2015",
  "45001": "2018",
  "27001": "2022",
  "27701": "2019",
  "37001": "2016",
  "37301": "2021",
  "22000": "2018",
  "22301": "2019",
  "50001": "2018",
  "13485": "2016",
  "21001": "2018",
  "39001": "2012",
  "20000-1": "2018",
};

export function formatStandarSurat(std?: string, produk?: string): string {
  const s = (std || produk || "").trim();
  if (!s) return "";
  if (/^\d/.test(s)) {
    const [no, versi] = s.split(":");
    const v = versi || ISO_VERSI[no.trim()];
    return `ISO ${no.trim()}${v ? `:${v}` : ""}`;
  }
  return s;
}

const ORDINAL = ["", "1st", "2nd", "3rd", "4th"];

/** SV1 → "1st Surveillance Audit"; tahun ke-n dari tanggal terbit sertifikat. */
function tahapSurat(tahap?: string): { label: string; tahunKe: number } {
  const t = (tahap ?? "").toUpperCase().replace(/\s+/g, "");
  const sv = /^(?:TF)?SV(\d)$/.exec(t);
  if (sv) {
    const n = +sv[1];
    return { label: `${ORDINAL[n] ?? `${n}th`} Surveillance Audit`, tahunKe: n };
  }
  if (/RC$/.test(t)) return { label: "Recertification Audit", tahunKe: 3 };
  return { label: "Surveillance Audit", tahunKe: 1 };
}

export function buildSuratSuspendDefaults(t: CrmTarget, today = new Date()): SuratSuspendData {
  const tahap = tahapSurat(t.tahapAudit);
  const ia = parseYmd(t.iaDate) ? t.iaDate! : "";
  const batasAudit = ia ? addMonths(ia, 12 * tahap.tahunKe) : "";
  const bulan = today.getMonth() + 1;
  return {
    nomorSurat: `/TSI-CRM/2/${bulan}/${today.getFullYear()}`,
    namaPerusahaan: (t.namaPerusahaan ?? "").trim().replace(/\s+/g, " ").toUpperCase(),
    standar: formatStandarSurat(t.std, t.produk),
    // nomorSertifikat di data CRM banyak berisi nama orang — hanya pakai bila ada angka.
    nomorSertifikat: /\d/.test(t.nomorSertifikat ?? "") ? t.nomorSertifikat!.trim() : "",
    berlakuDari: ia,
    berlakuSampai: parseYmd(t.expDate) ? t.expDate! : "",
    tahapAudit: tahap.label,
    batasAudit,
    suspendDari: batasAudit ? addMonths(batasAudit, 1) : toYmd(new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))),
    lamaBulan: 3,
    penandatangan: "Diara Putri Afriani",
    jabatan: "CRP Manager",
  };
}

/** Field wajib yang masih kosong. */
export function validateSurat(d: SuratSuspendData): string[] {
  const missing: string[] = [];
  if (!/^\d+\//.test(d.nomorSurat.trim())) missing.push("Nomor surat");
  if (!d.namaPerusahaan.trim()) missing.push("Nama perusahaan");
  if (!d.standar.trim()) missing.push("Standar");
  if (!d.nomorSertifikat.trim()) missing.push("No. sertifikat");
  if (!parseYmd(d.berlakuDari) || !parseYmd(d.berlakuSampai)) missing.push("Masa berlaku");
  if (!parseYmd(d.batasAudit)) missing.push("Batas audit");
  if (!parseYmd(d.suspendDari)) missing.push("Mulai suspend");
  if (!(d.lamaBulan >= 1 && d.lamaBulan <= 12)) missing.push("Lama suspend (1–12 bulan)");
  return missing;
}

export function namaFileSurat(d: SuratSuspendData): string {
  const no = d.nomorSurat.split("/")[0].trim();
  const nama = d.namaPerusahaan.replace(/[\\/:*?"<>|]+/g, "").trim();
  return `Surat Suspend ${no} - ${nama}.pdf`;
}

// ── PDF ──────────────────────────────────────────────────────────────────────

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN_L = 54; // 1080 twip
const MARGIN_R = 50.8; // 1016 twip
const CONTENT_W = PAGE_W - MARGIN_L - MARGIN_R;
const BODY = 10;
const LINE = 12.4;
const BIRU_TUA = rgb(0.13, 0.2, 0.55);
const BIRU = rgb(0.2, 0.38, 0.72);
const HITAM = rgb(0, 0, 0);

export async function fetchBytes(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Gagal memuat ${url} (${res.status})`);
  return res.arrayBuffer();
}

// Helvetica (WinAnsi) tidak bisa menulis karakter di luar Latin-1 — ganti yang umum, buang sisanya.
export function safe(s: string): string {
  return s
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, " ")
    .replace(/[^\x20-\x7E\u00A0-\u00FF\u2013\u2014]/g, "")
    .trim();
}

export function wrap(text: string, font: PDFFont, size: number, maxW: number): string[] {
  const words = safe(text).split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && font.widthOfTextAtSize(next, size) > maxW) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

export function underline(page: PDFPage, x: number, y: number, w: number, size: number) {
  page.drawLine({ start: { x, y: y - size * 0.14 }, end: { x: x + w, y: y - size * 0.14 }, thickness: size * 0.06, color: HITAM });
}

export async function generateSuratSuspendPdf(d: SuratSuspendData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Surat Suspend - ${safe(d.namaPerusahaan)}`);
  doc.setAuthor("PT TSI Sertifikasi Internasional");
  doc.setCreator("CRM Tools");

  const page = doc.addPage([PAGE_W, PAGE_H]);
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const [logoB, stempelB, ttdB] = await Promise.all([
    fetchBytes("/surat-suspend/logo.jpg"),
    fetchBytes("/surat-suspend/stempel.png"),
    fetchBytes("/surat-suspend/ttd.png"),
  ]);
  const logo = await doc.embedJpg(logoB);
  const stempel = await doc.embedPng(stempelB);
  const ttd = await doc.embedPng(ttdB);

  // y dihitung dari atas halaman supaya mudah dibandingkan dengan docx.
  const Y = (top: number) => PAGE_H - top;

  // Kop
  page.drawImage(logo, { x: 31, y: Y(31 + 60), width: 53, height: 60 });
  page.drawText("PT TSI Sertifikasi Internasional", { x: 89, y: Y(63), size: 14, font: bold, color: BIRU_TUA });
  page.drawText("Boosting Trust for Sustainability", { x: 89, y: Y(78), size: 10, font: reg, color: BIRU });

  // Judul
  const judul = "TO WHOM IT MAY CONCERN";
  const jw = bold.widthOfTextAtSize(judul, 15);
  const jx = (PAGE_W - jw) / 2;
  page.drawText(judul, { x: jx, y: Y(155), size: 15, font: bold });
  underline(page, jx, Y(155), jw, 15);
  const nomor = safe(d.nomorSurat);
  page.drawText(nomor, { x: (PAGE_W - bold.widthOfTextAtSize(nomor, BODY)) / 2, y: Y(171), size: BODY, font: bold });

  // Penerima
  page.drawText(safe(d.namaPerusahaan), { x: MARGIN_L, y: Y(222), size: BODY, font: reg });

  // Data sertifikat
  let top = 268;
  page.drawText("We, PT TSI Sertifikasi Internasional, hereby inform that", { x: MARGIN_L, y: Y(top), size: BODY, font: reg });
  const rows: [string, string][] = [
    ["Company Name", d.namaPerusahaan],
    ["Management system Standard", d.standar],
    ["Certificate No.", d.nomorSertifikat],
    ["Validity Period", `${formatTanggalEn(d.berlakuDari)} \u2013 ${formatTanggalEn(d.berlakuSampai)}`],
  ];
  const colX = MARGIN_L + 177;
  for (const [label, value] of rows) {
    top += LINE;
    page.drawText(label, { x: MARGIN_L, y: Y(top), size: BODY, font: bold });
    const lines = wrap(`: ${value}`, bold, BODY, PAGE_W - MARGIN_R - colX);
    lines.forEach((ln, i) => {
      if (i > 0) top += LINE;
      page.drawText(ln, { x: colX, y: Y(top), size: BODY, font: bold });
    });
  }

  const paragraf = (text: string) => {
    top += LINE * 1.9;
    wrap(text, reg, BODY, CONTENT_W).forEach((ln, i) => {
      if (i > 0) top += LINE;
      page.drawText(ln, { x: MARGIN_L, y: Y(top), size: BODY, font: reg });
    });
  };
  const n = d.lamaBulan;
  const lamaTeks = `${n} (${ANGKA_EN[n] ?? n}) month${n === 1 ? "" : "s"}`;
  paragraf(
    `The above-mentioned certification has been suspended by PT TSI Sertifikasi Internasional due to failure to conduct the ${d.tahapAudit} before ${formatTanggalEn(d.batasAudit)}`,
  );
  paragraf(
    `The suspension period will last for ${lamaTeks}, from ${formatTanggalEn(d.suspendDari)} until ${formatTanggalEn(suspendSampai(d))}`,
  );
  paragraf(
    `We sincerely hope that ${d.namaPerusahaan} will continue the certification with PT TSI Sertifikasi Internasional by completing the ${d.tahapAudit} during the suspension period`,
  );

  // Tanda tangan
  top += LINE * 1.9;
  page.drawText("Yours sincerely", { x: MARGIN_L, y: Y(top), size: BODY, font: reg });
  page.drawImage(stempel, { x: MARGIN_L - 6, y: Y(top + 46), width: 136.6, height: 41.3 });
  page.drawImage(ttd, { x: MARGIN_L + 14, y: Y(top + 80), width: 63, height: 70 });
  top += 92;
  const nama = safe(d.penandatangan);
  page.drawText(nama, { x: MARGIN_L, y: Y(top), size: BODY, font: bold });
  underline(page, MARGIN_L, Y(top), bold.widthOfTextAtSize(nama, BODY), BODY);
  top += LINE;
  page.drawText(safe(d.jabatan), { x: MARGIN_L, y: Y(top), size: BODY, font: reg });

  // Footer
  const fy = 56; // ±20 mm dari bawah, seperti footer docx
  page.drawText("PT TSI Sertifikasi Internasional", { x: MARGIN_L, y: fy, size: 7, font: bold, color: BIRU_TUA });
  page.drawText(
    "AD Premier, Lantai 16 JL. TB Simatupang Nomor 5, Kelurahan Ragunan, Kecamatan Pasar Minggu, Jakarta Selatan 12550, DKI Jakarta",
    { x: MARGIN_L, y: fy - 8.5, size: 7, font: reg, color: BIRU_TUA },
  );
  page.drawText("Telp: (021)74775110, Website: www.tsicertification.com, E-mail: info@tsicertification.co.id", {
    x: MARGIN_L, y: fy - 17, size: 7, font: reg, color: BIRU_TUA,
  });

  return doc.save();
}
