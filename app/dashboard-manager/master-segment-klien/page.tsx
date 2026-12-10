"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { Id } from '@/convex/_generated/dataModel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Filter,
  Columns3,
  Loader2,
  Save,
  X,
  Layers,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

type ColumnKey = 'kode' | 'nama' | 'deskripsi';

interface Segment {
  _id: Id<'masterSegmentKlien'>;
  kode: string;
  nama: string;
  deskripsi?: string;
}

const COLUMNS: { key: ColumnKey; label: string }[] = [
  { key: 'kode', label: 'Kode' },
  { key: 'nama', label: 'Nama Segment' },
  { key: 'deskripsi', label: 'Deskripsi' },
];

const EMPTY_FORM = { kode: '', nama: '', deskripsi: '' };

const getValue = (s: Segment, key: ColumnKey) => (key === 'deskripsi' ? s.deskripsi || '' : s[key]);

export default function MasterSegmentKlienPage() {
  const segments = useQuery(api.masterSegmentKlien.getSegments) as Segment[] | undefined;
  const addSegment = useMutation(api.masterSegmentKlien.addSegment);
  const updateSegment = useMutation(api.masterSegmentKlien.updateSegment);
  const deleteSegment = useMutation(api.masterSegmentKlien.deleteSegment);

  const [search, setSearch] = useState('');
  const [columnFilters, setColumnFilters] = useState<Record<ColumnKey, string[]>>({ kode: [], nama: [], deskripsi: [] });
  const [visibleColumns, setVisibleColumns] = useState<Record<ColumnKey, boolean>>({ kode: true, nama: true, deskripsi: true });

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Segment | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Segment | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loading = segments === undefined;

  // Nilai unik per kolom untuk pilihan filter header
  const columnOptions = useMemo(() => {
    const result = { kode: [], nama: [], deskripsi: [] } as Record<ColumnKey, string[]>;
    if (!segments) return result;
    (Object.keys(result) as ColumnKey[]).forEach((key) => {
      result[key] = Array.from(new Set(segments.map((s) => getValue(s, key)))).sort((x, y) =>
        x.localeCompare(y)
      );
    });
    return result;
  }, [segments]);

  const filtered = useMemo(() => {
    if (!segments) return [];
    const q = search.trim().toLowerCase();
    return segments.filter((s) => {
      const values: Record<ColumnKey, string> = {
        kode: s.kode.toLowerCase(),
        nama: s.nama.toLowerCase(),
        deskripsi: (s.deskripsi || '').toLowerCase(),
      };
      if (q && !Object.values(values).some((v) => v.includes(q))) return false;
      return (Object.keys(columnFilters) as ColumnKey[]).every((key) => {
        const selected = columnFilters[key];
        return selected.length === 0 || selected.includes(getValue(s, key));
      });
    });
  }, [segments, search, columnFilters]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, columnFilters, itemsPerPage]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginated = filtered.slice(startIndex, startIndex + itemsPerPage);
  const shownColumns = COLUMNS.filter((c) => visibleColumns[c.key]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (seg: Segment) => {
    setEditing(seg);
    setForm({ kode: seg.kode, nama: seg.nama, deskripsi: seg.deskripsi || '' });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.kode.trim() || !form.nama.trim()) {
      toast.error('Kode dan Nama Segment wajib diisi');
      return;
    }
    setSaving(true);
    try {
      const result = editing
        ? await updateSegment({ id: editing._id, ...form })
        : await addSegment(form);
      if (result.success) {
        toast.success(result.message);
        setDialogOpen(false);
      } else {
        toast.error(result.message);
      }
    } catch (error) {
      console.error(error);
      toast.error('Terjadi kesalahan saat menyimpan data');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const result = await deleteSegment({ id: deleteTarget._id });
      if (result.success) toast.success(result.message);
      else toast.error(result.message);
    } catch (error) {
      console.error(error);
      toast.error('Gagal menghapus segment');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const renderCell = (seg: Segment, key: ColumnKey) => {
    if (key === 'kode') return <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">{seg.kode}</span>;
    if (key === 'nama') return <span className="font-medium">{seg.nama}</span>;
    return <span className="text-slate-600 dark:text-slate-400">{seg.deskripsi || '-'}</span>;
  };

  return (
    <div className="space-y-6 p-4 sm:p-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg">
          <Layers className="w-6 h-6 text-white" />
        </div>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Master Data</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Kelola data master segment klien (Total: {segments?.length ?? 0})
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 border-b border-slate-200 dark:border-slate-700">
          <div className="relative w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              placeholder="Cari data..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex items-center gap-2 justify-end">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="cursor-pointer">
                  <Columns3 className="w-4 h-4 mr-2" />
                  Columns
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Tampilkan Kolom</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {COLUMNS.map((c) => (
                  <DropdownMenuCheckboxItem
                    key={c.key}
                    checked={visibleColumns[c.key]}
                    onCheckedChange={(checked) =>
                      setVisibleColumns((prev) => {
                        const next = { ...prev, [c.key]: !!checked };
                        // minimal satu kolom tetap tampil
                        return Object.values(next).some(Boolean) ? next : prev;
                      })
                    }
                  >
                    {c.label}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button onClick={openAdd} className="bg-purple-600 hover:bg-purple-700 text-white cursor-pointer">
              <Plus className="w-4 h-4 mr-2" />
              Tambah Data
            </Button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50 dark:bg-slate-900">
                <TableHead className="w-[60px] text-center">No</TableHead>
                {shownColumns.map((c) => (
                  <TableHead key={c.key} className={c.key === 'kode' ? 'w-[140px]' : undefined}>
                    <div className="flex items-center gap-1.5">
                      {c.label}
                      <ColumnFilter
                        label={c.label}
                        options={columnOptions[c.key]}
                        selected={columnFilters[c.key]}
                        onChange={(values) => setColumnFilters((prev) => ({ ...prev, [c.key]: values }))}
                      />
                    </div>
                  </TableHead>
                ))}
                <TableHead className="text-right w-[120px]">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={shownColumns.length + 2} className="text-center py-12">
                    <Loader2 className="w-8 h-8 animate-spin mx-auto text-purple-600 mb-2" />
                    <span className="text-slate-600 dark:text-slate-400">Memuat data...</span>
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={shownColumns.length + 2} className="text-center py-12">
                    <Layers className="w-14 h-14 text-slate-300 mx-auto mb-3" />
                    <p className="text-slate-600 dark:text-slate-400 font-medium mb-3">
                      {segments && segments.length > 0
                        ? 'Tidak ada data yang cocok dengan pencarian'
                        : 'Belum ada data segment klien'}
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                paginated.map((seg, index) => (
                  <TableRow key={seg._id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                    <TableCell className="text-center text-slate-500 dark:text-slate-400">
                      {startIndex + index + 1}
                    </TableCell>
                    {shownColumns.map((c) => (
                      <TableCell key={c.key} className="whitespace-normal">
                        {renderCell(seg, c.key)}
                      </TableCell>
                    ))}
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEdit(seg)}
                          className="cursor-pointer hover:bg-blue-50 hover:text-blue-600"
                          aria-label={`Edit ${seg.nama}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteTarget(seg)}
                          className="cursor-pointer text-red-500 hover:bg-red-50 hover:text-red-600"
                          aria-label={`Hapus ${seg.nama}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        {filtered.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 border-t border-slate-200 dark:border-slate-700">
            <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
              <span>Tampilkan</span>
              <Select value={itemsPerPage.toString()} onValueChange={(v) => setItemsPerPage(parseInt(v))}>
                <SelectTrigger className="w-[80px] h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="25">25</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                </SelectContent>
              </Select>
              <span>
                {startIndex + 1}–{Math.min(startIndex + itemsPerPage, filtered.length)} dari {filtered.length} data
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => p - 1)}
                disabled={currentPage === 1}
                className="cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <span className="text-sm text-slate-600 dark:text-slate-400">
                {currentPage} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => p + 1)}
                disabled={currentPage === totalPages}
                className="cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">
              {editing ? 'Edit Segment Klien' : 'Tambah Segment Klien'}
            </DialogTitle>
            <DialogDescription>
              {editing ? 'Ubah data segment klien' : 'Tambahkan segment klien baru ke master data'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label className="text-sm font-semibold">
                Kode <span className="text-red-500">*</span>
              </Label>
              <Input
                value={form.kode}
                onChange={(e) => setForm({ ...form, kode: e.target.value.toUpperCase() })}
                placeholder="Contoh: SUP"
                maxLength={10}
                className="font-mono uppercase"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-semibold">
                Nama Segment <span className="text-red-500">*</span>
              </Label>
              <Input
                value={form.nama}
                onChange={(e) => setForm({ ...form, nama: e.target.value })}
                placeholder="Contoh: Supply Chain"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-semibold">Deskripsi</Label>
              <Textarea
                value={form.deskripsi}
                onChange={(e) => setForm({ ...form, deskripsi: e.target.value })}
                placeholder="Contoh: Sector logistics dan supply chain management"
                rows={3}
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t">
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving} className="cursor-pointer">
              <X className="w-4 h-4 mr-2" />
              Batal
            </Button>
            <Button onClick={handleSave} disabled={saving} className="bg-purple-600 hover:bg-purple-700 text-white cursor-pointer">
              {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              {saving ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && !deleting && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Konfirmasi Hapus</DialogTitle>
            <DialogDescription>
              Hapus segment <strong>{deleteTarget?.nama}</strong> ({deleteTarget?.kode})? Tindakan ini tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting} className="cursor-pointer">
              Batal
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting} className="cursor-pointer">
              {deleting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Hapus
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface ColumnFilterProps {
  label: string;
  options: string[];
  selected: string[];
  onChange: (values: string[]) => void;
}

function ColumnFilter({ label, options, selected, onChange }: ColumnFilterProps) {
  const [query, setQuery] = useState('');
  const visible = options.filter((o) => (o || '(Kosong)').toLowerCase().includes(query.trim().toLowerCase()));
  const allVisibleChecked = visible.length > 0 && visible.every((o) => selected.includes(o));

  const toggle = (value: string) =>
    onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]);

  const toggleAllVisible = () =>
    onChange(
      allVisibleChecked
        ? selected.filter((v) => !visible.includes(v))
        : Array.from(new Set([...selected, ...visible]))
    );

  return (
    <Popover onOpenChange={(open) => !open && setQuery('')}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={`relative p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer ${
            selected.length ? 'text-purple-600' : 'text-slate-500'
          }`}
          aria-label={`Filter ${label}`}
        >
          <Filter className="w-3.5 h-3.5" fill={selected.length ? 'currentColor' : 'none'} />
          {selected.length > 0 && (
            <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-purple-600 text-white text-[10px] leading-4 text-center">
              {selected.length}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-0">
        <div className="p-3 border-b space-y-2">
          <Label className="text-xs">Filter {label}</Label>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <Input
              autoFocus
              placeholder={`Cari ${label.toLowerCase()}...`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8 pl-8 text-sm"
            />
          </div>
        </div>
        <div className="max-h-64 overflow-y-auto p-1">
          {visible.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-4">Tidak ada hasil</p>
          ) : (
            <>
              <label className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer text-sm font-medium">
                <Checkbox checked={allVisibleChecked} onCheckedChange={toggleAllVisible} />
                Pilih semua{query ? ' (hasil pencarian)' : ''}
              </label>
              {visible.map((o) => (
                <label
                  key={o || '__empty__'}
                  className="flex items-start gap-2 px-2 py-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer text-sm"
                >
                  <Checkbox className="mt-0.5" checked={selected.includes(o)} onCheckedChange={() => toggle(o)} />
                  <span className={o ? '' : 'italic text-slate-500'}>{o || '(Kosong)'}</span>
                </label>
              ))}
            </>
          )}
        </div>
        <div className="flex items-center justify-between p-2 border-t text-xs text-slate-500">
          <span>{selected.length ? `${selected.length} dipilih` : 'Semua ditampilkan'}</span>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 cursor-pointer"
            disabled={selected.length === 0}
            onClick={() => onChange([])}
          >
            Reset
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
