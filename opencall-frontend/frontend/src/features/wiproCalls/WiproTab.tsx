import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { WiproCallsQuery } from "../../lib/wiproCallsApiClient";
import { formatNumber } from "../dashboard/utils";
import { useWiproCalls, type WiproCallsState } from "./useWiproCalls";

/**
 * A Wipro tab on the Open Call Report, beside HP, Acer and Renderways Ticket.
 *
 * Its tab is in two rows of tabs, the records' own and the Renderways Ticket tab's, so what it
 * shows and whether it is open is kept here, around both. WiproCallsGate shows it in place of
 * the records.
 */
export interface WiproShared {
  token: string;
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  query: WiproCallsQuery;
  setQuery: (query: WiproCallsQuery) => void;
  calls: WiproCallsState;
  /** The open calls, for the tab. */
  count: string;
}

/** Null where there is no Wipro tab. */
const WiproContext = createContext<WiproShared | null>(null);

export const useWiproShared = (): WiproShared | null => useContext(WiproContext);

/** Without `show` there is no Wipro tab at all. */
export function WiproCallsProvider({
  show,
  token,
  children,
}: Readonly<{ show: boolean; token: string; children: ReactNode }>) {
  return show ? <Provider token={token}>{children}</Provider> : <>{children}</>;
}

function Provider({ token, children }: Readonly<{ token: string; children: ReactNode }>) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState<WiproCallsQuery>({ view: "open", search: "", page: 1 });
  const calls = useWiproCalls(token, isOpen ? query : null);
  const count = calls.counts ? formatNumber(calls.counts.open) : calls.error ? "?" : "…";
  return (
    <WiproContext.Provider value={{ token, isOpen, setIsOpen, query, setQuery, calls, count }}>
      {children}
    </WiproContext.Provider>
  );
}

/**
 * The tab, for a row of tabs. `onOpen` is for a row that shows a tab of its own in place of
 * the records, which is to be left for this one.
 */
export function WiproTab({ onOpen }: Readonly<{ onOpen?: () => void }>) {
  const shared = useWiproShared();
  return (
    shared && (
      <Tab
        label="Wipro"
        count={shared.count}
        onClick={() => {
          onOpen?.();
          shared.setIsOpen(true);
        }}
      />
    )
  );
}

/** As the HP, Acer and Renderways Ticket tabs are. */
export function Tab({
  label,
  count,
  isActive = false,
  onClick,
}: Readonly<{ label: string; count: string; isActive?: boolean; onClick?: () => void }>) {
  const button = useRef<HTMLButtonElement>(null);
  // It takes the place of the tab that was clicked, which is hidden now. Not autoFocus: on a
  // phone the row of tabs is wider than the screen, and that would move the page sideways.
  useEffect(() => {
    if (isActive) {
      button.current?.focus({ preventScroll: true });
    }
  }, [isActive]);
  return (
    <button
      ref={button}
      type="button"
      role="tab"
      aria-selected={isActive}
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
