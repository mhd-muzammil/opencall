import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Download,
  Hourglass,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  UserX,
  X,
} from "lucide-react";
import {
  getRenewalPipeline,
  renewalQueryString,
  saveRenewalLead,
  syncRenewalRawData,
  RENEWAL_LEAD_STATUSES,
  type RenewalContactFilter,
  type RenewalLeadRow,
  type RenewalLeadStatus,
  type RenewalPipelineResponse,
  type RenewalPipelineSummary,
  type RenewalQuery,
  type RenewalWindow,
} from "../../../lib/renewalApiClient";
import styles from "./RenewalPipelinePage.module.css";

/**
 * AMC / Warranty Renewal Pipeline — every machine we have serviced for HP, as a sales list.
 *
 * The API lists every machine in the HP raw data plus every serial HP's warranty site has
 * dated, filters / counts / pages it in SQL and sends ONE page (100 rows). This page:
 *   - shows the last result for the same filters instantly (memory + sessionStorage) and
 *     refreshes it in the background, so opening the page or switching back to a tab never
 *     shows a blank table;
 *   - cancels a superseded request, so typing in search never shows stale results;
 *   - loads the next page as the bottom of the list scrolls into view.
 * Nothing here triggers an HP lookup.
 */

const PAGE_SIZE = 100;

const EMPTY_SUMMARY: RenewalPipelineSummary = {
  total: 0,
  expiring30: 0,
  expiring60: 0,
  expiring90: 0,
  expired: 0,
  later: 0,
  pending: 0,
  readyToPitch: 0,
  noContact: 0,
  byStatus: { New: 0, Contacted: 0, Quoted: 0, Won: 0, Lost: 0, "Not Interested": 0 },
};

const WINDOW_TABS: ReadonlyArray<{
  key: RenewalWindow;
  label: string;
  countOf: (s: RenewalPipelineSummary) => number;
  tone?: "danger" | "warn" | "muted";
}> = [
  { key: "EXPIRING_30", label: "Next 30 days", countOf: (s) => s.expiring30, tone: "danger" },
  { key: "EXPIRING_60", label: "Next 60 days", countOf: (s) => s.expiring60, tone: "warn" },
  { key: "EXPIRING_90", label: "Next 90 days", countOf: (s) => s.expiring90 },
  { key: "EXPIRED", label: "Expired", countOf: (s) => s.expired, tone: "danger" },
  { key: "LATER", label: "90+ days", countOf: (s) => s.later ?? 0 },
  { key: "PENDING", label: "Date pending", countOf: (s) => s.pending ?? 0, tone: "muted" },
  { key: "ALL", label: "All machines", countOf: (s) => s.total },
];

const REGIONS: ReadonlyArray<{ code: string; name: string }> = [
  { code: "ASPS01461", name: "Chennai" },
  { code: "ASPS01463", name: "Vellore" },
  { code: "ASPS01465", name: "Salem" },
  { code: "ASPS01489", name: "Kanchipuram" },
  { code: "ASPS01511", name: "Hosur" },
];

const STATUS_TONE: Record<RenewalLeadStatus, string> = {
  New: styles.stNew ?? "",
  Contacted: styles.stContacted ?? "",
  Quoted: styles.stQuoted ?? "",
  Won: styles.stWon ?? "",
  Lost: styles.stLost ?? "",
  "Not Interested": styles.stIdle ?? "",
};

const nf = new Intl.NumberFormat("en-IN");
const fmt = (n: number | undefined) => nf.format(n ?? 0);

