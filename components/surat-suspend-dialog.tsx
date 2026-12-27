"use client";

import React, { useMemo, useState } from "react";
import { useAction } from "convex/react";
import { CalendarClock, FileText, Minus, PenLine, Plus, ShieldAlert } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { CrmTarget } from "@/lib/crm-types";
import { Input } from "@/components/ui/input";
import { Field, Section, SuratDialog, TimelineStep, tanggalId, tanggalPendek } from "@/components/surat-dialog";
import {
  buildSuratSuspendDefaults,
  formatTanggalEn,
  generateSuratSuspendPdf,
  namaFileSurat,
  suspendSampai,
  validateSurat,
  type SuratSuspendData,
} from "@/lib/surat-suspend";

// Sama dengan pemetaan di convex/waSuspend.ts (TAHAPAN) untuk preview pesan.
function tahapPesan(kode: string | undefined, fallback: string): string {
  const k = (kode ?? "").trim().toUpperCase().replace(/^TF/, "");
  const sv = /^SV(\d)$/.exec(k);
  if (sv) return `Surveillance ${sv[1]}`;
  if (k === "RC") return "Recertification";
  if (k === "IA") return "Initial Audit";
  return fallback;
}

function pesanWa(t: CrmTarget, d: SuratSuspendData): string {
  const perusahaan = (t.namaPerusahaan ?? "").trim().replace(/\s+/g, " ");
  return [
    `Yth. Manajemen ${perusahaan},`,
    "",
    `Bersama ini kami sampaikan bahwa sertifikat *${d.standar || "-"}* perusahaan Bapak/Ibu telah disuspend karena *${tahapPesan(t.tahapAudit, d.tahapAudit)}* belum dilaksanakan sesuai jadwal.`,
    "",
    `Masa suspend berlaku sampai *${tanggalId(suspendSampai(d))}*. Sertifikasi dapat dipulihkan dengan melaksanakan audit tersebut sebelum masa suspend berakhir.`,
    "",
    "Surat pemberitahuan resmi terlampir. Mohon konfirmasi rencana kelanjutan sertifikasi melalui tombol di bawah ini.",
    "",
    "Terima kasih.",
  ].join("\n");
}

