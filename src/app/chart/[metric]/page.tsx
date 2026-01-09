// Datei: src/app/chart/[metric]/page.tsx
"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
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
import type {
  NameType,
  ValueType,
} from "recharts/types/component/DefaultTooltipContent";

type Point = {
  ts: number;
  tempC: number;
  humidity: number;
  precipMm: number;
  windKph: number;
  windDirDeg: number;
};

type ApiRecord = {
  ID: number;
  temperature: number;
  humidity: number;
  wind_speed: number;
  wind_direction: number;
  precipitation: number;
  timestamp: string;
};

type ApiResponse = ApiRecord[];

const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);
const ymdFromDate = (d: Date) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const parseYmdLocal = (s: string) => {
  const ok = new RegExp("^[0-9]{4}-[0-9]{2}-[0-9]{2}$").test(s);
  if (!ok) return new Date(0);
  const [yy, mm, dd] = s.split("-").map((x) => Number(x));
  return new Date(yy, mm - 1, dd);
};

const addDaysYmd = (s: string, deltaDays: number) => {
  const d = parseYmdLocal(s);
  d.setDate(d.getDate() + deltaDays);
  return ymdFromDate(d);
};

const formatLabelHm = (ts: number) => {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};
const formatLabelDm = (ts: number) => {
  const d = new Date(ts);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}`;
};

const round1 = (n: number) => Math.round(n * 10) / 10;
const fmt1 = (n: number) => round1(n).toFixed(1);

const valueToText = (v: ValueType | undefined): string | number => {
  if (v == null) return "-";
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "number" || typeof v === "string") return v;
  return String(v);
};

type FancyPayload = {
  value?: ValueType;
  name?: NameType;
  dataKey?: string | number;
  color?: string;
};

function FancyTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: FancyPayload[];
  label?: string | number;
}) {
  if (!active || !payload?.length) return null;

  const title =
    typeof label === "number"
      ? `${ymdFromDate(new Date(label))} ${formatLabelHm(label)}`
      : String(label ?? "");

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm px-3 py-2">
      <div className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
        {title}
      </div>
      <div className="mt-1 space-y-1">
        {payload.map((p, i) => {
          const keyStr = String(p.dataKey ?? "");
          const n = String(p.name ?? p.dataKey ?? "");
          const display: string | number =
            keyStr === "tempC" && typeof p.value === "number"
              ? fmt1(p.value)
              : valueToText(p.value);

          return (
            <div
              key={`${keyStr}-${i}`}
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

const card =
  "rounded-2xl bg-white dark:bg-neutral-900 shadow-sm border border-neutral-200 dark:border-neutral-800";

const HOUR_MS = 60 * 60 * 1000;

type MetricDef = { title: string; key: keyof Point };

const METRICS = {
  temperature: { title: "Temperatur (°C)", key: "tempC" },
  precipitation: { title: "Niederschlag (mm)", key: "precipMm" },
  humidity: { title: "Luftfeuchte (%)", key: "humidity" },
  wind: { title: "Wind (km/h)", key: "windKph" },
  winddir: { title: "Windrichtung (°)", key: "windDirDeg" },
} satisfies Record<string, MetricDef>;

type MetricKey = keyof typeof METRICS;

const isMetricKey = (k: string): k is MetricKey =>
  Object.prototype.hasOwnProperty.call(METRICS, k);

export default function ChartDetailPage() {
  const params = useParams<{ metric: string }>();
  const sp = useSearchParams();

  const metricRaw = typeof params.metric === "string" ? params.metric : "";

  let metricKey: MetricKey | null = null;
  if (isMetricKey(metricRaw)) {
    metricKey = metricRaw;
  }

  const def = metricKey ? METRICS[metricKey] : null;

  const mode: "day" | "week" = sp.get("mode") === "week" ? "week" : "day";

  const dayParam = sp.get("day");
  const day =
    typeof dayParam === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dayParam)
      ? dayParam
      : ymdFromDate(new Date()); // anchorDay

  const [vpW, setVpW] = useState(1024);
  const [points, setPoints] = useState<Point[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    setVpW(window.innerWidth);
    const onResize = () => setVpW(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const weekStartYmd = useMemo(() => addDaysYmd(day, -6), [day]);

  const rangeStartMs = useMemo(() => {
    const d = parseYmdLocal(mode === "day" ? day : weekStartYmd);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }, [mode, day, weekStartYmd]);

  const rangeEndMs = useMemo(() => {
    const d = parseYmdLocal(day);
    d.setHours(23, 59, 59, 999);
    return d.getTime();
  }, [day]);

  const xDomain = useMemo<[number, number]>(
    () => [rangeStartMs, rangeEndMs],
    [rangeStartMs, rangeEndMs]
  );

  const xTicks = useMemo<number[]>(() => {
    const hours = Math.floor((rangeEndMs - rangeStartMs) / HOUR_MS) + 1;
    return Array.from({ length: hours }, (_, i) => rangeStartMs + i * HOUR_MS);
  }, [rangeStartMs, rangeEndMs]);

  const hourLabelEvery = useMemo(() => {
    if (mode === "week") {
      if (vpW < 420) return 12;
      if (vpW < 768) return 8;
      if (vpW < 1024) return 6;
      return 4;
    }
    if (vpW < 420) return 4;
    if (vpW < 768) return 3;
    return 2;
  }, [vpW, mode]);

  const xTick = (v: number) => {
    const d = new Date(v);
    const h = d.getHours();
    if (mode === "day") return h % hourLabelEvery === 0 ? `${pad2(h)}:00` : "";
    return h === 0 ? formatLabelDm(v) : "";
  };

  const verticalGridPoints = useMemo<number[]>(() => {
    return xTicks.filter((t) => {
      const h = new Date(t).getHours();
      return mode === "week" ? h === 0 : h % hourLabelEvery === 0;
    });
  }, [xTicks, hourLabelEvery, mode]);

  useEffect(() => {
    if (!def) return;

    const load = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const startYmd = mode === "day" ? day : weekStartYmd;
        const endYmd = day;

        const qs = new URLSearchParams({ start: startYmd, end: endYmd });

        const res = await fetch(
          `http://localhost:5500/api/weather?${qs.toString()}`,
          { cache: "no-store" }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = (await res.json()) as ApiResponse;

        const mapped: Point[] = data
          .map((x) => {
            const ts = new Date(x.timestamp).getTime();
            return {
              ts,
              tempC: round1(x.temperature),
              humidity: x.humidity,
              precipMm: x.precipitation,
              windKph: Math.round(x.wind_speed * 10) / 10,
              windDirDeg: x.wind_direction,
            };
          })
          .sort((a, b) => a.ts - b.ts);

        setPoints(mapped);
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : "Fehler beim Laden");
      } finally {
        setIsLoading(false);
      }
    };

    load();
  }, [def, mode, day, weekStartYmd]);

  if (!def) {
    return (
      <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 p-6">
        <div className="max-w-5xl mx-auto">
          <Link href="/" className="text-sm underline">
            ← zurück
          </Link>
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
            Unbekannter Chart: <span className="font-mono">{metricKey}</span>
          </div>
        </div>
      </div>
    );
  }

  const yAxisProps =
    metricKey === "humidity"
      ? { domain: [0, 100] as [number, number] }
      : metricKey === "winddir"
      ? {
          domain: [0, 360] as [number, number],
          tickFormatter: (v: unknown) => `${v}°`,
          width: 52,
        }
      : {};

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <div className="max-w-6xl mx-auto px-4 py-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-neutral-100">
              {def.title}
            </div>
            <div className="text-sm text-neutral-600 dark:text-neutral-300">
              {mode === "day" ? "Tag:" : "7 Tage:"}{" "}
              <span className="font-mono">
                {mode === "day" ? day : `${weekStartYmd} → ${day}`}
              </span>
            </div>
          </div>

          <Link
            href="/"
            className="px-3 py-2 rounded-full text-sm border bg-white hover:bg-neutral-50 transition text-neutral-900 dark:bg-neutral-900 dark:hover:bg-neutral-800 dark:text-neutral-100"
          >
            ← Zurück
          </Link>
        </div>

        {error ? (
          <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950 text-amber-900 dark:text-amber-200 px-4 py-3">
            <div className="font-semibold">Konnte nicht laden</div>
            <div className="text-sm opacity-90">{error}</div>
          </div>
        ) : null}

        <div className={card}>
          <div className="px-5 pt-5 pb-4 flex items-center justify-between">
            <div className="text-sm text-neutral-600 dark:text-neutral-300">
              {isLoading ? "lädt..." : `${points.length} Punkte`}
            </div>
          </div>

          <div className="px-2 pb-6">
            <div className="h-[70vh] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={points}
                  margin={{ top: 8, right: 18, bottom: 18, left: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 0"
                    vertical
                    horizontal
                    verticalPoints={verticalGridPoints}
                  />
                  <XAxis
                    dataKey="ts"
                    type="number"
                    scale="time"
                    domain={xDomain}
                    allowDataOverflow
                    ticks={xTicks}
                    interval={0}
                    tick={{ fontSize: 12 }}
                    tickFormatter={(v) => xTick(Number(v))}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={18}
                  />
                  <YAxis tick={{ fontSize: 12 }} {...yAxisProps} />
                  <Tooltip content={<FancyTooltip />} />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey={def.key}
                    name={def.title}
                    strokeWidth={2}
                    fillOpacity={0.2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
