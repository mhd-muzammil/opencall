import { createContext, useContext, useState, type ReactNode } from "react";
import type { RenderwaysTicketsQuery } from "../../lib/renderwaysTicketsApiClient";
import type { RecordsBrand } from "../brandCalls/brandRecords";
import { formatNumber } from "../dashboard/utils";
import { WiproTab } from "../wiproCalls/WiproTab";
import { RenderwaysTicketsView } from "./RenderwaysTicketsView";
import { useRenderwaysTickets } from "./useRenderwaysTickets";

interface GateProps {
  token: string;
  brandCounts: Readonly<Record<RecordsBrand, number>>;
  onBrand: (brand: RecordsBrand) => void;
  /** The HP and Acer tabs with what they show. */
  children: ReactNode;
}

/** What the tab beside HP and Acer shows and does; null where there is no such tab. */
const TabContext = createContext<{ count: string; open: () => void } | null>(null);

/**
 * Puts a Renderways Ticket tab on the Open Call Report, around the HP and Acer tabs.
 * Without `show` there is nothing around them.
 */
export function RenderwaysTicketsGate({
  show,
  ...props
}: Readonly<GateProps & { show: boolean }>) {
  return show ? <Gate {...props} /> : <>{props.children}</>;
}

/** The tab itself, for the row with the HP and Acer tabs. */
export function RenderwaysTicketTab() {
  const tab = useContext(TabContext);
  return tab && <Tab label="Renderways Ticket" count={tab.count} onClick={tab.open} />;
}

function Gate({ token, brandCounts, onBrand, children }: Readonly<GateProps>) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState<RenderwaysTicketsQuery>({ view: "open", search: "", page: 1 });
  const tickets = useRenderwaysTickets(token, isOpen ? query : null);
  const count = tickets.counts ? formatNumber(tickets.counts.open) : tickets.error ? "?" : "…";

  return (
    <TabContext.Provider value={{ count, open: () => setIsOpen(true) }}>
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
              <Tab label="Renderways Ticket" count={count} isActive />
              <WiproTab onOpen={() => setIsOpen(false)} />
            </div>
          </div>
          <RenderwaysTicketsView token={token} tickets={tickets} query={query} setQuery={setQuery} />
        </div>
      )}
      {/* Hidden, not taken away: the records table would not find its scrollbar again. */}
      <div style={{ display: isOpen ? "none" : "contents" }}>{children}</div>
    </TabContext.Provider>
  );
}

function Tab({
  label,
  count,
  isActive = false,
  onClick,
}: Readonly<{ label: string; count: string; isActive?: boolean; onClick?: () => void }>) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={isActive}
      // It takes the place of the tab that was clicked, which is hidden now.
      autoFocus={isActive}
      className={`brandTab ${isActive ? "active" : ""}`}
      // Every button turns dark under the pointer, and a tab's dark text cannot be read on that.
      style={isActive ? undefined : { background: "transparent" }}
      onClick={onClick}
    >
      {label}
      <span className="brandTabCount">{count}</span>
    </button>
  );
}
