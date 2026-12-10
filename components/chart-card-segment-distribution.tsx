"use client"

import * as React from "react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { AreaChart as AreaIcon, BarChart3, LineChart as LineIcon, PieChart as PieIcon, Layers, Wallet, CircleDashed } from "lucide-react"

import { cn } from "@/lib/utils"

export interface SegmentDistributionItem {
  segment: string
  nominal: number // total nilai (Rp): DONE = hargaTerupdate, lainnya = hargaKontrak
  count: number // jumlah sertifikat / data CRM
  companyCount: number // jumlah perusahaan unik
}

export type SegmentChartType = "bar" | "line" | "area" | "pie"

interface ChartCardSegmentDistributionProps {
  title?: string
  data: SegmentDistributionItem[] // sudah urut dari nominal terbesar
  chartType?: string
  unassignedCount?: number // data yang belum punya segment
  unassignedNominal?: number
}

// ── Format ────────────────────────────────────────────────────────────────────
const formatRupiah = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`

// Ringkas untuk label sempit: 1.250.000.000 -> "1,25 M", 278.100.000 -> "278,1 Jt"
const formatRingkas = (value: number) => {
  const v = Math.round(value)
  const abs = Math.abs(v)
  const fmt = (n: number, d: number) => n.toLocaleString("id-ID", { maximumFractionDigits: d })
  if (abs >= 1_000_000_000) return `${fmt(v / 1_000_000_000, 2)} M`
  if (abs >= 1_000_000) return `${fmt(v / 1_000_000, 1)} Jt`
  if (abs >= 1_000) return `${fmt(v / 1_000, 0)} Rb`
  return fmt(v, 0)
}

// ── Warna ─────────────────────────────────────────────────────────────────────
// Satu seri (bar/line/area) = satu warna. Pie = palet kategori berurutan tetap
// (sudah divalidasi aman buta warna), slot terakhir abu-abu untuk "Lainnya".
// Nilai light/dark dipasang sebagai CSS variable supaya ikut mode gelap.
const PALETTE_VARS = cn(
  "[--seg-primary:#7c3aed] dark:[--seg-primary:#a78bfa]",
  "[--seg-1:#257de0] dark:[--seg-1:#338ced]",
  "[--seg-2:#f47230] dark:[--seg-2:#e76624]",
  "[--seg-3:#00b894] dark:[--seg-3:#00a888]",
  "[--seg-4:#f2a600] dark:[--seg-4:#d28e05]",
  "[--seg-5:#ee7fac] dark:[--seg-5:#e24d8b]",
  "[--seg-6:#008a17] dark:[--seg-6:#0aac23]",
  "[--seg-7:#6a4ce2] dark:[--seg-7:#9887ef]",
  "[--seg-other:#a3a3a3] dark:[--seg-other:#6b6b6b]",
  "[--seg-grid:#ececec] dark:[--seg-grid:#2e2e2e]",
  "[--seg-ink:#191919] dark:[--seg-ink:#efefef]",
  "[--seg-ink-2:#6b6b6b] dark:[--seg-ink-2:#9c9c9c]",
)
const PIE_SLOTS = 7
const pieColor = (i: number, isOther: boolean) => (isOther ? "var(--seg-other)" : `var(--seg-${i + 1})`)

// ── Toggle tipe chart (dipakai di header card halaman) ───────────────────────
const CHART_TYPES: { value: SegmentChartType; label: string; icon: React.ElementType }[] = [
  { value: "bar", label: "Bar", icon: BarChart3 },
  { value: "line", label: "Line", icon: LineIcon },
  { value: "area", label: "Area", icon: AreaIcon },
  { value: "pie", label: "Pie", icon: PieIcon },
]

export function SegmentChartTypeToggle({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div role="tablist" aria-label="Tipe chart" className="inline-flex items-center gap-0.5 rounded-lg bg-muted p-0.5">
      {CHART_TYPES.map(({ value: v, label, icon: Icon }) => {
        const active = value === v
        return (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(v)}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer",
              active
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        )
      })}
    </div>
  )
}

// ── Tooltip ───────────────────────────────────────────────────────────────────
function SegmentTooltip({
  active,
  payload,
  total,
}: {
  active?: boolean
  payload?: Array<{ payload: SegmentDistributionItem & { color?: string } }>
  total: number
}) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  const pct = total ? (d.nominal / total) * 100 : 0
  return (
    <div className="min-w-[180px] rounded-xl border bg-popover/95 px-3 py-2.5 text-popover-foreground shadow-xl backdrop-blur">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color ?? "var(--seg-primary)" }} />
        <p className="text-xs font-semibold">{d.segment}</p>
      </div>
      <p className="mt-1.5 text-base font-bold tabular-nums">{formatRupiah(d.nominal)}</p>
      <div className="mt-1 flex items-center justify-between gap-3 text-[11px] text-muted-foreground tabular-nums">
        <span>{d.count} sertifikat · {d.companyCount} perusahaan</span>
        <span className="font-semibold">{pct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%</span>
      </div>
    </div>
  )
}

// ── Kartu ringkasan ───────────────────────────────────────────────────────────
function StatTile({
  icon: Icon,
  label,
  value,
  sub,
  tone = "default",
}: {
  icon: React.ElementType
  label: string
  value: string
  sub?: string
  tone?: "default" | "primary" | "muted"
}) {
  return (
    <div
      className={cn(
        "rounded-xl border p-3.5 sm:p-4",
        tone === "primary" && "border-purple-200 bg-gradient-to-br from-purple-50 to-white dark:border-purple-900 dark:from-purple-950/50 dark:to-transparent",
        tone === "muted" && "border-dashed bg-muted/30",
      )}
    >
      <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <p
        className={cn(
          "mt-1.5 truncate font-bold tabular-nums leading-tight",
          tone === "primary" ? "text-xl sm:text-2xl text-purple-700 dark:text-purple-300" : "text-lg sm:text-xl"
        )}
        title={value}
      >
        {value}
      </p>
      {sub && <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">{sub}</p>}
    </div>
  )
}

// ── Komponen utama ────────────────────────────────────────────────────────────
function ChartCardSegmentDistribution({
  data,
  chartType = "bar",
  unassignedCount = 0,
  unassignedNominal = 0,
}: ChartCardSegmentDistributionProps) {
  const hasData = data.length > 0
  const totalSertifikat = data.reduce((s, d) => s + d.count, 0)
  const totalNominal = data.reduce((s, d) => s + d.nominal, 0)

  // Pie: 7 segment terbesar + "Lainnya" (warna tidak pernah diputar ulang)
  const pieData = React.useMemo(() => {
    const top = data.slice(0, PIE_SLOTS).map((d, i) => ({ ...d, color: pieColor(i, false), isOther: false }))
    const rest = data.slice(PIE_SLOTS)
    if (rest.length === 0) return top
    return [
      ...top,
      {
        segment: `Lainnya (${rest.length} segment)`,
        nominal: rest.reduce((s, d) => s + d.nominal, 0),
        count: rest.reduce((s, d) => s + d.count, 0),
        companyCount: rest.reduce((s, d) => s + d.companyCount, 0),
        color: pieColor(0, true),
        isOther: true,
      },
    ]
  }, [data])

  const tickStyle = { fontSize: 11, fill: "var(--seg-ink-2)" }
  const tooltip = <Tooltip content={<SegmentTooltip total={totalNominal} />} cursor={{ fill: "var(--seg-grid)", opacity: 0.5 }} />
  const topLabel = (
    <LabelList
      dataKey="nominal"
      position="top"
      offset={8}
      fontSize={10.5}
      fontWeight={600}
      fill="var(--seg-ink)"
      formatter={(v: unknown) => formatRingkas(Number(v))}
    />
  )

  // Bar horizontal: nama segment terbaca utuh tanpa dimiringkan
  const renderBar = () => (
    <div style={{ height: Math.max(220, data.length * 34 + 24) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 72, left: 8, bottom: 4 }} barCategoryGap={6}>
          <CartesianGrid horizontal={false} stroke="var(--seg-grid)" />
          <XAxis type="number" hide domain={[0, "dataMax"]} />
          <YAxis
            type="category"
            dataKey="segment"
            width={150}
            tickLine={false}
            axisLine={false}
            tick={{ ...tickStyle, fill: "var(--seg-ink)" }}
          />
          {tooltip}
          <Bar dataKey="nominal" fill="var(--seg-primary)" radius={[0, 4, 4, 0]} maxBarSize={22}>
            <LabelList
              dataKey="nominal"
              position="right"
              offset={8}
              fontSize={11}
              fontWeight={600}
              fill="var(--seg-ink)"
              formatter={(v: unknown) => formatRingkas(Number(v))}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )

  // Line / Area: kategori di sumbu X
  const renderTrend = (kind: "line" | "area") => {
    const common = {
      data,
      margin: { top: 28, right: 24, left: 4, bottom: 8 },
    }
    const axes = (
      <>
        <CartesianGrid vertical={false} stroke="var(--seg-grid)" />
        <XAxis
          dataKey="segment"
          tickLine={false}
          axisLine={{ stroke: "var(--seg-grid)" }}
          tick={tickStyle}
          interval={0}
          angle={-30}
          textAnchor="end"
          height={86}
          tickMargin={6}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          tick={tickStyle}
          width={56}
          tickFormatter={(v: number) => formatRingkas(v)}
        />
        <Tooltip content={<SegmentTooltip total={totalNominal} />} cursor={{ stroke: "var(--seg-ink-2)", strokeDasharray: "3 3" }} />
      </>
    )
    return (
      <div className="overflow-x-auto">
        <div className="h-[340px]" style={{ minWidth: Math.max(560, data.length * 64) }}>
          <ResponsiveContainer width="100%" height="100%">
            {kind === "area" ? (
              <AreaChart {...common}>
                <defs>
                  <linearGradient id="segmentAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--seg-primary)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--seg-primary)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                {axes}
                <Area
                  type="monotone"
                  dataKey="nominal"
                  stroke="var(--seg-primary)"
                  strokeWidth={2}
                  fill="url(#segmentAreaFill)"
                  dot={{ r: 4, fill: "var(--seg-primary)", stroke: "var(--background)", strokeWidth: 2 }}
                  activeDot={{ r: 6, stroke: "var(--background)", strokeWidth: 2 }}
                >
                  {topLabel}
                </Area>
              </AreaChart>
            ) : (
              <LineChart {...common}>
                {axes}
                <Line
                  type="monotone"
                  dataKey="nominal"
                  stroke="var(--seg-primary)"
                  strokeWidth={2}
                  dot={{ r: 4, fill: "var(--seg-primary)", stroke: "var(--background)", strokeWidth: 2 }}
                  activeDot={{ r: 6, stroke: "var(--background)", strokeWidth: 2 }}
                >
                  {topLabel}
                </Line>
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>
    )
  }

  // Donut + legenda berisi nilai (warna tidak berdiri sendiri)
  const renderPie = () => (
    <div className="grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="relative mx-auto aspect-square w-full max-w-[300px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={pieData}
              dataKey="nominal"
              nameKey="segment"
              innerRadius="62%"
              outerRadius="92%"
              paddingAngle={1.5}
              cornerRadius={4}
              stroke="var(--background)"
              strokeWidth={2}
            >
              {pieData.map((d) => (
                <Cell key={d.segment} fill={d.color} />
              ))}
            </Pie>
            <Tooltip content={<SegmentTooltip total={totalNominal} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Total</span>
          <span className="text-lg font-bold tabular-nums">{formatRingkas(totalNominal)}</span>
          <span className="text-[11px] text-muted-foreground">{data.length} segment</span>
        </div>
      </div>

      <ul className="space-y-1">
        {pieData.map((d) => {
          const pct = totalNominal ? (d.nominal / totalNominal) * 100 : 0
          return (
            <li key={d.segment} className="rounded-lg px-2 py-1.5 hover:bg-muted/50">
              <div className="flex items-center gap-2.5 text-sm">
                <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: d.color }} />
                <span className={cn("min-w-0 flex-1 truncate", d.isOther && "text-muted-foreground")} title={d.segment}>
                  {d.segment}
                </span>
                <span className="font-semibold tabular-nums">{formatRingkas(d.nominal)}</span>
                <span className="w-12 text-right text-xs text-muted-foreground tabular-nums">
                  {pct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%
                </span>
              </div>
              <div className="ml-5 mt-1 h-1 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: d.color }} />
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )

  const renderChart = () => {
    switch (chartType) {
      case "line":
        return renderTrend("line")
      case "area":
        return renderTrend("area")
      case "pie":
        return renderPie()
      default:
        return renderBar()
    }
  }

  return (
    <div className={cn("space-y-4", PALETTE_VARS)}>
      {/* Ringkasan */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile
          icon={Wallet}
          label="Total Nominal"
          value={formatRupiah(totalNominal)}
          sub={`${totalSertifikat} sertifikat bersegment`}
          tone="primary"
        />
        <StatTile
          icon={Layers}
          label="Segment Terisi"
          value={`${data.length} segment`}
          sub={hasData ? `Terbesar: ${data[0].segment}` : undefined}
        />
        <StatTile
          icon={CircleDashed}
          label="Belum Ada Segment"
          value={formatRupiah(unassignedNominal)}
          sub={`${unassignedCount} data perlu dilengkapi`}
          tone="muted"
        />
      </div>

      {/* Chart */}
      <div className="rounded-xl border bg-card p-3 sm:p-4">
        {hasData ? (
          renderChart()
        ) : (
          <div className="flex h-[260px] flex-col items-center justify-center gap-2 text-center">
            <Layers className="h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm font-medium">Belum ada data segment</p>
            <p className="max-w-xs text-xs text-muted-foreground">
              Isi kolom Segment di CRM Data agar distribusinya tampil di sini.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

export { ChartCardSegmentDistribution }
