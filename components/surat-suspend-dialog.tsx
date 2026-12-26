"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import {
  AlertCircle,
  Award,
  Building2,
  CalendarClock,
  CheckCircle2,
  Download,
  FileText,
  ListChecks,
  Loader2,
  Maximize2,
  Minus,
  ZoomIn,
  ZoomOut,
  PenLine,
  Phone,
  Plus,
  ShieldAlert,
  UserRound,
} from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { CrmTarget } from "@/lib/crm-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { WhatsAppIcon, renderWaPreview } from "@/lib/wa-utils";
import { namaFileSertifikat } from "@/components/sertifikat-dialog";
import { cn } from "@/lib/utils";
import {
  buildSuratSuspendDefaults,
  formatTanggalEn,
  generateSuratSuspendPdf,
  namaFileSurat,
  suspendSampai,
  validateSurat,
  type SuratSuspendData,
} from "@/lib/surat-suspend";

// ── Helper ───────────────────────────────────────────────────────────────────

function splitLines(value?: string): string[] {
  return (value ?? "").split(/\r?\n|;/).map((s) => s.replace(/^\s*\d+[.)]\s*/, "").trim());
}

type PhoneOption = { phone: string; jenis: "Perusahaan" | "Konsultan"; nama?: string };

/** Nomor WA yang bisa dipilih: telepon perusahaan + telepon konsultan. */
function phoneOptions(t: CrmTarget): PhoneOption[] {
  const out: PhoneOption[] = [];
  const seen = new Set<string>();
  const add = (o: PhoneOption) => {
    const key = o.phone.replace(/\D/g, "");
    if (key.length < 8 || seen.has(key)) return;
    seen.add(key);
    out.push(o);
  };
  const pic = splitLines(t.picDirect).find(Boolean);
  splitLines(t.noTelp).forEach((p) => p && add({ phone: p, jenis: "Perusahaan", nama: pic }));
  const nama = splitLines(t.namaKonsultan);
  splitLines(t.noTelpKonsultan).forEach((p, i) => p && add({ phone: p, jenis: "Konsultan", nama: nama[i] || undefined }));
  return out;
}

const BULAN_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

function tanggalId(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  return m ? `${+m[3]} ${BULAN_ID[+m[2] - 1]} ${m[1]}` : "-";
}

function tanggalPendek(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  return m ? `${+m[3]} ${BULAN_ID[+m[2] - 1].slice(0, 3)} ${m[1]}` : "—";
}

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

// ── UI kecil ─────────────────────────────────────────────────────────────────

