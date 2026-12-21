import type { ReactNode } from "react";
import { useSessionPersistedState } from "../../lib/useSessionPersistedState";
import { formatNumber } from "../dashboard/utils";
import { useClosedCallsPeriod } from "../dashboard/utils/closedCallsPeriod";
import { closedTotal } from "./acerClosedCalls";
import { AcerClosedCallsView } from "./AcerClosedCallsView";
import { useAcerClosedCalls } from "./useAcerClosedCalls";

interface BrandTabsProps {
  token: string;
  /** HP calls closed in the period, as the sidebar counts them. */
  hpCount: number;
  /** ASP codes in the order the HP tab shows them. */
  hpRegions: readonly string[];
  selectedRegion: string | null;
  setSelectedRegion: (region: string | null) => void;
  /** The Acer calls are fetched again when this changes. */
  reloadOn: unknown;
  /** The HP tab: the Closed Calls page as it is without Acer. */
  children: ReactNode;
}

/**
 * HP and Acer tabs on top of the Closed Calls page, like those of the Open Call Report.
 * Without `showAcer` there are no tabs, only the page itself.
 */
export function ClosedCallsBrandTabs({
  showAcer,
  ...props
}: Readonly<BrandTabsProps & { showAcer: boolean }>) {
  return showAcer ? <BrandTabs {...props} /> : <>{props.children}</>;
}

/** Typed dates change with every key; the other periods are one click. */
const TYPING_WAIT_MS = 300;

function BrandTabs({
  token,
  hpCount,
  hpRegions,
  selectedRegion,
  setSelectedRegion,
  reloadOn,
  children,
}: Readonly<BrandTabsProps>) {
  const [brand, setBrand] = useSessionPersistedState("closedCalls.brand", "HP");
  const period = useClosedCallsPeriod();
  const acer = useAcerClosedCalls(
    token,
    { from: period.dateLo, to: period.dateHi },
    period.periodPreset === "custom" ? TYPING_WAIT_MS : 0,
    reloadOn,
  );
  const acerCount = acer.data
    ? formatNumber(closedTotal(acer.data.regions))
    : acer.error
      ? "?"
      : "…";

  return (
    <>
      <div className="brandTabsRow">
        <div className="brandTabs" role="tablist" aria-label="Brand">
          {[
            { key: "HP", label: "HP", count: formatNumber(hpCount) },
            { key: "ACER", label: "Acer", count: acerCount },
          ].map(({ key, label, count }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={brand === key}
              className={`brandTab ${brand === key ? "active" : ""}`}
              // Every button turns dark under the pointer, and a tab's dark text cannot be read on that.
              style={brand === key ? undefined : { background: "transparent" }}
              onClick={() => setBrand(key)}
            >
              {label}
              <span className="brandTabCount">{count}</span>
            </button>
          ))}
        </div>
      </div>

      {brand === "ACER" ? (
        <AcerClosedCallsView
          acer={acer}
          period={period}
          hpRegions={hpRegions}
          selectedRegion={selectedRegion}
          setSelectedRegion={setSelectedRegion}
        />
      ) : (
        children
      )}
    </>
  );
}
