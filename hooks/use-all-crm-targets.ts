"use client";

import { useEffect } from 'react';
import { usePaginatedQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import type { CrmTarget } from '@/lib/crm-types';

const PAGE_SIZE = 500;

// Loads the entire crmTargets table by paging through getCrmTargetsPaginated,
// since a single .collect() query exceeds Convex's 16MB per-execution read limit.
export function useAllCrmTargets(): CrmTarget[] | undefined {
  const { results, status, loadMore } = usePaginatedQuery(
    api.crmTargets.getCrmTargetsPaginated,
    {},
    { initialNumItems: PAGE_SIZE }
  );

  useEffect(() => {
    if (status === 'CanLoadMore') {
      loadMore(PAGE_SIZE);
    }
  }, [status, loadMore]);

  if (status === 'LoadingFirstPage' || status === 'CanLoadMore') {
    return undefined;
  }

  return results as unknown as CrmTarget[];
}

// Sama seperti useAllCrmTargets (seluruh data, jadi pencarian & filter tetap
// mencakup semua baris), tapi tanpa foto bukti kunjungan yang memakan ~80%
// ukuran data. Tiap baris membawa hasFotoBukti; fotonya diambil per baris
// lewat api.crmTargets.getCrmTargetFoto saat dibutuhkan.
export function useAllCrmTargetsLite(): CrmTarget[] | undefined {
  const { results, status, loadMore } = usePaginatedQuery(
    api.crmTargets.getCrmTargetsLitePaginated,
    {},
    { initialNumItems: PAGE_SIZE }
  );

  useEffect(() => {
    if (status === 'CanLoadMore') {
      loadMore(PAGE_SIZE);
    }
  }, [status, loadMore]);

  if (status === 'LoadingFirstPage' || status === 'CanLoadMore') {
    return undefined;
  }

  return results as unknown as CrmTarget[];
}
