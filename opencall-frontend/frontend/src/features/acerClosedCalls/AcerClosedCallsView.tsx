import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import type { AcerClosedRegion } from "../../lib/acerClosedCallsApiClient";
import { RegionCard } from "../dashboard/components/closedCalls/RegionCard";
import { getRowRegionName } from "../dashboard/components/closedCalls/rowFields";
import type { ClosedCallsPeriod } from "../dashboard/utils/closedCallsPeriod";
import {
  CLOSED_RULE,
  closedTotal,
  excelFileName,
  excelRows,
  inHpOrder,
  matchesSearch,
  scopeSheet,
  type ExcelScope,
} from "./acerClosedCalls";
import { AcerClosedCallsList } from "./AcerClosedCallsList";
import { AcerPeriodBar } from "./AcerPeriodBar";
import type { AcerClosedCallsState } from "./useAcerClosedCalls";

/**
 * The Acer tab of the Closed Calls page. View only: a call closed by mistake is reopened in
 * Open Call Report > Acer > All calls.
 */
export function AcerClosedCallsView({
  acer,
  period,
  hpRegions,
  selectedRegion,
  setSelectedRegion,
}: Readonly<{
  acer: AcerClosedCallsState;
  period: ClosedCallsPeriod;
  /** ASP codes as the HP tab orders them, so that a region keeps its place on both tabs. */
  hpRegions: readonly string[];
  /** ASP code. The HP tab sets it too, so it can be one that is not listed here. */
  selectedRegion: string | null;
  setSelectedRegion: (region: string | null) => void;
}>) {
  const { data, error, reload } = acer;
  const regionCodes = inHpOrder(acer.regionCodes, hpRegions);
  const [search, setSearch] = useState("");
  const region = regionCodes.find((code) => code === selectedRegion) ?? "";

  // The search narrows the list and the Excel file, never the counts.
  const inRegion = useMemo(
    () => (data?.calls ?? []).filter((call) => !region || call.regionCode === region),
    [data, region],
  );
  const calls = useMemo(
    () => (search.trim() ? inRegion.filter((call) => matchesSearch(call, search.trim())) : inRegion),
    [inRegion, search],
  );
  const total = closedTotal(
    (data?.regions ?? []).filter((entry) => !region || entry.code === region),
  );
  const missing = Math.max(0, total - inRegion.length);

  function downloadExcel() {
    const scope: ExcelScope = {
      period,
      region,
      search,
      rowCount: calls.length,
      missing,
      madeAt: new Date(),
    };
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(scopeSheet(scope)), "Scope");
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(excelRows(calls)), "Acer Closed Calls");
    XLSX.writeFile(book, excelFileName(scope));
  }

  return (
    <div className="closedCalls">
      <div className="ccHead">
        <div>
          <div className="ccCrumb">Home / Dashboards / Closed calls / Acer</div>
          <h1>Acer Closed Calls</h1>
          <p>{CLOSED_RULE}</p>
        </div>
        <div className="ccActions">
          <button
            type="button"
            className="ccBtn"
            disabled={calls.length === 0}
            onClick={downloadExcel}
            title="Every call of the list below, not just the page on screen"
          >
            Export Excel
          </button>
        </div>
      </div>

      <AcerPeriodBar
        period={period}
        firstClosedOn={data?.firstClosedOn ?? null}
        regions={regionCodes}
        region={region}
        setRegion={setSelectedRegion}
      />

      {error ? (
        <div className="ccCard" role="alert">
          <p className="ccError">The closed Acer calls could not be loaded. {error}</p>
          <button type="button" className="ccBtn ccSm" onClick={reload}>
            Try again
          </button>
        </div>
      ) : data ? (
        <>
          <RegionCards
            regions={regionCodes.flatMap((code) =>
              data.regions.filter((entry) => entry.code === code),
            )}
            region={region}
            setRegion={setSelectedRegion}
          />
          <AcerClosedCallsList
            calls={calls}
            total={total}
            missing={missing}
            emptyText={
              period.periodPreset === "today"
                ? "No Acer call has been closed today yet."
                : "No Acer call was closed in this period."
            }
            search={search}
            setSearch={setSearch}
            listKey={[period.dateLo, period.dateHi, region].join("|")}
          />
        </>
      ) : (
        <div className="ccCard ccLoading" role="status">
          Loading the closed Acer calls…
        </div>
      )}
    </div>
  );
}

/** The cards of the HP tab, without the FieldEZ and raw data lines Acer has no figures for. */
function RegionCards({
  regions,
  region,
  setRegion,
}: Readonly<{
  regions: readonly AcerClosedRegion[];
  region: string;
  setRegion: (region: string | null) => void;
}>) {
  const card = (code: string, label: string, subLabel: string, entries: typeof regions) => {
    const count = closedTotal(entries);
    const cancelled = entries.reduce((sum, entry) => sum + entry.cancelled, 0);
    return (
      <RegionCard
        key={code}
        aspCode={code}
        label={label}
        subLabel={subLabel}
        count={count}
        split={{ closed: count - cancelled, cancelled, unknown: 0, closedWithoutEngineer: 0 }}
        fieldez={null}
        raw={null}
        rawMonthLevel={false}
        selected={region === code}
        isAll={!code}
        onSelect={() => setRegion(code || null)}
        onDrill={() => undefined}
      />
    );
  };
  const withCalls = regions.filter((entry) => closedTotal([entry]) > 0).length;

  return (
    <div className="ccRegionGrid ccSec">
      {card("", "All regions", `${withCalls} / ${regions.length} regions`, regions)}
      {regions.map((entry) => card(entry.code, getRowRegionName(entry.code), entry.code, [entry]))}
    </div>
  );
}
