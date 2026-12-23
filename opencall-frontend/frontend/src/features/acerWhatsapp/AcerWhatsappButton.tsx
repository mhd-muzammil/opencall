"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { getAcerWhatsapp, type AcerWhatsappOverview } from "../../lib/acerWhatsappApiClient";
import { ACER_GROUP, waitingCount } from "./acerWhatsapp";
import { AcerWhatsappModal } from "./AcerWhatsappModal";

/**
 * The "From WhatsApp" button beside "+ Add Acer calls" (SUPER_ADMIN): how many Acer cases from
 * the WhatsApp group wait for a person, and the window that lists them.
 */

/** How often the count is read again while the Acer tab is shown. */
export const REFRESH_MS = 2 * 60 * 1000;

const BADGE: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 20,
  height: 20,
  padding: "0 6px",
  borderRadius: 999,
  background: "#dc2626",
  color: "#ffffff",
  fontSize: 11.5,
  fontWeight: 800,
};

export function AcerWhatsappButton({
  token,
  onCallAdded,
}: Readonly<{
  token: string;
  /** A case was added, reopened or added back, said in words. */
  onCallAdded: (summary: string) => void;
}>) {
  const [overview, setOverview] = useState<AcerWhatsappOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  /** Only the latest load is shown, whichever answers last. */
  const latest = useRef(0);
  const stopped = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    const id = ++latest.current;
    setIsLoading(true);
    try {
      const next = await getAcerWhatsapp(token, stopped.current?.signal);
      if (id !== latest.current) return;
      setOverview(next);
      setError(null);
    } catch (caught) {
      if (id !== latest.current || stopped.current?.signal.aborted) return;
      setError(caught instanceof Error ? caught.message : "Could not load.");
    } finally {
      if (id === latest.current) {
        setIsLoading(false);
        setNow(new Date());
      }
    }
  }, [token]);

  useEffect(() => {
    const controller = new AbortController();
    stopped.current = controller;
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => {
      window.clearInterval(timer);
      controller.abort();
      // A load still answering is not shown.
      latest.current += 1;
    };
  }, [load]);

  const waiting = waitingCount(overview);

  return (
    <>
      <button
        type="button"
        className="premiumActionBtn secondary"
        title={`Acer cases from the WhatsApp group “${ACER_GROUP}”`}
        aria-label={waiting > 0 ? `From WhatsApp, ${waiting} to check` : "From WhatsApp"}
        onClick={() => {
          setIsOpen(true);
          void load();
        }}
      >
        From WhatsApp
        {waiting > 0 ? (
          <span style={BADGE} aria-hidden="true">
            {waiting}
          </span>
        ) : null}
      </button>
      {isOpen ? (
        <AcerWhatsappModal
          token={token}
          overview={overview}
          error={error}
          isLoading={isLoading}
          now={now}
          onClose={() => setIsOpen(false)}
          onReload={() => void load()}
          onCallAdded={onCallAdded}
        />
      ) : null}
    </>
  );
}
