import { useEffect, useRef } from "react";
import { endInterview } from "./interviewApi";
import type { InterviewType } from "./types";

/**
 * Ends the round on the server when the page goes away mid-round: the tab is closed, the page is
 * reloaded (after the browser's "Leave site?" warning), or the student goes to another site.
 * Without this the session stays "active" forever.
 *
 * The request uses keepalive, so it is delivered even though the page is closing. It is sent at most
 * once, only while the round is active and the session exists; a round that already ended through
 * the app (End Interview, the Leave dialog, strict mode, the last answer) is left alone.
 */
export function useEndOnPageClose(type: InterviewType, sessionId: string | null, active: boolean): void {
  const latest = useRef({ type, sessionId, active });
  latest.current = { type, sessionId, active };
  const sent = useRef(false);

  useEffect(() => {
    const onPageHide = () => {
      const { type: round, sessionId: id, active: running } = latest.current;
      if (!running || !id || sent.current) return;
      sent.current = true;
      endInterview(round, id, "ended_by_user", { keepalive: true }).catch(() => {});
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, []);
}
