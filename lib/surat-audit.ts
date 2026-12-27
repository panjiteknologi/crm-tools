// Surat pemberitahuan audit (data CRM berstatus WAITING) — PDF dibuat di browser
// dengan pdf-lib. Layout meniru templates/surat_peberitahuan_audit/
// 0680 - PT Konka New Building Materials Indonesia.docx.
// Gambar kop / stempel / tanda tangan sama dengan surat suspend.

import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import type { CrmTarget } from "@/lib/crm-types";
import { addMonths, fetchBytes, formatStandarSurat, parseYmd, safe, underline, wrap } from "@/lib/surat-suspend";

const CUSTOMER_SERVICE = "0853 9310 1330";

export type TahapSurat = "" | "RC" | `SV${number}`;

export type SuratAuditData = {
  nomorSurat: string;
  tanggalSurat: string; // YYYY-MM-DD
  namaPerusahaan: string;
  alamat: string;
  standar: string; // "ISO 9001:2015"
  nomorSertifikat: string;
  berlakuDari: string; // YYYY-MM-DD
  berlakuSampai: string; // YYYY-MM-DD — juga batas akhir resertifikasi
  batasSurveillance: string[]; // batas akhir SV1, SV2, … (YYYY-MM-DD)
  tahap: TahapSurat; // tahap yang diberitahukan
  penandatangan: string;
  jabatan: string;
};

// ── Tanggal ──────────────────────────────────────────────────────────────────

export const BULAN_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/** "13 Juli 2027" */
export function formatTanggalId(ymd?: string): string {
  const d = parseYmd(ymd);
  return d ? `${d.getUTCDate()} ${BULAN_ID[d.getUTCMonth()]} ${d.getUTCFullYear()}` : "-";
}

