"use client";

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { Id } from '@/convex/_generated/dataModel';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Search, Filter, BarChart3, ChevronDown, ChevronRight, Users, Building2, X, SlidersHorizontal, RotateCcw, ArrowUp, Scissors, TrendingDown, Gift, Wallet, Info, Layers } from 'lucide-react';
import { CrmDataTable } from '@/components/crm-data-table';
import type { CrmTarget } from '@/lib/crm-types';
import indonesiaData from '@/data/indonesia-provinsi-kota.json';
import masterSalesData from '@/data/master-sales.json';
import masterStandarData from '@/data/master-standar.json';
import masterEaCodeData from '@/data/master-ea-code.json';
import masterAlasanData from '@/data/master-alasan.json';
import masterTahapanData from '@/data/master-tahapan.json';
import { ChartCardCrmData } from '@/components/chart-card-crm-data';
import { ChartCardPencapaianMonthly } from '@/components/chart-card-pencapaian-monthly'
import { ChartCardKuadranMonthly } from '@/components/chart-card-kuadran-monthly';
import { ChartCardAssociateMonthly } from '@/components/chart-card-associate-monthly';
import { ChartCardStandarDistribution } from '@/components/chart-card-standar-distribution';
import { ChartCardEaCodeDistribution } from '@/components/chart-card-ea-code-distribution';
import { ChartCardTr } from '@/components/chart-card-tr';
import { ChartCardSegmentDistribution, SegmentChartTypeToggle } from '@/components/chart-card-segment-distribution';
import { useGlobalFilter } from '@/lib/global-filter-context';
import { ChartCardParetoAlasan } from '@/components/chart-card-pareto-alasan';
import { TrenBulananChart } from '@/components/TrenBulananChart';
import { useAllCrmTargetsLiteWithProgress, getLastCrmTargetsTotal } from '@/hooks/use-all-crm-targets';
import { CountingLoader } from '@/components/ui/counting-loader';
import { DashboardSkeleton } from '@/components/dashboard-skeleton';
import { AreaChart, Area, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip, Legend, LabelList } from 'recharts';
import {
  FilterSection,
  FilterDateSection,
  FilterPicCrmSection,
  FilterKategoriProdukSection,
  KategoriProduk,
  FilterSertifikatSection,
  FilterPembayaranSection,
} from '@/components/filters';


// Helper functions to normalize provinsi and kota for flexible matching
// Format Rupiah ringkas untuk angka besar di kartu sempit (M = miliar, Jt = juta): 19.852.453.902 -> "Rp 19,85 M", 278.100.000 -> "Rp 278,1 Jt"
const formatRupiahRingkas = (value: number): string => {
  const v = Math.round(value);
  const abs = Math.abs(v);
  const fmt = (n: number, digits: number) => n.toLocaleString('id-ID', { maximumFractionDigits: digits });
  if (abs >= 1_000_000_000) return `Rp ${fmt(v / 1_000_000_000, 2)} M`;
  if (abs >= 1_000_000) return `Rp ${fmt(v / 1_000_000, 1)} Jt`;
  return `Rp ${v.toLocaleString('id-ID')}`;
};

const normalizeProvinsi = (str: string): string => {
  return str
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ') // multiple spaces to single space
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, '') // remove special chars
    .replace(/\bdki\b/g, 'dki')
    .replace(/\bd\.k\.i\./g, 'dki');
};

const normalizeKota = (str: string): string => {
  return str
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ') // multiple spaces to single space
    .replace(/^kota\s+/i, '') // remove "Kota " prefix
    .replace(/^kabupaten\s+/i, '') // remove "Kabupaten " prefix
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, ''); // remove special chars
};

function PanduanInfo({ title, items, headerFrom = 'from-blue-600', headerTo = 'to-indigo-600' }: {
  title: string;
  items: { label: string; desc: string; color?: 'blue' | 'green' | 'amber' | 'purple' | 'red' | 'gray' | 'teal' }[];
  headerFrom?: string;
  headerTo?: string;
}) {
  const colorMap: Record<string, string> = {
    blue:   'bg-blue-100 text-blue-800',
    green:  'bg-emerald-100 text-emerald-800',
    amber:  'bg-amber-100 text-amber-800',
    purple: 'bg-purple-100 text-purple-800',
    red:    'bg-red-100 text-red-800',
    gray:   'bg-gray-100 text-gray-700',
    teal:   'bg-teal-100 text-teal-800',
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center justify-center h-5 w-5 rounded-full border border-blue-300 bg-blue-50 text-blue-500 hover:bg-blue-500 hover:text-white hover:border-blue-500 transition-all duration-200 flex-shrink-0 shadow-sm"
          title="Lihat Panduan"
        >
          <Info className="h-3 w-3" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0 overflow-hidden shadow-xl rounded-xl" side="bottom" align="start">
        {/* Header */}
        <div className={`bg-gradient-to-r ${headerFrom} ${headerTo} px-4 py-3`}>
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0 shadow-inner">
              <Info className="h-4 w-4 text-white" />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-white text-[13px] leading-tight truncate">{title}</p>
              <p className="text-white/65 text-[10px] mt-0.5 font-medium tracking-wide uppercase">Ketentuan & Sumber Data</p>
            </div>
          </div>
        </div>
        {/* Items */}
        <div className="bg-white dark:bg-gray-950 divide-y divide-gray-100 dark:divide-gray-800">
          {items.map((item, i) => (
            <div key={i}>
              <div className={`w-full px-3 py-1 text-[10px] font-bold tracking-wide uppercase ${colorMap[item.color ?? 'blue']}`}>
                {item.label}
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed px-3 py-1.5">{item.desc}</p>
            </div>
          ))}
        </div>
        {/* Footer */}
        <div className="px-4 py-1.5 bg-gray-50 dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800">
          <p className="text-[10px] text-muted-foreground/60 text-center">⚡ Data diperbarui secara real-time</p>
        </div>
      </PopoverContent>
    </Popover>
  );
}

// Dipakai oleh menu Pencapaian CRM (tanpa lockedStatus) serta menu Suspend dan
// Loss (lockedStatus terisi): tampilan sama persis, hanya filter status dikunci.
export type LockedStatus = 'SUSPEND' | 'LOSS';

