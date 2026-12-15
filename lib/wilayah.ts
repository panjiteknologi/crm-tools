// Data wilayah bertingkat: Negara → Provinsi → Kota.
// Indonesia memakai data lokal (data/indonesia-provinsi-kota.json) agar nama
// provinsi/kota tetap sama dengan data yang sudah ada.
// Negara lain memakai dataset country-state-city, dimuat lazy karena besar
// (state ±0.5 MB, city ±8 MB — city hanya dimuat saat negara non-Indonesia dipakai).
import indonesiaData from "@/data/indonesia-provinsi-kota.json";

export const DEFAULT_NEGARA = "Indonesia";

type Country = { name: string; isoCode: string };
type State = { name: string; isoCode: string; countryCode: string };
// city.json berbentuk array ringkas: [nama, kodeNegara, kodeProvinsi, lat, lng]
type City = [name: string, countryCode: string, stateCode: string, ...rest: string[]];

let countriesP: Promise<Country[]> | null = null;
let statesP: Promise<State[]> | null = null;
let citiesP: Promise<City[]> | null = null;

const loadCountries = () =>
  (countriesP ??= import("country-state-city/lib/assets/country.json").then(m => (m.default ?? m) as unknown as Country[]));
const loadStates = () =>
  (statesP ??= import("country-state-city/lib/assets/state.json").then(m => (m.default ?? m) as unknown as State[]));
const loadCities = () =>
  (citiesP ??= import("country-state-city/lib/assets/city.json").then(m => (m.default ?? m) as unknown as City[]));

export const isIndonesia = (negara?: string | null) =>
  !negara || negara.trim().toLowerCase() === "indonesia";

const uniqSorted = (list: string[]) => Array.from(new Set(list)).sort((a, b) => a.localeCompare(b));

/** Semua nama negara (Indonesia di paling atas). */
export async function getNegaraOptions(): Promise<string[]> {
  const countries = await loadCountries();
  return [DEFAULT_NEGARA, ...uniqSorted(countries.map(c => c.name)).filter(n => n !== DEFAULT_NEGARA)];
}

async function findCountry(negara: string) {
  const countries = await loadCountries();
  return countries.find(c => c.name.toLowerCase() === negara.trim().toLowerCase());
}

/** Provinsi/state dari sebuah negara. */
export async function getProvinsiOptions(negara?: string | null): Promise<string[]> {
  if (isIndonesia(negara)) return Object.keys(indonesiaData).sort();
  const country = await findCountry(negara!);
  if (!country) return [];
  const states = await loadStates();
  return uniqSorted(states.filter(s => s.countryCode === country.isoCode).map(s => s.name));
}

/** Kota dari sebuah provinsi/state. */
export async function getKotaOptions(negara?: string | null, provinsi?: string | null): Promise<string[]> {
  if (!provinsi) return [];
  if (isIndonesia(negara)) {
    return [...((indonesiaData as Record<string, { kabupaten_kota: string[] }>)[provinsi]?.kabupaten_kota ?? [])].sort();
  }
  const country = await findCountry(negara!);
  if (!country) return [];
  const states = await loadStates();
  const state = states.find(s => s.countryCode === country.isoCode && s.name === provinsi);
  if (!state) return [];
  const cities = await loadCities();
  return uniqSorted(cities.filter(c => c[1] === country.isoCode && c[2] === state.isoCode).map(c => c[0]));
}
