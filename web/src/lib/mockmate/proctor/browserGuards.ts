import type { ClipboardTarget, GuardSignal } from "./types";

/**
 * The browser side of the integrity check: listens for tab switches, lost focus, leaving fullscreen
 * and a second screen, and blocks paste, drop, copy, cut, the context menu and the DevTools shortcuts.
 *
 * Blocking listeners sit on `window` in the capture phase and stop propagation, so they run before
 * any element's own handler. That is what keeps a paste out of the CodeMirror editor, which handles
 * paste itself. Pasted text is never kept: only its length is reported.
 *
 * None of this can stop a determined student (DevTools can remove listeners). It is a deterrent.
 */

export interface GuardTarget {
  window: Window;
  document: Document;
}

/** Screen details from the Window Management API; Chromium only, where the screen is also an EventTarget. */
type ScreenWithExtended = Screen & Partial<EventTarget> & { isExtended?: boolean };

function elementOf(node: EventTarget | Node | null | undefined): Element | null {
  if (!node) return null;
  if (typeof Element !== "undefined" && node instanceof Element) return node;
  return (node as Node).parentElement ?? null;
}

/** Where a clipboard event happened, from the markers the rooms put on their elements. */
export function clipboardTarget(node: EventTarget | Node | null | undefined): ClipboardTarget {
  const element = elementOf(node);
  if (element?.closest(".cm-editor")) return "code_editor";
  if (element?.closest('[data-proctor="answer"]')) return "typed_answer";
  if (element?.closest('[data-proctor="question"]')) return "question";
  return "page";
}

/** F12, and the DevTools and view-source shortcuts on Windows, Linux and macOS. */
export function isBlockedShortcut(event: KeyboardEvent): boolean {
  if (event.key === "F12") return true;
  const mod = event.ctrlKey || event.metaKey;
  if (mod && event.shiftKey && ["KeyI", "KeyJ", "KeyC"].includes(event.code)) return true;
  if (event.metaKey && event.altKey && ["KeyI", "KeyJ", "KeyC", "KeyU"].includes(event.code)) return true;
  if (event.ctrlKey && !event.shiftKey && event.code === "KeyU") return true;
  return false;
}

function block(event: Event): void {
  event.preventDefault();
  event.stopPropagation();
}

/** Starts the guards and returns a function that removes every listener. */
export function startBrowserGuards(
  onSignal: (signal: GuardSignal) => void,
  target: GuardTarget = { window, document },
): () => void {
  const { window: win, document: doc } = target;
  const removers: Array<() => void> = [];

  function on<T extends Event>(
    node: EventTarget,
    type: string,
    handler: (event: T) => void,
    capture = false,
  ): void {
    const listener = handler as EventListener;
    node.addEventListener(type, listener, capture);
    removers.push(() => node.removeEventListener(type, listener, capture));
  }

  on(doc, "visibilitychange", () => {
    onSignal({ type: doc.visibilityState === "hidden" ? "hidden" : "visible" });
  });
  on(win, "blur", () => onSignal({ type: "blur" }));
  on(win, "focus", () => onSignal({ type: "focus" }));
  on(doc, "fullscreenchange", () => {
    onSignal({ type: doc.fullscreenElement ? "fullscreen-enter" : "fullscreen-exit" });
  });

  on<ClipboardEvent>(
    win,
    "paste",
    event => {
      block(event);
      const length = event.clipboardData?.getData("text/plain").length ?? 0;
      onSignal({ type: "paste-blocked", target: clipboardTarget(event.target), length });
    },
    true,
  );
  on<DragEvent>(
    win,
    "drop",
    event => {
      block(event);
      const length = event.dataTransfer?.getData("text/plain").length ?? 0;
      onSignal({ type: "paste-blocked", target: clipboardTarget(event.target), length });
    },
    true,
  );
  // A second line of defence for editors that insert from `beforeinput` rather than `paste`.
  on<InputEvent>(
    win,
    "beforeinput",
    event => {
      if (event.inputType?.startsWith("insertFromPaste") || event.inputType === "insertFromDrop") block(event);
    },
    true,
  );
  const copyHandler = (event: ClipboardEvent) => {
    block(event);
    const anchor = doc.getSelection?.()?.anchorNode;
    onSignal({ type: "copy-blocked", target: clipboardTarget(anchor ?? event.target) });
  };
  on(win, "copy", copyHandler, true);
  on(win, "cut", copyHandler, true);
  // Dragging the question's text out to another window is a copy too.
  on(win, "dragstart", block, true);
  on(win, "contextmenu", block, true);
  on<KeyboardEvent>(
    win,
    "keydown",
    event => {
      if (isBlockedShortcut(event)) block(event);
    },
    true,
  );

  const screen = win.screen as ScreenWithExtended | undefined;
  if (screen && typeof screen.isExtended === "boolean") {
    if (screen.isExtended) onSignal({ type: "screen-extended" });
    // Browsers with `isExtended` fire "change" on the screen; anything else only gets the start check.
    if (typeof screen.addEventListener === "function") {
      on(screen as EventTarget, "change", () => {
        onSignal({ type: screen.isExtended ? "screen-extended" : "screen-single" });
      });
    }
  }

  return () => {
    removers.splice(0).forEach(remove => remove());
  };
}
