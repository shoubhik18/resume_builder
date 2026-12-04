import { useEffect, useRef } from "react";

/**
 * Catches the browser's Back (button, Alt+Left, mouse button, swipe) while a round is active, so the
 * room can ask before leaving instead of dropping the student on the previous page.
 *
 * A browser does not let a page cancel Back. Instead, one extra history entry for the same URL is
 * added when the round starts. Back then only steps onto the entry before it, which is still the
 * room: the page stays, the entry is put back at once (so a second Back is caught too), and
 * `onBack` is called to show the confirmation. Next.js supports `pushState` on the same URL.
 *
 * Closing or reloading the tab is not covered here; the rooms' beforeunload warning does that.
 */
export function useBackGuard(active: boolean, onBack: () => void): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  // Survives StrictMode's remount, so only one extra entry is ever added.
  const added = useRef(false);

  useEffect(() => {
    if (!active) return;
    if (!added.current) {
      window.history.pushState(null, "", window.location.href);
      added.current = true;
    }
    const handleBack = () => {
      window.history.pushState(null, "", window.location.href);
      onBackRef.current();
    };
    window.addEventListener("popstate", handleBack);
    return () => window.removeEventListener("popstate", handleBack);
  }, [active]);
}
