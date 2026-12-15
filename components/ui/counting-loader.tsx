"use client"

import { useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"

// Angka yang bergerak naik menuju `value` (ease-out), bukan langsung lompat.
export function useCountUp(value: number, duration = 700) {
  const [display, setDisplay] = useState(0)
  const fromRef = useRef(0)
  const displayRef = useRef(0)

  useEffect(() => {
    fromRef.current = displayRef.current
    const from = fromRef.current
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      const next = Math.round(from + (value - from) * eased)
      displayRef.current = next
      setDisplay(next)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration])

  return display
}

interface CountingLoaderProps {
  /** Jumlah data yang sudah termuat */
  loaded: number
  /** Perkiraan total (dari muatan sebelumnya) */
  total?: number
  label?: string
  className?: string
}

// Tanpa total (pertama kali dibuka di browser ini), persentase diperkirakan
// dengan kurva yang mendekati 100% tapi tidak pernah melewatinya.
const estimatePct = (loaded: number, total?: number) =>
  total ? (loaded / total) * 100 : 100 * (1 - Math.exp(-loaded / 1500))

export function CountingLoader({ loaded, total, label = "Memuat data CRM", className }: CountingLoaderProps) {
  const target = Math.min(100, Math.round(estimatePct(loaded, total)))
  const pct = useCountUp(target)

  return (
    <div className={cn("flex flex-col items-center justify-center gap-3", className)}>
      <span className="text-6xl font-bold tabular-nums bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
        {pct}%
      </span>
      <div className="w-64 h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-purple-600 to-blue-600 transition-[width] duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-sm font-medium text-muted-foreground">{label}…</p>
    </div>
  )
}