export function CrmDashboardView({ lockedStatus }: { lockedStatus?: LockedStatus } = {}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatusState] = useState<string>(lockedStatus ?? 'all');
  // Saat status dikunci (menu Suspend / Loss), perubahan status diabaikan
  const setFilterStatus = (value: string) => { if (!lockedStatus) setFilterStatusState(value); };
  const [filterPicCrm, setFilterPicCrm] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [selectedChartType, setSelectedChartType] = useState<string>('area');
  const [selectedAssociateChartType, setSelectedAssociateChartType] = useState<string>('area');
  const [selectedTopAssociateChartType, setSelectedTopAssociateChartType] = useState<string>('bar');
  const [selectedStandarChartType, setSelectedStandarChartType] = useState<string>('bar');
  const [selectedEaCodeChartType, setSelectedEaCodeChartType] = useState<string>('bar');
  const [selectedTrChartType, setSelectedTrChartType] = useState<string>('bar');
  const [selectedSegmentChartType, setSelectedSegmentChartType] = useState<string>('bar');
  const [activeFilterSheet, setActiveFilterSheet] = useState<string | null>(null);

  // Comprehensive Filters
  const [expandedFilterSections, setExpandedFilterSections] = useState<string[]>(['kategoriProduk', 'date', 'sertifikat', 'pembayaran']);
  const { year: globalYear } = useGlobalFilter();
  const currentYear = new Date().getFullYear().toString();
  const [filterTahun, setFilterTahun] = useState<string>(String(globalYear));

  // Sync filterTahun ke global header year
  React.useEffect(() => { setFilterTahun(String(globalYear)); }, [globalYear]);
  const [filterFromBulanExp, setFilterFromBulanExp] = useState<string>('1');
  const [filterToBulanExp, setFilterToBulanExp] = useState<string>('12');
  const [filterAlasan, setFilterAlasan] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterProvinsi, setFilterProvinsi] = useState<string>('all');
  const [filterKota, setFilterKota] = useState<string>('all');
  const [filterStandar, setFilterStandar] = useState<string>('all');
  const [filterAkreditasi, setFilterAkreditasi] = useState<string>('all');
  const [filterEaCode, setFilterEaCode] = useState<string>('');
  const [filterTahapAudit, setFilterTahapAudit] = useState<string>('all');
  const [filterFromBulanTTD, setFilterFromBulanTTD] = useState<string>('1');
  const [filterToBulanTTD, setFilterToBulanTTD] = useState<string>('12');
  const [filterBulanExpEnabled, setFilterBulanExpEnabled] = useState<boolean>(true);
  const [filterBulanTTDEnabled, setFilterBulanTTDEnabled] = useState<boolean>(true);
  const [filterStatusSertifikatTerbit, setFilterStatusSertifikatTerbit] = useState<string>('all');
  const [filterTermin, setFilterTermin] = useState<string>('all');
  const [filterTipeProduk, setFilterTipeProduk] = useState<string>('all');
  const [filterKategoriProduk, setFilterKategoriProduk] = useState<KategoriProduk>('SEMUA');
  const [filterPicSales, setFilterPicSales] = useState<string>('all');
  const [filterFromKunjungan, setFilterFromKunjungan] = useState<string>('all');
  const [filterToKunjungan, setFilterToKunjungan] = useState<string>('all');
  const [filterStatusKunjungan, setFilterStatusKunjungan] = useState<string>('all');

  // State untuk deferred chart loading
  const [chartsVisible, setChartsVisible] = useState(false);

  // Current logged-in user
  const [currentUser, setCurrentUser] = useState<{ name: string; email: string; role: string; staffId?: string } | null>(null);
  const isStaffUser = currentUser?.role === 'staff';

  // Fetch CRM targets
  // Versi ringan (tanpa foto bukti kunjungan) agar loading jauh lebih cepat
  const { data: crmTargets, loaded: loadedCount } = useAllCrmTargetsLiteWithProgress();
  const [lastTotal] = useState(() => getLastCrmTargetsTotal());
  const allUsers = useQuery(api.auth.getAllUsers);
  const staffUsers = allUsers?.filter(user => user.role === 'staff') || [];

  // Load current user from localStorage dan auto-filter untuk staff
  useEffect(() => {
    try {
      const userData = localStorage.getItem('crm_user');
      if (userData) {
        const parsed = JSON.parse(userData);
        setCurrentUser(parsed);
        if (parsed.role === 'staff' && parsed.name) {
          setFilterPicCrm(parsed.name);
        }
      }
    } catch {}
  }, []);

  // Defer chart loading setelah initial render
  useEffect(() => {
    const timer = setTimeout(() => {
      setChartsVisible(true);
    }, 100); // Delay 100ms setelah initial render
    return () => clearTimeout(timer);
  }, []);

  // Scroll to top function
  const scrollToTop = () => {
    // Scroll the main container div (not window) because layout uses overflow-auto
    const scrollContainer = document.getElementById('main-scroll-container');
    if (scrollContainer) {
      scrollContainer.scrollTo({
        top: 0,
        behavior: 'smooth'
      });
    } else {
      // Fallback to window scroll if container not found
      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      });
    }
  };

  // Filter options - Dynamic from crmTargets data
  const tahunOptions = ['2024', '2025', '2026', '2027', '2028', '2029', '2030', '2031', '2032', '2033', '2034'];
  const bulanOptions = [
    { value: '1', label: 'Januari' },
    { value: '2', label: 'Februari' },
    { value: '3', label: 'Maret' },
    { value: '4', label: 'April' },
    { value: '5', label: 'Mei' },
    { value: '6', label: 'Juni' },
    { value: '7', label: 'Juli' },
    { value: '8', label: 'Agustus' },
    { value: '9', label: 'September' },
    { value: '10', label: 'Oktober' },
    { value: '11', label: 'November' },
    { value: '12', label: 'Desember' },
  ];
  // Get alasan options from master-alasan.json
  const alasanOptions = masterAlasanData.alasan.map((a: any) => a.alasan.trim()).sort();
  // Get standar options from master-standar.json
  const standarOptions = masterStandarData.standar.map((s: any) => s.kode).sort();

  // Get unique produk values for Tipe Produk filter
  const produkOptions = [...new Set(crmTargets?.map(t => t.produk).filter(Boolean) || [])].sort() as string[];

  // Get sales options from master-sales.json
  const salesOptions = masterSalesData.map((sales: any) => sales.nama).sort();

  // Get provinsi options from Indonesia data
  const provinsiOptions = Object.keys(indonesiaData).sort();

  // Get unique provinsi values from actual data (for debugging)
  const provinsiFromData = [...new Set(crmTargets?.map(t => t.provinsi).filter(Boolean) || [])].sort();

  // Get kota options based on selected provinsi from Indonesia data
  const kotaOptions = filterProvinsi !== 'all' && (indonesiaData as any)[filterProvinsi]
    ? [...new Set((indonesiaData as any)[filterProvinsi].kabupaten_kota)].sort() as string[]
    : [];

  // Tahapan Audit - Data loaded from master-tahapan.json
  // Used for filter validation and reference

  // Toggle filter section
  const toggleFilterSection = (section: string) => {
    setExpandedFilterSections(prev =>
      prev.includes(section)
        ? prev.filter(s => s !== section)
        : [...prev, section]
    );
  };

  // Handle items per page change
  const handleItemsPerPageChange = (value: number) => {
    setItemsPerPage(value);
    setCurrentPage(1); // Reset to first page
  };

  // Reset all filters
  const resetAllFilters = () => {
    setFilterTahun(currentYear);
    setFilterFromBulanExp('1');
    setFilterToBulanExp('12');
    // Staff: keep their own filter locked; others reset to 'all'
    setFilterPicCrm(isStaffUser && currentUser?.name ? currentUser.name : 'all');
    setFilterStatus('all');
    setFilterAlasan('all');
    setFilterCategory('all');
    setFilterProvinsi('all');
    setFilterKota('all');
    setFilterStandar('all');
    setFilterAkreditasi('all');
    setFilterEaCode('');
    setFilterTahapAudit('all');
    setFilterFromBulanTTD('1');
    setFilterToBulanTTD('12');
    setFilterBulanExpEnabled(true);
    setFilterBulanTTDEnabled(true);
    setFilterStatusSertifikatTerbit('all');
    setFilterTermin('all');
    setFilterTipeProduk('all');
    setFilterKategoriProduk('SEMUA');
    setFilterPicSales('all');
    setFilterFromKunjungan('all');
    setFilterToKunjungan('all');
    setFilterStatusKunjungan('all');
    setSearchTerm('');
  };

  // Filter and search - OPTIMIZED with useMemo
  const filteredTargets = useMemo(() => {
    if (!crmTargets) return [];

    return crmTargets.filter(target => {
    // Staff users only see their own data
    if (isStaffUser && currentUser?.name) {
      if (target.picCrm !== currentUser.name) return false;
    }

    // Search filter - search across all important fields (optimized order)
    const searchLower = searchTerm.toLowerCase();
    const matchesSearch = searchTerm === '' || (
      (target.namaPerusahaan?.toLowerCase().includes(searchLower)) ||
      (target.sales?.toLowerCase().includes(searchLower)) ||
      (target.picCrm?.toLowerCase().includes(searchLower)) ||
      (target.namaAssociate?.toLowerCase().includes(searchLower)) ||
      (target.status?.toLowerCase().includes(searchLower)) ||
      (target.alasan?.toLowerCase().includes(searchLower)) ||
      (target.produk?.toLowerCase().includes(searchLower)) ||
      (target.provinsi?.toLowerCase().includes(searchLower)) ||
      (target.kota?.toLowerCase().includes(searchLower)) ||
      (target.category?.toLowerCase().includes(searchLower)) ||
      (target.kuadran?.toLowerCase().includes(searchLower)) ||
      (target.directOrAssociate?.toLowerCase().includes(searchLower)) ||
      (target.grup?.toLowerCase().includes(searchLower)) ||
      (target.luarKota?.toLowerCase().includes(searchLower)) ||
      (target.alamat?.toLowerCase().includes(searchLower)) ||
      (target.akreditasi?.toLowerCase().includes(searchLower)) ||
      (target.catAkre?.toLowerCase().includes(searchLower)) ||
      (target.eaCode?.toLowerCase().includes(searchLower)) ||
      (target.std?.toLowerCase().includes(searchLower)) ||
      (target.tahapAudit?.toLowerCase().includes(searchLower)) ||
      (target.terminPembayaran?.toLowerCase().includes(searchLower)) ||
      (target.statusInvoice?.toLowerCase().includes(searchLower)) ||
      (target.statusPembayaran?.toLowerCase().includes(searchLower)) ||
      (target.statusKomisi?.toLowerCase().includes(searchLower)) ||
      (target.statusSertifikat?.toLowerCase().includes(searchLower)) ||
      (target.statusKunjungan?.toLowerCase().includes(searchLower)) ||
      // Date fields (optional, less frequently searched)
      (target.bulanExpDate?.toLowerCase().includes(searchLower)) ||
      (target.iaDate?.toLowerCase().includes(searchLower)) ||
      (target.bulanAuditSebelumnyaSustain?.toLowerCase().includes(searchLower)) ||
      (target.expDate?.toLowerCase().includes(searchLower)) ||
      (target.bulanTtdNotif?.toLowerCase().includes(searchLower)) ||
      (target.bulanAudit?.toLowerCase().includes(searchLower)) ||
      (target.tanggalKunjungan?.toLowerCase().includes(searchLower)) ||
      // Number fields (convert to string)
      (target.hargaKontrak?.toString().includes(searchLower)) ||
      (target.hargaTerupdate?.toString().includes(searchLower)) ||
      (target.trimmingValue?.toString().includes(searchLower)) ||
      (target.lossValue?.toString().includes(searchLower)) ||
      (target.cashback?.toString().includes(searchLower)) ||
      // Other fields
      (target.catatanKunjungan?.toLowerCase().includes(searchLower)) ||
      (target.fotoBuktiKunjungan?.toLowerCase().includes(searchLower))
    );

    // Date section filters
    // For DONE status with bulanTtdNotif, use year from bulanTtdNotif instead of target.tahun
    let matchesTahun = filterTahun === 'all';
    if (!matchesTahun) {
      const isDoneStatus = target.status === 'DONE';
      const hasBulanTtdNotif = target.bulanTtdNotif && target.bulanTtdNotif !== '';

      if (isDoneStatus && hasBulanTtdNotif) {
        // DONE with bulanTtdNotif: use year from bulanTtdNotif
        const ttdDate = new Date(target.bulanTtdNotif!);
        const ttdYear = ttdDate.getFullYear();
        matchesTahun = ttdYear.toString() === filterTahun;
      } else {
        // Other cases: use target.tahun
        matchesTahun = target.tahun === filterTahun;
      }
    }

    let matchesBulanExp = true;
    // Skip Bulan EXP filter for DONE status when Bulan TTD Notif filter is enabled (DONE uses bulanTtdNotif instead)
    // But if Bulan TTD Notif filter is disabled, apply Bulan EXP filter to DONE status too
    // Also skip if filterBulanExpEnabled is false
    const shouldApplyBulanExpToDone = !filterBulanTTDEnabled; // Apply EXP filter to DONE when TTD filter is disabled
    const isNotDoneStatus = target.status !== 'DONE';
    const shouldFilterExp = (isNotDoneStatus || shouldApplyBulanExpToDone) && filterBulanExpEnabled && (filterFromBulanExp !== 'all' || filterToBulanExp !== 'all');

    if (shouldFilterExp) {
      // Mapping bulan nama ke angka
      const bulanNameToNum: { [key: string]: number } = {
        'januari': 1, 'februari': 2, 'maret': 3, 'april': 4, 'mei': 5, 'juni': 6,
        'juli': 7, 'agustus': 8, 'september': 9, 'oktober': 10, 'november': 11, 'desember': 12,
        'jan': 1, 'feb': 2, 'mar': 3, 'apr': 4, 'may': 5, 'jun': 6,
        'jul': 7, 'aug': 8, 'sep': 9, 'oct': 10, 'nov': 11, 'dec': 12
      };

      // Coba parse sebagai angka dulu, lalu sebagai nama bulan
      let bulanExpNum = 0;
      const bulanExpLower = (target.bulanExpDate || '').toLowerCase().trim();

      if (bulanExpLower) {
        // Cek apakah angka
        const parsedNum = parseInt(bulanExpLower);
        if (!isNaN(parsedNum)) {
          bulanExpNum = parsedNum;
        } else if (bulanNameToNum[bulanExpLower]) {
          // Jika nama bulan
          bulanExpNum = bulanNameToNum[bulanExpLower];
        }
      }

      const fromMonth = filterFromBulanExp !== 'all' ? parseInt(filterFromBulanExp) : 1;
      const toMonth = filterToBulanExp !== 'all' ? parseInt(filterToBulanExp) : 12;

      matchesBulanExp = bulanExpNum > 0 && bulanExpNum >= fromMonth && bulanExpNum <= toMonth;
    }
    // DONE status passes Bulan EXP filter only when Bulan TTD Notif filter is enabled

    // Details section filters
    const matchesPicCrm = filterPicCrm === 'all' || target.picCrm === filterPicCrm;
    const matchesPicSales = filterPicSales === 'all' || target.sales === filterPicSales;
    const matchesStatus = filterStatus === 'all' || target.status === filterStatus;
    const matchesAlasan = filterAlasan === 'all' || target.alasan === filterAlasan;
    const matchesCategory = filterCategory === 'all' || target.category === filterCategory;

    // Provinsi filter - case insensitive with flexible matching
    const matchesProvinsi = filterProvinsi === 'all' ||
      (target.provinsi && normalizeProvinsi(target.provinsi) === normalizeProvinsi(filterProvinsi));

    // Kota filter - case insensitive with flexible matching
    const matchesKota = filterKota === 'all' ||
      (target.kota && normalizeKota(target.kota) === normalizeKota(filterKota));

    // Sertifikat section filters
    const matchesStandar = filterStandar === 'all' || target.std === filterStandar;
    const matchesAkreditasi = filterAkreditasi === 'all' || target.akreditasi === filterAkreditasi;
    const matchesEaCode = filterEaCode === '' || (target.eaCode || '').toLowerCase().includes(filterEaCode.toLowerCase());
    const matchesTahapAudit = filterTahapAudit === 'all' || target.tahapAudit === filterTahapAudit;
    const matchesStatusSertifikat = filterStatusSertifikatTerbit === 'all' || (target.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
    const matchesTermin = filterTermin === 'all' || target.terminPembayaran === filterTermin;

    // Tipe Produk filter
    let matchesTipeProduk = true;
    if (filterTipeProduk !== 'all') {
      const produkUpper = (target.produk || '').toUpperCase();
      if (filterTipeProduk === 'ISO') {
        matchesTipeProduk = produkUpper.includes('ISO');
      } else if (filterTipeProduk === 'SUSTAIN') {
        matchesTipeProduk = produkUpper.includes('ISPO');
      }
    }

    // Kategori Produk filter - filter based on kategori_produk from master-standar.json
    let matchesKategoriProduk = true;
    if (filterKategoriProduk !== 'SEMUA') {
      const stdCode = (target.std || '').trim();
      const standar = masterStandarData.standar.find((s: any) => s.kode === stdCode);
      if (standar) {
        matchesKategoriProduk = standar?.kategori_produk === filterKategoriProduk;
      } else {
        // If std not found in master, exclude it
        matchesKategoriProduk = false;
      }
    }

    let matchesBulanTTD = true;
    // Only apply bulan TTD Notif filter for DONE status and if filterBulanTTDEnabled is true
    const isDoneStatus = target.status === 'DONE';

    if (isDoneStatus && filterBulanTTDEnabled) {
      const ttdDate = target.bulanTtdNotif;
      if (ttdDate) {
        // Data has bulanTtdNotif, check if year and month match the filter
        const dateObj = new Date(ttdDate!);
        const ttdYear = dateObj.getFullYear();
        const ttdMonth = dateObj.getMonth() + 1;

        // Check year match
        const yearMatches = filterTahun === 'all' || ttdYear.toString() === filterTahun;

        if (yearMatches) {
          // Year matches, now check month filter
          if (filterFromBulanTTD !== 'all' || filterToBulanTTD !== 'all') {
            const fromMonth = filterFromBulanTTD !== 'all' ? parseInt(filterFromBulanTTD) : 1;
            const toMonth = filterToBulanTTD !== 'all' ? parseInt(filterToBulanTTD) : 12;
            matchesBulanTTD = ttdMonth >= fromMonth && ttdMonth <= toMonth;
          }
          // If filter is 'all', include all data with bulanTtdNotif (year already matched)
        } else {
          // Year doesn't match
          matchesBulanTTD = false;
        }
      } else {
        // DONE status without bulanTtdNotif should be excluded
        matchesBulanTTD = false;
      }
    }
    // PROSES, SUSPEND, LOSS, WAITING status always pass bulan TTD Notif filter

    // Jadwal Kunjungan section filters
    let matchesKunjungan = true;
    if (filterFromKunjungan !== 'all' || filterToKunjungan !== 'all') {
      const visitDate = target.tanggalKunjungan;
      if (visitDate) {
        const visitMonth = new Date(visitDate!).getMonth() + 1;
        const fromMonth = filterFromKunjungan !== 'all' ? parseInt(filterFromKunjungan) : 1;
        const toMonth = filterToKunjungan !== 'all' ? parseInt(filterToKunjungan) : 12;
        matchesKunjungan = visitMonth >= fromMonth && visitMonth <= toMonth;
      } else {
        matchesKunjungan = false;
      }
    }
    const matchesStatusKunjungan = filterStatusKunjungan === 'all' || target.statusKunjungan === filterStatusKunjungan;

    return matchesSearch && matchesTahun && matchesBulanExp && matchesPicCrm &&
           matchesPicSales && matchesStatus && matchesAlasan && matchesCategory && matchesProvinsi &&
           matchesKota && matchesStandar && matchesAkreditasi && matchesEaCode &&
           matchesTahapAudit && matchesBulanTTD && matchesStatusSertifikat &&
           matchesTermin && matchesTipeProduk && matchesKategoriProduk && matchesKunjungan && matchesStatusKunjungan;
    });
  }, [
    crmTargets,
    searchTerm,
    filterTahun,
    filterFromBulanExp,
    filterToBulanExp,
    filterPicCrm,
    filterPicSales,
    filterStatus,
    filterAlasan,
    filterCategory,
    filterProvinsi,
    filterKota,
    filterStandar,
    filterAkreditasi,
    filterEaCode,
    filterTahapAudit,
    filterFromBulanTTD,
    filterToBulanTTD,
    filterBulanExpEnabled,
    filterBulanTTDEnabled,
    filterStatusSertifikatTerbit,
    filterTermin,
    filterTipeProduk,
    filterKategoriProduk,
    filterFromKunjungan,
    filterToKunjungan,
    filterStatusKunjungan,
    isStaffUser,
    currentUser,
  ]);

  // Data khusus untuk chart Trimming — filter by bulanExpDate ATAU bulanTtdNotif tergantung toggle
  const dataForTrimmingChart = useMemo(() => {
    if (!crmTargets) return [];

    const ALL_MONTH_NAMES = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
    const bulanNameToNum: Record<string, number> = {
      'januari':1,'februari':2,'maret':3,'april':4,'mei':5,'juni':6,
      'juli':7,'agustus':8,'september':9,'oktober':10,'november':11,'desember':12,
    };

    const fromExp = parseInt(filterFromBulanExp) || 1;
    const toExp   = parseInt(filterToBulanExp)   || 12;
    const fromTTD = parseInt(filterFromBulanTTD) || 1;
    const toTTD   = parseInt(filterToBulanTTD)   || 12;

    return crmTargets
      .filter(t => {
        if (t.tahun !== String(globalYear)) return false;
        if (filterStatus !== 'all' && t.status !== filterStatus) return false;
        if (filterTipeProduk !== 'all') {
          const p = (t.produk || '').toUpperCase();
          if (filterTipeProduk === 'ISO' && !p.includes('ISO'))     return false;
          if (filterTipeProduk === 'SUSTAIN' && !p.includes('ISPO')) return false;
        }

        if (filterStandar !== 'all' && t.std !== filterStandar) return false;

        if (filterBulanTTDEnabled) {
          // TTD filter aktif: hanya DONE dengan bulanTtdNotif dalam range
          if (t.status !== 'DONE') return false;
          if (!t.bulanTtdNotif) return false;
          const m = new Date(t.bulanTtdNotif).getMonth() + 1;
          return m >= fromTTD && m <= toTTD;
        }

        if (filterBulanExpEnabled) {
          const raw = (t.bulanExpDate || '').toLowerCase().trim();
          let m = parseInt(raw);
          if (isNaN(m)) m = bulanNameToNum[raw] || 0;
          if (m > 0) return m >= fromExp && m <= toExp;
        }

        return true;
      })
      .map(t => {
        // Saat TTD filter aktif, ganti bulanExpDate dengan bulan TTD agar X-axis chart sesuai
        if (filterBulanTTDEnabled && t.bulanTtdNotif) {
          const mIdx = new Date(t.bulanTtdNotif).getMonth();
          return { ...t, bulanExpDate: ALL_MONTH_NAMES[mIdx] };
        }
        return t;
      });
  }, [
    crmTargets, globalYear, filterStatus, filterTipeProduk, filterStandar,
    filterBulanExpEnabled, filterFromBulanExp, filterToBulanExp,
    filterBulanTTDEnabled, filterFromBulanTTD, filterToBulanTTD,
  ]);

  // Pagination
  const totalPages = Math.ceil(filteredTargets.length / itemsPerPage);

  // Get paginated data
  const paginatedTargets = filteredTargets.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Get unique values for filters - OPTIMIZED with useMemo
  const uniqueStatuses = useMemo(() =>
    [...new Set(crmTargets?.map(t => t.status) || [])].sort(),
    [crmTargets]
  );

  const uniquePicCrms = useMemo(() =>
    [...new Set(crmTargets?.map(t => t.picCrm) || [])].sort(),
    [crmTargets]
  );

  // Calculate lanjutContracts with useMemo for performance
  // Filter: Status DONE, Sertifikat Terbit, Ada bulanTtdNotif, Tahun dari bulanTtdNotif sesuai filter
  const lanjutContracts = useMemo(() => {
    if (!crmTargets) return 0;

    // DEBUG: Group all DONE data
    const allDoneData = crmTargets.filter(t => t.status === 'DONE');

    // Group 1: DONE yang TIDAK punya bulanTtdNotif
    const noBulanTtd = allDoneData.filter(t => !t.bulanTtdNotif || t.bulanTtdNotif === '');
    const totalNoBulanTtd = Math.round(noBulanTtd.reduce((sum, t) => sum + (t.hargaTerupdate || 0), 0));
    
    // Group 2: DONE dengan bulanTtdNotif tapi statusSertifikat BUKAN "Terbit"
    const withBulanTtdNotTerbit = allDoneData.filter(t => {
      const hasBulanTtdNotif = t.bulanTtdNotif && t.bulanTtdNotif !== '';
      const isSertifikatTerbit = (t.statusSertifikat || '').trim().toLowerCase() === 'terbit';
      return hasBulanTtdNotif && !isSertifikatTerbit;
    });
    const totalNotTerbit = Math.round(withBulanTtdNotTerbit.reduce((sum, t) => sum + (t.hargaTerupdate || 0), 0));
    
    

    // Group 3: DONE dengan bulanTtdNotif, statusSertifikat "Terbit", tapi TAHUN TIDAK SESUAI
    const wrongYear = allDoneData.filter(t => {
      const hasBulanTtdNotif = t.bulanTtdNotif && t.bulanTtdNotif !== '';
      const isSertifikatTerbit = (t.statusSertifikat || '').trim().toLowerCase() === 'terbit';
      if (filterTahun !== 'all' && hasBulanTtdNotif && isSertifikatTerbit) {
        const ttdDate = new Date(t.bulanTtdNotif!);
        const ttdYear = ttdDate.getFullYear();
        return ttdYear.toString() !== filterTahun;
      }
      return false;
    });
    const totalWrongYear = Math.round(wrongYear.reduce((sum, t) => sum + (t.hargaTerupdate || 0), 0));

    // Group 4: YANG LOLOS FILTER (Done, Terbit, Ada bulanTtdNotif, Tahun sesuai)
    const doneDataWithTerbit = crmTargets.filter(t => {
      const isDone = t.status === 'DONE';
      const isSertifikatTerbit = (t.statusSertifikat || '').trim().toLowerCase() === 'terbit';
      const hasBulanTtdNotif = t.bulanTtdNotif && t.bulanTtdNotif !== '';

      // Check tahun dari bulanTtdNotif
      let matchesTahun = false;
      if (hasBulanTtdNotif) {
        if (filterTahun === 'all') {
          matchesTahun = true;
        } else {
          const ttdDate = new Date(t.bulanTtdNotif!);
          const ttdYear = ttdDate.getFullYear();
          matchesTahun = ttdYear.toString() === filterTahun;
        }
      }

      return isDone && isSertifikatTerbit && hasBulanTtdNotif && matchesTahun;
    });
    const total = Math.round(doneDataWithTerbit.reduce((sum, t) => sum + (t.hargaTerupdate || 0), 0));

    return total;
  }, [crmTargets, filterTahun]);

  // Helper function to get status badge variant
  const getStatusBadgeVariant = (status: string): "default" | "secondary" | "destructive" | "outline" => {
    const statusUpper = status?.toUpperCase() || '';

    switch (statusUpper) {
      case 'PROSES':
        return 'default';
      case 'DONE':
        return 'secondary';
      case 'LOSS':
        return 'destructive';
      case 'SUSPEND':
        return 'outline';
      default:
        return 'secondary';
    }
  };

  // Helper function to get status badge color
  const getStatusBadgeColor = (status: string): string => {
    const statusUpper = status?.toUpperCase() || '';

    switch (statusUpper) {
      case 'PROSES':
        return 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600';
      case 'DONE':
        return 'bg-green-600 hover:bg-green-700 text-white border-green-600';
      case 'LOSS':
        return 'bg-red-600 hover:bg-red-700 text-white border-red-600';
      case 'SUSPEND':
        return 'bg-orange-500 hover:bg-orange-600 text-white border-orange-500';
      case 'WAITING':
        return 'bg-gray-500 hover:bg-gray-600 text-white border-gray-500';
      case 'DONE':
        return 'bg-purple-600 hover:bg-purple-700 text-white border-purple-600';
      default:
        return 'bg-gray-500 hover:bg-gray-600 text-white border-gray-500';
    }
  };

  // Helper function to get category badge style
  const getCategoryBadgeStyle = (category: string): string => {
    const categoryUpper = category?.toUpperCase() || '';

    switch (categoryUpper) {
      case 'GOLD':
        return 'bg-gradient-to-r from-yellow-400 to-yellow-600 hover:from-yellow-500 hover:to-yellow-700 text-white border-yellow-500 font-semibold shadow-sm';
      case 'SILVER':
        return 'bg-gradient-to-r from-gray-300 to-gray-500 hover:from-gray-400 hover:to-gray-600 text-white border-gray-400 font-semibold shadow-sm';
      case 'BRONZE':
        return 'bg-gradient-to-r from-orange-400 to-orange-700 hover:from-orange-500 hover:to-orange-800 text-white border-orange-600 font-semibold shadow-sm';
      default:
        return 'bg-gray-500 hover:bg-gray-600 text-white border-gray-500';
    }
  };

  // Helper function to get status kunjungan badge style
  const getStatusKunjunganBadgeStyle = (statusKunjungan: string | undefined): string => {
    if (!statusKunjungan) return 'bg-gray-400 hover:bg-gray-500 text-white border-gray-400';

    const statusUpper = statusKunjungan?.toUpperCase() || '';

    switch (statusUpper) {
      case 'VISITED':
        return 'bg-green-600 hover:bg-green-700 text-white border-green-600 font-semibold';
      case 'NOT YET':
        return 'bg-gray-500 hover:bg-gray-600 text-white border-gray-500';
      default:
        return 'bg-gray-500 hover:bg-gray-600 text-white border-gray-500';
    }
  };

  // Format date helper
  const formatDateToDayMonth = (dateString: string | undefined): string => {
    if (!dateString) return '-';

    try {
      const date = new Date(dateString);
      const day = date.getDate();
      const monthNamesIndo = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      const month = monthNamesIndo[date.getMonth()];
      const year = date.getFullYear();
      return `${day} ${month} ${year}`;
    } catch (error) {
      return dateString;
    }
  };

  const formatTanggalKunjungan = (dateString: string | undefined): string => {
    if (!dateString) return '-';

    try {
      const date = new Date(dateString);
      const day = date.getDate();
      const monthNamesIndo = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      const month = monthNamesIndo[date.getMonth()];
      const year = date.getFullYear();
      return `${day} ${month} ${year}`;
    } catch (error) {
      return dateString;
    }
  };

  const formatCurrency = (amount: number): string => {
    if (!amount || isNaN(amount)) return 'Rp 0';
    return `Rp ${amount.toLocaleString('id-ID')}`;
  };

  if (crmTargets === undefined) {
    return (
      <CountingLoader
        className="h-[60vh]"
        loaded={loadedCount}
        total={lastTotal && lastTotal >= loadedCount ? lastTotal : undefined}
      />
    );
  }

  return (
    <div className="min-h-screen">

      {/* MAIN CONTAINER - Left-aligned for better space utilization */}
      <div className="w-full lg:px-6 lg:pl-6 lg:pr-12">
        {/* MAIN CONTENT WRAPPER - Mobile-first with max-width */}
        <div className="lg:flex lg:flex-row gap-6 py-2 lg:py-8 pb-20 lg:pb-8">
      {/* LEFT SIDEBAR - FILTERS */}
      <div className="hidden lg:block lg:w-80 flex-shrink-0">
        <div className="sticky top-6 space-y-4">
          {/* Filter Card */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Filter className="h-5 w-5" />
                  Filters
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={resetAllFilters}
                  className="h-7 text-xs bg-red-600 hover:bg-red-700 cursor-pointer"
                >
                  Reset Filters
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 max-h-[calc(100vh-250px)] overflow-y-auto px-2">
              
              {/* Section Kategori Produk */}
              <FilterSection
                title="Filter Kategori Produk"
                isExpanded={expandedFilterSections.includes('kategoriProduk')}
                onToggle={() => toggleFilterSection('kategoriProduk')}
              >
                <FilterKategoriProdukSection
                  selectedKategori={filterKategoriProduk}
                  onKategoriChange={setFilterKategoriProduk}
                />
              </FilterSection>
              
              {/* Section Details - PIC CRM (hidden for staff) */}
              {!isStaffUser && (
                <FilterSection
                  title="Filter PIC CRM"
                  isExpanded={expandedFilterSections.includes('details')}
                  onToggle={() => toggleFilterSection('details')}
                >
                  <FilterPicCrmSection
                    filterPicCrm={filterPicCrm}
                    setFilterPicCrm={setFilterPicCrm}
                    picCrmOptions={uniquePicCrms}
                  />
                </FilterSection>
              )}

              {/* Section Date */}
              <FilterSection
                title="Filter Date"
                isExpanded={expandedFilterSections.includes('date')}
                onToggle={() => toggleFilterSection('date')}
              >
                <FilterDateSection
                  filterTahun={filterTahun}
                  setFilterTahun={setFilterTahun}
                  filterFromBulanExp={filterFromBulanExp}
                  setFilterFromBulanExp={setFilterFromBulanExp}
                  filterToBulanExp={filterToBulanExp}
                  setFilterToBulanExp={setFilterToBulanExp}
                  filterFromBulanTTD={filterFromBulanTTD}
                  setFilterFromBulanTTD={setFilterFromBulanTTD}
                  filterToBulanTTD={filterToBulanTTD}
                  setFilterToBulanTTD={setFilterToBulanTTD}
                  tahunOptions={tahunOptions}
                  bulanOptions={bulanOptions}
                  filterBulanExpEnabled={filterBulanExpEnabled}
                  setFilterBulanExpEnabled={setFilterBulanExpEnabled}
                  filterBulanTTDEnabled={filterBulanTTDEnabled}
                  setFilterBulanTTDEnabled={setFilterBulanTTDEnabled}
                />
              </FilterSection>

              {/* Section Sertifikat */}
              <FilterSection
                title="Filter Sertifikat"
                isExpanded={expandedFilterSections.includes('sertifikat')}
                onToggle={() => toggleFilterSection('sertifikat')}
              >
                <FilterSertifikatSection
                  filterStandar={filterStandar}
                  setFilterStandar={setFilterStandar}
                  filterAkreditasi={filterAkreditasi}
                  setFilterAkreditasi={setFilterAkreditasi}
                  filterStatusSertifikatTerbit={filterStatusSertifikatTerbit}
                  setFilterStatusSertifikatTerbit={setFilterStatusSertifikatTerbit}
                  filterStatus={filterStatus}
                  setFilterStatus={setFilterStatus}
                  filterAlasan={filterAlasan}
                  setFilterAlasan={setFilterAlasan}
                  standarOptions={standarOptions}
                  alasanOptions={alasanOptions}
                />
              </FilterSection>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* MOBILE FILTERS - Bottom Tab Bar */}
      <div className="lg:hidden">
        {/* Bottom Tab Bar - Aesthetic Purple Gradient Theme */}
        <div className="fixed bottom-0 left-0 right-0 z-50 bg-gradient-to-r from-purple-400 via-purple-300 to-purple-200 backdrop-blur-lg border-t border-purple-400/50 shadow-[0_-4px_12px_rgba(168,85,247,0.25)] lg:hidden safe-area-bottom">
          <div className="flex items-stretch justify-around h-14">
            {/* Kategori Produk */}
            <button
              onClick={() => setActiveFilterSheet(activeFilterSheet === 'kategoriProduk' ? null : 'kategoriProduk')}
              className={`flex flex-col items-center justify-center py-1 px-1 min-w-0 flex-1 relative transition-all duration-200 ${
                activeFilterSheet === 'kategoriProduk'
                  ? 'text-white bg-white/25 backdrop-blur-sm'
                  : 'text-purple-900 hover:bg-white/15'
              }`}
            >
              <div className="relative">
                <BarChart3 className={`h-4 w-4 transition-transform duration-200 ${
                  activeFilterSheet === 'kategoriProduk' ? 'scale-110 text-white' : 'text-purple-800'
                }`} />
                {filterKategoriProduk !== 'SEMUA' && (
                  <span className="absolute -top-0.5 -right-0.5 h-2 w-2 bg-white rounded-full border-2 border-purple-500 animate-pulse"></span>
                )}
              </div>
              <span className={`text-[10px] font-medium leading-tight mt-0.5 ${
                activeFilterSheet === 'kategoriProduk' ? 'text-white' : 'text-purple-900'
              }`}>Kategori</span>
            </button>

            {/* PIC CRM */}
            <button
              onClick={() => setActiveFilterSheet(activeFilterSheet === 'picCrm' ? null : 'picCrm')}
              className={`flex flex-col items-center justify-center py-1 px-1 min-w-0 flex-1 relative transition-all duration-200 ${
                activeFilterSheet === 'picCrm'
                  ? 'text-white bg-white/25 backdrop-blur-sm'
                  : 'text-purple-900 hover:bg-white/15'
              }`}
            >
              <div className="relative">
                <Users className={`h-4 w-4 transition-transform duration-200 ${
                  activeFilterSheet === 'picCrm' ? 'scale-110 text-white' : 'text-purple-800'
                }`} />
                {filterPicCrm !== 'all' && (
                  <span className="absolute -top-0.5 -right-0.5 h-2 w-2 bg-white rounded-full border-2 border-purple-500 animate-pulse"></span>
                )}
              </div>
              <span className={`text-[10px] font-medium leading-tight mt-0.5 ${
                activeFilterSheet === 'picCrm' ? 'text-white' : 'text-purple-900'
              }`}>PIC</span>
            </button>

            {/* Date Filter */}
            <button
              onClick={() => setActiveFilterSheet(activeFilterSheet === 'date' ? null : 'date')}
              className={`flex flex-col items-center justify-center py-1 px-1 min-w-0 flex-1 relative transition-all duration-200 ${
                activeFilterSheet === 'date'
                  ? 'text-white bg-white/25 backdrop-blur-sm'
                  : 'text-purple-900 hover:bg-white/15'
              }`}
            >
              <div className="relative">
                <Filter className={`h-4 w-4 transition-transform duration-200 ${
                  activeFilterSheet === 'date' ? 'scale-110 text-white' : 'text-purple-800'
                }`} />
                {(filterTahun !== 'all' || filterFromBulanExp !== 'all' || filterToBulanExp !== 'all' || filterFromBulanTTD !== '1' || filterToBulanTTD !== '12') && (
                  <span className="absolute -top-0.5 -right-0.5 h-2 w-2 bg-white rounded-full border-2 border-purple-500 animate-pulse"></span>
                )}
              </div>
              <span className={`text-[10px] font-medium leading-tight mt-0.5 ${
                activeFilterSheet === 'date' ? 'text-white' : 'text-purple-900'
              }`}>Date</span>
            </button>

            {/* Sertifikat Filters */}
            <button
              onClick={() => setActiveFilterSheet(activeFilterSheet === 'sertifikat' ? null : 'sertifikat')}
              className={`flex flex-col items-center justify-center py-1 px-1 min-w-0 flex-1 relative transition-all duration-200 ${
                activeFilterSheet === 'sertifikat'
                  ? 'text-white bg-white/25 backdrop-blur-sm'
                  : 'text-purple-900 hover:bg-white/15'
              }`}
            >
              <div className="relative">
                <SlidersHorizontal className={`h-4 w-4 transition-transform duration-200 ${
                  activeFilterSheet === 'sertifikat' ? 'scale-110 text-white' : 'text-purple-800'
                }`} />
                {(filterStandar !== 'all' || filterAkreditasi !== 'all' || filterStatusSertifikatTerbit !== 'all' || filterStatus !== 'all' || filterAlasan !== 'all') && (
                  <span className="absolute -top-0.5 -right-0.5 h-2 w-2 bg-white rounded-full border-2 border-purple-500 animate-pulse"></span>
                )}
              </div>
              <span className={`text-[10px] font-medium leading-tight mt-0.5 ${
                activeFilterSheet === 'sertifikat' ? 'text-white' : 'text-purple-900'
              }`}>Sertifikat</span>
            </button>

            {/* Reset */}
            <button
              onClick={() => {
                resetAllFilters();
                setActiveFilterSheet(null);
              }}
              className="flex flex-col items-center justify-center py-1 px-1 min-w-0 flex-1 text-purple-900 hover:bg-white/15 transition-colors"
            >
              <RotateCcw className="h-4 w-4 text-purple-800" />
              <span className="text-[10px] font-medium leading-tight mt-0.5 text-purple-900">Reset</span>
            </button>
          </div>
        </div>

        {/* Action Sheet Overlay - Modern Bottom Sheet */}
        {activeFilterSheet && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden animate-in fade-in duration-200"
              onClick={() => setActiveFilterSheet(null)}
            />
            <div
              className="fixed bottom-[56px] left-0 right-0 z-50 bg-background lg:hidden rounded-t-2xl shadow-2xl max-h-[75vh] overflow-hidden animate-in slide-in-from-bottom-10 duration-300 ease-out"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Handle Bar & Header */}
              <div className="flex flex-col sticky top-0 bg-background z-10 border-b border-border/50">
                <div className="flex justify-center py-2">
                  <div className="w-10 h-1 bg-muted-foreground/40 rounded-full"></div>
                </div>
                <div className="flex items-center justify-between px-3 pb-2">
                  <h2 className="text-sm font-semibold">
                    {activeFilterSheet === 'date' && 'Date Filters'}
                    {activeFilterSheet === 'kategoriProduk' && 'Kategori Produk Filters'}
                    {activeFilterSheet === 'picCrm' && 'PIC CRM Filters'}
                    {activeFilterSheet === 'sertifikat' && 'Sertifikat Filters'}
                  </h2>
                  <button
                    onClick={() => setActiveFilterSheet(null)}
                    className="p-1.5 rounded-lg hover:bg-muted transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Content */}
              <div className="overflow-y-auto max-h-[calc(75vh-60px)] pb-safe-bottom">

              {/* Kategori Produk Sheet - Sesuai dengan FilterKategoriProdukSection di desktop */}
              {activeFilterSheet === 'kategoriProduk' && (
                <div className="p-4 space-y-3">
                  <div>
                    <Label className="mb-2 block text-sm font-semibold">Kategori Produk</Label>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { value: 'SEMUA', label: 'Semua', color: 'bg-gray-100 hover:bg-gray-200 text-gray-700 border-gray-300' },
                        { value: 'ISO', label: 'ISO', color: 'bg-blue-100 hover:bg-blue-200 text-blue-700 border-blue-300' },
                        { value: 'SUSTAIN', label: 'SUSTAIN', color: 'bg-green-100 hover:bg-green-200 text-green-700 border-green-300' },
                      ].map((kategori) => (
                        <button
                          key={kategori.value}
                          onClick={() => {
                            setFilterKategoriProduk(kategori.value as KategoriProduk);
                            setActiveFilterSheet(null);
                          }}
                          className={`py-2 px-4 rounded-lg text-sm font-medium border-2 transition-all ${
                            filterKategoriProduk === kategori.value
                              ? 'bg-black hover:bg-gray-800 text-white border-black'
                              : kategori.color
                          }`}
                        >
                          {kategori.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Date Filter Sheet */}
              {activeFilterSheet === 'date' && (
                <div className="p-4 space-y-4">
                  <h3 className="text-sm font-semibold mb-3">Filter Date</h3>

                  {/* Tahun */}
                  <div>
                    <Label className="mb-1.5 block text-xs">Tahun</Label>
                    <Select value={filterTahun} onValueChange={setFilterTahun}>
                      <SelectTrigger className="w-full h-10">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Tahun</SelectItem>
                        {tahunOptions.map(tahun => (
                          <SelectItem key={tahun} value={tahun}>{tahun}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* From/To Bulan Exp */}
                  <div className="space-y-2">
                    <Label className="mb-1.5 block text-xs">Bulan Exp Date Range</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="mb-1 block text-[10px] text-muted-foreground">From</Label>
                        <Select value={filterFromBulanExp} onValueChange={setFilterFromBulanExp}>
                          <SelectTrigger className="w-full h-9 text-xs">
                            <SelectValue placeholder="From" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All</SelectItem>
                            {bulanOptions.map(bulan => (
                              <SelectItem key={bulan.value} value={bulan.value}>{bulan.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="mb-1 block text-[10px] text-muted-foreground">To</Label>
                        <Select value={filterToBulanExp} onValueChange={setFilterToBulanExp}>
                          <SelectTrigger className="w-full h-9 text-xs">
                            <SelectValue placeholder="To" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All</SelectItem>
                            {bulanOptions.map(bulan => (
                              <SelectItem key={bulan.value} value={bulan.value}>{bulan.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>

                  {/* From/To Bulan TTD */}
                  <div className="space-y-2">
                    <Label className="mb-1.5 block text-xs">Bulan TTD Range</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="mb-1 block text-[10px] text-muted-foreground">From</Label>
                        <Select value={filterFromBulanTTD} onValueChange={setFilterFromBulanTTD}>
                          <SelectTrigger className="w-full h-9 text-xs">
                            <SelectValue placeholder="From" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All</SelectItem>
                            {bulanOptions.map(bulan => (
                              <SelectItem key={bulan.value} value={bulan.value}>{bulan.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="mb-1 block text-[10px] text-muted-foreground">To</Label>
                        <Select value={filterToBulanTTD} onValueChange={setFilterToBulanTTD}>
                          <SelectTrigger className="w-full h-9 text-xs">
                            <SelectValue placeholder="To" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All</SelectItem>
                            {bulanOptions.map(bulan => (
                              <SelectItem key={bulan.value} value={bulan.value}>{bulan.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => setActiveFilterSheet(null)}
                    className="w-full py-3 bg-primary text-primary-foreground rounded-lg font-medium text-sm mt-2"
                  >
                    Done
                  </button>
                </div>
              )}

              {/* PIC CRM Sheet */}
              {activeFilterSheet === 'picCrm' && (
                <div className="p-4 space-y-2">
                  <h3 className="text-sm font-semibold mb-3">Filter by PIC CRM</h3>
                  <button
                    onClick={() => { setFilterPicCrm('all'); setActiveFilterSheet(null); }}
                    className={`w-full text-left py-3 px-4 rounded-lg font-medium text-sm flex items-center gap-2 ${
                      filterPicCrm === 'all'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted hover:bg-muted/80'
                    }`}
                  >
                    <Users className="h-4 w-4" />
                    All PIC
                  </button>
                  {uniquePicCrms.map((pic) => (
                    <button
                      key={pic}
                      onClick={() => { setFilterPicCrm(pic); setActiveFilterSheet(null); }}
                      className={`w-full text-left py-3 px-4 rounded-lg font-medium text-sm flex items-center gap-2 ${
                        filterPicCrm === pic
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted hover:bg-muted/80'
                      }`}
                    >
                      <div className="w-4 h-4 rounded-full bg-gradient-to-r from-blue-500 to-purple-500"></div>
                      {pic}
                    </button>
                  ))}
                </div>
              )}

              {/* Sertifikat Sheet - Sesuai dengan FilterSertifikatSection di desktop */}
              {activeFilterSheet === 'sertifikat' && (
                <div className="p-4 space-y-4">
                  <h3 className="text-sm font-semibold mb-3">Filter Sertifikat</h3>

                  {/* Status */}
                  <div>
                    <Label className="mb-2 block text-xs">Status</Label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => setFilterStatus('all')}
                        className={`py-2 px-3 rounded-lg text-xs font-medium border-2 ${
                          filterStatus === 'all'
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-gray-100 hover:bg-gray-200 text-gray-700 border-gray-300'
                        }`}
                      >
                        All
                      </button>
                      {['DONE', 'PROSES', 'LOSS', 'SUSPEND', 'WAITING'].map((status) => {
                        let statusColor = '';
                        switch (status) {
                          case 'DONE':
                            statusColor = 'bg-green-100 hover:bg-green-200 text-green-700 border-green-300';
                            break;
                          case 'PROSES':
                            statusColor = 'bg-blue-100 hover:bg-blue-200 text-blue-700 border-blue-300';
                            break;
                          case 'LOSS':
                            statusColor = 'bg-red-100 hover:bg-red-200 text-red-700 border-red-300';
                            break;
                          case 'SUSPEND':
                            statusColor = 'bg-orange-100 hover:bg-orange-200 text-orange-700 border-orange-300';
                            break;
                          case 'WAITING':
                            statusColor = 'bg-gray-100 hover:bg-gray-200 text-gray-700 border-gray-300';
                            break;
                        }
                        return (
                          <button
                            key={status}
                            onClick={() => setFilterStatus(status)}
                            className={`py-2 px-3 rounded-lg text-xs font-medium border-2 ${
                              filterStatus === status
                                ? 'bg-black hover:bg-gray-800 text-white border-black'
                                : statusColor
                            }`}
                          >
                            {status}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Standar */}
                  <div>
                    <Label className="mb-1.5 block text-xs">Standar</Label>
                    <SearchableSelect
                      options={[{ value: 'all', label: 'All Standar' }, ...standarOptions.map(s => ({ value: s, label: s }))]}
                      value={filterStandar}
                      onChange={setFilterStandar}
                      placeholder="All Standar"
                      emptyText="Standar tidak ditemukan"
                      className="w-full h-10"
                    />
                  </div>

                  {/* Akreditasi */}
                  <div>
                    <Label className="mb-2 block text-xs">Akreditasi</Label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => setFilterAkreditasi('all')}
                        className={`py-2 px-3 rounded-lg text-xs font-medium border-2 ${
                          filterAkreditasi === 'all'
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-gray-100 hover:bg-gray-200 text-gray-700 border-gray-300'
                        }`}
                      >
                        All
                      </button>
                      {['KAN', 'NON AKRE'].map((akreditasi) => (
                        <button
                          key={akreditasi}
                          onClick={() => setFilterAkreditasi(akreditasi)}
                          className={`py-2 px-3 rounded-lg text-xs font-medium border-2 ${
                            filterAkreditasi === akreditasi
                              ? 'bg-black hover:bg-gray-800 text-white border-black'
                              : 'bg-gray-100 hover:bg-gray-200 text-gray-700 border-gray-300'
                          }`}
                        >
                          {akreditasi}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Status Sertifikat */}
                  <div>
                    <Label className="mb-2 block text-xs">Status Sertifikat Terbit</Label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => setFilterStatusSertifikatTerbit('all')}
                        className={`py-2 px-3 rounded-lg text-xs font-medium border-2 ${
                          filterStatusSertifikatTerbit === 'all'
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-gray-100 hover:bg-gray-200 text-gray-700 border-gray-300'
                        }`}
                      >
                        All
                      </button>
                      {['Terbit', 'Belum Terbit'].map((status) => (
                        <button
                          key={status}
                          onClick={() => setFilterStatusSertifikatTerbit(status)}
                          className={`py-2 px-3 rounded-lg text-xs font-medium border-2 ${
                            filterStatusSertifikatTerbit === status
                              ? 'bg-black hover:bg-gray-800 text-white border-black'
                              : 'bg-gray-100 hover:bg-gray-200 text-gray-700 border-gray-300'
                          }`}
                        >
                          {status}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Alasan */}
                  <div>
                    <Label className="mb-1.5 block text-xs">Alasan</Label>
                    <Select value={filterAlasan} onValueChange={setFilterAlasan}>
                      <SelectTrigger className="w-full h-10">
                        <SelectValue placeholder="All Alasan" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Alasan</SelectItem>
                        {alasanOptions.map((alasan) => (
                          <SelectItem key={alasan} value={alasan}>{alasan}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <button
                    onClick={() => setActiveFilterSheet(null)}
                    className="w-full py-3 bg-primary text-primary-foreground rounded-lg font-medium text-sm mt-2"
                  >
                    Done
                  </button>
                </div>
              )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* MAIN CONTENT - Mobile-first container */}
      <div className="flex-1 min-w-0 w-full max-w-full overflow-x-hidden space-y-2 sm:space-y-4">
        <div className="w-full max-w-[1800px]">
        {/* Loading State - Show Skeleton */}
        {(crmTargets === undefined || crmTargets === null) && (
          <DashboardSkeleton />
        )}

        {/* Actual Content - Only render when data is loaded */}
        {crmTargets && (
          <>
            {/* Mobile Header - Only visible on mobile */}
            <div className="lg:hidden p-4 mb-1">
              <div className="flex items-center gap-3 mb-2">
                <BarChart3 className="h-6 w-6 text-purple-600" />
                <div className="flex-1">
                  <h1 className="text-xl font-bold text-purple-600 leading-tight">CRM - Tools</h1>
                  <p className="text-sm text-purple-500 font-medium">Dashboard Pencapaian</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-purple-500 text-xs">
                <span>Real-time Analytics</span>
                <span className="px-2 py-1 bg-purple-100 rounded-lg">
                  {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
              </div>
            </div>

            {/* Header - Desktop Only */}
            <div className="hidden lg:flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-4xl font-bold tracking-tight bg-gradient-to-r from-slate-900 via-blue-900 to-indigo-900 bg-clip-text text-transparent">
              {lockedStatus ? `CRM Dashboard ${lockedStatus === 'SUSPEND' ? 'Suspend' : 'Loss'}` : 'CRM Dashboard Pencapaian'}
              {filterTahun !== 'all' && (
                <span className="ml-3 text-lg sm:text-2xl font-semibold text-primary">
                  {filterTahun}
                </span>
              )}
            </h1>
            <p className="text-muted-foreground mt-1">
              {filteredTargets.length} records found
            </p>
          </div>
          {/* Filter Tagline - Desktop Only */}
          <div className="hidden lg:block">
            <div className="flex flex-wrap gap-2 items-center">
              <span className="text-sm text-muted-foreground">Active Filters:</span>

              {/* Tahun */}
              {filterTahun !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  <span className="font-semibold">Tahun:</span> {filterTahun}
                  <X
                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                    onClick={() => setFilterTahun(currentYear)}
                  />
                </Badge>
              )}

              {/* Bulan Exp Range */}
              {(filterFromBulanExp !== 'all' || filterToBulanExp !== 'all') && (
                <Badge variant="secondary" className="gap-1">
                  <span className="font-semibold">Bulan Exp:</span>
                  {filterFromBulanExp !== 'all' ? bulanOptions.find(b => b.value === filterFromBulanExp)?.label : 'All'}
                  {filterFromBulanExp !== 'all' && filterToBulanExp !== 'all' ? ' - ' : ''}
                  {filterToBulanExp !== 'all' ? bulanOptions.find(b => b.value === filterToBulanExp)?.label : ''}
                  <X
                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                    onClick={() => {
                      setFilterFromBulanExp('all');
                      setFilterToBulanExp('all');
                    }}
                  />
                </Badge>
              )}

              {/* Bulan TTD Range */}
              {(filterFromBulanTTD !== '1' || filterToBulanTTD !== '12') && (
                <Badge variant="secondary" className="gap-1">
                  <span className="font-semibold">Bulan TTD:</span>
                  {bulanOptions.find(b => b.value === filterFromBulanTTD)?.label}
                  {filterFromBulanTTD !== filterToBulanTTD ? ` - ${bulanOptions.find(b => b.value === filterToBulanTTD)?.label}` : ''}
                  <X
                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                    onClick={() => {
                      setFilterFromBulanTTD('1');
                      setFilterToBulanTTD('12');
                    }}
                  />
                </Badge>
              )}

              {/* Status */}
              {filterStatus !== 'all' && (
                <Badge
                  variant="secondary"
                  className={`${getStatusBadgeColor(filterStatus)} gap-1`}
                >
                  <span className="font-semibold">Status:</span> {filterStatus}
                  {!lockedStatus && (
                    <X
                      className="h-3 w-3 cursor-pointer hover:text-white"
                      onClick={() => setFilterStatus('all')}
                    />
                  )}
                </Badge>
              )}

              {/* PIC CRM */}
              {filterPicCrm !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  <span className="font-semibold">PIC CRM:</span> {filterPicCrm}
                  <X
                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                    onClick={() => setFilterPicCrm('all')}
                  />
                </Badge>
              )}

              {/* PIC Sales */}
              {filterPicSales !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  <span className="font-semibold">Sales:</span> {filterPicSales}
                  <X
                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                    onClick={() => setFilterPicSales('all')}
                  />
                </Badge>
              )}

              {/* Alasan */}
              {filterAlasan !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  <span className="font-semibold">Alasan:</span> {filterAlasan}
                  <X
                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                    onClick={() => setFilterAlasan('all')}
                  />
                </Badge>
              )}

              {/* Category */}
              {filterCategory !== 'all' && (
                <Badge
                  variant="secondary"
                  className={`${getCategoryBadgeStyle(filterCategory)} gap-1`}
                >
                  <span className="font-semibold">Category:</span> {filterCategory}
                  <X
                    className="h-3 w-3 cursor-pointer hover:text-white"
                    onClick={() => setFilterCategory('all')}
                  />
                </Badge>
              )}

              {/* Provinsi */}
              {filterProvinsi !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  <span className="font-semibold">Provinsi:</span> {filterProvinsi}
                  <X
                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                    onClick={() => {
                      setFilterProvinsi('all');
                      setFilterKota('all');
                    }}
                  />
                </Badge>
              )}

              {/* Kota */}
              {filterKota !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  <span className="font-semibold">Kota:</span> {filterKota}
                  <X
                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                    onClick={() => setFilterKota('all')}
                  />
                </Badge>
              )}

              {/* Standar */}
              {filterStandar !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  <span className="font-semibold">Standar:</span> {filterStandar}
                  <X
                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                    onClick={() => setFilterStandar('all')}
                  />
                </Badge>
              )}

              {/* Akreditasi */}
              {filterAkreditasi !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  <span className="font-semibold">Akreditasi:</span> {filterAkreditasi}
                  <X
                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                    onClick={() => setFilterAkreditasi('all')}
                  />
                </Badge>
              )}

              {/* EA Code */}
              {filterEaCode && (
                <Badge variant="secondary" className="gap-1">
                  <span className="font-semibold">EA Code:</span> {filterEaCode}
                  <X
                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                    onClick={() => setFilterEaCode('')}
                  />
                </Badge>
              )}

              {/* Tahap Audit */}
              {filterTahapAudit !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  <span className="font-semibold">Tahap:</span> {filterTahapAudit}
                  <X
                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                    onClick={() => setFilterTahapAudit('all')}
                  />
                </Badge>
              )}

              {/* Status Sertifikat */}
              {filterStatusSertifikatTerbit !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  <span className="font-semibold">Sertifikat:</span> {filterStatusSertifikatTerbit}
                  <X
                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                    onClick={() => setFilterStatusSertifikatTerbit('all')}
                  />
                </Badge>
              )}

              {/* Termin */}
              {filterTermin !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  <span className="font-semibold">Termin:</span> {filterTermin}
                  <X
                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                    onClick={() => setFilterTermin('all')}
                  />
                </Badge>
              )}

              {/* Tipe Produk */}
              {filterTipeProduk !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  <span className="font-semibold">Produk:</span> {filterTipeProduk}
                  <X
                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                    onClick={() => setFilterTipeProduk('all')}
                  />
                </Badge>
              )}

              {/* Reset All Filters Button */}
              {(filterTahun !== 'all' ||
                filterFromBulanExp !== 'all' || filterToBulanExp !== 'all' ||
                filterFromBulanTTD !== 'all' || filterToBulanTTD !== 'all' ||
                filterStatus !== 'all' ||
                filterPicCrm !== 'all' ||
                filterStandar !== 'all' ||
                filterAkreditasi !== 'all' ||
                filterEaCode !== '' ||
                filterTahapAudit !== 'all' ||
                filterStatusSertifikatTerbit !== 'all' ||
                filterTermin !== 'all' ||
                filterTipeProduk !== 'all' ||
                searchTerm !== '') && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={resetAllFilters}
                  className="h-7 text-xs cursor-pointer bg-destructive text-destructive-foreground text-white hover:text-red-500"
                >
                  Reset All
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Total Target Card & PIC CRM Cards - In same row */}
        <div id="pptx-stats" className="grid grid-cols-2 lg:grid-cols-6 gap-2">
          {/* MRC Card - Takes 1 column */}
          {(filterPicCrm === 'all' || filterPicCrm === 'MRC') && (
            <div className="lg:col-span-1 order-1">
              <Card className="relative">
                <CardContent className="p-3">
                  {(() => {
                    // Create base data with ALL filters EXCEPT status (for TARGET calculation)
                    // This ensures TARGET remains constant regardless of status filter
                    const mrcDataBase = (crmTargets || []).filter(target => {
                      // PIC CRM filter
                      const matchesPicCrm = (target.picCrm || '').toUpperCase() === 'MRC';

                      // Search filter
                      const matchesSearch = searchTerm === '' ||
                        target.namaPerusahaan.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        target.sales.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        target.picCrm.toLowerCase().includes(searchTerm.toLowerCase());

                      // Date section filters
                      const matchesTahun = filterTahun === 'all' || target.tahun === filterTahun;

                      let matchesBulanExp = true;
                      const shouldApplyBulanExpToDone = !filterBulanTTDEnabled;
                      const isNotDoneStatus = target.status !== 'DONE';
                      const shouldFilterExp = (isNotDoneStatus || shouldApplyBulanExpToDone) && filterBulanExpEnabled && (filterFromBulanExp !== 'all' || filterToBulanExp !== 'all');

                      if (shouldFilterExp) {
                        const bulanNameToNum: { [key: string]: number } = {
                          'januari': 1, 'februari': 2, 'maret': 3, 'april': 4, 'mei': 5, 'juni': 6,
                          'juli': 7, 'agustus': 8, 'september': 9, 'oktober': 10, 'november': 11, 'desember': 12,
                          'jan': 1, 'feb': 2, 'mar': 3, 'apr': 4, 'may': 5, 'jun': 6,
                          'jul': 7, 'aug': 8, 'sep': 9, 'oct': 10, 'nov': 11, 'dec': 12
                        };

                        let bulanExpNum = 0;
                        const bulanExpLower = (target.bulanExpDate || '').toLowerCase().trim();

                        if (bulanExpLower) {
                          const parsedNum = parseInt(bulanExpLower);
                          if (!isNaN(parsedNum)) {
                            bulanExpNum = parsedNum;
                          } else if (bulanNameToNum[bulanExpLower]) {
                            bulanExpNum = bulanNameToNum[bulanExpLower];
                          }
                        }

                        const fromMonth = filterFromBulanExp !== 'all' ? parseInt(filterFromBulanExp) : 1;
                        const toMonth = filterToBulanExp !== 'all' ? parseInt(filterToBulanExp) : 12;

                        matchesBulanExp = bulanExpNum > 0 && bulanExpNum >= fromMonth && bulanExpNum <= toMonth;
                      }

                      // Details section filters (excluding status)
                      const matchesAlasan = filterAlasan === 'all' || target.alasan === filterAlasan;
                      const matchesCategory = filterCategory === 'all' || target.category === filterCategory;
                      const matchesProvinsi = filterProvinsi === 'all' ||
                        (target.provinsi && normalizeProvinsi(target.provinsi) === normalizeProvinsi(filterProvinsi));
                      const matchesKota = filterKota === 'all' ||
                        (target.kota && normalizeKota(target.kota) === normalizeKota(filterKota));

                      // Sertifikat section filters
                      const matchesStandar = filterStandar === 'all' || target.std === filterStandar;
                      const matchesAkreditasi = filterAkreditasi === 'all' || target.akreditasi === filterAkreditasi;
                      const matchesEaCode = filterEaCode === '' || (target.eaCode || '').toLowerCase().includes(filterEaCode.toLowerCase());
                      const matchesTahapAudit = filterTahapAudit === 'all' || target.tahapAudit === filterTahapAudit;
                      const matchesStatusSertifikat = filterStatusSertifikatTerbit === 'all' || (target.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                      const matchesTermin = filterTermin === 'all' || target.terminPembayaran === filterTermin;

                      // Tipe Produk filter
                      let matchesTipeProduk = true;
                      if (filterTipeProduk !== 'all') {
                        const produkUpper = (target.produk || '').toUpperCase();
                        if (filterTipeProduk === 'ISO') {
                          matchesTipeProduk = produkUpper.includes('ISO');
                        } else if (filterTipeProduk === 'SUSTAIN') {
                          matchesTipeProduk = produkUpper.includes('ISPO');
                        }
                      }

                      // Kategori Produk filter
                      let matchesKategoriProduk = true;
                      if (filterKategoriProduk !== 'SEMUA') {
                        const stdCode = (target.std || '').trim();
                        const standar = masterStandarData.standar.find((s: any) => s.kode === stdCode);
                        if (standar) {
                          matchesKategoriProduk = standar.kategori_produk === filterKategoriProduk;
                        } else {
                          matchesKategoriProduk = false;
                        }
                      }

                      let matchesBulanTTD = true;
                      const isDoneStatus = target.status === 'DONE';

                      if (isDoneStatus && filterBulanTTDEnabled) {
                        const ttdDate = target.bulanTtdNotif;
                        if (ttdDate) {
                          const dateObj = new Date(ttdDate);
                          const ttdYear = dateObj.getFullYear();
                          const ttdMonth = dateObj.getMonth() + 1;

                          const yearMatches = filterTahun === 'all' || ttdYear.toString() === filterTahun;

                          if (yearMatches) {
                            if (filterFromBulanTTD !== 'all' || filterToBulanTTD !== 'all') {
                              const fromMonth = filterFromBulanTTD !== 'all' ? parseInt(filterFromBulanTTD) : 1;
                              const toMonth = filterToBulanTTD !== 'all' ? parseInt(filterToBulanTTD) : 12;
                              matchesBulanTTD = ttdMonth >= fromMonth && ttdMonth <= toMonth;
                            }
                          } else {
                            matchesBulanTTD = false;
                          }
                        } else {
                          matchesBulanTTD = false;
                        }
                      }

                      let matchesKunjungan = true;
                      if (filterFromKunjungan !== 'all' || filterToKunjungan !== 'all') {
                        const visitDate = target.tanggalKunjungan;
                        if (visitDate) {
                          const visitMonth = new Date(visitDate).getMonth() + 1;
                          const fromMonth = filterFromKunjungan !== 'all' ? parseInt(filterFromKunjungan) : 1;
                          const toMonth = filterToKunjungan !== 'all' ? parseInt(filterToKunjungan) : 12;
                          matchesKunjungan = visitMonth >= fromMonth && visitMonth <= toMonth;
                        } else {
                          matchesKunjungan = false;
                        }
                      }
                      const matchesStatusKunjungan = filterStatusKunjungan === 'all' || target.statusKunjungan === filterStatusKunjungan;

                      return matchesSearch && matchesTahun && matchesBulanExp && matchesPicCrm &&
                             matchesAlasan && matchesCategory && matchesProvinsi &&
                             matchesKota && matchesStandar && matchesAkreditasi && matchesEaCode &&
                             matchesTahapAudit && matchesBulanTTD && matchesStatusSertifikat &&
                             matchesTermin && matchesTipeProduk && matchesKategoriProduk && matchesKunjungan && matchesStatusKunjungan;
                    });

                    // For display counts, use the filteredTargets with status filter applied
                    const mrcDataDisplay = (filteredTargets || []).filter(t => (t.picCrm || '').toUpperCase() === 'MRC');

                    // Total Nilai Kontrak: use base data (NOT affected by status filter)
                    const mrcTotalAmount = Math.round(
                      mrcDataBase
                        .filter(t => {
                          const matchesSertifikat = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                          const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                          return matchesSertifikat && matchesTahun;
                        })
                        .reduce((sum, t) => sum + (t.hargaKontrak || 0), 0)
                    );

                    // LOSS dan SUSPEND: target 10% dari target normal (0.9 * 0.1 = 0.09), lainnya 90%
                    const mrcTargetMultiplier = (filterStatus === 'LOSS' || filterStatus === 'SUSPEND') ? 0.09 : 0.9;

                    // Pencapaian: DONE pakai hargaTerupdate, status lain pakai hargaKontrak
                    const mrcDoneAmount = Math.round(
                      filterStatus !== 'all' && filterStatus !== 'DONE'
                        ? mrcDataDisplay.reduce((sum, t) => sum + (t.hargaKontrak || 0), 0)
                        : mrcDataDisplay
                            .filter(t => {
                              const isDone = t.status === 'DONE';
                              const isSertifikatMatch = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                              const hasBulanTtdNotif = t.bulanTtdNotif && t.bulanTtdNotif !== '';
                              let matchesTahun = filterTahun === 'all';
                              if (!matchesTahun && hasBulanTtdNotif) {
                                const ttdDate = new Date(t.bulanTtdNotif!);
                                const ttdYear = ttdDate.getFullYear();
                                matchesTahun = ttdYear.toString() === filterTahun;
                              } else if (!matchesTahun) {
                                matchesTahun = t.tahun === filterTahun;
                              }
                              return isDone && isSertifikatMatch && hasBulanTtdNotif && matchesTahun;
                            })
                            .reduce((sum, t) => sum + (t.hargaTerupdate || 0), 0)
                    );

                    const mrcDone = mrcDataDisplay.filter(t => {
                      const isDone = t.status === 'DONE';
                      const isSertifikatMatch = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                      const hasBulanTtdNotif = t.bulanTtdNotif && t.bulanTtdNotif !== '';

                      // For DONE with bulanTtdNotif, use year from bulanTtdNotif
                      let matchesTahun = filterTahun === 'all';
                      if (!matchesTahun && hasBulanTtdNotif) {
                        const ttdDate = new Date(t.bulanTtdNotif!);
                        const ttdYear = ttdDate.getFullYear();
                        matchesTahun = ttdYear.toString() === filterTahun;
                      } else if (!matchesTahun) {
                        matchesTahun = t.tahun === filterTahun;
                      }

                      return isDone && isSertifikatMatch && hasBulanTtdNotif && matchesTahun;
                    }).length;

                    const mrcProses = mrcDataDisplay.filter(t => t.status === 'PROSES').length;
                    const mrcProsesAmount = Math.round(mrcDataDisplay.filter(t => t.status === 'PROSES').reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));
                    const mrcLoss = mrcDataDisplay.filter(t => t.status === 'LOSS').length;
                    const mrcLossAmount = Math.round(mrcDataDisplay.filter(t => t.status === 'LOSS').reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));
                    const mrcSuspend = mrcDataDisplay.filter(t => t.status === 'SUSPEND').length;
                    const mrcSuspendAmount = Math.round(mrcDataDisplay.filter(t => t.status === 'SUSPEND').reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));
                    const mrcWaiting = mrcDataDisplay.filter(t => t.status === 'WAITING').length;
                    const mrcWaitingAmount = Math.round(mrcDataDisplay.filter(t => t.status === 'WAITING').reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));

                    // Calculate visits - use ALL data for this PIC WITHOUT filters (except PIC)
                    // This matches the behavior in dashboard-kunjungan
                    const mrcAllData = (crmTargets || []).filter(t => (t.picCrm || '').toUpperCase() === 'MRC');
                    const mrcVisitsTarget = Math.round(new Set(mrcAllData.map(t => t.namaPerusahaan)).size / 2);
                    const mrcVisits = new Set(
                      mrcAllData
                        .filter(t => (t.statusKunjungan || '').trim().toUpperCase() === 'VISITED')
                        .map(t => t.namaPerusahaan)
                    ).size;

                    return (
                      <div className="space-y-3">
                        {/* Profile */}
                        <div className="flex flex-col items-center text-center">
                          <img
                            src="/images/mercy.jpeg"
                            onError={(e) => (e.currentTarget.src = "https://api.dicebear.com/7.x/avataaars/svg?seed=MRC")}
                            className="w-23 h-23 rounded-full object-cover border-2 border-green-500"
                            alt="MRC"
                          />
                          <p className="text-sm font-bold mt-2">Mercy</p>
                          <p className="text-[10px] text-muted-foreground">PIC CRM</p>
                        </div>

                        {/* TARGET Progress Bar - Total Rupiah */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-emerald-600 font-semibold">TARGET</span>
                            <span className="font-bold">{formatCurrency(Math.round(mrcTotalAmount * mrcTargetMultiplier))}</span>
                          </div>
                          <div className="w-full bg-gray-200 rounded-full h-3 relative">
                            <div
                              className="bg-gradient-to-r from-emerald-500 to-green-600 h-3 rounded-full transition-all duration-500 flex items-center justify-center"
                              style={{ width: `${mrcTotalAmount > 0 ? Math.min((mrcDoneAmount / (mrcTotalAmount * mrcTargetMultiplier)) * 100, 100) : 0}%` }}
                            >
                            </div>
                            <div className="absolute inset-0 flex items-center justify-center">
                              <span className={`text-[11px] font-bold ${mrcTotalAmount > 0 && mrcDoneAmount > 0 ? 'text-black' : 'text-gray-500'}`}>
                                {mrcTotalAmount > 0 && mrcDoneAmount > 0 ? Math.round((mrcDoneAmount / (mrcTotalAmount * mrcTargetMultiplier)) * 100) : 0}%
                              </span>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 gap-1">
                            <div className="text-[10px] font-bold text-emerald-600 text-left">
                              {formatCurrency(mrcDoneAmount)}
                            </div>

                          </div>
                        </div>

                        {/* Status Count Cards - Grid */}
                        <div className="grid grid-cols-2 gap-1">
                          {/* DONE Card */}
                          <div className="flex flex-col items-center p-1.5 bg-green-50 rounded border border-green-200">
                            <span className="text-[8px] text-green-700 font-semibold">DONE</span>
                            <span className="text-sm font-bold text-green-600">{mrcDone}</span>
                          </div>

                          {/* PROSES Card */}
                          <div className="flex flex-col items-center p-1.5 bg-blue-50 rounded border border-blue-200">
                            <span className="text-[8px] text-blue-700 font-semibold">PROSES</span>
                            <span className="text-sm font-bold text-blue-600">{mrcProses}</span>
                          </div>

                          {/* SUSPEND Card */}
                          <div className="flex flex-col items-center p-1.5 bg-orange-50 rounded border border-orange-200">
                            <span className="text-[8px] text-orange-700 font-semibold">SUSPEND</span>
                            <span className="text-sm font-bold text-orange-600">{mrcSuspend}</span>
                          </div>

                          {/* LOSS Card */}
                          <div className="flex flex-col items-center p-1.5 bg-red-50 rounded border border-red-200">
                            <span className="text-[8px] text-red-700 font-semibold">LOSS</span>
                            <span className="text-sm font-bold text-red-600">{mrcLoss}</span>
                          </div>

                          {/* WAITING Card */}
                          <div className="flex flex-col items-center p-1.5 bg-gray-50 rounded border border-gray-200">
                            <span className="text-[8px] text-gray-700 font-semibold">WAITING</span>
                            <span className="text-sm font-bold text-gray-600">{mrcWaiting}</span>
                          </div>
                        </div>

                        {/* Visits Progress Bar - Target VISITS */}
                        <div className="space-y-1 pt-2 border-t">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-purple-600 font-semibold">TARGET VISITS</span>
                            <span className="font-bold">{mrcVisits}/{mrcVisitsTarget}</span>
                          </div>
                          <div className="w-full bg-gray-200 rounded-full h-3 relative">
                            <div
                              className="bg-gradient-to-r from-purple-500 to-purple-600 h-3 rounded-full transition-all duration-500 flex items-center justify-center"
                              style={{ width: `${mrcVisitsTarget > 0 ? Math.min((mrcVisits / mrcVisitsTarget) * 100, 100) : 0}%` }}
                            >
                            </div>
                            <div className="absolute inset-0 flex items-center justify-center">
                              <span className={`text-[11px] font-bold ${mrcVisitsTarget > 0 && mrcVisits > 0 ? 'text-black' : 'text-gray-500'}`}>
                                {mrcVisitsTarget > 0 && mrcVisits > 0 ? Math.round((mrcVisits / mrcVisitsTarget) * 100) : 0}%
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </CardContent>
                <div className="absolute bottom-3 right-3 z-10">
                  <PanduanInfo
                    title="Kartu Performa MRC"
                    headerFrom="from-emerald-600"
                    headerTo="to-green-500"
                    items={[
                      { label: 'TARGET', desc: '90% dari total hargaKontrak milik MRC. Filter: tahun, bulan EXP, kategori produk, status sertifikat.', color: 'green' },
                      { label: 'PENCAPAIAN', desc: 'Total hargaTerupdate dari kontrak DONE + punya bulanTtdNotif. Tahun diambil dari bulanTtdNotif (bukan t.tahun).', color: 'blue' },
                      { label: 'TARGET VISITS', desc: '50% dari total unique perusahaan milik MRC — dihitung tanpa filter apapun.', color: 'purple' },
                      { label: 'VISITED', desc: 'Unique perusahaan dengan statusKunjungan = "VISITED".', color: 'amber' },
                    ]}
                  />
                </div>
              </Card>
            </div>
          )}

          {/* DHA Card - Takes 1 column */}
          {(filterPicCrm === 'all' || filterPicCrm === 'DHA') && (
            <div className="lg:col-span-1 order-2">
              <Card className="relative">
                <CardContent className="p-3">
                  {(() => {
                    // Create base data with ALL filters EXCEPT status (for TARGET calculation)
                    // This ensures TARGET remains constant regardless of status filter
                    const dhaDataBase = (crmTargets || []).filter(target => {
                      // PIC CRM filter
                      const matchesPicCrm = (target.picCrm || '').toUpperCase() === 'DHA';

                      // Search filter
                      const matchesSearch = searchTerm === '' ||
                        target.namaPerusahaan.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        target.sales.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        target.picCrm.toLowerCase().includes(searchTerm.toLowerCase());

                      // Date section filters
                      const matchesTahun = filterTahun === 'all' || target.tahun === filterTahun;

                      let matchesBulanExp = true;
                      const shouldApplyBulanExpToDone = !filterBulanTTDEnabled;
                      const isNotDoneStatus = target.status !== 'DONE';
                      const shouldFilterExp = (isNotDoneStatus || shouldApplyBulanExpToDone) && filterBulanExpEnabled && (filterFromBulanExp !== 'all' || filterToBulanExp !== 'all');

                      if (shouldFilterExp) {
                        const bulanNameToNum: { [key: string]: number } = {
                          'januari': 1, 'februari': 2, 'maret': 3, 'april': 4, 'mei': 5, 'juni': 6,
                          'juli': 7, 'agustus': 8, 'september': 9, 'oktober': 10, 'november': 11, 'desember': 12,
                          'jan': 1, 'feb': 2, 'mar': 3, 'apr': 4, 'may': 5, 'jun': 6,
                          'jul': 7, 'aug': 8, 'sep': 9, 'oct': 10, 'nov': 11, 'dec': 12
                        };

                        let bulanExpNum = 0;
                        const bulanExpLower = (target.bulanExpDate || '').toLowerCase().trim();

                        if (bulanExpLower) {
                          const parsedNum = parseInt(bulanExpLower);
                          if (!isNaN(parsedNum)) {
                            bulanExpNum = parsedNum;
                          } else if (bulanNameToNum[bulanExpLower]) {
                            bulanExpNum = bulanNameToNum[bulanExpLower];
                          }
                        }

                        const fromMonth = filterFromBulanExp !== 'all' ? parseInt(filterFromBulanExp) : 1;
                        const toMonth = filterToBulanExp !== 'all' ? parseInt(filterToBulanExp) : 12;

                        matchesBulanExp = bulanExpNum > 0 && bulanExpNum >= fromMonth && bulanExpNum <= toMonth;
                      }

                      // Details section filters (excluding status)
                      const matchesAlasan = filterAlasan === 'all' || target.alasan === filterAlasan;
                      const matchesCategory = filterCategory === 'all' || target.category === filterCategory;
                      const matchesProvinsi = filterProvinsi === 'all' ||
                        (target.provinsi && normalizeProvinsi(target.provinsi) === normalizeProvinsi(filterProvinsi));
                      const matchesKota = filterKota === 'all' ||
                        (target.kota && normalizeKota(target.kota) === normalizeKota(filterKota));

                      // Sertifikat section filters
                      const matchesStandar = filterStandar === 'all' || target.std === filterStandar;
                      const matchesAkreditasi = filterAkreditasi === 'all' || target.akreditasi === filterAkreditasi;
                      const matchesEaCode = filterEaCode === '' || (target.eaCode || '').toLowerCase().includes(filterEaCode.toLowerCase());
                      const matchesTahapAudit = filterTahapAudit === 'all' || target.tahapAudit === filterTahapAudit;
                      const matchesStatusSertifikat = filterStatusSertifikatTerbit === 'all' || (target.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                      const matchesTermin = filterTermin === 'all' || target.terminPembayaran === filterTermin;

                      // Tipe Produk filter
                      let matchesTipeProduk = true;
                      if (filterTipeProduk !== 'all') {
                        const produkUpper = (target.produk || '').toUpperCase();
                        if (filterTipeProduk === 'ISO') {
                          matchesTipeProduk = produkUpper.includes('ISO');
                        } else if (filterTipeProduk === 'SUSTAIN') {
                          matchesTipeProduk = produkUpper.includes('ISPO');
                        }
                      }

                      // Kategori Produk filter
                      let matchesKategoriProduk = true;
                      if (filterKategoriProduk !== 'SEMUA') {
                        const stdCode = (target.std || '').trim();
                        const standar = masterStandarData.standar.find((s: any) => s.kode === stdCode);
                        if (standar) {
                          matchesKategoriProduk = standar.kategori_produk === filterKategoriProduk;
                        } else {
                          matchesKategoriProduk = false;
                        }
                      }

                      let matchesBulanTTD = true;
                      const isDoneStatus = target.status === 'DONE';

                      if (isDoneStatus && filterBulanTTDEnabled) {
                        const ttdDate = target.bulanTtdNotif;
                        if (ttdDate) {
                          const dateObj = new Date(ttdDate);
                          const ttdYear = dateObj.getFullYear();
                          const ttdMonth = dateObj.getMonth() + 1;

                          const yearMatches = filterTahun === 'all' || ttdYear.toString() === filterTahun;

                          if (yearMatches) {
                            if (filterFromBulanTTD !== 'all' || filterToBulanTTD !== 'all') {
                              const fromMonth = filterFromBulanTTD !== 'all' ? parseInt(filterFromBulanTTD) : 1;
                              const toMonth = filterToBulanTTD !== 'all' ? parseInt(filterToBulanTTD) : 12;
                              matchesBulanTTD = ttdMonth >= fromMonth && ttdMonth <= toMonth;
                            }
                          } else {
                            matchesBulanTTD = false;
                          }
                        } else {
                          matchesBulanTTD = false;
                        }
                      }

                      let matchesKunjungan = true;
                      if (filterFromKunjungan !== 'all' || filterToKunjungan !== 'all') {
                        const visitDate = target.tanggalKunjungan;
                        if (visitDate) {
                          const visitMonth = new Date(visitDate).getMonth() + 1;
                          const fromMonth = filterFromKunjungan !== 'all' ? parseInt(filterFromKunjungan) : 1;
                          const toMonth = filterToKunjungan !== 'all' ? parseInt(filterToKunjungan) : 12;
                          matchesKunjungan = visitMonth >= fromMonth && visitMonth <= toMonth;
                        } else {
                          matchesKunjungan = false;
                        }
                      }
                      const matchesStatusKunjungan = filterStatusKunjungan === 'all' || target.statusKunjungan === filterStatusKunjungan;

                      return matchesSearch && matchesTahun && matchesBulanExp && matchesPicCrm &&
                             matchesAlasan && matchesCategory && matchesProvinsi &&
                             matchesKota && matchesStandar && matchesAkreditasi && matchesEaCode &&
                             matchesTahapAudit && matchesBulanTTD && matchesStatusSertifikat &&
                             matchesTermin && matchesTipeProduk && matchesKategoriProduk && matchesKunjungan && matchesStatusKunjungan;
                    });

                    // For display counts, use the filteredTargets with status filter applied
                    const dhaDataDisplay = (filteredTargets || []).filter(t => (t.picCrm || '').toUpperCase() === 'DHA');

                    // Total Nilai Kontrak: use base data (NOT affected by status filter)
                    const dhaTotalAmount = Math.round(
                      dhaDataBase
                        .filter(t => {
                          const matchesSertifikat = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                          const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                          return matchesSertifikat && matchesTahun;
                        })
                        .reduce((sum, t) => sum + (t.hargaKontrak || 0), 0)
                    );

                    // DONE: filter with bulanTtdNotif + sertifikat + tahun (use display data, affected by status filter)
                    // For DONE with bulanTtdNotif, use year from bulanTtdNotif instead of t.tahun
                    // LOSS dan SUSPEND: target 10% dari target normal (0.9 * 0.1 = 0.09), lainnya 90%
                    const dhaTargetMultiplier = (filterStatus === 'LOSS' || filterStatus === 'SUSPEND') ? 0.09 : 0.9;

                    // Pencapaian: DONE pakai hargaTerupdate, status lain pakai hargaKontrak
                    const dhaDoneAmount = Math.round(
                      filterStatus !== 'all' && filterStatus !== 'DONE'
                        ? dhaDataDisplay.reduce((sum, t) => sum + (t.hargaKontrak || 0), 0)
                        : dhaDataDisplay
                            .filter(t => {
                              const isDone = t.status === 'DONE';
                              const isSertifikatMatch = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                              const hasBulanTtdNotif = t.bulanTtdNotif && t.bulanTtdNotif !== '';
                              let matchesTahun = filterTahun === 'all';
                              if (!matchesTahun && hasBulanTtdNotif) {
                                const ttdDate = new Date(t.bulanTtdNotif!);
                                const ttdYear = ttdDate.getFullYear();
                                matchesTahun = ttdYear.toString() === filterTahun;
                              } else if (!matchesTahun) {
                                matchesTahun = t.tahun === filterTahun;
                              }
                              return isDone && isSertifikatMatch && hasBulanTtdNotif && matchesTahun;
                            })
                            .reduce((sum, t) => sum + (t.hargaTerupdate || 0), 0)
                    );

                    const dhaDone = dhaDataDisplay.filter(t => {
                      const isDone = t.status === 'DONE';
                      const isSertifikatMatch = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                      const hasBulanTtdNotif = t.bulanTtdNotif && t.bulanTtdNotif !== '';

                      // For DONE with bulanTtdNotif, use year from bulanTtdNotif
                      let matchesTahun = filterTahun === 'all';
                      if (!matchesTahun && hasBulanTtdNotif) {
                        const ttdDate = new Date(t.bulanTtdNotif!);
                        const ttdYear = ttdDate.getFullYear();
                        matchesTahun = ttdYear.toString() === filterTahun;
                      } else if (!matchesTahun) {
                        matchesTahun = t.tahun === filterTahun;
                      }

                      return isDone && isSertifikatMatch && hasBulanTtdNotif && matchesTahun;
                    }).length;

                    const dhaProses = dhaDataDisplay.filter(t => t.status === 'PROSES').length;
                    const dhaProsesAmount = Math.round(dhaDataDisplay.filter(t => t.status === 'PROSES').reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));
                    const dhaLoss = dhaDataDisplay.filter(t => t.status === 'LOSS').length;
                    const dhaLossAmount = Math.round(dhaDataDisplay.filter(t => t.status === 'LOSS').reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));
                    const dhaSuspend = dhaDataDisplay.filter(t => t.status === 'SUSPEND').length;
                    const dhaSuspendAmount = Math.round(dhaDataDisplay.filter(t => t.status === 'SUSPEND').reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));
                    const dhaWaiting = dhaDataDisplay.filter(t => t.status === 'WAITING').length;
                    const dhaWaitingAmount = Math.round(dhaDataDisplay.filter(t => t.status === 'WAITING').reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));

                    // Calculate visits - use ALL data for this PIC WITHOUT filters (except PIC)
                    // This matches the behavior in dashboard-kunjungan
                    const dhaAllData = (crmTargets || []).filter(t => (t.picCrm || '').toUpperCase() === 'DHA');
                    const dhaVisitsTarget = Math.round(new Set(dhaAllData.map(t => t.namaPerusahaan)).size / 2);
                    const dhaVisits = new Set(
                      dhaAllData
                        .filter(t => (t.statusKunjungan || '').trim().toUpperCase() === 'VISITED')
                        .map(t => t.namaPerusahaan)
                    ).size;

                    return (
                      <div className="space-y-3">
                        {/* Profile */}

                        <div className="flex flex-col items-center text-center">
                          <img
                            src="/images/dhea.jpeg"
                            onError={(e) => (e.currentTarget.src = "https://api.dicebear.com/7.x/avataaars/svg?seed=DHA")}
                            className="w-23 h-23 rounded-full object-cover border-2 border-green-500"
                            alt="DHA"
                          />
                          <p className="text-sm font-bold mt-2">Dhea</p>
                          <p className="text-[10px] text-muted-foreground">PIC CRM</p>
                        </div>

                        {/* TARGET Progress Bar - Total Rupiah */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-emerald-600 font-semibold">TARGET</span>
                            <span className="font-bold">{formatCurrency(Math.round(dhaTotalAmount * dhaTargetMultiplier))}</span>
                          </div>
                          <div className="w-full bg-gray-200 rounded-full h-3 relative">
                            <div
                              className="bg-gradient-to-r from-emerald-500 to-green-600 h-3 rounded-full transition-all duration-500 flex items-center justify-center"
                              style={{ width: `${dhaTotalAmount > 0 ? Math.min((dhaDoneAmount / (dhaTotalAmount * dhaTargetMultiplier)) * 100, 100) : 0}%` }}
                            >
                            </div>
                            <div className="absolute inset-0 flex items-center justify-center">
                              <span className={`text-[11px] font-bold ${dhaTotalAmount > 0 && dhaDoneAmount > 0 ? 'text-black' : 'text-gray-500'}`}>
                                {dhaTotalAmount > 0 && dhaDoneAmount > 0 ? Math.round((dhaDoneAmount / (dhaTotalAmount * dhaTargetMultiplier)) * 100) : 0}%
                              </span>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 gap-1">
                            <div className="text-[10px] font-bold text-emerald-600 text-left">
                              {formatCurrency(dhaDoneAmount)}
                            </div>
                          </div>
                        </div>

                        {/* Status Count Cards - Grid */}
                        <div className="grid grid-cols-2 gap-1">
                          {/* DONE Card */}
                          <div className="flex flex-col items-center p-1.5 bg-green-50 rounded border border-green-200">
                            <span className="text-[8px] text-green-700 font-semibold">DONE</span>
                            <span className="text-sm font-bold text-green-600">{dhaDone}</span>
                          </div>

                          {/* PROSES Card */}
                          <div className="flex flex-col items-center p-1.5 bg-blue-50 rounded border border-blue-200">
                            <span className="text-[8px] text-blue-700 font-semibold">PROSES</span>
                            <span className="text-sm font-bold text-blue-600">{dhaProses}</span>
                          </div>

                          {/* SUSPEND Card */}
                          <div className="flex flex-col items-center p-1.5 bg-orange-50 rounded border border-orange-200">
                            <span className="text-[8px] text-orange-700 font-semibold">SUSPEND</span>
                            <span className="text-sm font-bold text-orange-600">{dhaSuspend}</span>
                          </div>

                          {/* LOSS Card */}
                          <div className="flex flex-col items-center p-1.5 bg-red-50 rounded border border-red-200">
                            <span className="text-[8px] text-red-700 font-semibold">LOSS</span>
                            <span className="text-sm font-bold text-red-600">{dhaLoss}</span>
                          </div>

                          {/* WAITING Card */}
                          <div className="flex flex-col items-center p-1.5 bg-gray-50 rounded border border-gray-200">
                            <span className="text-[8px] text-gray-700 font-semibold">WAITING</span>
                            <span className="text-sm font-bold text-gray-600">{dhaWaiting}</span>
                          </div>
                        </div>

                        {/* Visits Progress Bar - Target VISITS */}
                        <div className="space-y-1 pt-2 border-t">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-purple-600 font-semibold">TARGET VISITS</span>
                            <span className="font-bold">{dhaVisits}/{dhaVisitsTarget}</span>
                          </div>
                          <div className="w-full bg-gray-200 rounded-full h-3 relative">
                            <div
                              className="bg-gradient-to-r from-purple-500 to-purple-600 h-3 rounded-full transition-all duration-500 flex items-center justify-center"
                              style={{ width: `${dhaVisitsTarget > 0 ? Math.min((dhaVisits / dhaVisitsTarget) * 100, 100) : 0}%` }}
                            >
                            </div>
                            <div className="absolute inset-0 flex items-center justify-center">
                              <span className={`text-[11px] font-bold ${dhaVisitsTarget > 0 && dhaVisits > 0 ? 'text-black' : 'text-gray-500'}`}>
                                {dhaVisitsTarget > 0 && dhaVisits > 0 ? Math.round((dhaVisits / dhaVisitsTarget) * 100) : 0}%
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </CardContent>
                <div className="absolute bottom-3 right-3 z-10">
                  <PanduanInfo
                    title="Kartu Performa DHA"
                    headerFrom="from-emerald-600"
                    headerTo="to-green-500"
                    items={[
                      { label: 'TARGET', desc: '90% dari total hargaKontrak milik DHA. Filter: tahun, bulan EXP, kategori produk, status sertifikat.', color: 'green' },
                      { label: 'PENCAPAIAN', desc: 'Total hargaTerupdate dari kontrak DONE + punya bulanTtdNotif. Tahun diambil dari bulanTtdNotif (bukan t.tahun).', color: 'blue' },
                      { label: 'TARGET VISITS', desc: '50% dari total unique perusahaan milik DHA — dihitung tanpa filter apapun.', color: 'purple' },
                      { label: 'VISITED', desc: 'Unique perusahaan dengan statusKunjungan = "VISITED".', color: 'amber' },
                    ]}
                  />
                </div>
              </Card>
            </div>
          )}

          {/* Total Target Card - Dynamically adjusts width based on visible PIC cards */}
          <div className={`col-span-2 order-3 ${filterPicCrm === 'all' ? 'lg:col-span-4' : 'lg:col-span-5'}`}>
            <Card className="relative">
              <CardContent className="px-6">
                {(() => {
              // Calculate TOTAL with filter kategori produk
              // Tidak filter by tahun di sini, karena setiap status punya field tanggal yang berbeda
              let filteredByKategori = (crmTargets || []);

              // Filter by kategori produk
              if (filterKategoriProduk !== 'SEMUA') {
                filteredByKategori = filteredByKategori.filter(t => {
                  const stdCode = (t.std || '').trim();
                  const standar = masterStandarData.standar.find((s: any) => s.kode === stdCode);
                  return standar && standar.kategori_produk === filterKategoriProduk;
                });
              }

              const allData = filteredByKategori;

              // Filter by kategori produk dan tahun saja untuk Total Sertifikat & Perusahaan cards
              let filteredByKategoriDanTahun = filteredByKategori;
              if (filterTahun !== 'all') {
                filteredByKategoriDanTahun = filteredByKategori.filter(t => t.tahun === filterTahun);
              }

              // Total Sertifikat & Perusahaan (hanya filter by kategori dan tahun)
              const totalSertifikat = filteredByKategoriDanTahun.length;
              const totalPerusahaan = new Set(filteredByKategoriDanTahun.map(t => t.namaPerusahaan)).size;

              const totalAllContracts = Math.round(allData.reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));

              // Calculate total amount by status (WAITING, PROSES, SUSPEND, LOSS use hargaKontrak, DONE uses hargaTerupdate)
              const totalDoneAmount = Math.round(allData.filter(t => t.status === 'DONE').reduce((sum, t) => sum + (t.hargaTerupdate || 0), 0));
              const totalProsesAmount = Math.round(allData.filter(t => t.status === 'PROSES').reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));
              const totalSuspendAmount = Math.round(allData.filter(t => t.status === 'SUSPEND').reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));
              const totalLossAmount = Math.round(allData.filter(t => t.status === 'LOSS').reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));
              const totalWaitingAmount = Math.round(allData.filter(t => t.status === 'WAITING').reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));

              // Calculate total unique companies
              const allCompanies = new Set(allData.map(t => t.namaPerusahaan));
              const totalAllCompanies = allCompanies.size;

              // Calculate FILTERED data - this changes based on filters
              const filteredData = (filteredTargets || []);

              // Calculate total unique companies from filtered data
              const filteredCompanies = new Set(filteredData.map(t => t.namaPerusahaan));
              const totalFilteredCompanies = filteredCompanies.size;

              const totalFilteredContracts = Math.round(filteredData.reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));

              // Calculate contracts by status with filter tahun & range bulan EXP
              // PROSES, SUSPEND, LOSS, WAITING menggunakan filteredTargets (already filtered by range bulan EXP)
              const lossContracts = Math.round(filteredTargets
                .filter(t => {
                  const matchesStatus = t.status === 'LOSS';
                  const matchesSertifikat = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                  const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                  return matchesStatus && matchesSertifikat && matchesTahun;
                })
                .reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));
              const suspendContracts = Math.round(filteredTargets
                .filter(t => {
                  const matchesStatus = t.status === 'SUSPEND';
                  const matchesSertifikat = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                  const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                  return matchesStatus && matchesSertifikat && matchesTahun;
                })
                .reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));
              const prosesContracts = Math.round(filteredTargets
                .filter(t => {
                  const matchesStatus = t.status === 'PROSES';
                  const matchesSertifikat = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                  const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                  return matchesStatus && matchesSertifikat && matchesTahun;
                })
                .reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));
              const waitingContracts = Math.round(filteredTargets
                .filter(t => {
                  const matchesStatus = t.status === 'WAITING';
                  const matchesSertifikat = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                  const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                  return matchesStatus && matchesSertifikat && matchesTahun;
                })
                .reduce((sum, t) => sum + (t.hargaKontrak || 0), 0));

              // Calculate Total Nilai Kontrak based on:
              // 1. hargaKontrak
              // 2. statusSertifikat (based on filterStatusSertifikatTerbit)
              // 3. tahun (year filter)
              // 4. kategori produk - already filtered in allData
              // 5. picCrm (based on filterPicCrm)
              const totalNilaiKontrak = Math.round(
                allData
                  .filter(t => {
                    // Filter by statusSertifikat
                    const matchesStatus = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                    // Filter by tahun
                    const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                    // Filter by picCrm
                    const matchesPicCrm = filterPicCrm === 'all' || (t.picCrm || '').toUpperCase() === filterPicCrm.toUpperCase();
                    return matchesStatus && matchesTahun && matchesPicCrm;
                  })
                  .reduce((sum, t) => sum + (t.hargaKontrak || 0), 0)
              );

              // Calculate lanjutContracts based on filtered data (kategori produk & tahun & range tanggal TTD)
              // Filter: Status DONE, Sertifikat (based on filterStatusSertifikatTerbit), Ada bulanTtdNotif, Tahun dari bulanTtdNotif sesuai filterTahun, Range tanggal TTD
              const filteredLanjutContracts = Math.round(
                filteredTargets
                  .filter(t => {
                    const isDone = t.status === 'DONE';
                    const isSertifikatMatch = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                    const hasBulanTtdNotif = t.bulanTtdNotif && t.bulanTtdNotif !== '';

                    return isDone && isSertifikatMatch && hasBulanTtdNotif;
                  })
                  .reduce((sum, t) => sum + (t.hargaTerupdate || 0), 0)
              );

              // Calculate percentage based on Total Nilai Kontrak (filtered by statusSertifikat)
              const achievementPercentage = totalNilaiKontrak > 0
                ? Math.round((filteredLanjutContracts / (totalNilaiKontrak * 0.9)) * 100)
                : 0;

              // Determine which progress bar to show based on status filter
              const getProgressConfig = () => {
                // Percentage is calculated from Total Nilai Kontrak (filtered by statusSertifikat)
                if (filterStatus === 'DONE' || filterStatus === 'all') {
                  return {
                    label: 'Pencapaian Kontrak Lanjut / Done',
                    value: filteredLanjutContracts,
                    color: 'green',
                    percentage: totalNilaiKontrak > 0 ? Math.round((filteredLanjutContracts / (totalNilaiKontrak * 0.9)) * 100) : 0
                  };
                } else if (filterStatus === 'LOSS') {
                  return {
                    label: 'Pencapaian Kontrak Loss',
                    value: lossContracts,
                    color: 'red',
                    percentage: totalNilaiKontrak > 0 ? Math.round((lossContracts / totalNilaiKontrak) * 100) : 0
                  };
                } else if (filterStatus === 'SUSPEND') {
                  return {
                    label: 'Pencapaian Kontrak Suspend',
                    value: suspendContracts,
                    color: 'orange',
                    percentage: totalNilaiKontrak > 0 ? Math.round((suspendContracts / totalNilaiKontrak) * 100) : 0
                  };
                } else if (filterStatus === 'PROSES') {
                  return {
                    label: 'Pencapaian Kontrak Proses',
                    value: prosesContracts,
                    color: 'blue',
                    percentage: totalNilaiKontrak > 0 ? Math.round((prosesContracts / totalNilaiKontrak) * 100) : 0
                  };
                } else if (filterStatus === 'WAITING') {
                  return {
                    label: 'Pencapaian Kontrak Waiting',
                    value: waitingContracts,
                    color: 'gray',
                    percentage: totalNilaiKontrak > 0 ? Math.round((waitingContracts / totalNilaiKontrak) * 100) : 0
                  };
                } else {
                  // Default: show DONE
                  return {
                    label: 'Pencapaian Kontrak Done',
                    value: filteredLanjutContracts,
                    color: 'green',
                    percentage: totalNilaiKontrak > 0 ? Math.round((filteredLanjutContracts / totalNilaiKontrak) * 100) : 0
                  };
                }
              };

              const progressConfig = getProgressConfig();

              const colorClasses: { [key: string]: { bg: string; text: string } } = {
                green: {
                  bg: 'bg-gradient-to-r from-green-500 to-green-600',
                  text: 'text-green-600'
                },
                red: {
                  bg: 'bg-gradient-to-r from-red-500 to-red-600',
                  text: 'text-red-600'
                },
                orange: {
                  bg: 'bg-gradient-to-r from-orange-500 to-orange-600',
                  text: 'text-orange-600'
                },
                blue: {
                  bg: 'bg-gradient-to-r from-blue-500 to-blue-600',
                  text: 'text-blue-600'
                },
                gray: {
                  bg: 'bg-gradient-to-r from-gray-500 to-gray-600',
                  text: 'text-gray-600'
                }
              };

              return (
                <div className="space-y-4">
                  {/* Header - Desktop: Original Style, Mobile: Compact */}
                  <div className="space-y-3">
                  {/* Baris 1: judul + kartu Total Sertifikat & Perusahaan (sejajar) */}
                  <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 lg:gap-4">
                    <div className="flex items-center gap-2 lg:gap-3">
                      <div className="h-9 w-9 lg:h-12 lg:w-12 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 flex items-center justify-center flex-shrink-0">
                        <BarChart3 className="h-4 w-4 lg:h-6 lg:w-6 text-white" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm lg:text-lg font-bold truncate flex items-center gap-1.5">
                          Total Target ( Contract Base )
                        </h3>
                        <p className="text-[11px] lg:text-sm text-muted-foreground">
                          Combined MRC & DHA
                          {filterKategoriProduk !== 'SEMUA' && ` (${filterKategoriProduk})`}
                          {filterTahun !== 'all' && ` - ${filterTahun}`}
                        </p>
                      </div>
                    </div>

                    {/* Stats Cards - Mobile: 2 columns grid, Desktop: horizontal flex */}
                    <div className="grid grid-cols-2 lg:flex items-center gap-2 lg:gap-3 w-full lg:w-auto">

                      {/* Total Sertifikat Card - Mobile Compact, Desktop Original */}
                      <div className="flex items-center gap-1.5 lg:gap-2 bg-gradient-to-r from-green-50 to-emerald-50 px-2 lg:px-3 py-1.5 lg:py-2 rounded-lg border border-green-200">
                        <div className="h-7 w-7 lg:h-8 lg:w-8 rounded-full bg-gradient-to-r from-green-500 to-emerald-600 flex items-center justify-center flex-shrink-0">
                          <span className="text-[11px] lg:text-sm font-bold text-white">📜</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[9px] lg:text-[10px] text-green-600 font-bold leading-tight">Total Sertifikat</p>
                          <p className="text-base lg:text-lg font-bold text-green-700 leading-tight truncate">{totalSertifikat}</p>
                        </div>
                      </div>

                      {/* Total Perusahaan Card - Mobile Compact, Desktop Original */}
                      <div className="flex items-center gap-1.5 lg:gap-2 bg-gradient-to-r from-orange-50 to-amber-50 px-2 lg:px-3 py-1.5 lg:py-2 rounded-lg border border-orange-200">
                        <div className="h-7 w-7 lg:h-8 lg:w-8 rounded-full bg-gradient-to-r from-orange-500 to-amber-600 flex items-center justify-center flex-shrink-0">
                          <span className="text-[11px] lg:text-sm font-bold text-white">🏢</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[9px] lg:text-[10px] text-orange-600 font-bold leading-tight">Total Perusahaan</p>
                          <p className="text-base lg:text-lg font-bold text-orange-700 leading-tight truncate">{totalPerusahaan}</p>
                        </div>
                      </div>

                    </div>
                  </div>

                      {/* Baris 2: Total Nilai Kontrak - Mobile: Card with background, Desktop: Inline (no background) */}
                      <div className="lg:flex lg:justify-end">
                        {/* Mobile version with card background */}
                        <div className="flex items-center justify-center gap-2 bg-gradient-to-r from-purple-50 to-indigo-50 px-3 py-2 rounded-lg border border-purple-200 lg:hidden">
                          <div className="h-7 w-7 rounded-full bg-gradient-to-r from-purple-500 to-indigo-600 flex items-center justify-center flex-shrink-0">
                            <span className="text-[11px] font-bold text-white">💰</span>
                          </div>
                          <div className="text-center">
                            <p className="text-2xl font-bold text-purple-700 leading-tight">
                              Rp {Math.round(totalNilaiKontrak * 0.9).toLocaleString('id-ID')}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Target Kontrak 90% dari <b>Rp {totalNilaiKontrak.toLocaleString('id-ID')}</b>
                            </p>
                          </div>
                        </div>

                        {/* Desktop version - no background, inline text (nowrap agar "Rp" tidak turun baris) */}
                        <div className="hidden lg:block text-right">
                          <p className="text-2xl min-[1700px]:text-3xl font-bold text-primary leading-tight whitespace-nowrap tabular-nums">
                            Rp {Math.round(totalNilaiKontrak * 0.9).toLocaleString('id-ID')}
                          </p>
                          <p className="text-xs min-[1700px]:text-sm text-muted-foreground whitespace-nowrap">
                            Target Kontrak 90% dari <b>Rp {totalNilaiKontrak.toLocaleString('id-ID')}</b>
                          </p>
                        </div>
                      </div>
                  </div>

                  {/* Progress Bar - Dynamic based on status filter */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{progressConfig.label}</span>
                      <span className={`text-sm font-bold ${colorClasses[progressConfig.color].text}`}>
                        {progressConfig.percentage}%
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-4 overflow-hidden">
                      <div
                        className={`${colorClasses[progressConfig.color].bg} h-4 rounded-full transition-all duration-700 ease-out flex items-center justify-end pr-2`}
                        style={{ width: `${Math.min(progressConfig.percentage, 100)}%` }}
                      >
                        {progressConfig.percentage > 10 && (
                          <span className="text-[10px] font-bold text-white">{progressConfig.percentage}%</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        Rp {progressConfig.value.toLocaleString('id-ID')} dari Rp {Math.round(totalNilaiKontrak * 0.9).toLocaleString('id-ID')} (Total Nilai Target Kontrak)
                        {filterStatus !== 'all' && filterStatus !== 'DONE' && (
                          <span className="ml-2">• Filter: {filterStatus}</span>
                        )}
                        {filterStatusSertifikatTerbit !== 'all' && (
                          <span className="ml-2">• Sertifikat: {filterStatusSertifikatTerbit}</span>
                        )}
                        {filterKategoriProduk !== 'SEMUA' && (
                          <span className="ml-2">• Kategori: {filterKategoriProduk}</span>
                        )}
                        {filterTahun !== 'all' && (
                          <span className="ml-2">• Tahun: {filterTahun}</span>
                        )}
                        {/* <span className="ml-2">• {totalFilteredCompanies} dari {totalAllCompanies} Perusahaan</span> */}
                      </span>
                    </div>
                  </div>

                  {/* Detailed Breakdown - Compact for mobile, Large for desktop */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2 sm:gap-3 pt-3 border-t">
                    {/* DONE */}
                    <div className="flex md:flex-col flex-row items-center md:items-stretch gap-2 md:gap-3 p-2 md:p-3 bg-gradient-to-br from-green-50 to-green-100/50 rounded-lg border border-green-200 shadow-sm hover:shadow-md transition-shadow active:scale-[0.98]">
                      {/* Mobile - Percentage Circle */}
                      <div className="flex-shrink-0 md:hidden">
                        <div className="h-11 w-11 rounded-full bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center shadow">
                          <span className="text-white text-xs font-bold">{totalNilaiKontrak > 0 ? Math.round((filteredLanjutContracts / (totalNilaiKontrak * 0.9)) * 100) : 0}%</span>
                        </div>
                      </div>

                      {/* Desktop - Status Label (TOP) */}
                      <div className="hidden md:block">
                        <div className="text-xl font-bold text-green-700 text-center mb-3">DONE</div>
                      </div>

                      {/* Desktop - Percentage Badge (MIDDLE) */}
                      <div className="hidden md:flex justify-center mb-4">
                        <div className="h-20 w-20 rounded-full bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center shadow-md">
                          <span className="text-white text-2xl font-bold">{totalNilaiKontrak > 0 ? Math.round((filteredLanjutContracts / (totalNilaiKontrak * 0.9)) * 100) : 0}%</span>
                        </div>
                      </div>

                      {/* Info (BOTTOM) */}
                      <div className="@container flex-1 min-w-0 text-left md:text-center">
                        <span className="text-[10px] md:text-sm text-green-700 font-semibold block md:hidden">DONE</span>
                        <div className="text-sm md:text-[clamp(1rem,14cqi,1.5rem)] font-bold text-green-800 whitespace-nowrap tabular-nums leading-tight" title={`Rp ${Math.round(filteredLanjutContracts).toLocaleString('id-ID')}`}>{formatRupiahRingkas(filteredLanjutContracts)}</div>
                        <div className="text-[10px] font-medium text-green-800 opacity-70 whitespace-nowrap tabular-nums mt-0.5">Rp {Math.round(filteredLanjutContracts).toLocaleString('id-ID')}</div>
                        <span className="text-[9px] md:text-sm text-green-600 block mt-1 md:mt-2">
                          {allData.filter(t => {
                            const isDone = t.status === 'DONE';
                            const isSertifikatMatch = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                            const hasBulanTtdNotif = t.bulanTtdNotif && t.bulanTtdNotif !== '';
                            // For DONE with bulanTtdNotif, use year from bulanTtdNotif
                            let matchesTahun = filterTahun === 'all';
                            if (!matchesTahun && hasBulanTtdNotif) {
                              const ttdDate = new Date(t.bulanTtdNotif!);
                              const ttdYear = ttdDate.getFullYear();
                              matchesTahun = ttdYear.toString() === filterTahun;
                            } else if (!matchesTahun) {
                              matchesTahun = t.tahun === filterTahun;
                            }
                            return isDone && isSertifikatMatch && hasBulanTtdNotif && matchesTahun;
                          }).length} Sertifikat
                          <span className="hidden md:inline"> (base TTD NOTIF)</span>
                        </span>
                      </div>
                    </div>

                    {/* PROSES */}
                    <div className="flex md:flex-col flex-row items-center md:items-stretch gap-2 md:gap-3 p-2 md:p-3 bg-gradient-to-br from-blue-50 to-blue-100/50 rounded-lg border border-blue-200 shadow-sm hover:shadow-md transition-shadow active:scale-[0.98]">
                      {/* Mobile - Percentage Circle */}
                      <div className="flex-shrink-0 md:hidden">
                        <div className="h-11 w-11 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center shadow">
                          <span className="text-white text-xs font-bold">{totalNilaiKontrak > 0 ? Math.round((prosesContracts / totalNilaiKontrak) * 100) : 0}%</span>
                        </div>
                      </div>

                      {/* Desktop - Status Label (TOP) */}
                      <div className="hidden md:block">
                        <div className="text-xl font-bold text-blue-700 text-center mb-3">PROSES</div>
                      </div>

                      {/* Desktop - Percentage Badge (MIDDLE) */}
                      <div className="hidden md:flex justify-center mb-4">
                        <div className="h-20 w-20 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center shadow-md">
                          <span className="text-white text-2xl font-bold">{totalNilaiKontrak > 0 ? Math.round((prosesContracts / totalNilaiKontrak) * 100) : 0}%</span>
                        </div>
                      </div>

                      {/* Info (BOTTOM) */}
                      <div className="@container flex-1 min-w-0 text-left md:text-center">
                        <span className="text-[10px] md:text-sm text-blue-700 font-semibold block md:hidden">PROSES</span>
                        <div className="text-sm md:text-[clamp(1rem,14cqi,1.5rem)] font-bold text-blue-800 whitespace-nowrap tabular-nums leading-tight" title={`Rp ${Math.round(prosesContracts).toLocaleString('id-ID')}`}>{formatRupiahRingkas(prosesContracts)}</div>
                        <div className="text-[10px] font-medium text-blue-800 opacity-70 whitespace-nowrap tabular-nums mt-0.5">Rp {Math.round(prosesContracts).toLocaleString('id-ID')}</div>
                        <span className="text-[9px] md:text-sm text-blue-600 block mt-1 md:mt-2">
                          {filteredTargets.filter(t => {
                            const matchesStatus = t.status === 'PROSES';
                            const matchesSertifikat = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                            const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                            return matchesStatus && matchesSertifikat && matchesTahun;
                          }).length} Sertifikat
                          <span className="hidden md:inline"> (base on EXP)</span>
                        </span>
                      </div>
                    </div>

                    {/* SUSPEND */}
                    <div className="flex md:flex-col flex-row items-center md:items-stretch gap-2 md:gap-3 p-2 md:p-3 bg-gradient-to-br from-orange-50 to-orange-100/50 rounded-lg border border-orange-200 shadow-sm hover:shadow-md transition-shadow active:scale-[0.98]">
                      {/* Mobile - Percentage Circle */}
                      <div className="flex-shrink-0 md:hidden">
                        <div className="h-11 w-11 rounded-full bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center shadow">
                          <span className="text-white text-xs font-bold">{totalNilaiKontrak > 0 ? Math.round((suspendContracts / totalNilaiKontrak) * 100) : 0}%</span>
                        </div>
                      </div>

                      {/* Desktop - Status Label (TOP) */}
                      <div className="hidden md:block">
                        <div className="text-xl font-bold text-orange-700 text-center mb-3">SUSPEND</div>
                      </div>

                      {/* Desktop - Percentage Badge (MIDDLE) */}
                      <div className="hidden md:flex justify-center mb-4">
                        <div className="h-20 w-20 rounded-full bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center shadow-md">
                          <span className="text-white text-2xl font-bold">{totalNilaiKontrak > 0 ? Math.round((suspendContracts / totalNilaiKontrak) * 100) : 0}%</span>
                        </div>
                      </div>

                      {/* Info (BOTTOM) */}
                      <div className="@container flex-1 min-w-0 text-left md:text-center">
                        <span className="text-[10px] md:text-sm text-orange-700 font-semibold block md:hidden">SUSPEND</span>
                        <div className="text-sm md:text-[clamp(1rem,14cqi,1.5rem)] font-bold text-orange-800 whitespace-nowrap tabular-nums leading-tight" title={`Rp ${Math.round(suspendContracts).toLocaleString('id-ID')}`}>{formatRupiahRingkas(suspendContracts)}</div>
                        <div className="text-[10px] font-medium text-orange-800 opacity-70 whitespace-nowrap tabular-nums mt-0.5">Rp {Math.round(suspendContracts).toLocaleString('id-ID')}</div>
                        <span className="text-[9px] md:text-sm text-orange-600 block mt-1 md:mt-2">
                          {filteredTargets.filter(t => {
                            const matchesStatus = t.status === 'SUSPEND';
                            const matchesSertifikat = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                            const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                            return matchesStatus && matchesSertifikat && matchesTahun;
                          }).length} Sertifikat
                          <span className="hidden md:inline"> (base on EXP)</span>
                        </span>
                      </div>
                    </div>

                    {/* LOSS */}
                    <div className="flex md:flex-col flex-row items-center md:items-stretch gap-2 md:gap-3 p-2 md:p-3 bg-gradient-to-br from-red-50 to-red-100/50 rounded-lg border border-red-200 shadow-sm hover:shadow-md transition-shadow active:scale-[0.98]">
                      {/* Mobile - Percentage Circle */}
                      <div className="flex-shrink-0 md:hidden">
                        <div className="h-11 w-11 rounded-full bg-gradient-to-br from-red-500 to-red-600 flex items-center justify-center shadow">
                          <span className="text-white text-xs font-bold">{totalNilaiKontrak > 0 ? Math.round((lossContracts / totalNilaiKontrak) * 100) : 0}%</span>
                        </div>
                      </div>

                      {/* Desktop - Status Label (TOP) */}
                      <div className="hidden md:block">
                        <div className="text-xl font-bold text-red-700 text-center mb-3">LOSS</div>
                      </div>

                      {/* Desktop - Percentage Badge (MIDDLE) */}
                      <div className="hidden md:flex justify-center mb-4">
                        <div className="h-20 w-20 rounded-full bg-gradient-to-br from-red-500 to-red-600 flex items-center justify-center shadow-md">
                          <span className="text-white text-2xl font-bold">{totalNilaiKontrak > 0 ? Math.round((lossContracts / totalNilaiKontrak) * 100) : 0}%</span>
                        </div>
                      </div>

                      {/* Info (BOTTOM) */}
                      <div className="@container flex-1 min-w-0 text-left md:text-center">
                        <span className="text-[10px] md:text-sm text-red-700 font-semibold block md:hidden">LOSS</span>
                        <div className="text-sm md:text-[clamp(1rem,14cqi,1.5rem)] font-bold text-red-800 whitespace-nowrap tabular-nums leading-tight" title={`Rp ${Math.round(lossContracts).toLocaleString('id-ID')}`}>{formatRupiahRingkas(lossContracts)}</div>
                        <div className="text-[10px] font-medium text-red-800 opacity-70 whitespace-nowrap tabular-nums mt-0.5">Rp {Math.round(lossContracts).toLocaleString('id-ID')}</div>
                        <span className="text-[9px] md:text-sm text-red-600 block mt-1 md:mt-2">
                          {filteredTargets.filter(t => {
                            const matchesStatus = t.status === 'LOSS';
                            const matchesSertifikat = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                            const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                            return matchesStatus && matchesSertifikat && matchesTahun;
                          }).length} Sertifikat
                          <span className="hidden md:inline"> (base on EXP)</span>
                        </span>
                      </div>
                    </div>

                    {/* WAITING */}
                    <div className="flex md:flex-col flex-row items-center md:items-stretch gap-2 md:gap-3 p-2 md:p-3 bg-gray-50 rounded-lg border border-gray-200">
                      {/* Mobile - Percentage Circle */}
                      <div className="flex-shrink-0 md:hidden">
                        <div className="h-11 w-11 rounded-full bg-gray-500 flex items-center justify-center">
                          <span className="text-white text-xs font-bold">{totalNilaiKontrak > 0 ? Math.round((waitingContracts / totalNilaiKontrak) * 100) : 0}%</span>
                        </div>
                      </div>

                      {/* Desktop - Status Label (TOP) */}
                      <div className="hidden md:block">
                        <div className="text-xl font-bold text-gray-700 text-center mb-3">WAITING</div>
                      </div>

                      {/* Desktop - Percentage Badge (MIDDLE) */}
                      <div className="hidden md:flex justify-center mb-4">
                        <div className="h-20 w-20 rounded-full bg-gray-500 flex items-center justify-center shadow-md">
                          <span className="text-white text-2xl font-bold">{totalNilaiKontrak > 0 ? Math.round((waitingContracts / totalNilaiKontrak) * 100) : 0}%</span>
                        </div>
                      </div>

                      {/* Info (BOTTOM) */}
                      <div className="@container flex-1 min-w-0 text-left md:text-center">
                        <span className="text-[10px] md:text-sm text-gray-600 font-medium block md:hidden">WAITING</span>
                        <div className="text-sm md:text-[clamp(1rem,14cqi,1.5rem)] font-bold text-gray-700 whitespace-nowrap tabular-nums leading-tight" title={`Rp ${Math.round(waitingContracts).toLocaleString('id-ID')}`}>{formatRupiahRingkas(waitingContracts)}</div>
                        <div className="text-[10px] font-medium text-gray-700 opacity-70 whitespace-nowrap tabular-nums mt-0.5">Rp {Math.round(waitingContracts).toLocaleString('id-ID')}</div>
                        <span className="text-[9px] md:text-sm text-gray-600 block mt-1 md:mt-2">
                          {filteredTargets.filter(t => {
                            const matchesStatus = t.status === 'WAITING';
                            const matchesSertifikat = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();
                            const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                            return matchesStatus && matchesSertifikat && matchesTahun;
                          }).length} Sertifikat
                          <span className="hidden md:inline"> (base on EXP)</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </CardContent>
          <div className="absolute bottom-3 right-3 z-10">
            <PanduanInfo
              title="Total Target (Contract Base)"
              headerFrom="from-blue-700"
              headerTo="to-purple-600"
              items={[
                { label: 'TOTAL KONTRAK', desc: 'Akumulasi hargaKontrak seluruh data. Filter: hanya kategori produk (tanpa filter tahun).', color: 'blue' },
                { label: 'TARGET 90%', desc: 'Total nilai kontrak × 0.9 — digunakan sebagai acuan target pencapaian realistis.', color: 'amber' },
                { label: 'DONE', desc: 'Total hargaTerupdate dari kontrak DONE yang punya bulanTtdNotif.', color: 'green' },
                { label: 'PROSES / LOSS / dll', desc: 'Menggunakan hargaKontrak (bukan hargaTerupdate).', color: 'gray' },
                { label: 'SERTIFIKAT & PERUSAHAAN', desc: 'Dihitung hanya dengan filter kategori produk + tahun.', color: 'purple' },
              ]}
            />
          </div>
        </Card>
          </div>
        </div>

        {/* Pencapaian Chart - Monthly Breakdown */}
        <Card id="pptx-chart-pencapaian" className="relative">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-1">
                  <BarChart3 className="h-3 w-5" />
                  Breakdown Target VS Pencapaian (Per Bulan)
                </CardTitle>
                <CardDescription className="mt-1">
                  Analitycs {filterStatus !== 'all' && `- Status: ${filterStatus.toUpperCase()}`}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {(() => {
              // Filter data based on status filter
              let filteredByStatus = (filteredTargets || []);

              // When filterStatus is 'all', only show DONE contracts
              // Otherwise, filter by the selected status
              if (filterStatus === 'all') {
                filteredByStatus = filteredByStatus.filter(t => t.status === 'DONE');
              } else {
                const statusUpper = filterStatus?.toUpperCase() || '';
                filteredByStatus = filteredByStatus.filter(t => {
                  return t.status === statusUpper;
                });
              }

              // Group by month for TARGET (from bulanExpDate + hargaKontrak)
              // IMPORTANT: Target should match totalNilaiKontrak calculation (tahun + statusSertifikat filter)
              const monthlyTargetData: { [key: string]: { total: number; count: number } } = {};

              // Get data for TARGET - filter by tahun, statusSertifikat, and kategoriProduk
              const targetData = (crmTargets || []).filter(t => {
                const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                const matchesStatus = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();

                let matchesKategoriProduk = true;
                if (filterKategoriProduk !== 'SEMUA') {
                  const stdCode = (t.std || '').trim();
                  const standar = masterStandarData.standar.find((s: any) => s.kode === stdCode);
                  if (standar) {
                    matchesKategoriProduk = standar.kategori_produk === filterKategoriProduk;
                  } else {
                    matchesKategoriProduk = false;
                  }
                }

                return matchesTahun && matchesStatus && matchesKategoriProduk;
              });

              targetData.forEach(target => {
                // Extract month from bulanExpDate
                let bulan = 'Unknown';
                if (target.bulanExpDate) {
                  // Try YYYY-MM-DD format first
                  const dateMatch = target.bulanExpDate.match(/^(\d{4})-(\d{2})/);
                  if (dateMatch) {
                    const monthNum = parseInt(dateMatch[2]);
                    bulan = monthNum.toString();
                  } else {
                    // Try month name format (Januari, Februari, etc)
                    const monthMap: { [key: string]: string } = {
                      'januari': '1', 'jan': '1', 'februari': '2', 'feb': '2', 'maret': '3', 'mar': '3',
                      'april': '4', 'apr': '4', 'mei': '5', 'may': '5', 'juni': '6', 'jun': '6',
                      'juli': '7', 'jul': '7', 'agustus': '8', 'aug': '8', 'september': '9', 'sep': '9',
                      'oktober': '10', 'oct': '10', 'november': '11', 'nov': '11', 'desember': '12', 'dec': '12'
                    };
                    const mapped = monthMap[target.bulanExpDate.toLowerCase()];
                    if (mapped) {
                      bulan = mapped;
                    }
                  }
                }

                // Use hargaKontrak for TARGET
                const amount = target.hargaKontrak || 0;

                if (!monthlyTargetData[bulan]) {
                  monthlyTargetData[bulan] = {
                    total: 0,
                    count: 0
                  };
                }

                monthlyTargetData[bulan].total += amount;
                monthlyTargetData[bulan].count += 1;
              });

              // Group by month for PENCAPAIAN (from bulanTtdNotif + hargaTerupdate)
              const monthlyPencapaianData: { [key: string]: { total: number; count: number } } = {};

              filteredByStatus.forEach(target => {
                // Extract month from bulanTtdNotif (format: YYYY-MM-DD)
                let bulan = 'Unknown';
                if (target.bulanTtdNotif) {
                  const dateMatch = target.bulanTtdNotif.match(/^(\d{4})-(\d{2})/);
                  if (dateMatch) {
                    const monthNum = parseInt(dateMatch[2]);
                    bulan = monthNum.toString();
                  }
                }

                // Use hargaTerupdate for PENCAPAIAN
                const amount = target.hargaTerupdate || 0;

                if (!monthlyPencapaianData[bulan]) {
                  monthlyPencapaianData[bulan] = {
                    total: 0,
                    count: 0
                  };
                }

                monthlyPencapaianData[bulan].total += amount;
                monthlyPencapaianData[bulan].count += 1;
              });

              // Get all unique months from both datasets
              const allMonths = new Set([
                ...Object.keys(monthlyTargetData),
                ...Object.keys(monthlyPencapaianData)
              ]);

              // Convert to array and sort by month number
              const sortedMonths = Array.from(allMonths)
                .filter(bulan => bulan !== 'Unknown')
                .sort((a, b) => {
                  const orderA = parseInt(a) || 999;
                  const orderB = parseInt(b) || 999;
                  return orderA - orderB;
                });

              // Calculate grand totals
              // Target: from data with same filter as totalNilaiKontrak (tahun + statusSertifikat filter)
              const grandTotalTarget = Math.round(targetData.reduce((sum, t) => {
                return sum + (t.hargaKontrak || 0);
              }, 0));

              // Pencapaian: from filtered data (by status)
              const grandTotalPencapaian = Math.round(filteredByStatus.reduce((sum, t) => {
                return sum + (t.hargaTerupdate || 0);
              }, 0));

              // Calculate total unique companies from filtered by status data
              const filteredByStatusCompanies = new Set(filteredByStatus.map(t => t.namaPerusahaan));
              const totalFilteredCompanies = filteredByStatusCompanies.size;

              // Determine status color - SAME LOGIC as Total Target progress bar
              const getStatusColor = () => {
                if (filterStatus === 'DONE' || filterStatus === 'all') {
                  return 'green';
                } else if (filterStatus === 'LOSS') {
                  return 'red';
                } else if (filterStatus === 'SUSPEND') {
                  return 'orange';
                } else if (filterStatus === 'PROSES') {
                  return 'blue';
                } else if (filterStatus === 'WAITING') {
                  return 'gray';
                } else {
                  return 'green'; // Default
                }
              };

              const statusColor = getStatusColor();

              // Month name mapping
              const monthNames: { [key: string]: string } = {
                '1': 'Januari', '2': 'Februari', '3': 'Maret', '4': 'April',
                '5': 'Mei', '6': 'Juni', '7': 'Juli', '8': 'Agustus',
                '9': 'September', '10': 'Oktober', '11': 'November', '12': 'Desember'
              };

              // Create chart data with 2 series: Target and Pencapaian
              const chartData: any[] = [];

              sortedMonths.forEach(bulan => {
                const monthName = monthNames[bulan] || bulan;
                // IMPORTANT: Use bulan (number like '1', '2') to get data from monthlyTargetData, not monthName
                const targetValue = monthlyTargetData[bulan]?.total || 0;
                const pencapaianValue = monthlyPencapaianData[bulan]?.total || 0;

                // Add Target data point - Use 90% for consistency with Total Target card
                chartData.push({
                  bulanExpDate: monthName, // Display name
                  hargaKontrak: Math.round(targetValue * 0.9), // 90% from total
                  namaPerusahaan: `Target ${monthName}`,
                  picCrm: 'Target',
                  sales: 'Target',
                  status: 'TARGET',
                  bulanTtdNotif: undefined,
                  category: undefined,
                  provinsi: undefined,
                  kota: undefined,
                  alamat: undefined,
                  akreditasi: undefined,
                  eaCode: undefined,
                  std: undefined,
                  iaDate: undefined,
                  expDate: undefined,
                  tahapAudit: undefined,
                  _id: '' as any,
                  tahun: filterTahun !== 'all' ? filterTahun : undefined,
                  createdAt: 0,
                  updatedAt: 0
                });

                // Add Pencapaian data point
                chartData.push({
                  bulanExpDate: monthName, // Display name
                  hargaKontrak: pencapaianValue,
                  namaPerusahaan: `Pencapaian ${monthName}`,
                  picCrm: 'Pencapaian',
                  sales: 'Pencapaian',
                  status: 'PENCAPAIAN',
                  bulanTtdNotif: undefined,
                  category: undefined,
                  provinsi: undefined,
                  kota: undefined,
                  alamat: undefined,
                  akreditasi: undefined,
                  eaCode: undefined,
                  std: undefined,
                  iaDate: undefined,
                  expDate: undefined,
                  tahapAudit: undefined,
                  _id: '' as any,
                  tahun: filterTahun !== 'all' ? filterTahun : undefined,
                  createdAt: 0,
                  updatedAt: 0
                });
              });

              // Color classes - MATCHES Total Target progress bar colors
              const colorClasses: { [key: string]: { bg: string; border: string; text: string; textLight: string; bgBadge: string; textBadge: string; bgFooter: string; borderFooter: string; textFooter: string } } = {
                green: {
                  bg: 'from-green-50 to-green-100',
                  border: 'border-green-200',
                  text: 'text-green-700',
                  textLight: 'text-green-600',
                  bgBadge: 'bg-green-100',
                  textBadge: 'text-green-800',
                  bgFooter: 'from-green-50 to-green-100',
                  borderFooter: 'border-green-200',
                  textFooter: 'text-green-900'
                },
                red: {
                  bg: 'from-red-50 to-red-100',
                  border: 'border-red-200',
                  text: 'text-red-700',
                  textLight: 'text-red-600',
                  bgBadge: 'bg-red-100',
                  textBadge: 'text-red-800',
                  bgFooter: 'from-red-50 to-red-100',
                  borderFooter: 'border-red-200',
                  textFooter: 'text-red-900'
                },
                orange: {
                  bg: 'from-orange-50 to-orange-100',
                  border: 'border-orange-200',
                  text: 'text-orange-700',
                  textLight: 'text-orange-600',
                  bgBadge: 'bg-orange-100',
                  textBadge: 'text-orange-800',
                  bgFooter: 'from-orange-50 to-orange-100',
                  borderFooter: 'border-orange-200',
                  textFooter: 'text-orange-900'
                },
                blue: {
                  bg: 'from-blue-50 to-blue-100',
                  border: 'border-blue-200',
                  text: 'text-blue-700',
                  textLight: 'text-blue-600',
                  bgBadge: 'bg-blue-100',
                  textBadge: 'text-blue-800',
                  bgFooter: 'from-blue-50 to-blue-100',
                  borderFooter: 'border-blue-200',
                  textFooter: 'text-blue-900'
                },
                gray: {
                  bg: 'from-gray-50 to-gray-100',
                  border: 'border-gray-200',
                  text: 'text-gray-700',
                  textLight: 'text-gray-600',
                  bgBadge: 'bg-gray-100',
                  textBadge: 'text-gray-800',
                  bgFooter: 'from-gray-50 to-gray-100',
                  borderFooter: 'border-gray-200',
                  textFooter: 'text-gray-900'
                }
              };

              const colors = colorClasses[statusColor as keyof typeof colorClasses] || colorClasses.green;

              return (
                <div className="space-y-3 sm:space-y-6">
                  {/* Summary Cards - Compact for mobile, Large for desktop */}
                  <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">

                    {/* Target Card */}
                    <div className="@container p-2.5 sm:p-5 bg-gradient-to-br from-blue-50 to-blue-100/80 rounded-lg border border-blue-200 shadow-sm">
                      <p className="text-xs sm:text-sm text-blue-600 font-semibold">Total Target</p>
                      <p className="text-base sm:text-[clamp(1rem,9.5cqi,1.875rem)] whitespace-nowrap tabular-nums font-bold text-blue-700 mt-1 sm:mt-2 leading-tight">
                        Rp {Math.round(grandTotalTarget * 0.9).toLocaleString('id-ID')}
                      </p>
                      <p className="text-[10px] sm:text-xs text-blue-600 mt-1">(90% dari Rp {Math.round(grandTotalTarget).toLocaleString('id-ID')})</p>
                    </div>

                    {/* Pencapaian Card */}
                    <div className="@container p-2.5 sm:p-5 bg-gradient-to-br from-green-50 to-green-100/80 rounded-lg border border-green-200 shadow-sm">
                      <p className="text-xs sm:text-sm text-green-600 font-semibold">Total Pencapaian</p>
                      <p className="text-base sm:text-[clamp(1rem,9.5cqi,1.875rem)] whitespace-nowrap tabular-nums font-bold text-green-700 mt-1 sm:mt-2 leading-tight">
                        Rp {grandTotalPencapaian.toLocaleString('id-ID')}
                      </p>
                      <p className="text-[10px] sm:text-xs text-green-600 mt-1">Dari hargaTerupdate</p>
                    </div>

                    {/* Companies Card */}
                    <div className="@container p-2.5 sm:p-5 bg-white rounded-lg border border-gray-200 shadow-sm">
                      <p className="text-xs sm:text-sm text-gray-600 font-semibold">Total Perusahaan</p>
                      <p className="text-base sm:text-[clamp(1rem,9.5cqi,1.875rem)] whitespace-nowrap tabular-nums font-bold text-primary mt-1 sm:mt-2 leading-tight">
                        {totalFilteredCompanies}
                      </p>
                      <p className="text-[10px] sm:text-xs text-gray-500 mt-1">Perusahaan</p>
                    </div>

                    {/* Rata-rata Pencapaian Card */}
                    <div className="@container p-2.5 sm:p-5 bg-gradient-to-br from-purple-50 to-indigo-100/80 rounded-lg border border-purple-200 shadow-sm">
                      <p className="text-xs sm:text-sm text-purple-600 font-semibold">Rata-rata Pencapaian</p>
                      <p className="text-base sm:text-[clamp(1rem,9.5cqi,1.875rem)] whitespace-nowrap tabular-nums font-bold text-purple-700 mt-1 sm:mt-2 leading-tight">
                        Rp {
                          (() => {
                            // Hitung jumlah bulan yang punya data pencapaian
                            const monthsWithPencapaian = Object.keys(monthlyPencapaianData).filter(key => key !== 'Unknown');
                            const jumlahBulan = monthsWithPencapaian.length || 1;
                            return Math.round(grandTotalPencapaian / jumlahBulan).toLocaleString('id-ID');
                          })()
                        }
                      </p>
                      <p className="text-[10px] sm:text-xs text-purple-600 mt-1">
                        Per Bulan ({
                          (() => {
                            const monthsWithPencapaian = Object.keys(monthlyPencapaianData).filter(key => key !== 'Unknown');
                            return `${monthsWithPencapaian.length} bulan dengan data`;
                          })()
                        })
                      </p>
                    </div>
                  </div>

                  {/* Chart - Target vs Pencapaian */}
                  <div className="flex items-center justify-between">
                      <h3 className="text-lg font-semibold">Chart Target vs Pencapaian Per Bulan</h3>
                      <Select value={selectedChartType} onValueChange={setSelectedChartType}>
                        <SelectTrigger className="w-32 h-8">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="area">Area</SelectItem>
                          <SelectItem value="bar">Bar</SelectItem>
                          <SelectItem value="line">Line</SelectItem>
                          <SelectItem value="pie">Pie</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  <div>
                  <ChartCardPencapaianMonthly
                    title={`Target vs Pencapaian Per Bulan${filterStatus !== 'all' ? ` - ${filterStatus.toUpperCase()}` : ''}`}
                    data={chartData}
                    statusColor={statusColor}
                    chartType={selectedChartType}
                    isFullWidth={true}
                  />
                  </div>

                </div>
              );
            })()}
          </CardContent>
          <div className="absolute bottom-3 right-3 z-10">
            <PanduanInfo
              title="Breakdown Target VS Pencapaian"
              headerFrom="from-blue-600"
              headerTo="to-indigo-600"
              items={[
                { label: 'TARGET / BULAN', desc: 'Dari hargaKontrak, dikelompokkan per bulanExpDate (jatuh tempo). Filter: tahun, status sertifikat, kategori produk.', color: 'amber' },
                { label: 'PENCAPAIAN / BULAN', desc: 'Dari hargaTerupdate (DONE) / hargaKontrak (lainnya), dikelompokkan per bulanTtdNotif.', color: 'green' },
                { label: 'STATUS = ALL', desc: 'Pencapaian hanya menampilkan data berstatus DONE.', color: 'blue' },
                { label: 'STATUS DIPILIH', desc: 'Menampilkan status yang dipilih saja (tidak terbatas DONE).', color: 'purple' },
              ]}
            />
          </div>
        </Card>

        {/* Kuadran Analytics - Monthly Trend */}
        <Card id="pptx-chart-kuadran" className="relative">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5" />
                  Kuadran Analytics - Monthly Trend
                </CardTitle>
                <CardDescription className="mt-1">
                  Distribusi kuadran per bulan berdasarkan bulan TTD Notif (DONE: hargaTerupdate, lainnya: hargaKontrak)
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {(() => {
              // Filter data that has kuadran field
              const dataWithKuadran = (filteredTargets || []).filter(t => t.kuadran);

              // Group by Bulan TTD Notif and Kuadran
              const monthlyKuadranData: { [key: string]: { [key: string]: { total: number; count: number } } } = {};

              dataWithKuadran.forEach(target => {
                // Extract month from bulanTtdNotif (format: YYYY-MM-DD)
                let bulan = 'Unknown';
                if (target.bulanTtdNotif) {
                  const dateMatch = target.bulanTtdNotif.match(/^(\d{4})-(\d{2})/);
                  if (dateMatch) {
                    const monthNum = parseInt(dateMatch[2]);
                    bulan = monthNum.toString();
                  }
                }

                const kuadran = target.kuadran || 'Unknown';
                // DONE status uses hargaTerupdate, others use hargaKontrak
                const amount = target.status === 'DONE'
                  ? (target.hargaTerupdate || 0)
                  : (target.hargaKontrak || 0);

                if (!monthlyKuadranData[bulan]) {
                  monthlyKuadranData[bulan] = {};
                }
                if (!monthlyKuadranData[bulan][kuadran]) {
                  monthlyKuadranData[bulan][kuadran] = {
                    total: 0,
                    count: 0
                  };
                }

                monthlyKuadranData[bulan][kuadran].total += amount;
                monthlyKuadranData[bulan][kuadran].count += 1;
              });

              // Sort months by month number
              const sortedMonths = Object.keys(monthlyKuadranData)
                .filter(bulan => bulan !== 'Unknown')
                .sort((a, b) => {
                  const orderA = parseInt(a) || 999;
                  const orderB = parseInt(b) || 999;
                  return orderA - orderB;
                });

              // Define kuadran order and colors
              const kuadranOrder = ['K1', 'K2', 'K3', 'K4'];

              // Month name mapping
              const monthNames: { [key: string]: string } = {
                '1': 'Januari', '2': 'Februari', '3': 'Maret', '4': 'April',
                '5': 'Mei', '6': 'Juni', '7': 'Juli', '8': 'Agustus',
                '9': 'September', '10': 'Oktober', '11': 'November', '12': 'Desember'
              };

              const kuadranColors: { [key: string]: { color: string; bg: string; border: string; gradient: string } } = {
                'K1': {
                  color: '#3B82F6', // Blue
                  bg: 'bg-blue-50',
                  border: 'border-blue-500',
                  gradient: 'from-blue-500 to-blue-600'
                },
                'K2': {
                  color: '#10B981', // Green
                  bg: 'bg-green-50',
                  border: 'border-green-500',
                  gradient: 'from-green-500 to-green-600'
                },
                'K3': {
                  color: '#F59E0B', // Orange
                  bg: 'bg-orange-50',
                  border: 'border-orange-500',
                  gradient: 'from-orange-500 to-orange-600'
                },
                'K4': {
                  color: '#8B5CF6', // Purple
                  bg: 'bg-purple-50',
                  border: 'border-purple-500',
                  gradient: 'from-purple-500 to-purple-600'
                }
              };

              // Calculate grand total amount
              const grandTotalAmount = Object.values(monthlyKuadranData).reduce((sum, month) => {
                return sum + Object.values(month).reduce((s, k) => s + k.total, 0);
              }, 0);
              const totalCount = dataWithKuadran.length;

              // Determine color based on filter status
              const getStatusColors = () => {
                switch (filterStatus) {
                  case 'DONE':
                    return {
                      bg: 'bg-gradient-to-r from-green-50 to-emerald-50',
                      border: 'border-green-200',
                      text: 'text-green-600',
                      iconBg: 'bg-gradient-to-r from-green-500 to-emerald-500'
                    };
                  case 'PROSES':
                    return {
                      bg: 'bg-gradient-to-r from-blue-50 to-cyan-50',
                      border: 'border-blue-200',
                      text: 'text-blue-600',
                      iconBg: 'bg-gradient-to-r from-blue-500 to-cyan-500'
                    };
                  case 'LOSS':
                    return {
                      bg: 'bg-gradient-to-r from-red-50 to-rose-50',
                      border: 'border-red-200',
                      text: 'text-red-600',
                      iconBg: 'bg-gradient-to-r from-red-500 to-rose-500'
                    };
                  case 'SUSPEND':
                    return {
                      bg: 'bg-gradient-to-r from-orange-50 to-amber-50',
                      border: 'border-orange-200',
                      text: 'text-orange-600',
                      iconBg: 'bg-gradient-to-r from-orange-500 to-amber-500'
                    };
                  case 'WAITING':
                    return {
                      bg: 'bg-gradient-to-r from-gray-50 to-slate-50',
                      border: 'border-gray-200',
                      text: 'text-gray-600',
                      iconBg: 'bg-gradient-to-r from-gray-500 to-slate-500'
                    };
                  default:
                    return {
                      bg: 'bg-gradient-to-r from-indigo-50 to-purple-50',
                      border: 'border-indigo-200',
                      text: 'text-indigo-600',
                      iconBg: 'bg-gradient-to-r from-indigo-500 to-purple-500'
                    };
                }
              };

              const statusColors = getStatusColors();

              return (
                <div className="space-y-3 sm:space-y-6">
                  {/* Total Summary */}
                  <div className={`${statusColors.bg} rounded-lg border ${statusColors.border} p-3 sm:p-4`}>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs sm:text-sm text-muted-foreground">Total: {totalCount} data</p>
                        <p className={`text-lg sm:text-xl font-bold ${statusColors.text}`}>
                          Rp {grandTotalAmount.toLocaleString('id-ID')}
                        </p>
                      </div>
                      <div className={`h-10 w-10 sm:h-12 sm:w-12 rounded-full ${statusColors.iconBg} flex items-center justify-center shadow`}>
                        <span className="text-white text-sm font-bold">∑</span>
                      </div>
                    </div>
                  </div>

                  {/* Summary Cards per Kuadran - Compact */}
                  <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
                    {kuadranOrder.map(kuadran => {
                      const kuadranTotal = Object.values(monthlyKuadranData).reduce((sum, month) => {
                        return sum + (month[kuadran]?.total || 0);
                      }, 0);
                      const kuadranCount = Object.values(monthlyKuadranData).reduce((sum, month) => {
                        return sum + (month[kuadran]?.count || 0);
                      }, 0);

                      // Calculate unique companies per kuadran
                      const kuadranCompanies = new Set(
                        dataWithKuadran
                          .filter(t => t.kuadran === kuadran)
                          .map(t => t.namaPerusahaan)
                      );
                      const kuadranCompanyCount = kuadranCompanies.size;

                      const colors = kuadranColors[kuadran] || kuadranColors['K1'];
                      const percentage = grandTotalAmount > 0 ? Math.round((kuadranTotal / grandTotalAmount) * 100) : 0;

                      const kBg   = kuadran === 'K1' ? 'border-blue-200 dark:border-blue-800 bg-gradient-to-br from-blue-50 to-sky-100 dark:from-blue-950/60 dark:to-sky-900/30'
                                  : kuadran === 'K2' ? 'border-emerald-200 dark:border-emerald-800 bg-gradient-to-br from-emerald-50 to-green-100 dark:from-emerald-950/60 dark:to-green-900/30'
                                  : kuadran === 'K3' ? 'border-amber-200 dark:border-amber-800 bg-gradient-to-br from-amber-50 to-orange-100 dark:from-amber-950/60 dark:to-orange-900/30'
                                  :                    'border-purple-200 dark:border-purple-800 bg-gradient-to-br from-purple-50 to-violet-100 dark:from-purple-950/60 dark:to-violet-900/30';
                      const kAccent = kuadran === 'K1' ? 'bg-blue-500'
                                    : kuadran === 'K2' ? 'bg-emerald-500'
                                    : kuadran === 'K3' ? 'bg-amber-500'
                                    :                    'bg-purple-500';
                      const kDecor1 = kuadran === 'K1' ? 'bg-blue-300'    : kuadran === 'K2' ? 'bg-emerald-300' : kuadran === 'K3' ? 'bg-amber-300'  : 'bg-purple-300';
                      const kDecor2 = kuadran === 'K1' ? 'bg-sky-400'     : kuadran === 'K2' ? 'bg-green-400'   : kuadran === 'K3' ? 'bg-orange-400' : 'bg-violet-400';
                      const kText   = kuadran === 'K1' ? 'text-blue-800 dark:text-blue-200'
                                    : kuadran === 'K2' ? 'text-emerald-800 dark:text-emerald-200'
                                    : kuadran === 'K3' ? 'text-amber-800 dark:text-amber-200'
                                    :                    'text-purple-800 dark:text-purple-200';
                      const kSub    = kuadran === 'K1' ? 'text-blue-600 dark:text-blue-400'
                                    : kuadran === 'K2' ? 'text-emerald-600 dark:text-emerald-400'
                                    : kuadran === 'K3' ? 'text-amber-600 dark:text-amber-400'
                                    :                    'text-purple-600 dark:text-purple-400';
                      return (
                        <div key={kuadran} className={`relative overflow-hidden rounded-2xl border p-4 shadow-sm ${kBg}`}>
                          <div className={`absolute -right-4 -top-4 w-20 h-20 rounded-full opacity-25 ${kDecor1}`} />
                          <div className={`absolute right-3 -bottom-4 w-12 h-12 rounded-full opacity-20 ${kDecor2}`} />
                          <div className="relative">
                            <div className="flex items-center justify-between mb-3">
                              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-sm font-extrabold text-white text-sm ${kAccent}`}>
                                {kuadran}
                              </div>
                              <span className={`px-2.5 py-1 rounded-full text-white text-xs font-extrabold shadow-sm ${kAccent}`}>
                                {percentage}%
                              </span>
                            </div>
                            <p className={`text-xl font-extrabold leading-tight mb-1 ${kText}`}>
                              Rp {kuadranTotal.toLocaleString('id-ID')}
                            </p>
                            <p className={`text-xs font-semibold mb-0.5 ${kSub}`}>
                              {kuadranCount} Sertifikat
                            </p>
                            <p className="text-xs text-muted-foreground">{kuadranCompanyCount} Perusahaan</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Chart - Monthly Trend by Kuadran */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-semibold">Chart Kuadran</h3>
                      <Select value={selectedChartType} onValueChange={setSelectedChartType}>
                        <SelectTrigger className="w-32 h-8">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="area">Area</SelectItem>
                          <SelectItem value="bar">Bar</SelectItem>
                          <SelectItem value="line">Line</SelectItem>
                          <SelectItem value="pie">Pie</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Chart Visualization */}
                    <ChartCardKuadranMonthly
                      title={`Distribusi Kuadran ${filterStatus !== 'all' ? ` - ${filterStatus.toUpperCase()}` : ''}`}
                      data={dataWithKuadran}
                      chartType={selectedChartType}
                    />
                  </div>
                </div>
              );
            })()}
          </CardContent>
          <div className="absolute bottom-3 right-3 z-10">
            <PanduanInfo
              title="Kuadran Analytics"
              headerFrom="from-violet-600"
              headerTo="to-purple-600"
              items={[
                { label: 'ACUAN WAKTU', desc: 'bulanTtdNotif — tanggal TTD notifikasi kontrak digunakan sebagai penentu bulan.', color: 'blue' },
                { label: 'NILAI', desc: 'DONE → hargaTerupdate; status lain → hargaKontrak.', color: 'green' },
                { label: 'KUADRAN', desc: 'Segmentasi klien (Q1–Q4) yang diisi manual pada setiap record di data CRM.', color: 'amber' },
                { label: 'FILTER AKTIF', desc: 'Tahun (dari bulanTtdNotif untuk DONE), bulan TTD range, kategori produk, PIC CRM.', color: 'gray' },
              ]}
            />
          </div>
        </Card>

        {/* Associate Category Analytics - Monthly Trend */}
        <Card id="pptx-chart-associate" className="relative">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5" />
                  Associate Category Analytics - Monthly Trend
                </CardTitle>
                <CardDescription className="mt-1">
                  Chart Direct vs Associate per bulan {filterStatus !== 'all' ? `- Status: ${filterStatus.toUpperCase()}` : '(Semua Status)'}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {(() => {
              // Use filteredTargets as base so all standard filters (status, picCrm, etc.) are applied
              const dataWithAssociate = (filteredTargets || []).filter(t => {
                const hasBulanTtdNotif = t.bulanTtdNotif && t.bulanTtdNotif !== '';
                const hasAssociate = t.directOrAssociate && t.directOrAssociate.trim() !== '';

                // DONE with bulanTtdNotif: override year check using TTD year (may differ from t.tahun)
                // Non-DONE: filteredTargets already applied year filter via t.tahun
                let matchesTahun = true;
                if (hasBulanTtdNotif && filterTahun !== 'all') {
                  const ttdDate = new Date(t.bulanTtdNotif!);
                  const ttdYear = ttdDate.getFullYear();
                  matchesTahun = ttdYear.toString() === filterTahun;
                }

                return hasAssociate && matchesTahun;
              });

              // Debug: log total counts
              // console.log('=== ASSOCIATE CATEGORY DEBUG ===');
              // console.log('Total Data:', crmTargets?.length);
              // console.log('Filtered Count:', dataWithAssociate.length);
              // console.log('Filter Tipe Produk:', filterTipeProduk);
              // console.log('Filter Kategori Produk:', filterKategoriProduk);
              // console.log('Filter Tahun:', filterTahun);
              // console.log('Filter Status Sertifikat:', filterStatusSertifikatTerbit);
              // console.log('Sample filtered data:', dataWithAssociate.slice(0, 3).map(t => ({ produk: t.produk, status: t.status, sertifikat: t.statusSertifikat, std: t.std })));
              // console.log('=============================');

              return (
                <div className="space-y-6">
                  {/* Summary Cards per Associate Type */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {['Direct', 'Associate'].map(assocType => {
                      const assocTotal = dataWithAssociate
                        .filter(t => t.directOrAssociate && t.directOrAssociate.toLowerCase() === assocType.toLowerCase())
                        .reduce((sum, t) => sum + (t.status === 'DONE' ? (t.hargaTerupdate || 0) : (t.hargaKontrak || 0)), 0);
                      const assocCount = dataWithAssociate.filter(t => t.directOrAssociate && t.directOrAssociate.toLowerCase() === assocType.toLowerCase()).length;

                      // Calculate unique companies per associate type
                      const assocCompanies = new Set(
                        dataWithAssociate
                          .filter(t => t.directOrAssociate && t.directOrAssociate.toLowerCase() === assocType.toLowerCase())
                          .map(t => t.namaPerusahaan)
                      );
                      const assocCompanyCount = assocCompanies.size;

                      const colors = assocType === 'Direct'
                        ? { color: '#3B82F6', bg: 'bg-blue-50', border: 'border-blue-500', gradient: 'from-blue-500 to-blue-600' }
                        : { color: '#10B981', bg: 'bg-green-50', border: 'border-green-500', gradient: 'from-green-500 to-green-600' };

                      const grandTotal = dataWithAssociate.reduce((sum, t) => sum + (t.status === 'DONE' ? (t.hargaTerupdate || 0) : (t.hargaKontrak || 0)), 0);
                      const percentage = grandTotal > 0 ? Math.round((assocTotal / grandTotal) * 100) : 0;

                      const isDirect = assocType === 'Direct';
                      return (
                        <div key={assocType} className={`relative overflow-hidden rounded-2xl border p-5 shadow-sm ${
                          isDirect
                            ? 'border-blue-200 dark:border-blue-800 bg-gradient-to-br from-blue-50 to-sky-100 dark:from-blue-950/60 dark:to-sky-900/30'
                            : 'border-emerald-200 dark:border-emerald-800 bg-gradient-to-br from-emerald-50 to-green-100 dark:from-emerald-950/60 dark:to-green-900/30'
                        }`}>
                          <div className={`absolute -right-5 -top-5 w-24 h-24 rounded-full opacity-25 ${isDirect ? 'bg-blue-300' : 'bg-emerald-300'}`} />
                          <div className={`absolute right-4 -bottom-5 w-14 h-14 rounded-full opacity-20 ${isDirect ? 'bg-sky-400' : 'bg-green-400'}`} />
                          <div className="relative">
                            <div className="flex items-center justify-between mb-3">
                              <div className="flex items-center gap-2">
                                <div className={`p-2 rounded-xl shadow-sm ${isDirect ? 'bg-blue-500' : 'bg-emerald-500'}`}>
                                  {isDirect
                                    ? <Users className="w-4 h-4 text-white" />
                                    : <Building2 className="w-4 h-4 text-white" />
                                  }
                                </div>
                                <p className={`text-sm font-bold uppercase tracking-wide ${isDirect ? 'text-blue-700 dark:text-blue-300' : 'text-emerald-700 dark:text-emerald-300'}`}>
                                  {assocType}
                                </p>
                              </div>
                              <span className={`px-2.5 py-1 rounded-full text-white text-xs font-extrabold shadow-sm ${isDirect ? 'bg-blue-500' : 'bg-emerald-500'}`}>
                                {percentage}%
                              </span>
                            </div>
                            <p className={`text-2xl font-extrabold leading-tight mb-1 ${isDirect ? 'text-blue-800 dark:text-blue-200' : 'text-emerald-800 dark:text-emerald-200'}`}>
                              Rp {assocTotal.toLocaleString('id-ID')}
                            </p>
                            <p className={`text-sm font-semibold mb-1 ${isDirect ? 'text-blue-600 dark:text-blue-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                              {assocCount} Sertifikat
                            </p>
                            <p className="text-xs text-muted-foreground">{assocCompanyCount} Perusahaan</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Chart - Monthly Trend by Associate Type */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-semibold">Trend Direct vs Associate Per Bulan</h3>
                      <Select value={selectedAssociateChartType} onValueChange={setSelectedAssociateChartType}>
                        <SelectTrigger className="w-32 h-8">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="area">Area</SelectItem>
                          <SelectItem value="bar">Bar</SelectItem>
                          <SelectItem value="line">Line</SelectItem>
                          <SelectItem value="pie">Pie</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Chart Visualization */}
                    <ChartCardAssociateMonthly
                      title={`Distribusi Direct vs Associate Per Bulan${filterTahun !== 'all' ? ` - ${filterTahun}` : ''}`}
                      data={dataWithAssociate}
                      chartType={selectedAssociateChartType}
                    />
                  </div>

                  {/* Top 10 Associates */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-semibold">Top 10 Associate</h3>
                      <Select value={selectedTopAssociateChartType} onValueChange={setSelectedTopAssociateChartType}>
                        <SelectTrigger className="w-32 h-8">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="area">Area</SelectItem>
                          <SelectItem value="bar">Bar</SelectItem>
                          <SelectItem value="line">Line</SelectItem>
                          <SelectItem value="pie">Pie</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Calculate Top 10 Associates */}
                    <div className="relative overflow-hidden rounded-xl border border-purple-200/50 shadow-lg bg-gradient-to-br from-purple-50/50 to-blue-50/30 p-6">
                      {/* Futuristic background overlay */}
                      <div className="absolute inset-0 bg-gradient-to-br from-purple-500/15 via-violet-400/10 to-transparent opacity-80 pointer-events-none rounded-xl"></div>
                      <div className="absolute inset-0 bg-gradient-to-tr from-purple-500/5 via-transparent to-blue-500/5 pointer-events-none rounded-xl"></div>

                      <div className="relative z-10">
                    {(() => {
                      // Group by namaAssociate and get totals (ONLY Associate, exclude Direct)
                      const associateTotals: { [key: string]: { total: number; count: number; companies: Set<string> } } = {};

                      dataWithAssociate.forEach(target => {
                        // Filter: ONLY include Associate (case-insensitive), exclude Direct
                        const directOrAssociateUpper = (target.directOrAssociate || '').toUpperCase();
                        if (directOrAssociateUpper !== 'ASSOCIATE') {
                          return; // Skip Direct and empty/undefined
                        }

                        const associate = target.namaAssociate || 'Unknown';
                        const amount = target.status === 'DONE' ? (target.hargaTerupdate || 0) : (target.hargaKontrak || 0);
                        const company = target.namaPerusahaan;

                        if (!associateTotals[associate]) {
                          associateTotals[associate] = {
                            total: 0,
                            count: 0,
                            companies: new Set()
                          };
                        }

                        associateTotals[associate].total += amount;
                        associateTotals[associate].count += 1;
                        if (company) {
                          associateTotals[associate].companies.add(company);
                        }
                      });

                      // Sort and get top 10
                      const top10Associates = Object.entries(associateTotals)
                        .map(([name, data]) => ({
                          name,
                          total: data.total,
                          count: data.count,
                          companyCount: data.companies.size
                        }))
                        .sort((a, b) => b.total - a.total)
                        .slice(0, 10);

                      // Generate colors for top 10 - Purple gradient
                      const top10Colors = [
                        '#8B5CF6', // Purple 500
                        '#7C3AED', // Violet 600
                        '#6D28D9', // Violet 700
                        '#A78BFA', // Violet 400
                        '#8B5CF6', // Purple 500
                        '#7C3AED', // Violet 600
                        '#6D28D9', // Violet 700
                        '#A78BFA', // Violet 400
                        '#8B5CF6', // Purple 500
                        '#7C3AED', // Violet 600
                      ];

                      const hasData = top10Associates.length > 0;

                      if (!hasData) {
                        return (
                          <div className="text-center py-8 text-muted-foreground">
                            <p>Tidak ada data associate</p>
                          </div>
                        );
                      }

                      return (
                        <div className="overflow-x-auto overflow-y-hidden pb-2">
                          <div style={{ minWidth: `${top10Associates.length * 80}px` }}>
                            <div className="h-[400px]">
                              <ResponsiveContainer width="100%" height="100%">
                            {(() => {
                              switch (selectedTopAssociateChartType) {
                                case 'bar':
                                  return (
                                    <BarChart data={top10Associates} margin={{ top: 20, right: 30, left: -30, bottom: 40 }}>
                                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                                      <XAxis dataKey="name" tick={{ fontSize: 12, fontWeight: 600 }} className="fill-foreground" />
                                      <YAxis
                                        tick={{ fontSize: 9 }}
                                        className="fill-muted-foreground"
                                        width={60}
                                        tickFormatter={(value: number) => {
                                          if (value >= 1000000000) {
                                            return `${(value / 1000000000).toFixed(1)}M`;
                                          } else if (value >= 1000000) {
                                            return `${(value / 1000000).toFixed(0)}Jt`;
                                          }
                                          return value >= 1000 ? `${(value / 1000).toFixed(0)}K` : value.toString();
                                        }}
                                      />
                                      <Tooltip
                                        content={({ active, payload }) => {
                                          if (active && payload && payload.length) {
                                            const data = payload[0].payload;
                                            return (
                                              <div className="bg-background border rounded-lg shadow-lg p-2">
                                                <p className="font-semibold text-sm mb-1">{data.name}</p>
                                                <p className="text-xs text-muted-foreground">{data.count} Sertifikat . {data.companyCount} Perusahaan</p>
                                                <p className="text-sm font-bold">Rp {data.total.toLocaleString('id-ID')}</p>
                                              </div>
                                            );
                                          }
                                          return null;
                                        }}
                                      />
                                      <Bar dataKey="total" radius={[4, 4, 0, 0]}>
                                        {top10Associates.map((assoc, index) => (
                                          <Cell key={`cell-${index}`} fill={top10Colors[index]} />
                                        ))}
                                        <LabelList
                                          dataKey="total"
                                          position="top"
                                          fontSize={13}
                                          fontWeight="bold"
                                          formatter={(value: number) => {
                                            if (value >= 1000000000) return (value / 1000000000).toFixed(1) + 'M';
                                            else if (value >= 1000000) return (value / 1000000).toFixed(1) + 'Jt';
                                            else return (value / 1000).toFixed(0) + 'rb';
                                          }}
                                        />
                                      </Bar>
                                    </BarChart>
                                  );

                                case 'line':
                                  return (
                                    <LineChart data={top10Associates} margin={{ top: 20, right: 30, left: -30, bottom: 40 }}>
                                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                                      <XAxis dataKey="name" tick={{ fontSize: 12, fontWeight: 600 }} className="fill-foreground" />
                                      <YAxis
                                        tick={{ fontSize: 9 }}
                                        className="fill-muted-foreground"
                                        width={60}
                                        tickFormatter={(value: number) => {
                                          if (value >= 1000000000) {
                                            return `${(value / 1000000000).toFixed(1)}M`;
                                          } else if (value >= 1000000) {
                                            return `${(value / 1000000).toFixed(0)}Jt`;
                                          }
                                          return value >= 1000 ? `${(value / 1000).toFixed(0)}K` : value.toString();
                                        }}
                                      />
                                      <Tooltip
                                        content={({ active, payload }) => {
                                          if (active && payload && payload.length) {
                                            const data = payload[0].payload;
                                            return (
                                              <div className="bg-background border rounded-lg shadow-lg p-2">
                                                <p className="font-semibold text-sm mb-1">{data.name}</p>
                                                <p className="text-xs text-muted-foreground">{data.count} Sertifikat . {data.companyCount} Perusahaan</p>
                                                <p className="text-sm font-bold">Rp {data.total.toLocaleString('id-ID')}</p>
                                              </div>
                                            );
                                          }
                                          return null;
                                        }}
                                      />
                                      <Line
                                        type="monotone"
                                        dataKey="total"
                                        stroke="#3B82F6"
                                        strokeWidth={3}
                                        dot={{ fill: '#3B82F6', strokeWidth: 2, r: 6 }}
                                        activeDot={{ r: 8 }}
                                      >
                                        <LabelList
                                          dataKey="total"
                                          position="top"
                                          fontSize={13}
                                          fontWeight="bold"
                                          fill="#3B82F6"
                                          formatter={(value: number) => {
                                            if (value >= 1000000000) return (value / 1000000000).toFixed(1) + 'M';
                                            else if (value >= 1000000) return (value / 1000000).toFixed(1) + 'Jt';
                                            else return (value / 1000).toFixed(0) + 'rb';
                                          }}
                                        />
                                      </Line>
                                    </LineChart>
                                  );

                                case 'pie':
                                  const pieData = top10Associates.map((assoc, index) => ({
                                    name: assoc.name,
                                    value: assoc.total,
                                    count: assoc.count,
                                    companyCount: assoc.companyCount,
                                    color: top10Colors[index]
                                  }));

                                  return (
                                    <PieChart width={400} height={400}>
                                      <Pie
                                        data={pieData}
                                        cx="50%"
                                        cy="50%"
                                        labelLine={true}
                                        label={(props: any) => {
                                          const { cx, cy, midAngle, outerRadius, name, value, count, companyCount } = props;
                                          const RADIAN = Math.PI / 180;
                                          const radius = outerRadius + 35;
                                          const x = cx + radius * Math.cos(-midAngle * RADIAN);
                                          const y = cy + radius * Math.sin(-midAngle * RADIAN);
                                          const anchor = x > cx ? 'start' : 'end';
                                          let amount = '';
                                          if (value >= 1000000000) amount = (value / 1000000000).toFixed(1) + 'M';
                                          else if (value >= 1000000) amount = (value / 1000000).toFixed(1) + 'Jt';
                                          else amount = (value / 1000).toFixed(0) + 'rb';
                                          return (
                                            <text x={x} y={y} textAnchor={anchor} dominantBaseline="central" fontSize={13} fill="#555">
                                              <tspan x={x} dy="-7" fontWeight="600">{name}: {amount}</tspan>
                                              <tspan x={x} dy="16" fontSize={12} fill="#888" fontWeight="600">{count} Sertifikat · {companyCount} Perusahaan</tspan>
                                            </text>
                                          );
                                        }}
                                        outerRadius={110}
                                        dataKey="value"
                                      >
                                        {pieData.map((entry, index) => (
                                          <Cell key={`cell-${index}`} fill={entry.color} />
                                        ))}
                                      </Pie>
                                      <Tooltip
                                        content={({ active, payload }) => {
                                          if (active && payload && payload.length) {
                                            const data = payload[0].payload;
                                            return (
                                              <div className="bg-background border rounded-lg shadow-lg p-2">
                                                <p className="font-semibold text-sm mb-1">{data.name}</p>
                                                <p className="text-xs text-muted-foreground">{data.count} Sertifikat . {data.companyCount} Perusahaan</p>
                                                <p className="text-sm font-bold">Rp {data.value.toLocaleString('id-ID')}</p>
                                              </div>
                                            );
                                          }
                                          return null;
                                        }}
                                      />
                                    </PieChart>
                                  );

                                default: // area
                                  return (
                                    <AreaChart data={top10Associates} margin={{ top: 20, right: 30, left: -30, bottom: 40 }}>
                                      <defs>
                                        <linearGradient id="colorTopAssociate" x1="0" y1="0" x2="0" y2="1">
                                          <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.8}/>
                                          <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0.1}/>
                                        </linearGradient>
                                      </defs>
                                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                                      <XAxis dataKey="name" tick={{ fontSize: 12, fontWeight: 600 }} className="fill-foreground" />
                                      <YAxis
                                        tick={{ fontSize: 9 }}
                                        className="fill-muted-foreground"
                                        width={60}
                                        tickFormatter={(value: number) => {
                                          if (value >= 1000000000) {
                                            return `${(value / 1000000000).toFixed(1)}M`;
                                          } else if (value >= 1000000) {
                                            return `${(value / 1000000).toFixed(0)}Jt`;
                                          }
                                          return value >= 1000 ? `${(value / 1000).toFixed(0)}K` : value.toString();
                                        }}
                                      />
                                      <Tooltip
                                        content={({ active, payload }) => {
                                          if (active && payload && payload.length) {
                                            const data = payload[0].payload;
                                            return (
                                              <div className="bg-background border rounded-lg shadow-lg p-2">
                                                <p className="font-semibold text-sm mb-1">{data.name}</p>
                                                <p className="text-xs text-muted-foreground">{data.count} Sertifikat . {data.companyCount} Perusahaan</p>
                                                <p className="text-sm font-bold">Rp {data.total.toLocaleString('id-ID')}</p>
                                              </div>
                                            );
                                          }
                                          return null;
                                        }}
                                      />
                                      <Area
                                        type="monotone"
                                        dataKey="total"
                                        stroke="#3B82F6"
                                        strokeWidth={2}
                                        fill="url(#colorTopAssociate)"
                                      >
                                        <LabelList
                                          dataKey="total"
                                          position="top"
                                          fontSize={13}
                                          fontWeight="bold"
                                          fill="#3B82F6"
                                          formatter={(value: number) => {
                                            if (value >= 1000000000) return (value / 1000000000).toFixed(1) + 'M';
                                            else if (value >= 1000000) return (value / 1000000).toFixed(1) + 'Jt';
                                            else return (value / 1000).toFixed(0) + 'rb';
                                          }}
                                        />
                                      </Area>
                                    </AreaChart>
                                  );
                              }
                            })()}
                          </ResponsiveContainer>
                        </div>
                          </div>
                        </div>
                      );
                    })()}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </CardContent>
          <div className="absolute bottom-3 right-3 z-10">
            <PanduanInfo
              title="Associate Category Analytics"
              headerFrom="from-teal-600"
              headerTo="to-cyan-600"
              items={[
                { label: 'DIRECT', desc: 'Kontrak langsung dari BSN tanpa melalui mitra / partner.', color: 'blue' },
                { label: 'ASSOCIATE', desc: 'Kontrak yang diproses melalui mitra atau partner associate.', color: 'green' },
                { label: 'ACUAN WAKTU', desc: 'bulanTtdNotif untuk DONE; tahun kontrak (t.tahun) untuk non-DONE.', color: 'amber' },
                { label: 'NILAI', desc: 'DONE → hargaTerupdate; status lain → hargaKontrak.', color: 'purple' },
                { label: 'FILTER AKTIF', desc: 'Semua filter utama: tahun, bulan TTD, kategori produk, PIC CRM, status.', color: 'gray' },
              ]}
            />
          </div>
        </Card>

        {/* Sales Performance Analytics */}
        <Card id="pptx-chart-sales" className="relative">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5" />
                  Sales Performance Analytics - By Sales Person
                </CardTitle>
                <CardDescription className="mt-1">
                  Performa semua sales berdasarkan bulan TTD Notif {filterStatus !== 'all' ? `- Status: ${filterStatus.toUpperCase()}` : '(Semua Status)'} & sertifikat terbit
                </CardDescription>
              </div>
              <Select value={selectedTopAssociateChartType} onValueChange={setSelectedTopAssociateChartType}>
                <SelectTrigger className="w-32 h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bar">Bar</SelectItem>
                  <SelectItem value="line">Line</SelectItem>
                  <SelectItem value="pie">Pie</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            <div className="relative overflow-hidden rounded-xl border border-orange-200/50 shadow-lg bg-gradient-to-br from-orange-50/50 to-amber-50/30 p-6">
              {/* Futuristic background overlay */}
              <div className="absolute inset-0 bg-gradient-to-br from-orange-500/15 via-amber-400/10 to-transparent opacity-80 pointer-events-none rounded-xl"></div>
              <div className="absolute inset-0 bg-gradient-to-tr from-orange-500/5 via-transparent to-amber-500/5 pointer-events-none rounded-xl"></div>

              <div className="relative z-10">
                {(() => {
                  // Create lookup map for sales names from master-sales.json
                  const salesLookupMap: { [key: string]: string } = {};
                  masterSalesData.forEach((sales: any) => {
                    salesLookupMap[sales.nama] = `${sales.nama} ${sales.nama_lengkap}`;
                  });

                  // Use filteredTargets as base so all standard filters (status, picCrm, etc.) are applied
                  const dataWithSalesTtdNotif = (filteredTargets || []).filter(t => {
                    const hasBulanTtdNotif = !!(t.bulanTtdNotif);

                    // Parse bulanTtdNotif to get month and year
                    let ttdMonth = 0;
                    let ttdYear: number | null = null;

                    if (hasBulanTtdNotif) {
                      const dateParts = t.bulanTtdNotif!.split('-');
                      if (dateParts.length === 3) {
                        const year = parseInt(dateParts[0]);
                        const month = parseInt(dateParts[1]);
                        if (!isNaN(month) && month >= 1 && month <= 12 && !isNaN(year)) {
                          ttdMonth = month;
                          ttdYear = year;
                        }
                      }
                    }

                    if (hasBulanTtdNotif) {
                      // Records with bulanTtdNotif: apply TTD year and range filter
                      const matchesTahun = filterTahun === 'all' || (ttdYear !== null && ttdYear.toString() === filterTahun);
                      let matchesBulanRange = true;
                      if (filterBulanTTDEnabled && ttdMonth > 0) {
                        const fromMonth = filterFromBulanTTD !== 'all' ? parseInt(filterFromBulanTTD) : 1;
                        const toMonth = filterToBulanTTD !== 'all' ? parseInt(filterToBulanTTD) : 12;
                        matchesBulanRange = ttdMonth >= fromMonth && ttdMonth <= toMonth;
                      }
                      return matchesTahun && matchesBulanRange;
                    } else {
                      // Non-DONE without bulanTtdNotif: bulan TTD filter doesn't apply to them
                      // filteredTargets already applied year filter via t.tahun
                      return true;
                    }
                  });

                  // Group by sales and get totals
                  const salesTotals: { [key: string]: { total: number; count: number; companies: Set<string> } } = {};

                  dataWithSalesTtdNotif.forEach(target => {
                    const sales = target.sales || 'Unknown';
                    const amount = target.status === 'DONE' ? (target.hargaTerupdate || 0) : (target.hargaKontrak || 0);
                    const company = target.namaPerusahaan;

                    if (!salesTotals[sales]) {
                      salesTotals[sales] = {
                        total: 0,
                        count: 0,
                        companies: new Set()
                      };
                    }

                    salesTotals[sales].total += amount;
                    salesTotals[sales].count += 1;
                    if (company) {
                      salesTotals[sales].companies.add(company);
                    }
                  });

                  // Create chart data from ALL sales in master-sales.json
                  const allSales = masterSalesData.map((sales: any) => {
                    const salesData = salesTotals[sales.nama];
                    const photoUrl = sales.photo || '';
                    return {
                      name: sales.nama,
                      displayName: `${sales.nama} ${sales.nama_lengkap}`,
                      photo: photoUrl,
                      total: salesData ? salesData.total : 0,
                      count: salesData ? salesData.count : 0,
                      companyCount: salesData ? salesData.companies.size : 0
                    };
                  }).sort((a, b) => b.total - a.total); // Sort by total descending

                  // console.log('allSales data:', allSales.slice(0, 3));

                  // Preload all images
                  allSales.forEach((sales) => {
                    if (sales.photo) {
                      const img = new Image();
                      img.src = sales.photo;
                    }
                  });

                  // Generate colors for all sales - Orange tua solid
                  const generateSalesColors = (index: number) => {
                    return '#C2410C'; // Orange 700 (orange tua) - same color for all
                  };

                  return (
                    <div className="overflow-x-auto overflow-y-hidden pb-2">
                      <div style={{ minWidth: `${allSales.length * 80}px` }}>
                        <div className="h-[400px]">
                          <ResponsiveContainer width="100%" height="100%">
                            {(() => {
                              switch (selectedTopAssociateChartType) {
                                case 'bar':
                                  return (
                                    <BarChart data={allSales} margin={{ top: 120, right: 30, left: -50, bottom: -10 }}>
                                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                                      <XAxis
                                        dataKey="displayName"
                                        tick={{ fontSize: 11, fontWeight: 600 }}
                                        className="fill-foreground"
                                        angle={-45}
                                        textAnchor="end"
                                        height={80}
                                      />
                                      <YAxis
                                        tick={{ fontSize: 9 }}
                                        className="fill-muted-foreground"
                                        width={80}
                                        tickFormatter={(value: number) => {
                                          if (value >= 1000000000) {
                                            return `${(value / 1000000000).toFixed(1)}M`;
                                          } else if (value >= 1000000) {
                                            return `${(value / 1000000).toFixed(0)}Jt`;
                                          }
                                          return value >= 1000 ? `${(value / 1000).toFixed(0)}K` : value.toString();
                                        }}
                                      />
                                      <Tooltip
                                        content={({ active, payload }) => {
                                          if (active && payload && payload.length) {
                                            const data = payload[0].payload;
                                            return (
                                              <div className="bg-background border rounded-lg shadow-lg p-2">
                                                <p className="font-semibold text-sm mb-1">{data.displayName}</p>
                                                <p className="text-xs text-muted-foreground">{data.count} Sertifikat . {data.companyCount} Perusahaan</p>
                                                <p className="text-sm font-bold">Rp {data.total.toLocaleString('id-ID')}</p>
                                              </div>
                                            );
                                          }
                                          return null;
                                        }}
                                      />
                                      <Bar dataKey="total" radius={[4, 4, 0, 0]}>
                                        {allSales.map((sales, index) => (
                                          <Cell key={`cell-${index}`} fill={generateSalesColors(index)} />
                                        ))}
                                        <LabelList
                                          dataKey="total"
                                          position="top"
                                          content={(props: any) => {
                                            const { x, y, value, index } = props;
                                            const salesData = allSales[index];
                                            const salesName = salesData?.name || '';
                                            const salesPhoto = salesData?.photo || '';
                                            const salesDisplayName = salesData?.displayName || '';

                                            const formattedValue = value >= 1000000000
                                              ? (value / 1000000000).toFixed(1) + 'M'
                                              : value >= 1000000
                                              ? (value / 1000000).toFixed(1) + 'Jt'
                                              : (value / 1000).toFixed(0) + 'rb';

                                            const initial = salesName ? salesName.charAt(0) : '?';

                                            // console.log('Rendering label for:', salesName, 'Photo:', salesPhoto, 'Has photo:', !!salesPhoto, 'Index:', index);

                                            return (
                                              <g transform={`translate(${x}, ${y})`}>
                                                <foreignObject
                                                  x={0}
                                                  y={-100}
                                                  width={70}
                                                  height={110}
                                                  requiredExtensions="http://www.w3.org/1999/xhtml"
                                                >
                                                  <div>
                                                    <div
                                                      style={{
                                                        display: 'flex',
                                                        flexDirection: 'column',
                                                        alignItems: 'center',
                                                        gap: '8px',
                                                        padding: '5px',
                                                      }}
                                                    >
                                                      {salesPhoto ? (
                                                        <img
                                                          src={salesPhoto}
                                                          alt={salesDisplayName}
                                                          width={70}
                                                          height={70}
                                                          loading="eager"
                                                          crossOrigin="anonymous"
                                                          style={{
                                                            borderRadius: '50%',
                                                            objectFit: 'cover',
                                                            border: '2px solid #F97316',
                                                            boxShadow: '0 2px 8px rgba(249, 115, 22, 0.3)',
                                                            display: 'block',
                                                            backgroundColor: '#f0f0f0',
                                                          }}
                                                        />
                                                      ) : (
                                                        <div
                                                          style={{
                                                            width: '50px',
                                                            height: '50px',
                                                            borderRadius: '50%',
                                                            backgroundColor: '#F97316',
                                                            border: '2px solid #F97316',
                                                            boxShadow: '0 2px 8px rgba(249, 115, 22, 0.3)',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            fontSize: '20px',
                                                            fontWeight: 'bold',
                                                            color: 'white',
                                                          }}
                                                        >
                                                          {initial}
                                                        </div>
                                                      )}
                                                      <div
                                                        style={{
                                                          fontSize: '12px',
                                                          fontWeight: 'bold',
                                                          color: '#F97316',
                                                          textAlign: 'center',
                                                          whiteSpace: 'nowrap',
                                                        }}
                                                      >
                                                        {formattedValue}
                                                      </div>
                                                    </div>
                                                  </div>
                                                </foreignObject>
                                              </g>
                                            );
                                          }}
                                        />
                                      </Bar>
                                    </BarChart>
                                  );

                            case 'line':
                              return (
                                <LineChart data={allSales} margin={{ top: 20, right: 30, left: -50, bottom: 60 }}>
                                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                                  <XAxis
                                    dataKey="displayName"
                                    tick={{ fontSize: 11, fontWeight: 600 }}
                                    className="fill-foreground"
                                    angle={-45}
                                    textAnchor="end"
                                    height={80}
                                  />
                                  <YAxis
                                    tick={{ fontSize: 9 }}
                                    className="fill-muted-foreground"
                                    width={80}
                                    tickFormatter={(value: number) => {
                                      if (value >= 1000000000) {
                                        return `${(value / 1000000000).toFixed(1)}M`;
                                      } else if (value >= 1000000) {
                                        return `${(value / 1000000).toFixed(0)}Jt`;
                                      }
                                      return value >= 1000 ? `${(value / 1000).toFixed(0)}K` : value.toString();
                                    }}
                                  />
                                  <Tooltip
                                    content={({ active, payload }) => {
                                      if (active && payload && payload.length) {
                                        const data = payload[0].payload;
                                        return (
                                          <div className="bg-background border rounded-lg shadow-lg p-2">
                                            <p className="font-semibold text-sm mb-1">{data.displayName}</p>
                                            <p className="text-xs text-muted-foreground">{data.count} Sertifikat . {data.companyCount} Perusahaan</p>
                                            <p className="text-sm font-bold">Rp {data.total.toLocaleString('id-ID')}</p>
                                          </div>
                                        );
                                      }
                                      return null;
                                    }}
                                  />
                                  <Line
                                    type="monotone"
                                    dataKey="total"
                                    stroke="#F97316"
                                    strokeWidth={3}
                                    dot={{ fill: '#F97316', strokeWidth: 2, r: 6 }}
                                    activeDot={{ r: 8 }}
                                  >
                                    <LabelList
                                      dataKey="total"
                                      position="top"
                                      fontSize={13}
                                      fontWeight="bold"
                                      fill="#F97316"
                                      formatter={(value: number) => {
                                        if (value >= 1000000000) return (value / 1000000000).toFixed(1) + 'M';
                                        else if (value >= 1000000) return (value / 1000000).toFixed(1) + 'Jt';
                                        else return (value / 1000).toFixed(0) + 'rb';
                                      }}
                                    />
                                  </Line>
                                </LineChart>
                              );

                            case 'pie':
                              const pieData = allSales.map((sales, index) => ({
                                name: sales.displayName,
                                value: sales.total,
                                count: sales.count,
                                companyCount: sales.companyCount,
                                color: generateSalesColors(index)
                              }));

                              return (
                                <PieChart width={400} height={400}>
                                  <Pie
                                    data={pieData}
                                    cx="50%"
                                    cy="50%"
                                    labelLine={true}
                                    label={(props: any) => {
                                      const { cx, cy, midAngle, outerRadius, name, value, count, companyCount } = props;
                                      const RADIAN = Math.PI / 180;
                                      const radius = outerRadius + 35;
                                      const x = cx + radius * Math.cos(-midAngle * RADIAN);
                                      const y = cy + radius * Math.sin(-midAngle * RADIAN);
                                      const anchor = x > cx ? 'start' : 'end';
                                      let amount = '';
                                      if (value >= 1000000000) amount = (value / 1000000000).toFixed(1) + 'M';
                                      else if (value >= 1000000) amount = (value / 1000000).toFixed(1) + 'Jt';
                                      else amount = (value / 1000).toFixed(0) + 'rb';
                                      return (
                                        <text x={x} y={y} textAnchor={anchor} dominantBaseline="central" fontSize={13} fill="#555">
                                          <tspan x={x} dy="-7" fontWeight="600">{name}: {amount}</tspan>
                                          <tspan x={x} dy="16" fontSize={12} fill="#888" fontWeight="600">{count} Sertifikat · {companyCount} Perusahaan</tspan>
                                        </text>
                                      );
                                    }}
                                    outerRadius={110}
                                    dataKey="value"
                                  >
                                    {pieData.map((entry, index) => (
                                      <Cell key={`cell-${index}`} fill={entry.color} />
                                    ))}
                                  </Pie>
                                  <Tooltip
                                    content={({ active, payload }) => {
                                      if (active && payload && payload.length) {
                                        const data = payload[0].payload;
                                        return (
                                          <div className="bg-background border rounded-lg shadow-lg p-2">
                                            <p className="font-semibold text-sm mb-1">{data.name}</p>
                                            <p className="text-xs text-muted-foreground">{data.count} Sertifikat . {data.companyCount} Perusahaan</p>
                                            <p className="text-sm font-bold">Rp {data.value.toLocaleString('id-ID')}</p>
                                          </div>
                                        );
                                      }
                                      return null;
                                    }}
                                  />
                                </PieChart>
                              );

                            default:
                              return <BarChart data={allSales} margin={{ top: 20, right: 30, left: -50, bottom: 60 }}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="displayName" /><YAxis /><Bar dataKey="total" fill="#C2410C" /></BarChart>;
                          }
                        })()}
                      </ResponsiveContainer>
                    </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </CardContent>
          <div className="absolute bottom-3 right-3 z-10">
            <PanduanInfo
              title="Sales Performance Analytics"
              headerFrom="from-orange-600"
              headerTo="to-amber-500"
              items={[
                { label: 'DATA MASUK', desc: 'Hanya kontrak yang memiliki bulanTtdNotif yang masuk ke perhitungan grafik ini.', color: 'blue' },
                { label: 'ACUAN WAKTU', desc: 'Tahun dan range bulan diambil dari bulanTtdNotif (bukan bulanExpDate).', color: 'amber' },
                { label: 'NILAI', desc: 'hargaTerupdate untuk DONE; hargaKontrak untuk status lainnya.', color: 'green' },
                { label: 'NAMA SALES', desc: 'Dari field "sales" pada data CRM, dicocokkan dengan master-sales.json.', color: 'purple' },
                { label: 'FILTER AKTIF', desc: 'Semua filter utama: bulan TTD range, status sertifikat, kategori produk, PIC CRM.', color: 'gray' },
              ]}
            />
          </div>
        </Card>

        {/* Tahapan Audit Distribution Analytics */}
        <Card id="pptx-chart-tahapan" className="relative">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5" />
                  Distribusi Tahapan Audit
                </CardTitle>
                <CardDescription className="mt-1">
                  Distribusi tahapan audit berdasarkan total harga kontrak (bulan EXP) {filterStatus !== 'all' ? `- Status: ${filterStatus.toUpperCase()}` : '(Semua Status)'}
                </CardDescription>
              </div>
              <Select value={selectedTopAssociateChartType} onValueChange={setSelectedTopAssociateChartType}>
                <SelectTrigger className="w-32 h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bar">Bar</SelectItem>
                  <SelectItem value="line">Line</SelectItem>
                  <SelectItem value="pie">Pie</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            <div className="relative overflow-hidden rounded-xl border border-teal-200/50 shadow-lg bg-gradient-to-br from-teal-50/50 to-cyan-50/30 p-6">
              {/* Futuristic background overlay */}
              <div className="absolute inset-0 bg-gradient-to-br from-teal-500/15 via-cyan-400/10 to-transparent opacity-80 pointer-events-none rounded-xl"></div>
              <div className="absolute inset-0 bg-gradient-to-tr from-teal-500/5 via-transparent to-cyan-500/5 pointer-events-none rounded-xl"></div>

              <div className="relative z-10">
                {(() => {
                  // Import master-tahapan.json for legend
                  const masterTahapanData = require('@/data/master-tahapan.json');

                  // Filter data: manual filter dari crmTargets dengan bulan EXP, Kategori Produk, PIC CRM, Tipe Produk (TANPA bulan TTD Notif)
                  const dataForTahapan = (crmTargets || []).filter(t => {
                    // Filter tahun
                    const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                    // Filter by status - if 'all' show all data, otherwise filter by selected status
                    const matchesContractStatus = filterStatus === 'all' || t.status === filterStatus;
                    const matchesStatus = filterStatusSertifikatTerbit === 'all' || (t.statusSertifikat || '').trim().toLowerCase() === filterStatusSertifikatTerbit.toLowerCase();

                    // Filter PIC CRM
                    const matchesPicCrm = filterPicCrm === 'all' || t.picCrm === filterPicCrm;

                    // Filter Tipe Produk
                    let matchesTipeProduk = true;
                    if (filterTipeProduk !== 'all') {
                      const produkUpper = (t.produk || '').toUpperCase();
                      if (filterTipeProduk === 'ISO') {
                        matchesTipeProduk = produkUpper.includes('ISO');
                      } else if (filterTipeProduk === 'SUSTAIN') {
                        matchesTipeProduk = produkUpper.includes('ISPO');
                      }
                    }

                    // Filter Kategori Produk
                    let matchesKategoriProduk = true;
                    if (filterKategoriProduk !== 'SEMUA') {
                      const stdCode = (t.std || '').trim();
                      const standar = masterStandarData.standar.find((s: any) => s.kode === stdCode);
                      if (standar) {
                        matchesKategoriProduk = standar.kategori_produk === filterKategoriProduk;
                      } else {
                        matchesKategoriProduk = false;
                      }
                    }

                    // Manual filter bulan EXP (sama seperti di filteredTargets)
                    let matchesBulanExp = true;
                    if (filterFromBulanExp !== 'all' || filterToBulanExp !== 'all') {
                      const bulanNameToNum: { [key: string]: number } = {
                        'januari': 1, 'februari': 2, 'maret': 3, 'april': 4, 'mei': 5, 'juni': 6,
                        'juli': 7, 'agustus': 8, 'september': 9, 'oktober': 10, 'november': 11, 'desember': 12,
                        'jan': 1, 'feb': 2, 'mar': 3, 'apr': 4, 'may': 5, 'jun': 6,
                        'jul': 7, 'aug': 8, 'sep': 9, 'oct': 10, 'nov': 11, 'dec': 12
                      };

                      let bulanExpNum = 0;
                      const bulanExpLower = (t.bulanExpDate || '').toLowerCase().trim();

                      if (bulanExpLower) {
                        const parsedNum = parseInt(bulanExpLower);
                        if (!isNaN(parsedNum)) {
                          bulanExpNum = parsedNum;
                        } else if (bulanNameToNum[bulanExpLower]) {
                          bulanExpNum = bulanNameToNum[bulanExpLower];
                        }
                      }

                      const fromMonth = filterFromBulanExp !== 'all' ? parseInt(filterFromBulanExp) : 1;
                      const toMonth = filterToBulanExp !== 'all' ? parseInt(filterToBulanExp) : 12;

                      matchesBulanExp = bulanExpNum > 0 && bulanExpNum >= fromMonth && bulanExpNum <= toMonth;
                    }

                    const matchesStandar = filterStandar === 'all' || t.std === filterStandar;

                    return matchesTahun && matchesContractStatus && matchesStatus && matchesPicCrm && matchesTipeProduk && matchesKategoriProduk && matchesBulanExp && matchesStandar;
                  });

                  // Group by tahapAudit and get totals
                  const tahapTotals: { [key: string]: { total: number; count: number; companies: Set<string> } } = {};

                  dataForTahapan.forEach(target => {
                    const tahap = target.tahapAudit || 'Unknown';
                    const amount = target.hargaKontrak || 0;
                    const company = target.namaPerusahaan;

                    if (!tahapTotals[tahap]) {
                      tahapTotals[tahap] = {
                        total: 0,
                        count: 0,
                        companies: new Set()
                      };
                    }

                    tahapTotals[tahap].total += amount;
                    tahapTotals[tahap].count += 1;
                    if (company) {
                      tahapTotals[tahap].companies.add(company);
                    }
                  });

                  // Sort and get all tahapan with their display names from master
                  const allTahapan = Object.entries(tahapTotals)
                    .map(([kode, data]) => {
                      // Find display name from master-tahapan.json
                      const masterTahap = masterTahapanData.tahapan?.find((t: any) => t.kode === kode);
                      const displayName = masterTahap?.nama || kode;

                      return {
                        kode,
                        displayName,
                        total: data.total,
                        count: data.count,
                        companyCount: data.companies.size
                      };
                    })
                    .sort((a, b) => b.total - a.total);

                  // Generate colors for tahapan - different colors for each tahap
                  const generateTahapColors = (index: number) => {
                    const colors = [
                      '#0D9488',  // Teal (IA)
                      '#06B6D4',  // Cyan (RC)
                      '#8B5CF6',  // Purple (SV1)
                      '#D946EF',  // Fuchsia (SV2)
                      '#F59E0B',  // Yellow (SV3)
                      '#EF4444',  // Red (SV4)
                      '#10B981',  // Emerald (GAP)
                    ];
                    return colors[index % colors.length];
                  };

                  const hasData = allTahapan.length > 0;

                  if (!hasData) {
                    return (
                      <div className="text-center py-8 text-muted-foreground">
                        <p>Tidak ada data tahapan audit</p>
                      </div>
                    );
                  }

                  return (
                    <div className="overflow-x-auto overflow-y-hidden pb-2">
                      <div style={{ minWidth: `${allTahapan.length * 120}px` }}>
                        <div className="h-[400px]">
                          <ResponsiveContainer width="100%" height="100%">
                            {(() => {
                              switch (selectedTopAssociateChartType) {
                                case 'bar':
                                  return (
                                    <BarChart data={allTahapan} layout="vertical" margin={{ top: 5, right: 130, left:-25, bottom: 5 }}>
                                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                                  <XAxis type="number" tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                                  <YAxis
                                    type="category"
                                    dataKey="displayName"
                                    tick={{ fontSize: 13, fontWeight: 700 }}
                                    className="fill-foreground"
                                    width={90}
                                  />
                                  <Tooltip
                                    content={({ active, payload }) => {
                                      if (active && payload && payload.length) {
                                        const data = payload[0].payload;
                                        return (
                                          <div className="bg-background border rounded-lg shadow-lg p-2">
                                            <p className="font-semibold text-sm mb-1">{data.displayName}</p>
                                            <p className="text-xs text-muted-foreground">{data.count} Sertifikat . {data.companyCount} Perusahaan</p>
                                            <p className="text-sm font-bold">Rp {data.total.toLocaleString('id-ID')}</p>
                                          </div>
                                        );
                                      }
                                      return null;
                                    }}
                                  />
                                  <defs>
                                    {allTahapan.map((entry, index) => {
                                      const colors = [
                                        ['#0D9488', '#02423b'],  // Teal (IA)
                                        ['#06B6D4', '#055e6b'],  // Cyan (RC)
                                        ['#8B5CF6', '#1e0569'],  // Purple (SV1)
                                        ['#D946EF', '#5a0468'],  // Fuchsia (SV2)
                                        ['#F59E0B', '#4d3c05'],  // Yellow (SV3)
                                        ['#EF4444', '#5c0606'],  // Red (SV4)
                                        ['#10B981', '#064e3b'],  // Emerald (GAP)
                                      ];
                                      const [startColor, endColor] = colors[index % colors.length];

                                      return (
                                        <linearGradient key={`gradient-${index}`} id={`gradient${index}`} x1="0" y1="0" x2="1" y2="0">
                                          <stop offset="0%" stopColor={startColor} stopOpacity={0.8} />
                                          <stop offset="100%" stopColor={endColor} stopOpacity={1} />
                                        </linearGradient>
                                      );
                                    })}
                                  </defs>
                                  <Bar dataKey="total" radius={[0, 4, 4, 0]}>
                                    <LabelList
                                      dataKey="total"
                                      position="right"
                                      fontSize={15}
                                      fontWeight="bold"
                                      fill="#04434e"  // Warna text label (slate-700)
                                      formatter={(value: number) => {
                                        const rounded = Math.round(value / 1000) * 1000;
                                        const dataPoint = allTahapan.find(d => d.total === value);
                                        const count = dataPoint?.count || 0;
                                        return `${rounded.toLocaleString('id-ID')} (${count})`;
                                      }}
                                    />
                                    {allTahapan.map((entry, index) => (
                                      <Cell 
                                        key={`cell-${index}`} 
                                        fill={`url(#gradient${index})`} 
                                      />
                                    ))}
                                  </Bar>
                                </BarChart>
                              );

                            case 'line':
                              return (
                                <LineChart data={allTahapan} margin={{ top: 20, right: 30, left: -50, bottom: 60 }}>
                                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                                  <XAxis
                                    dataKey="displayName"
                                    tick={{ fontSize: 13, fontWeight: 700 }}
                                    className="fill-foreground"
                                  />
                                  <YAxis tick={{ fontSize: 11 }} className="fill-muted-foreground" width={80} />
                                  <Tooltip
                                    content={({ active, payload }) => {
                                      if (active && payload && payload.length) {
                                        const data = payload[0].payload;
                                        return (
                                          <div className="bg-background border rounded-lg shadow-lg p-2">
                                            <p className="font-semibold text-sm mb-1">{data.displayName}</p>
                                            <p className="text-xs text-muted-foreground">{data.count} Sertifikat . {data.companyCount} Perusahaan</p>
                                            <p className="text-sm font-bold">Rp {data.total.toLocaleString('id-ID')}</p>
                                          </div>
                                        );
                                      }
                                      return null;
                                    }}
                                  />
                                  <Line
                                    type="monotone"
                                    dataKey="total"
                                    stroke="#0D9488"
                                    strokeWidth={3}
                                    dot={{ fill: '#0D9488', strokeWidth: 2, r: 6 }}
                                    activeDot={{ r: 8 }}
                                  >
                                    <LabelList
                                      dataKey="total"
                                      position="top"
                                      fontSize={13}
                                      fontWeight="bold"
                                      fill="#0D9488"
                                      formatter={(value: number) => {
                                        if (value >= 1000000000) return (value / 1000000000).toFixed(1) + 'M';
                                        else if (value >= 1000000) return (value / 1000000).toFixed(1) + 'Jt';
                                        else return (value / 1000).toFixed(0) + 'rb';
                                      }}
                                    />
                                  </Line>
                                </LineChart>
                              );

                            case 'pie':
                              const pieData = allTahapan.map((tahap, index) => ({
                                name: tahap.displayName,
                                value: tahap.total,
                                count: tahap.count,
                                companyCount: tahap.companyCount,
                                color: generateTahapColors(index)
                              }));

                              return (
                                <PieChart width={400} height={400}>
                                  <Pie
                                    data={pieData}
                                    cx="50%"
                                    cy="50%"
                                    labelLine={true}
                                    label={(props: any) => {
                                      const { cx, cy, midAngle, outerRadius, name, value, count, companyCount } = props;
                                      const RADIAN = Math.PI / 180;
                                      const radius = outerRadius + 35;
                                      const x = cx + radius * Math.cos(-midAngle * RADIAN);
                                      const y = cy + radius * Math.sin(-midAngle * RADIAN);
                                      const anchor = x > cx ? 'start' : 'end';
                                      let amount = '';
                                      if (value >= 1000000000) amount = (value / 1000000000).toFixed(1) + 'M';
                                      else if (value >= 1000000) amount = (value / 1000000).toFixed(1) + 'Jt';
                                      else amount = (value / 1000).toFixed(0) + 'rb';
                                      return (
                                        <text x={x} y={y} textAnchor={anchor} dominantBaseline="central" fontSize={13} fill="#555">
                                          <tspan x={x} dy="-7" fontWeight="600">{name}: {amount}</tspan>
                                          <tspan x={x} dy="16" fontSize={12} fill="#888" fontWeight="600">{count} Sertifikat · {companyCount} Perusahaan</tspan>
                                        </text>
                                      );
                                    }}
                                    outerRadius={110}
                                    dataKey="value"
                                  >
                                    {pieData.map((entry, index) => (
                                      <Cell key={`cell-${index}`} fill={entry.color} />
                                    ))}
                                  </Pie>
                                  <Tooltip
                                    content={({ active, payload }) => {
                                      if (active && payload && payload.length) {
                                        const data = payload[0].payload;
                                        return (
                                          <div className="bg-background border rounded-lg shadow-lg p-2">
                                            <p className="font-semibold text-sm mb-1">{data.name}</p>
                                            <p className="text-xs text-muted-foreground">{data.count} Sertifikat · {data.companyCount} Perusahaan</p>
                                            <p className="text-sm font-bold">Rp {data.value.toLocaleString('id-ID')}</p>
                                          </div>
                                        );
                                      }
                                      return null;
                                    }}
                                  />
                                </PieChart>
                              );

                            default:
                              return <BarChart data={allTahapan} margin={{ top: 20, right: 30, left: -50, bottom: 60 }}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="displayName" /><YAxis /><Bar dataKey="total" fill="#0D9488" /></BarChart>;
                          }
                        })()}
                      </ResponsiveContainer>
                    </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </CardContent>
          <div className="absolute bottom-3 right-3 z-10">
            <PanduanInfo
              title="Distribusi Tahapan Audit"
              headerFrom="from-teal-600"
              headerTo="to-emerald-500"
              items={[
                { label: 'ACUAN WAKTU', desc: 'bulanExpDate — bukan bulanTtdNotif. Data difilter berdasarkan bulan jatuh tempo (EXP).', color: 'blue' },
                { label: 'NILAI', desc: 'Total hargaKontrak per tahapan audit (bukan hargaTerupdate).', color: 'green' },
                { label: 'FILTER AKTIF', desc: 'Tahun, bulan EXP, status contract, status sertifikat, PIC CRM, kategori produk, tipe produk.', color: 'amber' },
                { label: 'SUMBER', desc: 'Field "tahapAudit" pada data CRM (referensi: master-tahapan.json).', color: 'gray' },
              ]}
            />
          </div>
        </Card>

        {/* Standar Distribution Analytics */}
        <Card id="pptx-chart-standar" className="relative">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-5 w-5" />
                    Chart Standar
                  </CardTitle>
                  {/* Status Badge */}
                  {filterStatus !== 'all' && (
                    <Badge
                      className={`ml-2 text-xs font-semibold ${
                        filterStatus === 'DONE' ? 'bg-green-600 hover:bg-green-700 text-white border-green-600' :
                        filterStatus === 'PROSES' ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600' :
                        filterStatus === 'LOSS' ? 'bg-red-600 hover:bg-red-700 text-white border-red-600' :
                        filterStatus === 'SUSPEND' ? 'bg-orange-500 hover:bg-orange-600 text-white border-orange-500' :
                        filterStatus === 'WAITING' ? 'bg-gray-500 hover:bg-gray-600 text-white border-gray-500' :
                        'bg-black hover:bg-gray-800 text-white border-black'
                      }`}
                    >
                      {filterStatus.toUpperCase()}
                    </Badge>
                  )}
                </div>
                <CardDescription className="mt-1">
                  Distribusi standar berdasarkan jumlah sertifikat {filterStatus !== 'all' ? `- Status: ${filterStatus.toUpperCase()}` : '(Semua Status)'}
                </CardDescription>
              </div>
              <Select value={selectedStandarChartType} onValueChange={setSelectedStandarChartType}>
                <SelectTrigger className="w-32 h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="area">Area</SelectItem>
                  <SelectItem value="bar">Bar</SelectItem>
                  <SelectItem value="line">Line</SelectItem>
                  <SelectItem value="pie">Pie</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {(() => {
              // Filter data: filter tahun dan tipe produk dari ALL data (tanpa filter statusSertifikat)
              const dataForStandar = (crmTargets || []).filter(t => {
                // Filter tahun
                const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                // Filter by status - if 'all' show all data, otherwise filter by selected status
                const matchesStatus = filterStatus === 'all' || t.status === filterStatus;

                // Filter Bulan Exp Date
                let matchesBulanExp = true;
                const shouldApplyBulanExpToDone = !filterBulanTTDEnabled;
                const isNotDoneStatus = t.status !== 'DONE';
                const shouldFilterExp = (isNotDoneStatus || shouldApplyBulanExpToDone) && filterBulanExpEnabled && (filterFromBulanExp !== 'all' || filterToBulanExp !== 'all');

                if (shouldFilterExp) {
                  const bulanNameToNum: { [key: string]: number } = {
                    'januari': 1, 'februari': 2, 'maret': 3, 'april': 4, 'mei': 5, 'juni': 6,
                    'juli': 7, 'agustus': 8, 'september': 9, 'oktober': 10, 'november': 11, 'desember': 12,
                    'jan': 1, 'feb': 2, 'mar': 3, 'apr': 4, 'may': 5, 'jun': 6,
                    'jul': 7, 'aug': 8, 'sep': 9, 'oct': 10, 'nov': 11, 'dec': 12
                  };

                  let bulanExpNum = 0;
                  const bulanExpLower = (t.bulanExpDate || '').toLowerCase().trim();

                  if (bulanExpLower) {
                    const parsedNum = parseInt(bulanExpLower);
                    if (!isNaN(parsedNum)) {
                      bulanExpNum = parsedNum;
                    } else if (bulanNameToNum[bulanExpLower]) {
                      bulanExpNum = bulanNameToNum[bulanExpLower];
                    }
                  }

                  const fromMonth = filterFromBulanExp !== 'all' ? parseInt(filterFromBulanExp) : 1;
                  const toMonth = filterToBulanExp !== 'all' ? parseInt(filterToBulanExp) : 12;

                  matchesBulanExp = bulanExpNum > 0 && bulanExpNum >= fromMonth && bulanExpNum <= toMonth;
                }

                // Filter Tipe Produk
                let matchesTipeProduk = true;
                if (filterTipeProduk !== 'all') {
                  const produkUpper = (t.produk || '').toUpperCase();
                  if (filterTipeProduk === 'ISO') {
                    matchesTipeProduk = produkUpper.includes('ISO');
                  } else if (filterTipeProduk === 'SUSTAIN') {
                    matchesTipeProduk = produkUpper.includes('ISPO');
                  }
                }

                // Filter Kategori Produk
                let matchesKategoriProduk = true;
                if (filterKategoriProduk !== 'SEMUA') {
                  const stdCode = (t.std || '').trim();
                  const standar = masterStandarData.standar.find((s: any) => s.kode === stdCode);
                  if (standar) {
                    matchesKategoriProduk = standar.kategori_produk === filterKategoriProduk;
                  } else {
                    matchesKategoriProduk = false;
                  }
                }

                const matchesStandar = filterStandar === 'all' || t.std === filterStandar;

                return matchesTahun && matchesStatus && matchesBulanExp && matchesTipeProduk && matchesKategoriProduk && matchesStandar;
              });

              // Group by std and get counts
              const standarTotals: { [key: string]: { count: number; companies: Set<string> } } = {};

              dataForStandar.forEach(target => {
                const rawStdCode = target.std;

                if (!rawStdCode) {
                  return;
                }

                // Normalize stdCode dari data - handle variasi format
                let normalizedStdCode = rawStdCode.trim();

                // Handle variasi format - ubah underscore/hyphen ke spasi
                const underscoreToSpace = normalizedStdCode.replace(/_/g, ' ');
                const hyphenToSpace = normalizedStdCode.replace(/-/g, ' ');
                const noSpace = normalizedStdCode.replace(/\s+/g, '');

                // Cek semua variasi dan gunakan yang ada di master
                let matchedCode = null;
                const allVariations = [normalizedStdCode, underscoreToSpace, hyphenToSpace, noSpace];

                for (const variation of allVariations) {
                  const foundInMaster = masterStandarData.standar.find((s: any) => s.kode.trim() === variation);
                  if (foundInMaster) {
                    matchedCode = foundInMaster.kode.trim();
                    break;
                  }
                }

                // Skip jika tidak ada di master standar
                if (!matchedCode) {
                  return;
                }

                const company = target.namaPerusahaan;

                if (!standarTotals[matchedCode]) {
                  standarTotals[matchedCode] = {
                    count: 0,
                    companies: new Set()
                  };
                }

                standarTotals[matchedCode].count += 1;
                if (company) {
                  standarTotals[matchedCode].companies.add(company);
                }
              });

              // Ambil SEMUA standar dari master dan isi dengan 0 jika tidak ada data
              const allStandar = masterStandarData.standar.map((s: any) => {
                const kode = s.kode.trim();
                const existingData = standarTotals[kode];

                return {
                  std: kode,
                  count: existingData ? existingData.count : 0,
                  companyCount: existingData ? existingData.companies.size : 0
                };
              }).sort((a, b) => b.count - a.count);

              return (
                <div>
                <ChartCardStandarDistribution
                  title="Distribusi Standar"
                  data={allStandar}
                  chartType={selectedStandarChartType}
                  filterStatus={filterStatus}
                />
                </div>
              );
            })()}
          </CardContent>
          <div className="absolute bottom-3 right-3 z-10">
            <PanduanInfo
              title="Chart Standar"
              headerFrom="from-blue-600"
              headerTo="to-sky-500"
              items={[
                { label: 'SATUAN', desc: 'Jumlah sertifikat per standar — bukan nilai rupiah.', color: 'blue' },
                { label: 'ACUAN WAKTU', desc: 'bulanExpDate (bulan jatuh tempo sertifikat).', color: 'amber' },
                { label: 'FILTER AKTIF', desc: 'Tahun, bulan EXP, status contract, kategori produk.', color: 'green' },
                { label: 'CATATAN', desc: 'Tidak memfilter berdasarkan status sertifikat terbit — semua ditampilkan.', color: 'red' },
                { label: 'SUMBER', desc: 'Field "std" pada data CRM (referensi: master-standar.json).', color: 'gray' },
              ]}
            />
          </div>
        </Card>

        {/* EA Code Distribution Analytics */}
        <Card id="pptx-chart-eacode" className="relative">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5" />
                  EA Code Distribution
                </CardTitle>
                <CardDescription className="mt-1">
                  Distribusi EA code berdasarkan jumlah sertifikat {filterStatus !== 'all' ? `- Status: ${filterStatus.toUpperCase()}` : '(Semua Status)'}
                </CardDescription>
              </div>
              <Select value={selectedEaCodeChartType} onValueChange={setSelectedEaCodeChartType}>
                <SelectTrigger className="w-32 h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="area">Area</SelectItem>
                  <SelectItem value="bar">Bar</SelectItem>
                  <SelectItem value="line">Line</SelectItem>
                  <SelectItem value="pie">Pie</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {(() => {
              // Filter data: filter tahun dan tipe produk dari ALL data (tanpa filter statusSertifikat)
              const dataForEaCode = (crmTargets || []).filter(t => {
                // Filter tahun
                const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                // Filter by status - if 'all' show all data, otherwise filter by selected status
                const matchesStatus = filterStatus === 'all' || t.status === filterStatus;

                // Filter Bulan Exp Date
                let matchesBulanExp = true;
                const shouldApplyBulanExpToDone = !filterBulanTTDEnabled;
                const isNotDoneStatus = t.status !== 'DONE';
                const shouldFilterExp = (isNotDoneStatus || shouldApplyBulanExpToDone) && filterBulanExpEnabled && (filterFromBulanExp !== 'all' || filterToBulanExp !== 'all');

                if (shouldFilterExp) {
                  const bulanNameToNum: { [key: string]: number } = {
                    'januari': 1, 'februari': 2, 'maret': 3, 'april': 4, 'mei': 5, 'juni': 6,
                    'juli': 7, 'agustus': 8, 'september': 9, 'oktober': 10, 'november': 11, 'desember': 12,
                    'jan': 1, 'feb': 2, 'mar': 3, 'apr': 4, 'may': 5, 'jun': 6,
                    'jul': 7, 'aug': 8, 'sep': 9, 'oct': 10, 'nov': 11, 'dec': 12
                  };

                  let bulanExpNum = 0;
                  const bulanExpLower = (t.bulanExpDate || '').toLowerCase().trim();

                  if (bulanExpLower) {
                    const parsedNum = parseInt(bulanExpLower);
                    if (!isNaN(parsedNum)) {
                      bulanExpNum = parsedNum;
                    } else if (bulanNameToNum[bulanExpLower]) {
                      bulanExpNum = bulanNameToNum[bulanExpLower];
                    }
                  }

                  const fromMonth = filterFromBulanExp !== 'all' ? parseInt(filterFromBulanExp) : 1;
                  const toMonth = filterToBulanExp !== 'all' ? parseInt(filterToBulanExp) : 12;

                  matchesBulanExp = bulanExpNum > 0 && bulanExpNum >= fromMonth && bulanExpNum <= toMonth;
                }

                // Filter Tipe Produk
                let matchesTipeProduk = true;
                if (filterTipeProduk !== 'all') {
                  const produkUpper = (t.produk || '').toUpperCase();
                  if (filterTipeProduk === 'ISO') {
                    matchesTipeProduk = produkUpper.includes('ISO');
                  } else if (filterTipeProduk === 'SUSTAIN') {
                    matchesTipeProduk = produkUpper.includes('ISPO');
                  }
                }

                // Filter Kategori Produk
                let matchesKategoriProduk = true;
                if (filterKategoriProduk !== 'SEMUA') {
                  const stdCode = (t.std || '').trim();
                  const standar = masterStandarData.standar.find((s: any) => s.kode === stdCode);
                  if (standar) {
                    matchesKategoriProduk = standar.kategori_produk === filterKategoriProduk;
                  } else {
                    matchesKategoriProduk = false;
                  }
                }

                const matchesStandar = filterStandar === 'all' || t.std === filterStandar;

                return matchesTahun && matchesStatus && matchesBulanExp && matchesTipeProduk && matchesKategoriProduk && matchesStandar;
              });

              // Get list of valid EA codes from master ea code - normalized
              const validEaCodes = new Set(
                masterEaCodeData.ea_code.map((e: any) => {
                  // Normalize: trim, remove extra spaces, ensure consistent spacing
                  return e.ea_code
                    .trim()
                    .replace(/\s*,\s*/g, ', ')  // Normalize comma spacing
                    .replace(/\s+/g, ' ');       // Remove extra spaces
                })
              );

              // Group by eaCode and get counts - HANYA yang ada di master ea code
              const eaCodeTotals: { [key: string]: { count: number; companies: Set<string> } } = {};

              dataForEaCode.forEach(target => {
                const rawEaCode = target.eaCode;

                if (!rawEaCode) {
                  return;
                }

                // Normalize eaCode dari data untuk matching
                const normalizedEaCode = rawEaCode
                  .trim()
                  .replace(/\s*,\s*/g, ', ')  // Normalize comma spacing
                  .replace(/\s+/g, ' ');       // Remove extra spaces

                // Skip jika tidak ada di master ea code
                if (!validEaCodes.has(normalizedEaCode)) {
                  return;
                }

                // Gunakan normalized eaCode sebagai key
                const company = target.namaPerusahaan;

                if (!eaCodeTotals[normalizedEaCode]) {
                  eaCodeTotals[normalizedEaCode] = {
                    count: 0,
                    companies: new Set()
                  };
                }

                eaCodeTotals[normalizedEaCode].count += 1;
                if (company) {
                  eaCodeTotals[normalizedEaCode].companies.add(company);
                }
              });

              // Sort and get all EA codes - urutkan dari yang terbanyak
              const allEaCodes = Object.entries(eaCodeTotals)
                .map(([eaCode, data]) => ({
                  eaCode,
                  count: data.count,
                  companyCount: data.companies.size
                }))
                .sort((a, b) => b.count - a.count);

              return (
                <div>
                <ChartCardEaCodeDistribution
                  title="Distribusi EA Code"
                  data={allEaCodes}
                  chartType={selectedEaCodeChartType}
                />
                </div>
              );
            })()}
          </CardContent>
          <div className="absolute bottom-3 right-3 z-10">
            <PanduanInfo
              title="EA Code Distribution"
              headerFrom="from-indigo-600"
              headerTo="to-blue-500"
              items={[
                { label: 'EA CODE', desc: 'Kode sektor industri klien (misal EA31 = Makanan & Minuman).', color: 'blue' },
                { label: 'SATUAN', desc: 'Jumlah sertifikat per kode EA — bukan nilai rupiah.', color: 'green' },
                { label: 'ACUAN WAKTU', desc: 'bulanExpDate (bulan jatuh tempo sertifikat).', color: 'amber' },
                { label: 'FILTER AKTIF', desc: 'Tahun, bulan EXP, status, kategori produk, dan input text filter EA Code.', color: 'purple' },
                { label: 'SUMBER', desc: 'Field "eaCode" pada data CRM (referensi: master-ea-code.json).', color: 'gray' },
              ]}
            />
          </div>
        </Card>

        {/* Trimming Value Chart */}
        <Card id="pptx-chart-trimming" className="relative">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5" />
                  Trimming Value per Bulan
                </CardTitle>
                <CardDescription className="mt-1">
                  Tahun {globalYear} {filterStatus !== 'all' ? `· Status: ${filterStatus.toUpperCase()}` : '· Semua Status'}
                </CardDescription>
              </div>
              <Select value={selectedTrChartType} onValueChange={setSelectedTrChartType}>
                <SelectTrigger className="w-32 h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="area">Area</SelectItem>
                  <SelectItem value="bar">Bar</SelectItem>
                  <SelectItem value="line">Line</SelectItem>
                  <SelectItem value="pie">Pie</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {(() => {
              // Filter data: filter tahun dan tipe produk dari ALL data
              const dataForTrimming = dataForTrimmingChart;

              const totalTrimming    = dataForTrimming.reduce((s, t) => s + (t.trimmingValue || 0), 0);
              const totalLoss        = dataForTrimming.reduce((s, t) => s + (t.lossValue     || 0), 0);
              const totalCashback    = dataForTrimming.reduce((s, t) => s + (t.cashback       || 0), 0);
              const totalNilaiBersih = totalTrimming - totalLoss - totalCashback;
              const fmtRp = (v: number) => `Rp ${v.toLocaleString('id-ID')}`;

              return (
                <div className="space-y-4">
                  {/* Summary cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {/* Trimming */}
                    <div className="relative overflow-hidden rounded-2xl border border-sky-200 dark:border-sky-800 bg-gradient-to-br from-sky-50 to-cyan-100 dark:from-sky-950/60 dark:to-cyan-900/30 p-4 shadow-sm">
                      <div className="absolute -right-3 -top-3 w-16 h-16 rounded-full bg-sky-200/50 dark:bg-sky-700/20" />
                      <div className="absolute -right-1 -bottom-4 w-10 h-10 rounded-full bg-cyan-200/40 dark:bg-cyan-700/10" />
                      <div className="relative">
                        <div className="flex items-center gap-2 mb-2">
                          <div className="p-1.5 rounded-lg bg-sky-500 shadow-sm">
                            <Scissors className="w-3.5 h-3.5 text-white" />
                          </div>
                          <p className="text-xs font-semibold text-sky-700 dark:text-sky-300 uppercase tracking-wide">Total Trimming</p>
                        </div>
                        <p className="text-2xl font-extrabold text-sky-800 dark:text-sky-200 leading-tight">{fmtRp(totalTrimming)}</p>
                      </div>
                    </div>
                    {/* Loss */}
                    <div className="relative overflow-hidden rounded-2xl border border-red-200 dark:border-red-800 bg-gradient-to-br from-red-50 to-rose-100 dark:from-red-950/60 dark:to-rose-900/30 p-4 shadow-sm">
                      <div className="absolute -right-3 -top-3 w-16 h-16 rounded-full bg-red-200/50 dark:bg-red-700/20" />
                      <div className="absolute -right-1 -bottom-4 w-10 h-10 rounded-full bg-rose-200/40 dark:bg-rose-700/10" />
                      <div className="relative">
                        <div className="flex items-center gap-2 mb-2">
                          <div className="p-1.5 rounded-lg bg-red-500 shadow-sm">
                            <TrendingDown className="w-3.5 h-3.5 text-white" />
                          </div>
                          <p className="text-xs font-semibold text-red-700 dark:text-red-300 uppercase tracking-wide">Total Loss</p>
                        </div>
                        <p className="text-2xl font-extrabold text-red-800 dark:text-red-200 leading-tight">{fmtRp(totalLoss)}</p>
                      </div>
                    </div>
                    {/* Cashback */}
                    <div className="relative overflow-hidden rounded-2xl border border-orange-200 dark:border-orange-800 bg-gradient-to-br from-orange-50 to-amber-100 dark:from-orange-950/60 dark:to-amber-900/30 p-4 shadow-sm">
                      <div className="absolute -right-3 -top-3 w-16 h-16 rounded-full bg-orange-200/50 dark:bg-orange-700/20" />
                      <div className="absolute -right-1 -bottom-4 w-10 h-10 rounded-full bg-amber-200/40 dark:bg-amber-700/10" />
                      <div className="relative">
                        <div className="flex items-center gap-2 mb-2">
                          <div className="p-1.5 rounded-lg bg-orange-500 shadow-sm">
                            <Gift className="w-3.5 h-3.5 text-white" />
                          </div>
                          <p className="text-xs font-semibold text-orange-700 dark:text-orange-300 uppercase tracking-wide">Total Cashback</p>
                        </div>
                        <p className="text-2xl font-extrabold text-orange-800 dark:text-orange-200 leading-tight">{fmtRp(totalCashback)}</p>
                      </div>
                    </div>
                    {/* Nilai Bersih */}
                    <div className="relative overflow-hidden rounded-2xl border border-green-200 dark:border-green-800 bg-gradient-to-br from-green-50 to-emerald-100 dark:from-green-950/60 dark:to-emerald-900/30 p-4 shadow-sm">
                      <div className="absolute -right-3 -top-3 w-16 h-16 rounded-full bg-green-200/50 dark:bg-green-700/20" />
                      <div className="absolute -right-1 -bottom-4 w-10 h-10 rounded-full bg-emerald-200/40 dark:bg-emerald-700/10" />
                      <div className="relative">
                        <div className="flex items-center gap-2 mb-2">
                          <div className="p-1.5 rounded-lg bg-green-500 shadow-sm">
                            <Wallet className="w-3.5 h-3.5 text-white" />
                          </div>
                          <p className="text-xs font-semibold text-green-700 dark:text-green-300 uppercase tracking-wide">Nilai Bersih</p>
                        </div>
                        <p className="text-2xl font-extrabold text-green-800 dark:text-green-200 leading-tight">{fmtRp(totalNilaiBersih)}</p>
                      </div>
                    </div>
                  </div>
                  <ChartCardTr
                    title="Trimming Value per Bulan"
                    data={dataForTrimming}
                    chartType={selectedTrChartType}
                  />
                </div>
              );
            })()}
          </CardContent>
          <div className="absolute bottom-3 right-3 z-10">
            <PanduanInfo
              title="Trimming Value per Bulan"
              headerFrom="from-sky-600"
              headerTo="to-cyan-500"
              items={[
                { label: 'TRIMMING', desc: 'Potongan harga dari kontrak awal — field "trimmingValue".', color: 'blue' },
                { label: 'LOSS VALUE', desc: 'Nilai kontrak yang tidak jadi / hilang — field "lossValue".', color: 'red' },
                { label: 'CASHBACK', desc: 'Cashback yang diberikan ke klien — field "cashback".', color: 'amber' },
                { label: 'NILAI BERSIH', desc: 'Trimming − Loss − Cashback (dihitung per bulan).', color: 'green' },
                { label: 'ACUAN WAKTU', desc: 'bulanTtdNotif — filter bulan TTD aktif digunakan.', color: 'purple' },
                { label: 'FILTER AKTIF', desc: 'Semua filter utama: bulan TTD range, kategori produk, PIC CRM.', color: 'gray' },
              ]}
            />
          </div>
        </Card>

        {/* Segment Client Distribution */}
        <Card id="pptx-chart-segment" className="relative">
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-100 dark:bg-purple-950">
                    <Layers className="h-4 w-4 text-purple-700 dark:text-purple-300" />
                  </div>
                  Distribusi Segment Client
                </CardTitle>
                <CardDescription className="mt-1.5">
                  Nominal per segment klien · {filterStatus !== 'all' ? `Status ${filterStatus.toUpperCase()}` : 'Semua status'}
                </CardDescription>
              </div>
              <SegmentChartTypeToggle value={selectedSegmentChartType} onChange={setSelectedSegmentChartType} />
            </div>
          </CardHeader>
          <CardContent>
            {(() => {
              // Filter sama dengan EA Code Distribution
              const dataForSegment = (crmTargets || []).filter(t => {
                // Filter tahun
                const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                // Filter by status - if 'all' show all data, otherwise filter by selected status
                const matchesStatus = filterStatus === 'all' || t.status === filterStatus;

                // Filter Bulan Exp Date
                let matchesBulanExp = true;
                const shouldApplyBulanExpToDone = !filterBulanTTDEnabled;
                const isNotDoneStatus = t.status !== 'DONE';
                const shouldFilterExp = (isNotDoneStatus || shouldApplyBulanExpToDone) && filterBulanExpEnabled && (filterFromBulanExp !== 'all' || filterToBulanExp !== 'all');

                if (shouldFilterExp) {
                  const bulanNameToNum: { [key: string]: number } = {
                    'januari': 1, 'februari': 2, 'maret': 3, 'april': 4, 'mei': 5, 'juni': 6,
                    'juli': 7, 'agustus': 8, 'september': 9, 'oktober': 10, 'november': 11, 'desember': 12,
                    'jan': 1, 'feb': 2, 'mar': 3, 'apr': 4, 'may': 5, 'jun': 6,
                    'jul': 7, 'aug': 8, 'sep': 9, 'oct': 10, 'nov': 11, 'dec': 12
                  };

                  let bulanExpNum = 0;
                  const bulanExpLower = (t.bulanExpDate || '').toLowerCase().trim();

                  if (bulanExpLower) {
                    const parsedNum = parseInt(bulanExpLower);
                    if (!isNaN(parsedNum)) {
                      bulanExpNum = parsedNum;
                    } else if (bulanNameToNum[bulanExpLower]) {
                      bulanExpNum = bulanNameToNum[bulanExpLower];
                    }
                  }

                  const fromMonth = filterFromBulanExp !== 'all' ? parseInt(filterFromBulanExp) : 1;
                  const toMonth = filterToBulanExp !== 'all' ? parseInt(filterToBulanExp) : 12;

                  matchesBulanExp = bulanExpNum > 0 && bulanExpNum >= fromMonth && bulanExpNum <= toMonth;
                }

                // Filter Tipe Produk
                let matchesTipeProduk = true;
                if (filterTipeProduk !== 'all') {
                  const produkUpper = (t.produk || '').toUpperCase();
                  if (filterTipeProduk === 'ISO') {
                    matchesTipeProduk = produkUpper.includes('ISO');
                  } else if (filterTipeProduk === 'SUSTAIN') {
                    matchesTipeProduk = produkUpper.includes('ISPO');
                  }
                }

                // Filter Kategori Produk
                let matchesKategoriProduk = true;
                if (filterKategoriProduk !== 'SEMUA') {
                  const stdCode = (t.std || '').trim();
                  const standar = masterStandarData.standar.find((s: any) => s.kode === stdCode);
                  if (standar) {
                    matchesKategoriProduk = standar.kategori_produk === filterKategoriProduk;
                  } else {
                    matchesKategoriProduk = false;
                  }
                }

                const matchesStandar = filterStandar === 'all' || t.std === filterStandar;

                return matchesTahun && matchesStatus && matchesBulanExp && matchesTipeProduk && matchesKategoriProduk && matchesStandar;
              });

              // Kelompokkan per segment (tidak peka huruf besar/kecil)
              // Nominal: DONE pakai hargaTerupdate, status lain pakai hargaKontrak
              const segmentTotals = new Map<string, { segment: string; nominal: number; count: number; companies: Set<string> }>();
              let unassignedCount = 0;
              let unassignedNominal = 0;
              dataForSegment.forEach(t => {
                const nominal = t.status === 'DONE' ? (t.hargaTerupdate || 0) : (t.hargaKontrak || 0);
                const segment = (t.segment || '').trim();
                if (!segment) {
                  unassignedCount += 1;
                  unassignedNominal += nominal;
                  return;
                }
                const key = segment.toLowerCase();
                const entry = segmentTotals.get(key) ?? { segment, nominal: 0, count: 0, companies: new Set<string>() };
                entry.nominal += nominal;
                entry.count += 1;
                if (t.namaPerusahaan) entry.companies.add(t.namaPerusahaan);
                segmentTotals.set(key, entry);
              });

              const segmentData = Array.from(segmentTotals.values())
                .map(e => ({ segment: e.segment, nominal: e.nominal, count: e.count, companyCount: e.companies.size }))
                .sort((a, b) => b.nominal - a.nominal);

              return (
                <ChartCardSegmentDistribution
                  data={segmentData}
                  chartType={selectedSegmentChartType}
                  unassignedCount={unassignedCount}
                  unassignedNominal={unassignedNominal}
                />
              );
            })()}
          </CardContent>
          <div className="absolute bottom-3 right-3 z-10">
            <PanduanInfo
              title="Distribusi Segment Client"
              headerFrom="from-violet-600"
              headerTo="to-purple-500"
              items={[
                { label: 'SEGMENT', desc: 'Sektor industri klien dari Master Data > Segment Klien.', color: 'purple' },
                { label: 'NOMINAL', desc: 'Total nilai (Rp) per segment: DONE pakai harga terupdate, status lain pakai harga kontrak.', color: 'blue' },
                { label: 'PIE', desc: 'Menampilkan 9 segment terbesar, sisanya digabung jadi "Lainnya".', color: 'amber' },
                { label: 'FILTER AKTIF', desc: 'Tahun, bulan EXP, status, tipe & kategori produk, standar.', color: 'green' },
                { label: 'SUMBER', desc: 'Field "segment" pada data CRM. Data tanpa segment dihitung terpisah.', color: 'gray' },
              ]}
            />
          </div>
        </Card>

        {/* Pareto Chart - Alasan Distribution */}
        <Card id="pptx-chart-pareto" className="relative">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5" />
                  Pareto Chart - Alasan
                </CardTitle>
                <CardDescription className="mt-1">
                  Analisis 80/20 alasan berdasarkan jumlah {filterStatus !== 'all' ? `- Status: ${filterStatus.toUpperCase()}` : '(Semua Status)'} {filterAlasan !== 'all' ? `- Alasan: ${filterAlasan}` : ''} {filterStandar !== 'all' ? `- Standar: ${filterStandar}` : ''}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {(() => {
              // Filter data: filter tahun dan tipe produk dari ALL data (tanpa filter statusSertifikat)
              const dataForAlasan = (crmTargets || []).filter(t => {
                // Filter tahun
                const matchesTahun = filterTahun === 'all' || t.tahun === filterTahun;
                // Filter by status - if 'all' show all data, otherwise filter by selected status
                const matchesStatus = filterStatus === 'all' || t.status === filterStatus;

                // Filter Tipe Produk
                let matchesTipeProduk = true;
                if (filterTipeProduk !== 'all') {
                  const produkUpper = (t.produk || '').toUpperCase();
                  if (filterTipeProduk === 'ISO') {
                    matchesTipeProduk = produkUpper.includes('ISO');
                  } else if (filterTipeProduk === 'SUSTAIN') {
                    matchesTipeProduk = produkUpper.includes('ISPO');
                  }
                }

                // Filter Kategori Produk
                let matchesKategoriProduk = true;
                if (filterKategoriProduk !== 'SEMUA') {
                  const stdCode = (t.std || '').trim();
                  const standar = masterStandarData.standar.find((s: any) => s.kode === stdCode);
                  if (standar) {
                    matchesKategoriProduk = standar.kategori_produk === filterKategoriProduk;
                  } else {
                    matchesKategoriProduk = false;
                  }
                }

                // Filter Standar
                const matchesStandar = filterStandar === 'all' || t.std === filterStandar;

                // Filter Alasan
                let matchesAlasan = true;
                if (filterAlasan !== 'all') {
                  const normalizedAlasan = (t.alasan || '').trim();
                  matchesAlasan = normalizedAlasan === filterAlasan;
                }

                return matchesTahun && matchesStatus && matchesTipeProduk && matchesKategoriProduk && matchesStandar && matchesAlasan;
              });

              // Get list of valid alasan from master
              const validAlasans = new Set(
                masterAlasanData.alasan.map((a: any) => a.alasan.trim())
              );

              // Group by alasan and get counts + total nilai
              const alasanTotals: { [key: string]: { count: number; companies: Set<string>; totalNilai: number } } = {};

              dataForAlasan.forEach(target => {
                const rawAlasan = target.alasan;

                if (!rawAlasan) {
                  return;
                }

                // Normalize alasan dari data
                const normalizedAlasan = rawAlasan.trim();

                // Skip jika tidak ada di master alasan
                if (!validAlasans.has(normalizedAlasan)) {
                  return;
                }

                if (!alasanTotals[normalizedAlasan]) {
                  alasanTotals[normalizedAlasan] = {
                    count: 0,
                    companies: new Set(),
                    totalNilai: 0
                  };
                }

                alasanTotals[normalizedAlasan].count += 1;
                // Gunakan hargaTerupdate jika ada, otherwise gunakan hargaKontrak
                const harga = target.hargaTerupdate || target.hargaKontrak || 0;
                alasanTotals[normalizedAlasan].totalNilai += harga;
              });

              // Ambil SEMUA alasan dari master dan isi dengan 0 jika tidak ada data
              const allAlasans = masterAlasanData.alasan.map((a: any) => {
                const alasan = a.alasan.trim();
                const existingData = alasanTotals[alasan];

                return {
                  alasan,
                  count: existingData ? existingData.count : 0,
                  totalNilai: existingData ? existingData.totalNilai : 0
                };
              }).sort((a, b) => b.count - a.count);

              return (
                <div>
                <ChartCardParetoAlasan
                  title="Pareto Chart - Alasan"
                  data={allAlasans}
                />
                </div>
              );
            })()}
          </CardContent>
          <div className="absolute bottom-3 right-3 z-10">
            <PanduanInfo
              title="Pareto Chart - Alasan"
              headerFrom="from-rose-600"
              headerTo="to-red-500"
              items={[
                { label: 'PRINSIP 80/20', desc: 'Mengidentifikasi alasan dominan yang menyumbang 80% dari total kejadian.', color: 'red' },
                { label: 'SATUAN', desc: 'Jumlah kontrak per alasan — bukan nilai rupiah.', color: 'blue' },
                { label: 'GARIS KUMULATIF', desc: 'Menunjukkan persentase kumulatif kontribusi tiap alasan terhadap total.', color: 'amber' },
                { label: 'FILTER AKTIF', desc: 'Tahun, status contract, kategori produk, standar, dan filter alasan spesifik.', color: 'green' },
                { label: 'VALIDASI', desc: 'Alasan hanya dihitung jika terdaftar di master-alasan.json.', color: 'purple' },
                { label: 'KEGUNAAN', desc: 'Identifikasi alasan utama klien tidak lanjut atau melakukan suspend kontrak.', color: 'gray' },
              ]}
            />
          </div>
        </Card>


        {/* Tren Penjualan Bulanan 2024-2026 */}
        <div id="pptx-chart-tren">
        <TrenBulananChart
          crmData={filteredTargets}
          kategoriProduk={filterKategoriProduk !== 'SEMUA' ? filterKategoriProduk : undefined}
          bulanTtdEnabled={filterBulanTTDEnabled}
          bulanTtdFrom={filterFromBulanTTD}
          bulanTtdTo={filterToBulanTTD}
        />
        </div>

        {/* Table */}
        <CrmDataTable data={filteredTargets as CrmTarget[]} canEdit={false} showExport={false} />
        </>
        )}
      </div>
        </div>
      </div>
      </div>

      {/* Back to Top Button */}
      <button
        onClick={scrollToTop}
        className="fixed bottom-20 lg:bottom-8 right-4 z-50 bg-purple-600 hover:bg-purple-700 text-white p-3 rounded-full shadow-lg transition-all duration-300 hover:scale-110"
        aria-label="Back to top"
      >
        <ArrowUp className="h-5 w-5" />
      </button>
    </div>
  );
}