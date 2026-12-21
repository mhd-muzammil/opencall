import { useEffect, useMemo, useState } from "react";
import { getRowRegionName } from "../dashboard/components/closedCalls/rowFields";
import { billCycleFor } from "../dashboard/utils/billCycle";
import {
  buildBillCycleOptions,
  type ClosedCallsPeriod,
  type ClosedCallsPeriodPreset,
} from "../dashboard/utils/closedCallsPeriod";
import { periodLabel } from "./acerClosedCalls";

const PRESETS: readonly { key: ClosedCallsPeriodPreset; label: string; title: string }[] = [
  { key: "today", label: "Today", title: "Calls closed today" },
  {
    key: "cycle",
    label: "Bill cycle",
    title: "One bill cycle (25th to 24th). Pick the month beside this button.",
  },
  { key: "custom", label: "Custom", title: "Any date range, by closing date" },
  { key: "all", label: "All dates", title: "Every closed Acer call" },
];

/**
 * The period and region of the Acer tab. It looks and works like the HP tab's PeriodBar and
 * sets the same period; that one is not reused because its wording is about HP's reports.
 */
export function AcerPeriodBar({
  period,
  firstClosedOn,
  regions,
  region,
  setRegion,
}: Readonly<{
  period: ClosedCallsPeriod;
  /** YYYY-MM-DD; how far back the bill cycles go. */
  firstClosedOn: string | null;
  /** ASP codes. */
  regions: readonly string[];
  /** ASP code, or "" for every region. */
  region: string;
  setRegion: (region: string | null) => void;
}>) {
  const { periodPreset, billCycle, currentBillCycle } = period;

  // Whether the date boxes are open. Which period is counted follows from the dates alone.
  const [customOpen, setCustomOpen] = useState(periodPreset === "custom");
  useEffect(() => {
    if (periodPreset === "custom") {
      setCustomOpen(true);
    }
  }, [periodPreset]);
  const segment = customOpen ? "custom" : periodPreset;

  const cycles = useMemo(() => {
    const options = buildBillCycleOptions({
      rows: [],
      months: firstClosedOn ? [billCycleFor(firstClosedOn).key] : [],
      currentCycleKey: currentBillCycle.key,
    });
    // The HP tab can have an older cycle picked than Acer has calls for.
    return options.some((cycle) => cycle.key === billCycle.key) ? options : [...options, billCycle];
  }, [firstClosedOn, currentBillCycle, billCycle]);

  return (
    <div className="ccCard ccPeriodBar ccSec">
      <strong>Period</strong>

      <div className="ccSeg" role="group" aria-label="Closed calls period">
        {PRESETS.map(({ key, label, title }) => (
          <button
            key={key}
            type="button"
            title={title}
            aria-pressed={segment === key}
            className={segment === key ? "ccOn" : ""}
            onClick={() => {
              setCustomOpen(key === "custom");
              period.applyPreset(key);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {segment === "cycle" && (
        <select
          aria-label="Bill cycle month"
          title="Each cycle runs from the 25th to the 24th and is named after the month it ends in"
          value={billCycle.key}
          onChange={(event) => period.selectCycle(event.target.value)}
        >
          {cycles.map((cycle) => (
            <option key={cycle.key} value={cycle.key}>
              {cycle.monthLabel} cycle · {cycle.label}
              {cycle.key === currentBillCycle.key ? " · current" : ""}
            </option>
          ))}
        </select>
      )}

      {segment === "custom" && (
        <span className="ccDatePair">
          <input
            type="date"
            aria-label="Closed from"
            value={period.periodFrom}
            onChange={(event) => period.setPeriodFrom(event.target.value)}
          />
          <span>to</span>
          <input
            type="date"
            aria-label="Closed to"
            value={period.periodTo}
            onChange={(event) => period.setPeriodTo(event.target.value)}
          />
        </span>
      )}

      <div className="ccRegionTabs" role="group" aria-label="Region">
        {["", ...regions].map((code) => (
          <button
            key={code}
            type="button"
            title={code}
            aria-pressed={region === code}
            className={region === code ? "ccOn" : ""}
            onClick={() => setRegion(code || null)}
          >
            {code ? getRowRegionName(code) : "All regions"}
          </button>
        ))}
      </div>

      <div className="ccScope">
        Showing <b>{periodLabel(period)}</b>
        {region && (
          <>
            {" · "}
            <b>{getRowRegionName(region)}</b>
          </>
        )}
      </div>
    </div>
  );
}
