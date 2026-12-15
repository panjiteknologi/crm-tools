"use client";

import { useEffect } from 'react';
import { usePaginatedQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import type { CrmTarget } from '@/lib/crm-types';

const PAGE_SIZE = 500;

// Jumlah data terakhir yang berhasil dimuat, dipakai sebagai perkiraan total
// untuk progress bar loading (tabel tidak punya query count yang murah).
const LAST_TOTAL_KEY = 'crm_targets_last_total';

export function getLastCrmTargetsTotal(): number | undefined {
  if (typeof window === 'undefined') return undefined;
  const n = Number(localStorage.getItem(LAST_TOTAL_KEY));
  return n > 0 ? n : undefined;
}

export interface CrmTargetsLoad {
  /** Seluruh data, atau undefined selama masih memuat */
  data: CrmTarget[] | undefined;
  /** Jumlah baris yang sudah termuat sejauh ini */
  loaded: number;
}

function useAllPages(query: typeof api.crmTargets.getCrmTargetsPaginated | typeof api.crmTargets.getCrmTargetsLitePaginated): CrmTargetsLoad {
  const { results, status, loadMore } = usePaginatedQuery(query, {}, { initialNumItems: PAGE_SIZE });

  useEffect(() => {
    if (status === 'CanLoadMore') loadMore(PAGE_SIZE);
  }, [status, loadMore]);

  const done = status === 'Exhausted';

  useEffect(() => {
    if (done && results.length > 0) {
      try { localStorage.setItem(LAST_TOTAL_KEY, String(results.length)); } catch {}
    }
  }, [done, results.length]);

  // LoadingMore juga dianggap belum selesai: sebelumnya data parsial sempat
  // ditampilkan sehingga angka dashboard berkedip salah di awal.
  return {
    data: done ? (results as unknown as CrmTarget[]) : undefined,
    loaded: results.length,
  };
}

// Loads the entire crmTargets table by paging through getCrmTargetsPaginated,
// since a single .collect() query exceeds Convex's 16MB per-execution read limit.
export function useAllCrmTargetsWithProgress(): CrmTargetsLoad {
  return useAllPages(api.crmTargets.getCrmTargetsPaginated);
}

export function useAllCrmTargets(): CrmTarget[] | undefined {
  return useAllCrmTargetsWithProgress().data;
}

// Sama seperti useAllCrmTargets (seluruh data, jadi pencarian & filter tetap
// mencakup semua baris), tapi tanpa foto bukti kunjungan yang memakan ~80%
// ukuran data. Tiap baris membawa hasFotoBukti; fotonya diambil per baris
// lewat api.crmTargets.getCrmTargetFoto saat dibutuhkan.
export function useAllCrmTargetsLiteWithProgress(): CrmTargetsLoad {
  return useAllPages(api.crmTargets.getCrmTargetsLitePaginated);
}

export function useAllCrmTargetsLite(): CrmTarget[] | undefined {
  return useAllCrmTargetsLiteWithProgress().data;
}