function titleCase(value: string): string {
  return value ? value.charAt(0) + value.slice(1).toLowerCase() : "";
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function timeAgo(timestamp: string | null | undefined): string {
  if (!timestamp) return "never";
  const t = Date.parse(timestamp.replace(" ", "T"));
  if (Number.isNaN(t)) return "";
  const mins = Math.round((Date.now() - t) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

function warrantyCell(row: RenewalLeadRow): { label: string; sub: string; tone: string } {
  if (row.daysLeft === null || row.daysLeft === undefined || !row.endDate) {
    switch (row.warrantyState) {
      case "QUEUED":
        return { label: "Looking up on HP", sub: "queued", tone: styles.toneInfo ?? "" };
      case "NOT_FOUND":
        return { label: "No HP record", sub: "HP has no entitlement", tone: styles.toneMuted ?? "" };
      default:
        return { label: "Date pending", sub: "not looked up yet", tone: styles.toneMuted ?? "" };
    }
  }
  const d = row.daysLeft;
  const end = formatDate(row.endDate);
  if (d < 0) {
    const ago = Math.abs(d);
    return { label: ago === 1 ? "Expired yesterday" : `Expired ${fmt(ago)} days ago`, sub: end, tone: styles.toneDanger ?? "" };
  }
  if (d === 0) return { label: "Expires today", sub: end, tone: styles.toneDanger ?? "" };
  if (d === 1) return { label: "1 day left", sub: end, tone: styles.toneDanger ?? "" };
  if (d <= 30) return { label: `${d} days left`, sub: end, tone: styles.toneDanger ?? "" };
  if (d <= 90) return { label: `${d} days left`, sub: end, tone: styles.toneWarn ?? "" };
  return { label: `${fmt(d)} days left`, sub: end, tone: styles.toneOk ?? "" };
}

function digitsOnly(phone: string): string {
  const d = phone.replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
}

// ───────────────────────────────────────────────────────────── response cache

const memoryCache = new Map<string, RenewalPipelineResponse>();
const STORAGE_PREFIX = "opencall.renewal.v2:";

function readCache(key: string): RenewalPipelineResponse | null {
  const hit = memoryCache.get(key);
  if (hit) return hit;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RenewalPipelineResponse;
    memoryCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(key: string, value: RenewalPipelineResponse): void {
  memoryCache.set(key, value);
  if (memoryCache.size > 40) {
    const oldest = memoryCache.keys().next().value;
    if (oldest !== undefined) memoryCache.delete(oldest);
  }
  try {
    window.sessionStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage full or disabled: the memory cache still works.
  }
}

function clearCache(): void {
  memoryCache.clear();
  try {
    for (let i = window.sessionStorage.length - 1; i >= 0; i -= 1) {
      const k = window.sessionStorage.key(i);
      if (k?.startsWith(STORAGE_PREFIX)) window.sessionStorage.removeItem(k);
    }
  } catch {
    // ignore
  }
}

// ───────────────────────────────────────────────────────────── CSV export

function escapeCsv(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function downloadLeadsAsCsv(rows: readonly RenewalLeadRow[]): void {
  const header = [
    "Customer", "Account", "Phone", "Email", "Contact source", "Serial", "Product",
    "Product Number", "Segment", "Region", "City", "Pincode", "Warranty Start", "Warranty End",
    "Days Left", "Warranty State", "Coverage on last call", "HP raw calls", "Latest HP call",
    "Last Ticket", "Last Seen", "Ready to pitch", "Status", "Owner", "Remarks",
  ];
  const lines = [header.map(escapeCsv).join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.customerName, r.accountName, r.contact, r.customerMail, r.contactSource ?? "",
        r.serial, r.product, r.productNumber ?? "", r.segment ?? "", titleCase(r.regionName),
        r.city ?? "", r.pincode ?? "", r.startDate ?? "", r.endDate ?? "", r.daysLeft ?? "",
        r.warrantyState ?? "", r.coverageAtLastCall ?? "", r.rawCallCount ?? "",
        r.latestRawCall ?? "", r.ticketId, r.lastSeenDate ?? "", r.readyToPitch ? "Yes" : "",
        r.status, r.owner, r.remarks,
      ]
        .map(escapeCsv)
        .join(","),
    );
  }
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `renewal-pipeline-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ───────────────────────────────────────────────────────────── page

interface Filters {
  window: RenewalWindow;
  status: RenewalLeadStatus | "ALL";
  search: string;
  contact: RenewalContactFilter;
  segment: string;
  coverage: string;
  region: string;
  readyOnly: boolean;
}

const DEFAULT_FILTERS: Filters = {
  window: "EXPIRING_90",
  status: "ALL",
  search: "",
  contact: "ALL",
  segment: "",
  coverage: "",
  region: "",
  readyOnly: false,
};

function toQuery(f: Filters): RenewalQuery {
  return {
    window: f.window,
    status: f.status,
    search: f.search,
    contact: f.contact,
    segment: f.segment,
    coverage: f.coverage,
    region: f.region,
    readyOnly: f.readyOnly,
    limit: PAGE_SIZE,
  };
}

export function RenewalPipelinePage({
  token,
  canSync = false,
}: Readonly<{ token: string; canSync?: boolean }>) {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [data, setData] = useState<RenewalPipelineResponse | null>(null);
  const [rows, setRows] = useState<RenewalLeadRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [selected, setSelected] = useState<RenewalLeadRow | null>(null);
  const [exporting, setExporting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const queryKey = useMemo(() => renewalQueryString(toQuery(filters)), [filters]);

  // Debounce the search box so typing does not fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = searchInput.trim();
      setFilters((f) => (f.search === next ? f : { ...f, search: next }));
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(
    async (opts: { background?: boolean } = {}) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      if (!opts.background) setLoading(true);
      try {
        const res = await getRenewalPipeline(token, toQuery(filters), controller.signal);
        if (controller.signal.aborted) return;
        writeCache(queryKey, res);
        setData(res);
        setRows(res.rows);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Could not load the renewal pipeline");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [token, filters, queryKey],
  );

  // Show what we already have for these filters at once, then refresh it.
  useEffect(() => {
    const cached = readCache(queryKey);
    if (cached) {
      setData(cached);
      setRows(cached.rows);
      void load({ background: true });
    } else {
      void load();
    }
    return () => abortRef.current?.abort();
  }, [queryKey, load]);

  const matching = data?.matching ?? rows.length;
  const hasMore = rows.length < matching;

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const res = await getRenewalPipeline(token, { ...toQuery(filters), offset: rows.length });
      setRows((current) => {
        const seen = new Set(current.map((r) => r.serial));
        return [...current, ...res.rows.filter((r) => !seen.has(r.serial))];
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load more leads");
    } finally {
      setLoadingMore(false);
    }
  }, [token, filters, rows.length, hasMore, loadingMore]);

  // Load the next page as the end of the list scrolls into view.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void loadMore();
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadMore]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const summary = data?.summary ?? EMPTY_SUMMARY;
  const facets = data?.facets ?? { segments: [], coverages: [] };
  const freshness = data?.freshness ?? null;
  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) =>
    setFilters((f) => ({ ...f, [key]: value }));
  const filtersActive =
    filters.status !== "ALL" ||
    filters.search !== "" ||
    filters.contact !== "ALL" ||
    filters.segment !== "" ||
    filters.coverage !== "" ||
    filters.region !== "" ||
    filters.readyOnly;

  async function handleExport() {
    setExporting(true);
    try {
      const res = await getRenewalPipeline(token, { ...toQuery(filters), exportAll: true });
      downloadLeadsAsCsv(res.rows);
      setToast(`Exported ${fmt(res.rows.length)} leads`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  }

  async function handleSync() {
    setSyncing(true);
    try {
      const res = await syncRenewalRawData(token);
      clearCache();
      await load();
      setToast(
        res.index
          ? `HP raw data ${res.changed ? `loaded (${fmt(res.imported)} calls)` : "is up to date"} · ${fmt(res.index.serials)} machines`
          : "Another sync is already running",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  function onSaved(updated: RenewalLeadRow) {
    setRows((current) => current.map((r) => (r.serial === updated.serial ? updated : r)));
    setSelected(null);
    setToast(`Saved · ${updated.customerName || updated.serial} → ${updated.status}`);
    clearCache();
    void load({ background: true });
  }

  const kpis = [
    {
      key: "soon",
      icon: <CalendarClock size={18} />,
      label: "Expiring in 90 days",
      value: summary.expiring90,
      note: `${fmt(summary.expiring30)} within 30 days`,
      tone: styles.kpiWarn,
      apply: () => setFilters((f) => ({ ...f, window: "EXPIRING_90", readyOnly: false })),
    },
    {
      key: "expired",
      icon: <ShieldAlert size={18} />,
      label: "Warranty expired",
      value: summary.expired,
      note: "AMC prospects now",
      tone: styles.kpiDanger,
      apply: () => setFilters((f) => ({ ...f, window: "EXPIRED", readyOnly: false })),
    },
    {
      key: "ready",
      icon: <Sparkles size={18} />,
      label: "Ready to pitch",
      value: summary.readyToPitch ?? 0,
      note: "expired or out of warranty",
      tone: styles.kpiAccent,
      apply: () => setFilters((f) => ({ ...f, window: "ALL", readyOnly: true })),
    },
    {
      key: "pending",
      icon: <Hourglass size={18} />,
      label: "Warranty date pending",
      value: summary.pending ?? 0,
      note: "fills in as HP lookups run",
      tone: styles.kpiMuted,
      apply: () => setFilters((f) => ({ ...f, window: "PENDING", readyOnly: false })),
    },
    {
      key: "nocontact",
      icon: <UserX size={18} />,
      label: "No contact",
      value: summary.noContact ?? 0,
      note: "add a phone on the lead",
      tone: styles.kpiMuted,
      apply: () => setFilters((f) => ({ ...f, window: "ALL", contact: "NONE" })),
    },
    {
      key: "won",
      icon: <CheckCircle2 size={18} />,
      label: "Won",
      value: summary.byStatus.Won,
      note: `${fmt(summary.byStatus.Quoted)} quoted · ${fmt(summary.byStatus.Contacted)} contacted`,
      tone: styles.kpiOk,
      apply: () => setFilters((f) => ({ ...f, window: "ALL", status: "Won" })),
    },
  ];

  const firstLoad = loading && !data;

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <div>
          <h2 className={styles.title}>Renewal Pipeline</h2>
          <p className={styles.subtitle}>
            {fmt(summary.total)} machines from HP raw data and warranty lookups — sorted by
            what needs a call first.
          </p>
        </div>
        <div className={styles.headerActions}>
          {freshness ? (
            <span
              className={styles.freshness}
              title={freshness.lastError ? `Last sync error: ${freshness.lastError}` : undefined}
            >
              {freshness.lastError ? <AlertTriangle size={14} /> : <span className={styles.liveDot} />}
              HP raw data · {fmt(freshness.rawCalls)} calls · checked {timeAgo(freshness.rawSyncedAt)}
            </span>
          ) : null}
          {canSync ? (
            <button type="button" className={styles.ghostButton} onClick={() => void handleSync()} disabled={syncing}>
              <RefreshCw size={15} className={syncing ? styles.spin : undefined} />
              {syncing ? "Syncing…" : "Sync now"}
            </button>
          ) : null}
          <button
            type="button"
            className={styles.primaryButton}
            onClick={() => void handleExport()}
            disabled={exporting || matching === 0}
          >
            {exporting ? <Loader2 size={15} className={styles.spin} /> : <Download size={15} />}
            Export {fmt(matching)}
          </button>
        </div>
      </header>

      {data && !data.available ? (
        <div className={styles.notice}>
          The renewal pipeline is not set up on this server yet — its database migration has
          not run.
        </div>
      ) : null}

      <div className={styles.kpis}>
        {kpis.map((k) => (
          <button key={k.key} type="button" className={`${styles.kpi} ${k.tone ?? ""}`} onClick={k.apply}>
            <span className={styles.kpiIcon}>{k.icon}</span>
            <span className={styles.kpiLabel}>{k.label}</span>
            <span className={styles.kpiValue}>{firstLoad ? <span className={styles.skelNum} /> : fmt(k.value)}</span>
            <span className={styles.kpiNote}>{k.note}</span>
          </button>
        ))}
      </div>

      <nav className={styles.tabs} aria-label="Warranty window">
        {WINDOW_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`${styles.tab} ${filters.window === tab.key ? styles.tabActive : ""}`}
            onClick={() => setFilter("window", tab.key)}
          >
            {tab.label}
            <span className={`${styles.tabCount} ${tab.tone ? styles[`count_${tab.tone}`] ?? "" : ""}`}>
              {fmt(tab.countOf(summary))}
            </span>
          </button>
        ))}
      </nav>

      <div className={styles.filters}>
        <label className={styles.searchBox}>
          <Search size={15} />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search customer, phone, serial, product, ticket, pincode…"
          />
        </label>
        <select
          className={styles.select}
          value={filters.status}
          onChange={(e) => setFilter("status", e.target.value as Filters["status"])}
          aria-label="Follow-up status"
        >
          <option value="ALL">All statuses</option>
          {RENEWAL_LEAD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s} ({fmt(summary.byStatus[s])})
            </option>
          ))}
        </select>
        <select
          className={styles.select}
          value={filters.region}
          onChange={(e) => setFilter("region", e.target.value)}
          aria-label="Region"
        >
          <option value="">All regions</option>
          {REGIONS.map((r) => (
            <option key={r.code} value={r.code}>
              {r.name}
            </option>
          ))}
        </select>
        {facets.segments.length > 0 ? (
          <select
            className={styles.select}
            value={filters.segment}
            onChange={(e) => setFilter("segment", e.target.value)}
            aria-label="Segment"
          >
            <option value="">All segments</option>
            {facets.segments.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        ) : null}
        {facets.coverages.length > 0 ? (
          <select
            className={styles.select}
            value={filters.coverage}
            onChange={(e) => setFilter("coverage", e.target.value)}
            aria-label="Coverage on last call"
          >
            <option value="">Any coverage</option>
            {facets.coverages.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        ) : null}
        <div className={styles.segmented} role="group" aria-label="Contact">
          {(["ALL", "HAS", "NONE"] as const).map((c) => (
            <button
              key={c}
              type="button"
              className={filters.contact === c ? styles.segActive : undefined}
              onClick={() => setFilter("contact", c)}
            >
              {c === "ALL" ? "Any contact" : c === "HAS" ? "Has contact" : "No contact"}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`${styles.toggle} ${filters.readyOnly ? styles.toggleOn : ""}`}
          onClick={() => setFilter("readyOnly", !filters.readyOnly)}
        >
          <Sparkles size={14} /> Ready to pitch
        </button>
        {filtersActive ? (
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => {
              setSearchInput("");
              setFilters((f) => ({ ...DEFAULT_FILTERS, window: f.window }));
            }}
          >
            Clear filters
          </button>
        ) : null}
      </div>

      {error ? (
        <div className={styles.error}>
          <AlertTriangle size={15} /> {error}
          <button type="button" className={styles.linkButton} onClick={() => void load()}>
            Retry
          </button>
        </div>
      ) : null}

      <div className={styles.resultBar}>
        <span>
          {firstLoad ? "Loading…" : `${fmt(matching)} lead${matching === 1 ? "" : "s"}`}
          {!firstLoad && rows.length < matching ? ` · showing ${fmt(rows.length)}` : ""}
        </span>
        {loading && data ? (
          <span className={styles.updating}>
            <Loader2 size={13} className={styles.spin} /> updating
          </span>
        ) : null}
      </div>

      <div className={`${styles.tableWrap} ${loading && data ? styles.dimmed : ""}`}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Machine</th>
              <th>Warranty</th>
              <th>Last HP call</th>
              <th>Contact</th>
              <th>Follow-up</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {firstLoad
              ? Array.from({ length: 8 }, (_, i) => (
                  <tr key={`sk${i}`} className={styles.skelRow}>
                    {Array.from({ length: 7 }, (__, j) => (
                      <td key={j}>
                        <span className={styles.skel} />
                      </td>
                    ))}
                  </tr>
                ))
              : null}
            {!firstLoad && rows.length === 0 ? (
              <tr>
                <td colSpan={7} className={styles.empty}>
                  {data?.available === false
                    ? "Renewal pipeline not set up."
                    : filtersActive
                      ? "No leads match these filters."
                      : "No leads in this window."}
                </td>
              </tr>
            ) : null}
            {rows.map((row) => {
              const w = warrantyCell(row);
              const place = [row.city, row.pincode].filter(Boolean).join(" · ");
              return (
                <tr key={row.serial} className={styles.row} onClick={() => setSelected(row)}>
                  <td>
                    <div className={styles.primary}>
                      {row.customerName || <span className={styles.unknown}>Customer not known</span>}
                    </div>
                    <div className={styles.secondary}>
                      {row.accountName && row.accountName !== row.customerName ? `${row.accountName} · ` : ""}
                      {titleCase(row.regionName) || "No region"}
                      {place ? ` · ${place}` : ""}
                    </div>
                  </td>
                  <td>
                    <div className={styles.primary}>{row.product || "Unknown product"}</div>
                    <div className={styles.secondary}>
                      <span className={styles.mono}>{row.serial}</span>
                      {row.segment ? <span className={styles.chip}>{row.segment}</span> : null}
                    </div>
                  </td>
                  <td>
                    <div className={`${styles.warranty} ${w.tone}`}>{w.label}</div>
                    <div className={styles.secondary}>{w.sub}</div>
                  </td>
                  <td>
                    <div>{formatDate(row.latestRawCall ?? row.lastSeenDate) || "—"}</div>
                    <div className={styles.secondary}>
                      {row.coverageAtLastCall && row.coverageAtLastCall !== "Unknown" ? row.coverageAtLastCall : ""}
                      {(row.rawCallCount ?? 0) > 1 ? ` · ${row.rawCallCount} calls` : ""}
                    </div>
                  </td>
                  <td>
                    {row.hasContact === false || (!row.contact && !row.customerMail) ? (
                      <span className={styles.noContact}>
                        <UserX size={13} /> No contact
                      </span>
                    ) : (
                      <>
                        <div className={styles.primary}>{row.contact || "—"}</div>
                        <div className={styles.secondary}>{row.customerMail}</div>
                      </>
                    )}
                  </td>
                  <td>
                    <span className={`${styles.status} ${STATUS_TONE[row.status]}`}>{row.status}</span>
                    {row.owner ? <div className={styles.secondary}>{row.owner}</div> : null}
                  </td>
                  <td className={styles.actionCell}>
                    {row.readyToPitch ? (
                      <span className={styles.pitch} title="Expired, or out of warranty on HP's last call">
                        <Sparkles size={12} /> Pitch
                      </span>
                    ) : null}
                    <button
                      type="button"
                      className={styles.rowButton}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelected(row);
                      }}
                    >
                      Follow up
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div ref={sentinelRef} className={styles.sentinel}>
          {hasMore ? (
            <button type="button" className={styles.ghostButton} onClick={() => void loadMore()} disabled={loadingMore}>
              {loadingMore ? <Loader2 size={14} className={styles.spin} /> : null}
              {loadingMore ? "Loading…" : `Load more (${fmt(matching - rows.length)} left)`}
            </button>
          ) : rows.length > 0 ? (
            <span className={styles.secondary}>End of list</span>
          ) : null}
        </div>
      </div>

      {selected ? (
        <LeadDrawer token={token} row={selected} onClose={() => setSelected(null)} onSaved={onSaved} />
      ) : null}

      {toast ? <div className={styles.toast}>{toast}</div> : null}
    </section>
  );
}

// ───────────────────────────────────────────────────────────── follow-up drawer

function LeadDrawer({
  token,
  row,
  onClose,
  onSaved,
}: Readonly<{
  token: string;
  row: RenewalLeadRow;
  onClose: () => void;
  onSaved: (row: RenewalLeadRow) => void;
}>) {
  const [status, setStatus] = useState<RenewalLeadStatus>(row.status);
  const [owner, setOwner] = useState(row.owner);
  const [remarks, setRemarks] = useState(row.remarks);
  const [contactName, setContactName] = useState(row.contactName ?? "");
  const [contactPhone, setContactPhone] = useState(row.contactPhone ?? "");
  const [contactEmail, setContactEmail] = useState(row.contactEmail ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const phone = contactPhone || row.contact;
  const email = contactEmail || row.customerMail;
  const w = warrantyCell(row);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const saved = await saveRenewalLead(token, {
        serial: row.serial,
        status,
        owner,
        remarks,
        contactName,
        contactPhone,
        contactEmail,
      });
      const manual = Boolean(saved.contactPhone || saved.contactEmail);
      onSaved({
        ...row,
        status: saved.status,
        owner: saved.owner,
        remarks: saved.remarks,
        updatedAt: saved.updatedAt,
        contactName: saved.contactName ?? "",
        contactPhone: saved.contactPhone ?? "",
        contactEmail: saved.contactEmail ?? "",
        customerName: saved.contactName || row.customerName,
        contact: saved.contactPhone || row.contact,
        customerMail: saved.contactEmail || row.customerMail,
        hasContact: manual || Boolean(row.contact || row.customerMail),
        contactSource: manual ? "MANUAL" : row.contactSource ?? "",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the lead");
    } finally {
      setSaving(false);
    }
  }

  const facts: Array<[string, string]> = [
    ["Serial", row.serial],
    ["Product", [row.product, row.productNumber].filter(Boolean).join(" · ")],
    ["Segment", row.segment ?? ""],
    ["Region", titleCase(row.regionName)],
    ["Place", [row.city, row.pincode].filter(Boolean).join(" · ")],
    ["Warranty", row.endDate ? `${formatDate(row.startDate)} → ${formatDate(row.endDate)}` : w.label],
    ["Coverage on last HP call", row.coverageAtLastCall ?? ""],
    ["HP raw-data calls", row.rawCallCount ? `${row.rawCallCount} (latest ${formatDate(row.latestRawCall)})` : ""],
    ["Last ticket", [row.ticketId, formatDate(row.lastSeenDate)].filter(Boolean).join(" · ")],
    [
      "Contact from",
      row.contactSource === "CALL"
        ? "OpenCall report"
        : row.contactSource === "FIELDEZ"
          ? "FieldEZ"
          : row.contactSource === "MANUAL"
            ? "Typed in by the team"
            : "",
    ],
  ];

  return createPortal(
    <div className={styles.overlay} onClick={() => !saving && onClose()}>
      <aside
        className={styles.drawer}
        role="dialog"
        aria-modal="true"
        aria-label="Renewal lead"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.drawerHead}>
          <div>
            <div className={styles.drawerTitle}>{row.customerName || "Customer not known"}</div>
            <div className={styles.secondary}>
              {row.product || "Unknown product"} · <span className={`${w.tone}`}>{w.label}</span>
            </div>
          </div>
          <button type="button" className={styles.iconButton} onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className={styles.quickActions}>
          {phone ? (
            <>
              <a className={styles.ghostButton} href={`tel:${phone.replace(/\s/g, "")}`}>
                <Phone size={14} /> Call {phone}
              </a>
              <a
                className={styles.ghostButton}
                href={`https://wa.me/${digitsOnly(phone)}`}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={14} /> WhatsApp
              </a>
            </>
          ) : (
            <span className={styles.noContact}>
              <UserX size={13} /> No phone yet — add one below
            </span>
          )}
          {email ? (
            <a className={styles.ghostButton} href={`mailto:${email}`}>
              <Mail size={14} /> Email
            </a>
          ) : null}
        </div>

        <dl className={styles.facts}>
          {facts
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
        </dl>

        <div className={styles.formSection}>
          <div className={styles.formLabel}>Follow-up status</div>
          <div className={styles.statusPicker}>
            {RENEWAL_LEAD_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                className={`${styles.status} ${STATUS_TONE[s]} ${status === s ? styles.statusPicked : styles.statusDim}`}
                onClick={() => setStatus(s)}
              >
                {s}
              </button>
            ))}
          </div>

          <label className={styles.field}>
            <span>Owner (who is following this up)</span>
            <input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Name" maxLength={200} />
          </label>
          <label className={styles.field}>
            <span>Remarks</span>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={3}
              placeholder="What happened on the last call?"
              maxLength={2000}
            />
          </label>

          <div className={styles.formLabel}>Contact (optional — shown in place of the known one)</div>
          <div className={styles.fieldRow}>
            <label className={styles.field}>
              <span>Name</span>
              <input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder={row.customerName || "Customer name"} maxLength={200} />
            </label>
            <label className={styles.field}>
              <span>Phone</span>
              <input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder={row.contact || "Mobile number"} inputMode="tel" maxLength={40} />
            </label>
          </div>
          <label className={styles.field}>
            <span>Email</span>
            <input value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder={row.customerMail || "name@example.com"} type="email" maxLength={200} />
          </label>

          {error ? (
            <div className={styles.error}>
              <AlertTriangle size={14} /> {error}
            </div>
          ) : null}
        </div>

        <div className={styles.drawerFoot}>
          {row.updatedAt ? <span className={styles.secondary}>Last saved {timeAgo(row.updatedAt)}</span> : <span />}
          <div className={styles.footButtons}>
            <button type="button" className={styles.ghostButton} onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="button" className={styles.primaryButton} onClick={() => void save()} disabled={saving}>
              {saving ? <Loader2 size={14} className={styles.spin} /> : null}
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
