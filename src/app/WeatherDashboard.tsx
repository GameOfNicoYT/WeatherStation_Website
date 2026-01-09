"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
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
  wind_speed: number; // km/h
  wind_direction: number; // Grad
  precipitation: number; // mm
  timestamp: string; // ISO
};

type ApiResponse = ApiRecord[];

const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);

const formatLabelHm = (ts: number) => {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

const formatLabelDm = (ts: number) => {
  const d = new Date(ts);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}`;
};

const formatLabelWeek = (ts: number) => {
  const d = new Date(ts);
  return `${formatLabelDm(ts)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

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

const round1 = (n: number) => Math.round(n * 10) / 10;
const fmt1 = (n: number) => round1(n).toFixed(1);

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

function KpiRow({ current }: { current: Point | null }) {
  if (!current) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Stat label="Temperatur" value="-°C" sub="Stand: -" />
        <Stat label="Luftfeuchte" value="-" />
        <Stat label="Niederschlag" value="-" />
        <Stat label="Wind" value="-" />
        <Stat label="Windrichtung" value="-" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      <Stat
        label="Temperatur"
        value={`${Math.round(current.tempC * 10) / 10}°C`}
        sub={`Stand: ${current.label}`}
      />
      <Stat label="Luftfeuchte" value={`${Math.round(current.humidity)}%`} />
      <Stat
        label="Niederschlag"
        value={`${Math.round(current.precipMm * 10) / 10} mm`}
      />
      <Stat label="Wind" value={`${Math.round(current.windKph)} km/h`} />
      <Stat
        label="Windrichtung"
        value={<WindDirBadge deg={current.windDirDeg} />}
      />
    </div>
  );
}

function ChartCard({
  title,
  children,
  right,
  href,
}: {
  title: string;
  children: React.ReactNode;
  right?: React.ReactNode;
  href?: string;
}) {
  const router = useRouter();

  const clickable = !!href;

  return (
    <div
      className={`${card} ${
        clickable ? "cursor-pointer hover:shadow-md transition" : ""
      }`}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClickCapture={() => {
        if (href) router.push(href);
      }}
      onKeyDown={(e) => {
        if (!href) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          router.push(href);
        }
      }}
    >
      <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-3">
        <div className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
          {title}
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
  mode: "day" | "week";
};

const ymdFromDate = (d: Date) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

function FancyTooltip({ active, payload, label, mode }: FancyTooltipProps) {
  if (!active || !payload?.length) return null;

  const title =
    typeof label === "number"
      ? mode === "day"
        ? `${ymdFromDate(new Date(label))} ${formatLabelHm(label)}`
        : `${ymdFromDate(new Date(label))} ${formatLabelHm(label)}`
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
            keyStr === "windDirDeg" && typeof p.value === "number"
              ? formatWindDir(p.value)
              : keyStr === "tempC" && typeof p.value === "number"
              ? fmt1(p.value)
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

const parseYmdLocal = (s: string) => {
  // Falls SSR/Initial Render noch keinen gültigen Wert hat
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

const HOUR_MS = 60 * 60 * 1000;

export default function WeatherDashboard() {
  // Hydration-Fix: Server kennt weder Local-Timezone noch localStorage.
  // Daher initial deterministisch rendern und erst nach mount echte Werte setzen.
  const [mounted, setMounted] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const [todayYmd, setTodayYmd] = useState<string>("");

  const [mode, setMode] = useState<"day" | "week">("day");
  const [vpW, setVpW] = useState<number>(1024);
  const [anchorDay, setAnchorDay] = useState<string>("");

  // (moved into the hydration-safe block above)
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [points, setPoints] = useState<Point[]>([]);
  const [current, setCurrent] = useState<Point | null>(null);

  useEffect(() => {
    // Client-only init (local time + localStorage)
    setMounted(true);
    const ymd = ymdFromDate(new Date());
    setTodayYmd(ymd);
    setAnchorDay(ymd);

    setVpW(window.innerWidth);

    try {
      const storedTheme = localStorage.getItem("theme");
      const t: "light" | "dark" =
        storedTheme === "light" || storedTheme === "dark"
          ? storedTheme
          : "dark";
      setTheme(t);

      const storedMode = localStorage.getItem("weather_mode");
      const m: "day" | "week" =
        storedMode === "day" || storedMode === "week" ? storedMode : "day";
      setMode(m);
    } catch {
      // ignore
    }
  }, []);

  const derived = useMemo(() => points, [points]);

  const weekStartYmd = useMemo(() => addDaysYmd(anchorDay, -6), [anchorDay]);

  const rangeText = useMemo(() => {
    if (mode === "day") return anchorDay;
    return `${weekStartYmd} → ${anchorDay}`;
  }, [mode, anchorDay, weekStartYmd]);

  const rangeStartMs = useMemo(() => {
    const d = parseYmdLocal(mode === "day" ? anchorDay : weekStartYmd);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }, [mode, anchorDay, weekStartYmd]);

  const rangeEndMs = useMemo(() => {
    const d = parseYmdLocal(anchorDay);
    d.setHours(23, 59, 59, 999);
    return d.getTime();
  }, [anchorDay]);

  const xDomain = useMemo<[number, number]>(
    () => [rangeStartMs, rangeEndMs],
    [rangeStartMs, rangeEndMs]
  );

  const xTicks = useMemo<number[]>(() => {
    const hours = Math.floor((rangeEndMs - rangeStartMs) / HOUR_MS) + 1;
    return Array.from({ length: hours }, (_, i) => rangeStartMs + i * HOUR_MS);
  }, [rangeStartMs, rangeEndMs]);

  const hourLabelEvery = useMemo(() => {
    // Tag: weniger clutter; Woche: noch stärker ausdünnen
    if (mode === "week") {
      if (vpW < 420) return 12;
      if (vpW < 768) return 8;
      if (vpW < 1024) return 6;
      return 4;
    }

    if (vpW < 420) return 6;
    if (vpW < 768) return 4;
    if (vpW < 1024) return 3;
    return 2;
  }, [vpW, mode]);

  const xTick = (v: number) => {
    const d = new Date(v);
    const h = d.getHours();

    if (mode === "day") {
      return h % hourLabelEvery === 0 ? `${pad2(h)}:00` : "";
    }

    // Woche: NUR den Tag anzeigen (keine Uhrzeit)
    return h === 0 ? formatLabelDm(v) : "";
  };

  const verticalGridPoints = useMemo<number[]>(() => {
    // Vertikale Gridlines nur dort, wo auch ein Label rauskommt
    return xTicks.filter((t) => {
      const h = new Date(t).getHours();
      return mode === "week" ? h === 0 : h % hourLabelEvery === 0;
    });
  }, [xTicks, hourLabelEvery, mode]);

  const fetchWeather = async () => {
    // Backend erwartet (laut Fehler) start/end als YYYY-MM-DD (nicht ISO).
    // Day: start=end=anchorDay
    // Week: start=weekStartYmd, end=anchorDay
    const startYmd = mode === "day" ? anchorDay : weekStartYmd;
    const endYmd = anchorDay;

    const qs = new URLSearchParams({ start: startYmd, end: endYmd });

    // Optional: Server-seitiges Downsampling (z.B. 60s / 300s / 900s ...)
    // qs.set("everySec", mode === "week" ? "300" : "60");

    const res = await fetch(
      `http://localhost:5500/api/weather?${qs.toString()}`,
      {
        cache: "no-store",
      }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = (await res.json()) as ApiResponse;

    const mapped: Point[] = data
      .map((x) => {
        const ts = new Date(x.timestamp).getTime();
        return {
          ts,
          label: mode === "day" ? formatLabelHm(ts) : formatLabelWeek(ts),
          tempC: round1(x.temperature),
          humidity: x.humidity,
          precipMm: x.precipitation,
          // wenn wind_speed schon km/h ist: hier x.wind_speed verwenden
          windKph: Math.round(x.wind_speed * 10) / 10,
          windDirDeg: x.wind_direction,
        };
      })
      .sort((a, b) => a.ts - b.ts);

    setPoints(mapped);
  };

  const fetchLatest = async () => {
    const res = await fetch("http://localhost:5500/api/weather/latest", {
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const x = (await res.json()) as ApiRecord;
    const ts = new Date(x.timestamp).getTime();

    setCurrent({
      ts,
      label: `${ymdFromDate(new Date(ts))} ${formatLabelHm(ts)}`,
      tempC: round1(x.temperature),
      humidity: x.humidity,
      precipMm: x.precipitation,
      windKph: Math.round(x.wind_speed * 10) / 10,
      windDirDeg: x.wind_direction,
    });
  };

  const load = async () => {
    setIsLoading(true);
    setError(null);

    try {
      await Promise.all([fetchWeather(), fetchLatest()]);
    } catch (e: unknown) {
      setError(getErrorMessage(e));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
    localStorage.setItem("theme", theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("weather_mode", mode);
  }, [mode]);

  useEffect(() => {
    const onResize = () => setVpW(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!mounted || !anchorDay) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, anchorDay, mounted]);

  const stepDays = mode === "day" ? 1 : 7;
  const canGoNext = !!todayYmd && anchorDay < todayYmd;

  if (!mounted || !anchorDay || !todayYmd) {
    return (
      <div
        className="min-h-screen bg-neutral-50 dark:bg-neutral-950"
        suppressHydrationWarning
      />
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <div className="max-w-6xl mx-auto px-4 py-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <div className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-neutral-100">
              Wetter Dashboard
            </div>
            <div className="text-sm text-neutral-600 dark:text-neutral-300">
              {mode === "day" ? "Tag:" : "7 Tage:"}{" "}
              <span className="font-mono">{rangeText}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => setMode("day")}
                className={`${pill} cursor-pointer ${
                  mode === "day"
                    ? "bg-neutral-900 text-black border-indigo-500 dark:bg-neutral-50 dark:text-white dark:border-neutral-50"
                    : "border-neutral-900"
                }`}
              >
                24h
              </button>
              <button
                onClick={() => setMode("week")}
                className={`${pill} cursor-pointer ${
                  mode === "week"
                    ? "bg-neutral-900 text-black border-indigo-500 dark:bg-neutral-50 dark:text-white dark:border-neutral-50"
                    : "border-neutral-900"
                }`}
              >
                7 Tage
              </button>

              <div className="h-8 w-px bg-neutral-200 dark:bg-neutral-800 mx-1" />

              <button
                onClick={() => setAnchorDay((d) => addDaysYmd(d, -stepDays))}
                className={`flex items-center ${pill} cursor-pointer border-neutral-200 dark:border-neutral-800`}
                disabled={isLoading}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 -960 960 960"
                  height="15px"
                  width="15px"
                  fill="#FFFFFF"
                >
                  <path d="M400-80 0-480l400-400 71 71-329 329 329 329-71 71Z" />
                </svg>{" "}
                <span>{mode === "day" ? "Tag" : "Woche"}</span>
              </button>

              <button
                onClick={() => setAnchorDay(todayYmd)}
                className={`${pill} cursor-pointer border-neutral-200 dark:border-neutral-800`}
                disabled={isLoading}
              >
                Heute
              </button>

              <button
                onClick={() => setAnchorDay((d) => addDaysYmd(d, stepDays))}
                className={`flex items-center ${pill} cursor-pointer border-neutral-200 dark:border-neutral-800`}
                disabled={isLoading || !canGoNext}
                title={!canGoNext ? "Keine Daten in der Zukunft" : undefined}
              >
                <span>{mode === "day" ? "Tag" : "Woche"} </span>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  height="15px"
                  viewBox="0 -960 960 960"
                  width="15px"
                  fill="#FFFFFF"
                  className="ms-1"
                >
                  <path d="m321-80-71-71 329-329-329-329 71-71 400 400L321-80Z" />
                </svg>
              </button>

              {mode === "day" ? (
                <input
                  type="date"
                  value={anchorDay}
                  onChange={(e) => setAnchorDay(e.target.value)}
                  className="h-[34px] px-3 rounded-full text-sm border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                />
              ) : null}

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

        <h1 className="text-xl sm:text-xl font-bold text-neutral-900 dark:text-neutral-100">
          Aktuelle Werte:
        </h1>

        <KpiRow current={current} />

        <ChartCard
          title="Temperatur (°C)"
          right={
            <span className="text-sm text-neutral-600 dark:text-neutral-300">
              klicken zum Vergrößern
            </span>
          }
          href={`/chart/temperature?mode=${mode}&day=${anchorDay}`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={derived}
              margin={{ top: 8, right: 16, bottom: 18, left: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 0"
                vertical={true}
                horizontal={true}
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
                angle={mode === "day" && vpW < 420 ? -45 : 0}
                textAnchor={mode === "day" && vpW < 420 ? "end" : "middle"}
                height={mode === "day" && vpW < 420 ? 50 : 30}
              />
              <YAxis tick={{ fontSize: 12 }} width={40} />
              <Tooltip content={<FancyTooltip mode={mode} />} />
              <Legend />
              <Area
                type="monotone"
                dataKey="tempC"
                name="Temperatur (°C)"
                strokeWidth={2}
                fillOpacity={0.2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard
            title="Niederschlag (mm)"
            right={
              <span className="text-sm text-neutral-600 dark:text-neutral-300">
                klicken zum Vergrößern
              </span>
            }
            href={`/chart/precipitation?mode=${mode}&day=${anchorDay}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={derived}
                margin={{ top: 8, right: 16, bottom: 18, left: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 0"
                  vertical={true}
                  horizontal={true}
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
                  angle={mode === "day" && vpW < 420 ? -45 : 0}
                  textAnchor={mode === "day" && vpW < 420 ? "end" : "middle"}
                  height={mode === "day" && vpW < 420 ? 50 : 30}
                />
                <YAxis tick={{ fontSize: 12 }} width={40} />
                <Tooltip content={<FancyTooltip mode={mode} />} />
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

          <ChartCard
            title="Luftfeuchte (%)"
            right={
              <span className="text-sm text-neutral-600 dark:text-neutral-300">
                klicken zum Vergrößern
              </span>
            }
            href={`/chart/humidity?mode=${mode}&day=${anchorDay}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={derived}
                margin={{ top: 8, right: 16, bottom: 18, left: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 0"
                  vertical={true}
                  horizontal={true}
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
                  angle={mode === "day" && vpW < 420 ? -45 : 0}
                  textAnchor={mode === "day" && vpW < 420 ? "end" : "middle"}
                  height={mode === "day" && vpW < 420 ? 50 : 30}
                />
                <YAxis tick={{ fontSize: 12 }} width={40} domain={[0, 100]} />
                <Tooltip content={<FancyTooltip mode={mode} />} />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="humidity"
                  name="Luftfeuchtigkeit (%)"
                  strokeWidth={2}
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard
            title="Wind (km/h)"
            right={
              <span className="text-sm text-neutral-600 dark:text-neutral-300">
                klicken zum Vergrößern
              </span>
            }
            href={`/chart/wind?mode=${mode}&day=${anchorDay}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={derived}
                margin={{ top: 8, right: 16, bottom: 18, left: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 0"
                  vertical={true}
                  horizontal={true}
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
                  angle={mode === "day" && vpW < 420 ? -45 : 0}
                  textAnchor={mode === "day" && vpW < 420 ? "end" : "middle"}
                  height={mode === "day" && vpW < 420 ? 50 : 30}
                />
                <YAxis tick={{ fontSize: 12 }} width={40} />
                <Tooltip content={<FancyTooltip mode={mode} />} />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="windKph"
                  name="Wind (km/h)"
                  strokeWidth={2}
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard
            title="Windrichtung (°)"
            right={
              <span className="text-sm text-neutral-600 dark:text-neutral-300">
                klicken zum Vergrößern
              </span>
            }
            href={`/chart/winddir?mode=${mode}&day=${anchorDay}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={derived}
                margin={{ top: 8, right: 16, bottom: 18, left: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 0"
                  vertical={true}
                  horizontal={true}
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
                  angle={mode === "day" && vpW < 420 ? -45 : 0}
                  textAnchor={mode === "day" && vpW < 420 ? "end" : "middle"}
                  height={mode === "day" && vpW < 420 ? 50 : 30}
                />
                <YAxis
                  tick={{ fontSize: 12 }}
                  width={48}
                  domain={[0, 360]}
                  tickFormatter={(v) => `${v}°`}
                />
                <Tooltip content={<FancyTooltip mode={mode} />} />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="windDirDeg"
                  name="Windrichtung (°)"
                  strokeWidth={2}
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <div className="mt-6 pt-4 border-t border-neutral-200 dark:border-neutral-800 text-sm text-neutral-500 dark:text-neutral-400">
          <div className="flex flex-col items-center gap-2">
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
              <span className="font-mono">
                Hardware designed by Luca Müller
              </span>
              <span className="text-neutral-400 dark:text-neutral-600">•</span>
              <span className="font-mono no-underline hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer">© Luca Müller</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
              <span className="font-mono">
                Website developed by Nico Proyer
              </span>
              <span className="text-neutral-400 dark:text-neutral-600">•</span>
              <a
                className="font-mono no-underline hover:text-neutral-700 dark:hover:text-neutral-200"
                href="https://nicoproyer.at"
                target="_blank"
                rel="noreferrer"
              >
                © nicoproyer.at
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