export function SuratSuspendDialog({ target, onClose }: { target: CrmTarget; onClose: () => void }) {
  const [data, setData] = useState<SuratSuspendData>(() => buildSuratSuspendDefaults(target));
  const kirimSuspend = useAction(api.waSuspend.kirimSuspend);

  const missing = validateSurat(data);
  const isMissing = (label: string) => missing.some((m) => m.startsWith(label));
  const set = <K extends keyof SuratSuspendData>(k: K, v: SuratSuspendData[K]) => setData((d) => ({ ...d, [k]: v }));
  const fileName = namaFileSurat(data);
  const pesan = useMemo(() => pesanWa(target, data), [target, data]);

  return (
    <SuratDialog
      target={target}
      judul="Notifikasi Suspend"
      icon={ShieldAlert}
      status={{ label: "SUSPEND", className: "bg-orange-500" }}
      data={data}
      generatePdf={generateSuratSuspendPdf}
      fileName={fileName}
      missing={missing}
      pesan={pesan}
      templateName="surat_suspend_crm"
      terakhir={{ sentAt: target.waSuspendSentAt, error: target.waSuspendError, nomor: target.suratSuspendNomor }}
      onKirim={({ phone, storageId }) =>
        kirimSuspend({
          id: target._id,
          phone,
          storageId,
          fileName,
          nomorSurat: data.nomorSurat,
          standar: data.standar,
          tahapAudit: data.tahapAudit,
          suspendSampai: suspendSampai(data),
        })
      }
      onClose={onClose}
    >
      <Section icon={FileText} title="Surat">
        <div className="grid gap-3">
          <Field label="Nomor surat" hint="Isi nomor urut di depan, mis. 0960/TSI-CRM/2/12/2026" invalid={isMissing("Nomor surat")}>
            <Input value={data.nomorSurat} onChange={(e) => set("nomorSurat", e.target.value)} placeholder="0960/TSI-CRM/2/12/2026" />
          </Field>
          <Field label="Nama perusahaan" invalid={isMissing("Nama perusahaan")}>
            <Input value={data.namaPerusahaan} onChange={(e) => set("namaPerusahaan", e.target.value)} />
          </Field>
        </div>
      </Section>

      <Section icon={ShieldAlert} title="Sertifikat">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Standar" invalid={isMissing("Standar")}>
            <Input value={data.standar} onChange={(e) => set("standar", e.target.value)} placeholder="ISO 9001:2015" />
          </Field>
          <Field label="No. sertifikat" invalid={isMissing("No. sertifikat")}>
            <Input value={data.nomorSertifikat} onChange={(e) => set("nomorSertifikat", e.target.value)} placeholder="QMS250540" />
          </Field>
          <Field label="Berlaku dari" invalid={isMissing("Masa berlaku") && !data.berlakuDari}>
            <Input type="date" value={data.berlakuDari} onChange={(e) => set("berlakuDari", e.target.value)} />
          </Field>
          <Field label="Berlaku sampai" invalid={isMissing("Masa berlaku") && !data.berlakuSampai}>
            <Input type="date" value={data.berlakuSampai} onChange={(e) => set("berlakuSampai", e.target.value)} />
          </Field>
        </div>
      </Section>

      <Section icon={CalendarClock} title="Jadwal suspend">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tahap audit (di surat)" className="col-span-2">
            <Input value={data.tahapAudit} onChange={(e) => set("tahapAudit", e.target.value)} />
          </Field>
          <Field label="Batas audit" invalid={isMissing("Batas audit")}>
            <Input type="date" value={data.batasAudit} onChange={(e) => set("batasAudit", e.target.value)} />
          </Field>
          <Field label="Mulai suspend" invalid={isMissing("Mulai suspend")}>
            <Input type="date" value={data.suspendDari} onChange={(e) => set("suspendDari", e.target.value)} />
          </Field>
          <Field label="Lama suspend" className="col-span-2" invalid={isMissing("Lama suspend")}>
            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-md border border-purple-200 bg-background dark:border-purple-800">
                <button type="button" aria-label="Kurangi"
                  className="flex h-9 w-9 items-center justify-center text-purple-600 hover:bg-purple-50 hover:text-purple-800 disabled:opacity-40 dark:text-purple-300 dark:hover:bg-purple-950/40"
                  disabled={data.lamaBulan <= 1}
                  onClick={() => set("lamaBulan", Math.max(1, data.lamaBulan - 1))}>
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-16 text-center text-sm font-semibold tabular-nums">{data.lamaBulan} bln</span>
                <button type="button" aria-label="Tambah"
                  className="flex h-9 w-9 items-center justify-center text-purple-600 hover:bg-purple-50 hover:text-purple-800 disabled:opacity-40 dark:text-purple-300 dark:hover:bg-purple-950/40"
                  disabled={data.lamaBulan >= 12}
                  onClick={() => set("lamaBulan", Math.min(12, data.lamaBulan + 1))}>
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <span className="text-xs text-muted-foreground">
                sampai <span className="font-medium text-foreground">{formatTanggalEn(suspendSampai(data))}</span>
              </span>
            </div>
          </Field>
        </div>

        <div className="relative mt-4 rounded-lg bg-gradient-to-r from-purple-50 to-indigo-50 px-2 py-3 dark:from-purple-950/40 dark:to-indigo-950/40">
          <div className="absolute left-[16%] right-[16%] top-[19px] h-px bg-gradient-to-r from-purple-200 via-purple-400 to-indigo-400 dark:from-purple-800 dark:via-purple-600 dark:to-indigo-600" />
          <div className="relative flex">
            <TimelineStep label="Batas audit" date={tanggalPendek(data.batasAudit)} tone="muted" />
            <TimelineStep label="Mulai suspend" date={tanggalPendek(data.suspendDari)} tone="warn" />
            <TimelineStep label="Berakhir" date={tanggalPendek(suspendSampai(data))} tone="end" />
          </div>
        </div>
      </Section>

      <Section icon={PenLine} title="Penandatangan">
        <div className="grid grid-cols-2 gap-3">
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