function hariIni(today: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${today.getFullYear()}-${p(today.getMonth() + 1)}-${p(today.getDate())}`;
}

/** Tanggal valid dari data CRM; 1900-01-xx adalah sisa sel kosong dari impor Excel. */
function tanggalCrm(s?: string): string {
  const d = parseYmd(s);
  return d && d.getUTCFullYear() >= 2000 ? s!.slice(0, 10) : "";
}

// ── Siklus sertifikat ────────────────────────────────────────────────────────

/** Lama siklus (tahun): ISPO 5, ISCC 1, lainnya 3. */
function siklusTahun(std?: string, produk?: string): number {
  const s = (std || produk || "").toUpperCase();
  if (s.includes("ISPO")) return 5;
  if (s.includes("ISCC")) return 1;
  return 3;
}

/**
 * Awal siklus berjalan. IA Date di CRM sering tanggal audit pertama (bisa beberapa
 * siklus lalu), jadi patokannya Exp Date − lama siklus; tanggal & bulan IA dipakai
 * bila jatuhnya berdekatan (sertifikat 14 Mei – 13 Mei).
 */
function awalSiklus(ia: string, exp: string, tahun: number): string {
  if (!exp) return ia;
  const awal = addMonths(exp, -12 * tahun);
  if (!ia) return awal;
  const selisihTahun = +awal.slice(0, 4) - +ia.slice(0, 4);
  const kandidat = [-1, 0, 1].map((n) => addMonths(ia, 12 * (selisihTahun + n)));
  const jarak = (a: string) => Math.abs(parseYmd(a)!.getTime() - parseYmd(awal)!.getTime()) / 86_400_000;
  return kandidat.find((k) => jarak(k) <= 5) ?? awal;
}

/** Batas surveillance ke-1, ke-2, … = ulang tahun sertifikat sebelum masa berlaku habis. */
export function hitungBatasSurveillance(dari: string, sampai: string): string[] {
  const a = parseYmd(dari);
  const b = parseYmd(sampai);
  if (!a || !b) return [];
  const tahun = Math.round((b.getTime() - a.getTime()) / (365.25 * 86_400_000));
  return Array.from({ length: Math.max(0, Math.min(tahun, 5) - 1) }, (_, i) => addMonths(dari, 12 * (i + 1)));
}

function tahapDariCrm(kode?: string): TahapSurat {
  const t = (kode ?? "").toUpperCase().replace(/\s+/g, "").replace(/^TF/, "");
  if (/^SV\d$/.test(t)) return t as TahapSurat;
  return t === "RC" ? "RC" : ""; // IA / GAP / kosong: dipilih manual
}

/** "Surveillance 2" / "Resertifikasi" */
export function labelTahap(tahap: TahapSurat): string {
  if (!tahap) return "";
  return tahap === "RC" ? "Resertifikasi" : `Surveillance ${tahap.slice(2)}`;
}

/** Batas akhir untuk tahap yang diberitahukan; "" bila di luar siklus. */
export function batasAudit(d: Pick<SuratAuditData, "tahap" | "batasSurveillance" | "berlakuSampai">): string {
  if (!d.tahap) return "";
  if (d.tahap === "RC") return d.berlakuSampai;
  return d.batasSurveillance[+d.tahap.slice(2) - 1] ?? "";
}

// ── Nilai default dari data CRM ──────────────────────────────────────────────

export function buildSuratAuditDefaults(t: CrmTarget, today = new Date()): SuratAuditData {
  const berlakuSampai = tanggalCrm(t.expDate);
  const berlakuDari = awalSiklus(tanggalCrm(t.iaDate), berlakuSampai, siklusTahun(t.std, t.produk));
  return {
    nomorSurat: `/TSI-CRM/2/${today.getMonth() + 1}/${today.getFullYear()}`,
    tanggalSurat: hariIni(today),
    namaPerusahaan: (t.namaPerusahaan ?? "").trim().replace(/\s+/g, " "),
    alamat: (t.alamat ?? "").trim().replace(/\s+/g, " "),
    standar: formatStandarSurat(t.std, t.produk),
    // nomorSertifikat di data CRM banyak berisi nama orang — hanya pakai bila ada angka.
    nomorSertifikat: /\d/.test(t.nomorSertifikat ?? "") ? t.nomorSertifikat!.trim() : "",
    berlakuDari,
    berlakuSampai,
    batasSurveillance: hitungBatasSurveillance(berlakuDari, berlakuSampai),
    tahap: tahapDariCrm(t.tahapAudit),
    penandatangan: "Diara Putri",
    jabatan: "Customer Relation & Partnership Manager",
  };
}

/** Field wajib yang masih kosong. */
export function validateSuratAudit(d: SuratAuditData): string[] {
  const missing: string[] = [];
  if (!/^\d+\//.test(d.nomorSurat.trim())) missing.push("Nomor surat");
  if (!parseYmd(d.tanggalSurat)) missing.push("Tanggal surat");
  if (!d.namaPerusahaan.trim()) missing.push("Nama perusahaan");
  if (!d.alamat.trim()) missing.push("Alamat");
  if (!d.standar.trim()) missing.push("Standar");
  if (!d.nomorSertifikat.trim()) missing.push("No. sertifikat");
  if (!parseYmd(d.berlakuDari) || !parseYmd(d.berlakuSampai)) missing.push("Masa berlaku");
  if (!d.tahap) missing.push("Tahap audit");
  else if (!parseYmd(batasAudit(d)) || d.batasSurveillance.some((b) => !parseYmd(b))) missing.push("Batas audit");
  return missing;
}

/** Hal yang perlu dicek sebelum kirim, tapi tidak memblokir. */
export function peringatanSuratAudit(d: SuratAuditData, t: CrmTarget): string[] {
  const out: string[] = [];
  const batas = batasAudit(d);
  if (!parseYmd(batas)) return out;
  if (batas < d.tanggalSurat) {
    out.push(`Batas audit ${formatTanggalId(batas)} sudah lewat dari tanggal surat.`);
  }
  // Tahun + Bulan Exp Date di CRM = bulan jatuh tempo audit.
  const bulan = BULAN_ID.findIndex((b) => b.toLowerCase() === (t.bulanExpDate ?? "").trim().toLowerCase());
  if (bulan >= 0 && /^\d{4}$/.test(t.tahun ?? "")) {
    const selisih = (+batas.slice(0, 4) - +t.tahun) * 12 + (+batas.slice(5, 7) - 1 - bulan);
    if (Math.abs(selisih) > 1) {
      out.push(`Jadwal di CRM ${BULAN_ID[bulan]} ${t.tahun}, sedangkan batas audit di surat ${formatTanggalId(batas)}. Cocokkan dengan sertifikat.`);
    }
  }
  return out;
}

export function namaFileSuratAudit(d: SuratAuditData): string {
  const no = d.nomorSurat.split("/")[0].trim();
  const nama = d.namaPerusahaan.replace(/[\\/:*?"<>|]+/g, "").trim();
  return `Surat Pemberitahuan Audit ${no} - ${nama}.pdf`;
}

// ── PDF ──────────────────────────────────────────────────────────────────────

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 54;
const CONTENT_W = PAGE_W - MARGIN * 2;
const BODY = 9.5;
const LINE = 12.2;
const HITAM = rgb(0, 0, 0);
const ABU = rgb(0.45, 0.44, 0.44);

export async function generateSuratAuditPdf(d: SuratAuditData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Surat Pemberitahuan Audit - ${safe(d.namaPerusahaan)}`);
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
  const teks = (s: string, x: number, top: number, font: PDFFont = reg, size = BODY) =>
    page.drawText(safe(s), { x, y: Y(top), size, font, color: HITAM });

  // Bingkai ganda
  page.drawRectangle({ x: 14, y: 14, width: PAGE_W - 28, height: PAGE_H - 28, borderWidth: 1.6, borderColor: ABU });
  page.drawRectangle({ x: 16.8, y: 16.8, width: PAGE_W - 33.6, height: PAGE_H - 33.6, borderWidth: 0.5, borderColor: ABU });

  // Kop
  page.drawImage(logo, { x: 70, y: Y(92), width: 52, height: 53 });
  teks("PT. TSI Sertifikasi Internasional", 134, 62, bold, 14);
  teks("Boosting Trust for Sustainability", 134, 78, reg, 11);
  page.drawLine({ start: { x: MARGIN, y: Y(98) }, end: { x: PAGE_W - MARGIN, y: Y(98) }, thickness: 2.4, color: HITAM });

  // Tanggal & nomor
  const tanggal = `Jakarta, ${formatTanggalId(d.tanggalSurat)}`;
  teks(tanggal, PAGE_W - MARGIN - reg.widthOfTextAtSize(tanggal, BODY), 122);
  const tahap = labelTahap(d.tahap) || "-";
  let top = 146;
  for (const [label, value] of [
    ["No.", d.nomorSurat],
    ["Hal.", `Pemberitahuan Audit ${tahap}`],
    ["Lamp.", "-"],
  ]) {
    teks(label, MARGIN, top, bold);
    teks(`: ${value}`, MARGIN + 43, top, bold);
    top += LINE;
  }

  /** Paragraf rata kanan-kiri; baris terakhir rata kiri. */
  const paragraf = (isi: string, opt: { indent?: number; font?: PDFFont } = {}) => {
    const { indent = 0, font = reg } = opt;
    const bersih = safe(isi);
    // Baris pertama yang menjorok dibungkus terpisah karena lebih sempit.
    const pertama = indent ? wrap(bersih, font, BODY, CONTENT_W - indent)[0] ?? "" : "";
    const sisa = bersih.slice(pertama.length).trim();
    const lines = [...(pertama ? [pertama] : []), ...(sisa ? wrap(sisa, font, BODY, CONTENT_W) : [])];
    lines.forEach((ln, i) => {
      const x0 = MARGIN + (i === 0 ? indent : 0);
      const kata = ln.split(" ");
      if (i === lines.length - 1 || kata.length < 2) {
        teks(ln, x0, top, font);
      } else {
        const lebarKata = kata.reduce((n, k) => n + font.widthOfTextAtSize(k, BODY), 0);
        const spasi = (CONTENT_W - (x0 - MARGIN) - lebarKata) / (kata.length - 1);
        let x = x0;
        for (const k of kata) {
          teks(k, x, top, font);
          x += font.widthOfTextAtSize(k, BODY) + spasi;
        }
      }
      top += LINE;
    });
  };

  // Penerima
  top += LINE;
  paragraf(`Kepada Yth, ${d.namaPerusahaan}`, { font: bold });
  paragraf(d.alamat);

  // Data sertifikat
  top += LINE * 2;
  teks(`Sertifikasi ${d.standar}`, MARGIN + 7, top, bold);
  top += LINE;
  for (const [label, value] of [
    ["No. Sertifikat", d.nomorSertifikat],
    ["Masa Berlaku Sertifikat", `${formatTanggalId(d.berlakuDari)} \u2013 ${formatTanggalId(d.berlakuSampai)}`],
    ...d.batasSurveillance.map((b, i) => [`Batas Akhir Audit Surveillance-${i + 1}`, formatTanggalId(b)]),
    ["Batas Akhir Audit Resertifikasi", formatTanggalId(d.berlakuSampai)],
  ]) {
    teks(`- ${label}`, MARGIN + 22, top);
    teks(`: ${value}`, MARGIN + 190, top);
    top += LINE;
  }

  // Isi
  const rc = d.tahap === "RC";
  const jenis = rc ? "Resertifikasi" : "Surveillance";
  const batas = formatTanggalId(batasAudit(d));
  top += LINE;
  paragraf("Salam hangat dari PT TSI Sertifikasi Internasional");
  paragraf(
    `Bersama ini kami informasikan bahwa ${d.namaPerusahaan} akan memasuki batas akhir pelaksanaan Audit ${jenis} untuk seluruh sertifikat dalam siklus berjalan. Mengacu pada ketentuan yang berlaku bagi seluruh badan sertifikasi secara internasional, serta sesuai dengan masa berlaku sertifikat yang dimaksud, maka harus dilaksanakan paling lambat tanggal ${batas}.`,
  );
  top += LINE;
  paragraf(
    `Perlu kami sampaikan bahwa apabila audit belum dilaksanakan hingga tanggal ${batas}, maka secara otomatis status sertifikat akan ditangguhkan oleh sistem internal kami.`,
    { indent: 36 },
  );
  top += LINE;
  paragraf(
    `Besar harapan kami ${d.namaPerusahaan} tetap melanjutkan seluruh sertifikasi bersama kami PT TSI Sertifikasi Internasional. Oleh karena itu mohon segera diinformasikan rencana Audit ${tahap} kepada kami.`,
  );
  top += LINE;
  paragraf(
    `Untuk informasi lebih lanjut terkait audit ${jenis.toLowerCase()}, Anda dapat menghubungi customer service PT TSI Sertifikasi Internasional ${CUSTOMER_SERVICE}.`,
  );
  top += LINE;
  paragraf("Terima kasih atas perhatian & kerja sama baiknya.");

  // Tanda tangan
  top += LINE;
  teks("Hormat Saya,", MARGIN, top);
  page.drawImage(stempel, { x: MARGIN, y: Y(top + 42), width: 105, height: 31.9 });
  page.drawImage(ttd, { x: MARGIN + 28, y: Y(top + 48), width: 40, height: 44.6 });
  top += 60;
  const nama = safe(d.penandatangan);
  teks(nama, MARGIN, top, bold);
  underline(page, MARGIN, Y(top), bold.widthOfTextAtSize(nama, BODY), BODY);
  teks(d.jabatan, MARGIN, top + LINE);
  teks("PT TSI Sertifikasi Internasional", MARGIN, top + LINE * 2);

  // Footer
  const tengah = (s: string, t: number, font: PDFFont) =>
    teks(s, (PAGE_W - font.widthOfTextAtSize(s, 7)) / 2, t, font, 7);
  tengah("PT. TSI Sertifikasi Internasional", 786, bold);
  tengah("AD Premier, Lantai 16 JL. TB Simatupang Nomor 5, Kelurahan Ragunan, Kecamatan Pasar Minggu, Jakarta Selatan 12550, DKI Jakarta", 795.5, reg);
  tengah("Telp: (021)74775110, Website: www.tsicertification.com, e-mail: info@tsicertification.co.id", 805, reg);

  return doc.save();
}
