"use client";

import * as React from "react";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { DEFAULT_NEGARA, isIndonesia, getNegaraOptions, getProvinsiOptions, getKotaOptions } from "@/lib/wilayah";

export interface WilayahValue { negara: string; provinsi: string; kota: string }

interface WilayahSelectProps {
  value: WilayahValue;
  onChange: (value: WilayahValue) => void;
  /** class untuk trigger SearchableSelect */
  selectClassName?: string;
  labelClassName?: string;
  required?: boolean;
}

/** Opsi bertingkat Negara → Provinsi → Kota (provinsi/kota luar negeri dimuat lazy). */
export function useWilayahOptions(negaraRaw: string | undefined, provinsi: string | undefined) {
  const negara = negaraRaw || DEFAULT_NEGARA;
  const [negaraOptions, setNegaraOptions] = React.useState<string[]>([DEFAULT_NEGARA]);
  const [provinsiOptions, setProvinsiOptions] = React.useState<string[]>([]);
  const [kotaOptions, setKotaOptions] = React.useState<string[]>([]);
  const [loadingKota, setLoadingKota] = React.useState(false);

  React.useEffect(() => { getNegaraOptions().then(setNegaraOptions).catch(() => {}); }, []);

  React.useEffect(() => {
    let alive = true;
    getProvinsiOptions(negara).then(o => alive && setProvinsiOptions(o)).catch(() => alive && setProvinsiOptions([]));
    return () => { alive = false; };
  }, [negara]);

  React.useEffect(() => {
    let alive = true;
    if (!provinsi) { setKotaOptions([]); return; }
    setLoadingKota(true);
    getKotaOptions(negara, provinsi)
      .then(o => alive && setKotaOptions(o))
      .catch(() => alive && setKotaOptions([]))
      .finally(() => alive && setLoadingKota(false));
    return () => { alive = false; };
  }, [negara, provinsi]);

  return { negara, negaraOptions, provinsiOptions, kotaOptions, loadingKota, isLuarNegeri: !isIndonesia(negara) };
}

/** Pilihan bertingkat Negara → Provinsi → Kota. */
export function WilayahSelect({ value, onChange, selectClassName, labelClassName, required = true }: WilayahSelectProps) {
  const { negara, negaraOptions, provinsiOptions, kotaOptions, loadingKota, isLuarNegeri } =
    useWilayahOptions(value.negara, value.provinsi);

  // Untuk luar negeri data bisa tidak lengkap → boleh ketik sendiri.
  const allowCreate = isLuarNegeri;
  const star = required ? <span className="text-red-500">*</span> : null;

  return (
    <>
      <div className="space-y-1">
        <Label className={labelClassName}>Negara {star}</Label>
        <SearchableSelect
          options={negaraOptions}
          value={negara}
          onChange={(v) => onChange({ negara: v || DEFAULT_NEGARA, provinsi: "", kota: "" })}
          placeholder="Pilih negara"
          emptyText="Tidak ada negara"
          className={selectClassName}
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className={labelClassName}>Provinsi {star}</Label>
          <SearchableSelect
            options={provinsiOptions}
            value={value.provinsi || ""}
            onChange={(v) => onChange({ negara, provinsi: v, kota: "" })}
            placeholder="Pilih provinsi"
            emptyText="Tidak ada provinsi"
            allowCreate={allowCreate}
            className={selectClassName}
          />
        </div>
        <div className="space-y-1">
          <Label className={labelClassName}>Kota {star}</Label>
          <SearchableSelect
            options={kotaOptions}
            value={value.kota || ""}
            onChange={(v) => onChange({ negara, provinsi: value.provinsi, kota: v })}
            placeholder={loadingKota ? "Memuat kota..." : "Pilih kota"}
            emptyText={value.provinsi ? "Tidak ada kota" : "Pilih provinsi dulu"}
            disabled={!value.provinsi}
            allowCreate={allowCreate}
            className={selectClassName}
          />
        </div>
      </div>
    </>
  );
}
