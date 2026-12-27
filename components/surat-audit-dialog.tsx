"use client";

import React, { useMemo, useState } from "react";
import { useAction } from "convex/react";
import { AlertTriangle, Award, BellRing, CalendarClock, FileText, PenLine } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { CrmTarget } from "@/lib/crm-types";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Field, Section, SuratDialog } from "@/components/surat-dialog";
import {
  batasAudit,
  buildSuratAuditDefaults,
  formatTanggalId,
  generateSuratAuditPdf,
  hitungBatasSurveillance,
  labelTahap,
  namaFileSuratAudit,
  peringatanSuratAudit,
  validateSuratAudit,
  type SuratAuditData,
  type TahapSurat,
} from "@/lib/surat-audit";

// Teks harus sama dengan template Meta surat_audit_crm (convex/waAudit.ts).
function pesanWa(d: SuratAuditData): string {
  return [
    `Yth. Manajemen ${d.namaPerusahaan},`,
    "",
    `Bersama ini kami informasikan bahwa sertifikat *${d.standar || "-"}* perusahaan Bapak/Ibu akan memasuki batas akhir pelaksanaan *Audit ${labelTahap(d.tahap) || "-"}*, yaitu paling lambat tanggal *${formatTanggalId(batasAudit(d))}*.`,
    "",
    "Surat pemberitahuan resmi terlampir. Mohon konfirmasi rencana kelanjutan sertifikasi melalui tombol di bawah ini.",
    "",
    "Terima kasih.",
  ].join("\n");
}

