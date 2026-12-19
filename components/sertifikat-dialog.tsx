"use client";

import React, { useCallback, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { Award, Download, ExternalLink, Loader2, RefreshCw, Trash2, Upload } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { CrmTarget } from "@/lib/crm-types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const MAX_MB = 20;

/** Konvensi nama file: "<nomorSertifikat> <namaPerusahaan>.pdf". */
export function namaFileSertifikat(t: Pick<CrmTarget, "nomorSertifikat" | "namaPerusahaan">): string {
  const nama = [t.nomorSertifikat, t.namaPerusahaan]
    .map((s) => (s ?? "").trim().replace(/\s+/g, " "))
    .filter(Boolean)
    .join(" ")
    .replace(/[\\/:*?"<>|]+/g, "-");
  return `${nama || "Sertifikat"}.pdf`;
}

/** Upload PDF sertifikat ke Convex Storage lalu tempelkan ke data CRM. */
export function useUploadSertifikat() {
  const generateUploadUrl = useMutation(api.sertifikat.generateUploadUrl);
  const attach = useMutation(api.sertifikat.attach);
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const upload = useCallback(async (target: CrmTarget, file: File) => {
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
      toast.error("Sertifikat harus file PDF");
      return false;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      toast.error(`Ukuran file maksimal ${MAX_MB} MB`);
      return false;
    }
    setUploadingId(target._id);
    try {
      const url = await generateUploadUrl();
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/pdf" }, body: file });
      if (!res.ok) throw new Error(`Upload gagal (${res.status})`);
      const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
      await attach({ id: target._id as Id<"crmTargets">, storageId });
      toast.success("Sertifikat tersimpan", { description: target.namaPerusahaan });
      return true;
    } catch (e) {
      toast.error("Gagal upload sertifikat", { description: e instanceof Error ? e.message : String(e) });
      return false;
    } finally {
      setUploadingId(null);
    }
  }, [generateUploadUrl, attach]);

  return { upload, uploadingId };
}

/** Tombol pilih file tersembunyi — panggil `open(target)` untuk memilih PDF. */
export function useSertifikatPicker(onPicked: (target: CrmTarget, file: File) => void) {
  const inputRef = useRef<HTMLInputElement>(null);
  const targetRef = useRef<CrmTarget | null>(null);
  const open = useCallback((target: CrmTarget) => {
    targetRef.current = target;
    inputRef.current?.click();
  }, []);
  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="application/pdf,.pdf"
      className="hidden"
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file && targetRef.current) onPicked(targetRef.current, file);
      }}
    />
  );
  return { open, input };
}

export function SertifikatDialog({
  target,
  canEdit,
  onClose,
}: {
  target: CrmTarget;
  canEdit?: boolean;
  onClose: () => void;
}) {
  const url = useQuery(api.sertifikat.getUrl, { id: target._id as Id<"crmTargets"> });
  const remove = useMutation(api.sertifikat.remove);
  const { upload, uploadingId } = useUploadSertifikat();
  const picker = useSertifikatPicker((t, f) => void upload(t, f));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileName = namaFileSertifikat(target);
  const uploading = uploadingId === target._id;

  const handleDownload = async () => {
    if (!url) return;
    setBusy(true);
    try {
      const blob = await (await fetch(url)).blob();
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (e) {
      toast.error("Gagal mengunduh", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await remove({ id: target._id as Id<"crmTargets"> });
      toast.success("Sertifikat dihapus");
      onClose();
    } catch (e) {
      toast.error("Gagal menghapus", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !uploading && onClose()}>
      <DialogContent className="!fixed !inset-0 !top-0 !left-0 !translate-x-0 !translate-y-0 !w-screen !max-w-none !h-[100dvh] !max-h-none !rounded-none !border-0 flex flex-col gap-0 overflow-hidden p-0">
        {picker.input}
        <DialogHeader className="shrink-0 border-b border-purple-100 bg-gradient-to-r from-purple-400 via-purple-100 to-white px-5 py-4 text-left sm:px-8 dark:border-purple-800 dark:from-purple-900 dark:via-purple-800 dark:to-indigo-900">
          <div className="flex items-center gap-3 pr-8">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-purple-700 text-white shadow-md shadow-purple-500/30">
              <Award className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-base font-bold tracking-tight text-purple-900 sm:text-lg dark:text-white">
                Sertifikat
              </DialogTitle>
              <DialogDescription className="truncate text-sm font-medium text-purple-700 dark:text-purple-200">
                {target.namaPerusahaan}
                {target.nomorSertifikat ? ` · ${target.nomorSertifikat}` : ""}
                {target.std ? ` · ${target.std}` : ""}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="relative flex min-h-0 flex-1 bg-gradient-to-br from-purple-50 via-slate-50 to-indigo-50 p-3 sm:p-4 dark:from-purple-950/30 dark:via-slate-950 dark:to-indigo-950/30">
          {url === undefined || uploading ? (
            <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> {uploading ? "Mengunggah sertifikat…" : "Memuat sertifikat…"}
            </div>
          ) : url ? (
            <iframe
              key={url}
              src={`${url}#navpanes=0&zoom=75`}
              title={`Sertifikat ${target.namaPerusahaan}`}
              className="block h-full w-full rounded-md bg-white shadow-xl shadow-purple-900/10 ring-1 ring-purple-100 dark:ring-purple-900"
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
              <Award className="h-10 w-10 text-purple-300" />
              <p className="text-sm text-muted-foreground">Belum ada file sertifikat untuk data ini.</p>
              {canEdit && (
                <Button className="bg-gradient-to-r from-purple-600 to-purple-700 text-white" onClick={() => picker.open(target)}>
                  <Upload className="mr-2 h-4 w-4" /> Upload PDF
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-purple-100 bg-white/90 px-5 py-3 backdrop-blur sm:px-8 dark:border-purple-900/60 dark:bg-background/90">
          <span className="mr-auto truncate text-xs text-muted-foreground">{url ? fileName : ""}</span>
          {canEdit && url && (
            confirmDelete ? (
              <>
                <span className="text-xs text-red-600">Hapus file sertifikat ini?</span>
                <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)} disabled={busy}>Tidak</Button>
                <Button variant="destructive" size="sm" onClick={handleDelete} disabled={busy}>
                  {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Trash2 className="mr-1.5 h-3.5 w-3.5" />} Ya, hapus
                </Button>
              </>
            ) : (
              <Button variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => setConfirmDelete(true)} disabled={uploading}>
                <Trash2 className="mr-2 h-4 w-4" /> Hapus
              </Button>
            )
          )}
          {canEdit && url && (
            <Button variant="outline" className="border-purple-200 text-purple-700 hover:bg-purple-50" onClick={() => picker.open(target)} disabled={uploading}>
              <RefreshCw className="mr-2 h-4 w-4" /> Ganti file
            </Button>
          )}
          {url && (
            <>
              <Button variant="outline" className="border-purple-200 text-purple-700 hover:bg-purple-50" asChild>
                <a href={url} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" /> Tab baru</a>
              </Button>
              <Button className="bg-gradient-to-r from-purple-600 to-purple-700 text-white hover:from-purple-700 hover:to-purple-800" onClick={handleDownload} disabled={busy}>
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />} Download
              </Button>
            </>
          )}
          {!url && <Button variant="ghost" onClick={onClose}>Tutup</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
