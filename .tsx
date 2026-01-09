"use client";

import React, { useEffect, useMemo, useState } from "react";
import type {
  NameType,
  ValueType,
} from "recharts/types/component/DefaultTooltipContent";
import {
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  AreaChart,
  Area,
} from "recharts";

type Point = {
  ts: number;
  label: string;
  tempC: number;
  humidity: number;
  precipMm: number;
  windKph: number;
  windDirDeg: number; // 0..360
};

type ApiRecord = {
  ID: number;
  temperature: number;
  humidity: number;
  wind_speed: number; // vermutlich m/s
  wind_direction: number; // Grad
  precipitation: number; // mm
  timestamp: string; // ISO
};

type ApiResponse = ApiRecord[];

const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);

const formatLabelHourly = (ts: number) => {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

const formatLabelDaily = (ts: number) => {
  const d = new Date(ts);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}`;
};

const msToKph = (ms: number) => ms * 3.6;

const normDeg = (deg: number) => ((deg % 360) + 360) % 360;

const degToCardinal = (deg: number) => {
  const dirs = [
    "N",
    "NNE",
    "NE",
    "ENE",
    "E",
    "ESE",
    "SE",
    "SSE",
    "S",
    "SSW",
    "SW",
    "WSW",
    "W",
    "WNW",
    "NW",
    "NNW",
  ] as const;
  const d = normDeg(deg);
  const idx = Math.round(d / 22.5) % 16;
  return dirs[idx];
};

const formatWindDir = (deg: number) =>
  `${Math.round(normDeg(deg))}° ${degToCardinal(deg)}`;

const valueToText = (v: ValueType | undefined): string | number => {
  if (v == null) return "-";
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "number" || typeof v === "string") return v;
  return String(v);
};

function WindDirBadge({ deg }: { deg: number }) {
  const d = normDeg(deg);
  return (
    <span className="inline-flex items-center gap-2">
      <span className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          style={{ transform: `rotate(${d}deg)` }}
        >
          <path d="M12 2l4 8h-3v12h-2V10H8l4-8z" fill="currentColor" />
        </svg>
      </span>
      <span className="text-sm text-neutral-700 dark:text-neutral-300">
        {formatWindDir(deg)}
      </span>
    </span>
  );
}

const getErrorMessage = (e: unknown) => {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  try {
    return JSON.stringify(e);
  } catch {
    return "Fehler beim Laden";
  }
};

const pill =
  "px-3 py-1 rounded-full text-sm border bg-white hover:bg-neutral-50 transition text-neutral-900 " +
  "dark:bg-neutral-900 dark:hover:bg-neutral-800 dark:text-neutral-100";

const card =
  "rounded-2xl bg-white dark:bg-neutral-900 shadow-sm border border-neutral-200 dark:border-neutral-800";

const labelText =
  "text-xs uppercase tracking-wide text-neutral-500 dark:text-neutral-400";

const valueText =
  "text-2xl font-semibold text-neutral-900 dark:text-neutral-100";

function Stat({
  label,
  value,
  sub,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
}) {
  return (
    <div className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950">
      <div className={labelText}>{label}</div>
      <div className={valueText}>{value}</div>
      {sub ? (
        <div className="text-sm text-neutral-600 dark:text-neutral-300 mt-1">
          {sub}
        </div>
      ) : null}
    </div>
  );
}

function KpiRow({ points }: { points: Point[] }) {
  if (!points.length) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Stat label="Aktuell" value="-°C" sub="Stand: -" />
        <Stat label="Ø Luftfeuchte" value="-" />
        <Stat label="Niederschlag" value="-" />
        <Stat label="Ø Wind" value="-" />
        <Stat label="Windrichtung" value="-" />
      </div>
    );
  }

  const last = points[points.length - 1];
  const temp = last?.tempC ?? 0;
  const avgHum = points.length
    ? Math.round(points.reduce((a, p) => a + p.humidity, 0) / points.length)
    : 0;
  const sumPrecip = points.length
    ? Math.round(points.reduce((a, p) => a + p.precipMm, 0) * 10) / 10
    : 0;
  const avgWind = points.length
    ? Math.round(points.reduce((a, p) => a + p.windKph, 0) / points.length)
    : 0;
  const dirDeg = last?.windDirDeg ?? 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      <Stat
        label="Aktuell"
        value={`${Math.round(temp * 10) / 10}°C`}
        sub={`Stand: ${last?.label ?? "-"}`}
      />
      <Stat label="Ø Luftfeuchte" value={`${avgHum}%`} />
      <Stat label="Niederschlag" value={`${sumPrecip} mm`} />
      <Stat label="Ø Wind" value={`${avgWind} km/h`} />
      <Stat label="Windrichtung" value={<WindDirBadge deg={dirDeg} />} />
    </div>
  );
}

function ChartCard({
  title,
  children,
  right,
}: {
  title: string;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div className={card}>
      <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-3">
        <div>
          <div className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            {title}
          </div>
        </div>
        {right}
      </div>
      <div className="px-2 pb-4">
        <div className="h-[320px] w-full">{children}</div>
      </div>
    </div>
  );
}

type FancyPayload = {
  value?: ValueType;
  name?: NameType;
  dataKey?: string | number;
  color?: string;
};

type FancyTooltipProps = {
  active?: boolean;
  payload?: FancyPayload[];
  label?: string | number;
};

function FancyTooltip({ active, payload, label }: FancyTooltipProps) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm px-3 py-2">
      <div className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
        {String(label ?? "")}
      </div>
      <div className="mt-1 space-y-1">
        {payload.map((p, i) => {
          const keyStr = String(p.dataKey ?? "");
          const n = String(p.name ?? p.dataKey ?? "");

          const display: string | number =
            keyStr === "windDirDeg" && typeof p.value === "number"
              ? formatWindDir(p.value)
              : valueToText(p.value);

          const k = `${p.dataKey ?? p.name ?? "row"}-${i}`;

          return (
            <div
              key={k}
              className="text-sm text-neutral-700 dark:text-neutral-300 flex items-center gap-2"
            >
              {p.color ? (
                <span
                  className="inline-block w-2 h-2 rounded-full"
                  style={{ background: p.color }}
                />
              ) : (
                <span className="inline-block w-2 h-2 rounded-full border border-neutral-300" />
              )}
              <span className="capitalize">{n}:</span>
              <span className="font-medium text-neutral-900 dark:text-neutral-100">
                {display}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function WeatherDashboard() {
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "light";
    return localStorage.getItem("theme") === "dark" ? "dark" : "light";
  });

  const [mode, setMode] = useState<"hourly" | "daily">("hourly");
  const [error, setError] = useState<string | null>(null);
  const [points, setPoints] = useState<Point[]>([]);

  const derived = useMemo(() => points, [points]);

  const fetchWeather = async ( m: "hourly" | "daily") => {
    const res = await fetch(`http://localhost:5500/api/weather?mode=${m}`, {
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = (await res.json()) as ApiResponse;

    const mapped: Point[] = data
      .map((x) => {
        const ts = new Date(x.timestamp).getTime();
        return {
          ts,
          label: m === "hourly" ? formatLabelHourly(ts) : formatLabelDaily(ts),
          tempC: x.temperature,
          humidity: x.humidity,
          precipMm: x.precipitation,
          // Wenn wind_speed bei dir schon km/h ist: hier einfach x.wind_speed verwenden
          windKph: Math.round(msToKph(x.wind_speed) * 10) / 10,
          windDirDeg: x.wind_direction,
        };
      })
      .sort((a, b) => a.ts - b.ts);

    setPoints(mapped);
  };

  const load = async () => {
    setError(null);

    try {
      await fetchWeather(mode);
    } catch (e: unknown) {
      setError(getErrorMessage(e));
    }
  };

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
    localStorage.setItem("theme", theme);
  }, [theme]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <div className="max-w-6xl mx-auto px-4 py-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <div className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-neutral-100">
              Wetter Dashboard
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setMode("hourly")}
                className={`${pill} cursor-pointer ${
                  mode === "hourly"
                    ? "bg-neutral-900 text-black border-indigo-500 dark:bg-neutral-50 dark:text-white dark:border-neutral-50"
                    : "border-neutral-900"
                }`}
              >
                24h
              </button>
              <button
                onClick={() => setMode("daily")}
                className={`${pill} cursor-pointer ${
                  mode === "daily"
                    ? "bg-neutral-900 text-black border-indigo-500 dark:bg-neutral-50 dark:text-white dark:border-neutral-50"
                    : "border-neutral-900"
                }`}
              >
                7 Tage
              </button>
              <button
                onClick={() =>
                  setTheme((t) => (t === "dark" ? "light" : "dark"))
                }
                className={`${pill} cursor-pointer font-medium ${
                  theme === "dark"
                    ? "bg-neutral-900 text-black border-neutral-900 dark:bg-neutral-50 dark:text-white dark:border-neutral-50"
                    : "border-neutral-900"
                }`}
              >
                {theme === "dark" ? "Dark" : "Light"}
              </button>
            </div>
          </div>
        </div>

        {error ? (
          <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950 text-amber-900 dark:text-amber-200 px-4 py-3">
            <div className="font-semibold">Konnte nicht laden</div>
            <div className="text-sm opacity-90">{error}</div>
          </div>
        ) : null}

        <KpiRow points={points} />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard
            title="Temperatur (°C)"
            right={
              <span className="text-sm text-neutral-600 dark:text-neutral-300">
                {mode === "hourly" ? "stündlich" : "täglich"}
              </span>
            }
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={derived}
                margin={{ top: 8, right: 16, bottom: 8, left: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} width={40} />
                <Tooltip content={<FancyTooltip />} />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="tempC"
                  name="Temperatur (°C)"
                  dot={false}
                  strokeWidth={2}
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Niederschlag (mm)">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={derived}
                margin={{ top: 8, right: 16, bottom: 8, left: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} width={40} />
                <Tooltip content={<FancyTooltip />} />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="precipMm"
                  name="Niederschlag (mm)"
                  strokeWidth={2}
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Luftfeuchte (%)">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={derived}
                margin={{ top: 8, right: 16, bottom: 8, left: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} width={40} domain={[0, 100]} />
                <Tooltip content={<FancyTooltip />} />
                <Legend />
                <Area
                  dataKey="humidity"
                  name="Luftfeuchtigkeit (%)"
                  strokeWidth={2}
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Wind (km/h)">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={derived}
                margin={{ top: 8, right: 16, bottom: 8, left: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} width={40} />
                <Tooltip content={<FancyTooltip />} />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="windKph"
                  name="Wind (km/h)"
                  dot={false}
                  strokeWidth={2}
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard
            title="Windrichtung (°)"
            right={
              <span className="text-sm text-neutral-600">N=0°, E=90°</span>
            }
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={derived}
                margin={{ top: 8, right: 16, bottom: 8, left: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis
                  tick={{ fontSize: 12 }}
                  width={48}
                  domain={[0, 360]}
                  tickFormatter={(v) => `${v}°`}
                />
                <Tooltip content={<FancyTooltip />} />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="windDirDeg"
                  name="Windrichtung (°)"
                  dot={false}
                  strokeWidth={2}
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      </div>
    </div>
  );
}