export function SuratAuditDialog({
  target,
  phone: phoneAwal,
  onClose,
}: {
  target: CrmTarget;
  phone?: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<SuratAuditData>(() => buildSuratAuditDefaults(target));
  const kirimAudit = useAction(api.waAudit.kirimAudit);

  const missing = validateSuratAudit(data);
  const isMissing = (label: string) => missing.some((m) => m.startsWith(label));
  const peringatan = peringatanSuratAudit(data, target);
  const set = <K extends keyof SuratAuditData>(k: K, v: SuratAuditData[K]) => setData((d) => ({ ...d, [k]: v }));
  // Mengubah masa berlaku menghitung ulang semua batas surveillance.
  const setBerlaku = (k: "berlakuDari" | "berlakuSampai", v: string) =>
    setData((d) => {
      const next = { ...d, [k]: v };
      return { ...next, batasSurveillance: hitungBatasSurveillance(next.berlakuDari, next.berlakuSampai) };
    });
  const fileName = namaFileSuratAudit(data);
  const pesan = useMemo(() => pesanWa(data), [data]);

  const tahapan: { kode: TahapSurat; batas: string }[] = [
    ...data.batasSurveillance.map((batas, i) => ({ kode: `SV${i + 1}` as TahapSurat, batas })),
    { kode: "RC", batas: data.berlakuSampai },
  ];

  return (
    <SuratDialog
      target={target}
      judul="Pemberitahuan Audit"
      icon={BellRing}
      status={{ label: "WAITING", className: "bg-slate-500" }}
      data={data}
      generatePdf={generateSuratAuditPdf}
      fileName={fileName}
      missing={missing}
      pesan={pesan}
      templateName="surat_audit_crm"
      phoneAwal={phoneAwal}
      terakhir={{
        sentAt: target.waKonfirmasiSentAt,
        error: target.waKonfirmasiError,
        nomor: target.suratAuditNomor,
        info: target.waKonfirmasiJawaban
          ? `dijawab ${target.waKonfirmasiJawaban === "LANJUT" ? "Lanjut" : "Tidak Lanjut"}`
          : undefined,
      }}
      onKirim={({ phone, storageId }) =>
        kirimAudit({
          id: target._id,
          phone,
          storageId,
          fileName,
          nomorSurat: data.nomorSurat,
          namaPerusahaan: data.namaPerusahaan,
          standar: data.standar,
          tahapAudit: labelTahap(data.tahap),
          batasAudit: batasAudit(data),
        })
      }
      onClose={onClose}
    >
      <Section icon={FileText} title="Surat">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nomor surat" hint="Isi nomor urut di depan, mis. 0680/TSI-CRM/2/1/2027" className="col-span-2" invalid={isMissing("Nomor surat")}>
            <Input value={data.nomorSurat} onChange={(e) => set("nomorSurat", e.target.value)} placeholder="0680/TSI-CRM/2/1/2027" />
          </Field>
          <Field label="Tanggal surat" className="col-span-2" invalid={isMissing("Tanggal surat")}>
            <Input type="date" value={data.tanggalSurat} onChange={(e) => set("tanggalSurat", e.target.value)} />
          </Field>
          <Field label="Nama perusahaan" className="col-span-2" invalid={isMissing("Nama perusahaan")}>
            <Input value={data.namaPerusahaan} onChange={(e) => set("namaPerusahaan", e.target.value)} />
          </Field>
          <Field label="Alamat" className="col-span-2" invalid={isMissing("Alamat")}>
            <Input value={data.alamat} onChange={(e) => set("alamat", e.target.value)} />
          </Field>
        </div>
      </Section>

      <Section icon={Award} title="Sertifikat">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Standar" invalid={isMissing("Standar")}>
            <Input value={data.standar} onChange={(e) => set("standar", e.target.value)} placeholder="ISO 9001:2015" />
          </Field>
          <Field label="No. sertifikat" invalid={isMissing("No. sertifikat")}>
            <Input value={data.nomorSertifikat} onChange={(e) => set("nomorSertifikat", e.target.value)} placeholder="QMS 241171" />
          </Field>
          <Field label="Berlaku dari" invalid={isMissing("Masa berlaku") && !data.berlakuDari}>
            <Input type="date" value={data.berlakuDari} onChange={(e) => setBerlaku("berlakuDari", e.target.value)} />
          </Field>
          <Field label="Berlaku sampai" invalid={isMissing("Masa berlaku") && !data.berlakuSampai}>
            <Input type="date" value={data.berlakuSampai} onChange={(e) => setBerlaku("berlakuSampai", e.target.value)} />
          </Field>
        </div>
      </Section>

      <Section icon={CalendarClock} title="Tahap & batas audit">
        <p className={cn("mb-2 text-xs", isMissing("Tahap") || isMissing("Batas") ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>
          Pilih tahap yang diberitahukan. Batas dihitung dari masa berlaku dan bisa diubah.
        </p>
        <div className="grid gap-2" role="radiogroup" aria-label="Tahap audit">
          {tahapan.map(({ kode, batas }, i) => {
            const active = data.tahap === kode;
            return (
              <div
                key={kode}
                className={cn(
                  "flex items-center gap-3 rounded-lg border px-3 py-1.5",
                  active && "border-purple-500 bg-purple-50 ring-1 ring-purple-500 dark:bg-purple-950/40",
                )}
              >
                <button type="button" role="radio" aria-checked={active} onClick={() => set("tahap", kode)}
                  className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left text-sm font-medium">
                  <span
                    className={cn(
                      "h-4 w-4 shrink-0 rounded-full border-2",
                      active ? "border-purple-600 bg-purple-600 shadow-[inset_0_0_0_2px_white]" : "border-muted-foreground/40",
                    )}
                  />
                  {labelTahap(kode)}
                </button>
                {kode === "RC" ? (
                  <span className="px-2 text-sm tabular-nums text-muted-foreground" title="Mengikuti tanggal berlaku sampai">
                    {formatTanggalId(batas)}
                  </span>
                ) : (
                  <Input type="date" aria-label={`Batas ${labelTahap(kode)}`} className="h-8 w-36 bg-background" value={batas}
                    onChange={(e) => set("batasSurveillance", data.batasSurveillance.map((b, j) => (j === i ? e.target.value : b)))} />
                )}
              </div>
            );
          })}
        </div>
        {peringatan.map((p) => (
          <p key={p} className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {p}
          </p>
        ))}
      </Section>

      <Section icon={PenLine} title="Penandatangan">
        <div className="grid gap-3">
          <Field label="Nama">
            <Input value={data.penandatangan} onChange={(e) => set("penandatangan", e.target.value)} />
          </Field>
          <Field label="Jabatan">
            <Input value={data.jabatan} onChange={(e) => set("jabatan", e.target.value)} />
          </Field>
        </div>
      </Section>
    </SuratDialog>
  );
}