function Section({
  icon: Icon,
  title,
  aside,
  children,
}: {
  icon: React.ElementType;
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-purple-100 bg-card p-4 shadow-sm shadow-purple-100/50 dark:border-purple-900/60 dark:shadow-none">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300">
          <Icon className="h-3.5 w-3.5" />
        </span>
        <h3 className="text-sm font-semibold tracking-tight text-purple-950 dark:text-purple-100">{title}</h3>
        {aside && <div className="ml-auto">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  hint,
  invalid,
  children,
  className,
}: {
  label: string;
  hint?: string;
  invalid?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label className={cn("text-xs font-medium", invalid ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>
        {label}
        {invalid && <span className="ml-1 font-normal">· wajib diisi</span>}
      </Label>
      <div className={cn(invalid && "[&_input]:border-amber-400 [&_input]:bg-amber-50/50 dark:[&_input]:bg-amber-950/20")}>
        {children}
      </div>
      {hint && <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p>}
    </div>
  );
}

function TimelineStep({ label, date, tone }: { label: string; date: string; tone: "muted" | "warn" | "end" }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center text-center">
      <span
        className={cn(
          "mb-1.5 h-2.5 w-2.5 rounded-full ring-4",
          tone === "muted" && "bg-purple-300 ring-purple-100 dark:bg-purple-700 dark:ring-purple-950",
          tone === "warn" && "bg-purple-600 ring-purple-200 dark:bg-purple-400 dark:ring-purple-900",
          tone === "end" && "bg-indigo-600 ring-indigo-100 dark:bg-indigo-400 dark:ring-indigo-950",
        )}
      />
      <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
      <span className="truncate text-xs font-semibold">{date}</span>
    </div>
  );
}

// ── Dialog ───────────────────────────────────────────────────────────────────

export function SuratSuspendDialog({ target, onClose }: { target: CrmTarget; onClose: () => void }) {
  const phones = useMemo(() => phoneOptions(target), [target]);
  const [phone, setPhone] = useState(phones[0]?.phone ?? "");
  const [data, setData] = useState<SuratSuspendData>(() => buildSuratSuspendDefaults(target));
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [sending, setSending] = useState(false);
  const [tab, setTab] = useState<"pdf" | "wa" | "sertifikat">("pdf");
  const sertifikatUrl = useQuery(
    api.sertifikat.getUrl,
    tab === "sertifikat" && target.sertifikatFileId ? { id: target._id as Id<"crmTargets"> } : "skip",
  );
  // Zoom preview PDF (persen, 0 = pas satu halaman).
  const ZOOM_DEFAULT = 50;
  const [zoom, setZoom] = useState(ZOOM_DEFAULT);

  const generateUploadUrl = useMutation(api.waSuspend.generateUploadUrl);
  const kirimSuspend = useAction(api.waSuspend.kirimSuspend);

  const missing = validateSurat(data);
  const isMissing = (label: string) => missing.some((m) => m.startsWith(label));
  const set = <K extends keyof SuratSuspendData>(k: K, v: SuratSuspendData[K]) => setData((d) => ({ ...d, [k]: v }));
  const fileName = namaFileSurat(data);
  const pesan = useMemo(() => pesanWa(target, data), [target, data]);

  // Preview diperbarui 400 ms setelah berhenti mengetik.
  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    setRendering(true);
    const timer = setTimeout(async () => {
      try {
        const bytes = await generateSuratSuspendPdf(data);
        if (cancelled) return;
        url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
        setPdfUrl(url);
      } catch (e) {
        if (!cancelled) toast.error("Gagal membuat PDF", { description: e instanceof Error ? e.message : String(e) });
      } finally {
        if (!cancelled) setRendering(false);
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (url) setTimeout(() => URL.revokeObjectURL(url!), 1000);
    };
  }, [data]);

  const handleDownload = async () => {
    const bytes = await generateSuratSuspendPdf(data);
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSend = async () => {
    if (missing.length) {
      toast.error("Lengkapi data surat", { description: missing.join(", ") });
      return;
    }
    if (!phone) {
      toast.error("Pilih nomor WhatsApp tujuan");
      return;
    }
    setSending(true);
    try {
      const bytes = await generateSuratSuspendPdf(data);
      const uploadUrl = await generateUploadUrl();
      const up = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": "application/pdf" },
        body: new Blob([bytes as BlobPart], { type: "application/pdf" }),
      });
      if (!up.ok) throw new Error(`Upload PDF gagal (${up.status})`);
      const { storageId } = (await up.json()) as { storageId: Id<"_storage"> };

      const res = await kirimSuspend({
        id: target._id as Id<"crmTargets">,
        phone,
        storageId,
        fileName,
        nomorSurat: data.nomorSurat,
        standar: data.standar,
        tahapAudit: data.tahapAudit,
        suspendSampai: suspendSampai(data),
      });
      if (res.ok) {
        toast.success(`Surat suspend terkirim ke ${phone}`);
        onClose();
      } else {
        toast.error("Gagal kirim notifikasi suspend", { description: res.error });
      }
    } catch (e) {
      toast.error("Gagal kirim notifikasi suspend", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSending(false);
    }
  };

  const lastSent = target.waSuspendSentAt ? new Date(target.waSuspendSentAt).toLocaleString("id-ID", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  }) : null;

  return (
    <Dialog open onOpenChange={(open) => !open && !sending && onClose()}>
      <DialogContent className="!fixed !inset-0 !top-0 !left-0 !translate-x-0 !translate-y-0 !w-screen !max-w-none !h-[100dvh] !max-h-none !rounded-none !border-0 flex flex-col gap-0 overflow-hidden p-0">
        {/* Header */}
        <DialogHeader className="shrink-0 border-b border-purple-100 bg-gradient-to-r from-purple-400 via-purple-100 to-white px-5 py-4 sm:px-8 text-left dark:border-purple-800 dark:from-purple-900 dark:via-purple-800 dark:to-indigo-900">
          <div className="flex items-start gap-3 pr-8">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-purple-700 text-white shadow-md shadow-purple-500/30">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-base sm:text-lg font-bold tracking-tight text-purple-900 dark:text-white">Notifikasi Suspend</DialogTitle>
              <DialogDescription className="mt-0.5 truncate text-sm font-medium text-purple-700 dark:text-purple-200">
                {target.namaPerusahaan}
              </DialogDescription>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-orange-500 px-2 py-0.5 text-[10px] font-semibold text-white">SUSPEND</span>
                {data.standar && (
                  <span className="rounded-full border border-purple-200 bg-white/70 px-2 py-0.5 text-[10px] font-medium text-purple-800 dark:border-purple-700 dark:bg-purple-950/40 dark:text-purple-200">{data.standar}</span>
                )}
                {target.tahapAudit && (
                  <span className="rounded-full border border-purple-200 bg-white/70 px-2 py-0.5 text-[10px] font-medium text-purple-800 dark:border-purple-700 dark:bg-purple-950/40 dark:text-purple-200">{target.tahapAudit}</span>
                )}
                {lastSent && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                      target.waSuspendError
                        ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400"
                        : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400",
                    )}
                    title={target.waSuspendError || undefined}
                  >
                    {target.waSuspendError ? <AlertCircle className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                    {target.waSuspendError ? "Gagal dikirim" : "Terkirim"} {lastSent}
                    {target.suratSuspendNomor ? ` · No. ${target.suratSuspendNomor.split("/")[0]}` : ""}
                  </span>
                )}
              </div>
            </div>
          </div>
        </DialogHeader>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:grid lg:grid-cols-[minmax(0,460px)_1fr] lg:overflow-hidden">
          {/* Form */}
          <div className="space-y-3 bg-purple-50/40 p-4 sm:p-6 lg:overflow-y-auto lg:border-r lg:border-purple-100 dark:bg-purple-950/10 dark:lg:border-purple-900/60">
            <Section icon={Phone} title="Kirim ke">
              {phones.length ? (
                <div className="grid gap-2" role="radiogroup">
                  {phones.map((p) => {
                    const active = p.phone === phone;
                    return (
                      <button
                        key={p.phone}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setPhone(p.phone)}
                        className={cn(
                          "flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                          active
                            ? "border-purple-500 bg-purple-50 ring-1 ring-purple-500 dark:bg-purple-950/40"
                            : "hover:border-purple-200 hover:bg-purple-50/50 dark:hover:bg-purple-950/20",
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                            active ? "bg-gradient-to-br from-purple-500 to-purple-700 text-white" : "bg-muted text-muted-foreground",
                          )}
                        >
                          {p.jenis === "Perusahaan" ? <Building2 className="h-4 w-4" /> : <UserRound className="h-4 w-4" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium tabular-nums">{p.phone}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {p.jenis}{p.nama ? ` · ${p.nama}` : ""}
                          </span>
                        </span>
                        <span
                          className={cn(
                            "h-4 w-4 shrink-0 rounded-full border-2",
                            active ? "border-purple-600 bg-purple-600 shadow-[inset_0_0_0_2px_white]" : "border-muted-foreground/40",
                          )}
                        />
                      </button>
                    );
                  })}
                </div>
              ) : (
                <Field label="Nomor WhatsApp" hint="Data ini belum punya nomor telepon — isi manual." invalid={!phone}>
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08xxxxxxxxxx" inputMode="tel" />
                </Field>
              )}
            </Section>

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
          </div>

          {/* Preview */}
          <div className="flex min-h-[70vh] flex-col lg:min-h-0">
            <div className="flex shrink-0 items-center gap-3 border-b border-purple-100 px-4 py-2.5 sm:px-6 dark:border-purple-900/60">
              <div className="inline-flex rounded-lg bg-purple-100/70 p-0.5 text-xs font-medium dark:bg-purple-950/50">
                {([["pdf", "Surat PDF"], ["wa", "Pesan WhatsApp"], ["sertifikat", "Sertifikat"]] as const).map(([key, label]) => (
                  <button key={key} type="button" onClick={() => setTab(key)}
                    className={cn(
                      "rounded-md px-3 py-1.5 transition-colors",
                      tab === key ? "bg-white text-purple-800 shadow-sm dark:bg-purple-800 dark:text-white" : "text-purple-600/80 hover:text-purple-800 dark:text-purple-300",
                    )}>
                    {label}
                  </button>
                ))}
              </div>
              {tab !== "wa" && (
                <div className="flex items-center gap-0.5 rounded-lg border border-purple-100 bg-white p-0.5 text-purple-700 dark:border-purple-900 dark:bg-purple-950/40 dark:text-purple-200">
                  <button type="button" aria-label="Perkecil" title="Perkecil"
                    className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-purple-50 disabled:opacity-40 dark:hover:bg-purple-900/50"
                    disabled={zoom !== 0 && zoom <= 25}
                    onClick={() => setZoom((z) => Math.max(25, (z || 75) - 25))}>
                    <ZoomOut className="h-4 w-4" />
                  </button>
                  <button type="button" title={`Kembali ke ${ZOOM_DEFAULT}%`}
                    className="h-7 min-w-14 rounded-md px-1.5 text-xs font-semibold tabular-nums hover:bg-purple-50 dark:hover:bg-purple-900/50"
                    onClick={() => setZoom(ZOOM_DEFAULT)}>
                    {zoom === 0 ? "Pas" : `${zoom}%`}
                  </button>
                  <button type="button" aria-label="Perbesar" title="Perbesar"
                    className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-purple-50 disabled:opacity-40 dark:hover:bg-purple-900/50"
                    disabled={zoom >= 200}
                    onClick={() => setZoom((z) => Math.min(200, (z || 75) + 25))}>
                    <ZoomIn className="h-4 w-4" />
                  </button>
                  <span className="mx-0.5 h-4 w-px bg-purple-100 dark:bg-purple-800" />
                  <button type="button" aria-label="Pas satu halaman" title="Pas satu halaman"
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded-md hover:bg-purple-50 dark:hover:bg-purple-900/50",
                      zoom === 0 && "bg-purple-100 dark:bg-purple-900",
                    )}
                    onClick={() => setZoom(0)}>
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <span className="ml-auto flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                {rendering ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" /> : <FileText className="h-3.5 w-3.5 shrink-0" />}
                <span className="truncate">{tab === "sertifikat" ? (target.sertifikatFileId ? namaFileSertifikat(target) : "Belum ada sertifikat") : fileName}</span>
              </span>
            </div>

            {tab === "sertifikat" ? (
              <div className="relative flex min-h-0 flex-1 bg-gradient-to-br from-purple-50 via-slate-50 to-indigo-50 p-3 sm:p-4 dark:from-purple-950/30 dark:via-slate-950 dark:to-indigo-950/30">
                {!target.sertifikatFileId || sertifikatUrl === null ? (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
                    <Award className="h-10 w-10 text-purple-300" />
                    Belum ada file sertifikat untuk data ini.
                    <span className="text-xs">Upload lewat kolom Sertifikat di tabel CRM Data.</span>
                  </div>
                ) : sertifikatUrl ? (
                  <iframe
                    key={`${sertifikatUrl}-${zoom}`}
                    src={`${sertifikatUrl}#toolbar=0&navpanes=0&${zoom === 0 ? "view=Fit" : `zoom=${zoom}`}`}
                    title={`Sertifikat ${target.namaPerusahaan}`}
                    className="block h-[75vh] w-full rounded-md bg-white shadow-xl shadow-purple-900/10 ring-1 ring-purple-100 lg:h-full dark:ring-purple-900"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Memuat sertifikat…
                  </div>
                )}
              </div>
            ) : tab === "pdf" ? (
              <div className="relative flex min-h-0 flex-1 bg-gradient-to-br from-purple-50 via-slate-50 to-indigo-50 p-3 sm:p-4 dark:from-purple-950/30 dark:via-slate-950 dark:to-indigo-950/30">
                {pdfUrl ? (
                  // key memaksa viewer memuat ulang supaya parameter zoom dipakai.
                  <iframe
                    key={`${pdfUrl}-${zoom}`}
                    src={`${pdfUrl}#toolbar=0&navpanes=0&${zoom === 0 ? "view=Fit" : `zoom=${zoom}`}`}
                    title="Preview surat suspend"
                    className="block h-[75vh] w-full rounded-md bg-white shadow-xl shadow-purple-900/10 ring-1 ring-purple-100 lg:h-full dark:ring-purple-900"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Menyiapkan preview…
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto bg-[#efeae2] p-4 sm:p-6 dark:bg-[#0b141a]">
                <div className="ml-auto max-w-md space-y-0 rounded-2xl rounded-tr-sm bg-[#d9fdd3] p-1.5 shadow-sm dark:bg-[#005c4b]">
                  <div className="flex items-center gap-3 rounded-xl bg-black/5 px-3 py-2.5 dark:bg-white/10">
                    <span className="flex h-9 w-8 shrink-0 items-center justify-center rounded bg-red-500 text-[9px] font-bold text-white">PDF</span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">{fileName}</span>
                      <span className="block text-[11px] text-gray-600 dark:text-gray-300">1 halaman · PDF</span>
                    </span>
                  </div>
                  <div className="whitespace-pre-wrap px-2 pb-1 pt-2 text-sm leading-relaxed text-gray-900 dark:text-gray-100">
                    {renderWaPreview(pesan)}
                  </div>
                  <div className="px-2 pb-1 text-[11px] text-gray-500 dark:text-gray-300">PT TSI Sertifikasi Internasional</div>
                  <div className="mt-1 flex items-center justify-center gap-1.5 border-t border-black/10 py-2 text-sm font-medium text-[#027eb5] dark:border-white/10 dark:text-[#53bdeb]">
                    <ListChecks className="h-4 w-4" /> Konfirmasi Lanjut
                  </div>
                </div>
                <p className="mt-3 text-center text-[11px] text-gray-500 dark:text-gray-400">
                  Preview template <span className="font-mono">surat_suspend_crm</span> — jawaban Lanjut → PROSES, Tidak Lanjut → LOSS
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-purple-100 bg-white/90 px-5 py-3 backdrop-blur sm:px-8 dark:border-purple-900/60 dark:bg-background/90">
          <div className="mr-auto min-w-0 text-xs">
            {missing.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Belum lengkap: {missing.join(", ")}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-purple-700 dark:text-purple-300">
                <CheckCircle2 className="h-3.5 w-3.5" /> Siap dikirim ke {phone || "—"}
              </span>
            )}
          </div>
          <Button variant="ghost" onClick={onClose} disabled={sending}>Batal</Button>
          <Button variant="outline" className="border-purple-200 text-purple-700 hover:bg-purple-50 hover:text-purple-800 dark:border-purple-800 dark:text-purple-200 dark:hover:bg-purple-950/40" onClick={handleDownload} disabled={sending}>
            <Download className="mr-2 h-4 w-4" /> Download
          </Button>
          <Button className="bg-gradient-to-r from-purple-600 to-purple-700 text-white shadow-md shadow-purple-500/25 hover:from-purple-700 hover:to-purple-800" onClick={handleSend}
            disabled={sending || missing.length > 0 || !phone}>
            {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <WhatsAppIcon className="mr-2 h-4 w-4" />}
            {sending ? "Mengirim…" : "Kirim via WhatsApp"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
