import type { ReactNode } from "react";
import type { StatusGroup } from "../../components/RTPLStatusDropdown";
import type { DropdownEngineer } from "../../lib/api/types";
import type { RecordsBrand } from "../brandCalls/brandRecords";
import { formatNumber } from "../dashboard/utils";
import { RenderwaysTicketTab } from "../renderwaysTickets/RenderwaysTicketsGate";
import { WiproCallsView } from "./WiproCallsView";
import { Tab, useWiproShared } from "./WiproTab";

/**
 * Around the records, which it hides while the Wipro tab is open, inside WiproCallsProvider.
 * Without that provider there is nothing around them.
 */
export function WiproCallsGate({
  brandCounts,
  onBrand,
  engineers,
  statusGroups,
  children,
}: Readonly<{
  brandCounts: Readonly<Record<RecordsBrand, number>>;
  onBrand: (brand: RecordsBrand) => void;
  /** For the engineer of a call. */
  engineers: readonly DropdownEngineer[];
  /** For its status, as on the records. */
  statusGroups: readonly StatusGroup[];
  /** The HP and Acer tabs with what they show. */
  children: ReactNode;
}>) {
  const shared = useWiproShared();
  if (!shared) {
    return <>{children}</>;
  }
  const { isOpen, setIsOpen } = shared;
  return (
    <>
      {isOpen && (
        <div className="recordsArea">
          <div className="brandTabsRow">
            <div className="brandTabs" role="tablist" aria-label="Brand">
              {(["HP", "ACER"] as const).map((brand) => (
                <Tab
                  key={brand}
                  label={brand === "HP" ? "HP" : "Acer"}
                  count={formatNumber(brandCounts[brand])}
                  onClick={() => {
                    onBrand(brand);
                    setIsOpen(false);
                  }}
                />
              ))}
              {/* Its click opens that tab, and on its way up leaves this one. */}
              <span style={{ display: "contents" }} onClick={() => setIsOpen(false)}>
                <RenderwaysTicketTab />
              </span>
              <Tab label="Wipro" count={shared.count} isActive />
            </div>
          </div>
          <WiproCallsView
            token={shared.token}
            calls={shared.calls}
            query={shared.query}
            setQuery={shared.setQuery}
            engineers={engineers}
            statusGroups={statusGroups}
          />
        </div>
      )}
      {/* Hidden, not taken away: the records table would not find its scrollbar again. */}
      <div style={{ display: isOpen ? "none" : "contents" }}>{children}</div>
    </>
  );
}
