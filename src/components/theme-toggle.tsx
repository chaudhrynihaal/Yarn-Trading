"use client";

import { useEffect, useSyncExternalStore } from "react";

type Theme = "light" | "dark" | "system";

/**
 * Light / dark / system switch.
 *
 * The saved preference lives in localStorage, which is an external store rather
 * than React state — so it is read through `useSyncExternalStore`. That gives a
 * correct server snapshot ("system") without a setState-in-effect round trip,
 * and keeps multiple tabs in step via the storage event.
 *
 * The initial class is applied before first paint by the inline script in the
 * root layout; this component only handles changes made afterwards.
 */

const STORAGE_KEY = "theme";
const CHANGE_EVENT = "asf:theme-change";

function subscribe(onChange: () => void): () => void {
  // `storage` fires for other tabs; the custom event covers this one.
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", onChange);

  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
    media.removeEventListener("change", onChange);
  };
}

function getSnapshot(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "dark" || saved === "light" ? saved : "system";
  } catch {
    // Private mode or blocked storage — fall back to following the OS.
    return "system";
  }
}

/** The server has no way to know the preference, so it always renders "system". */
function getServerSnapshot(): Theme {
  return "system";
}

function setTheme(theme: Theme): void {
  try {
    if (theme === "system") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Preference just won't persist; the class below still applies.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

const OPTIONS: { value: Theme; label: string; title: string }[] = [
  { value: "light", label: "☀", title: "Light" },
  { value: "dark", label: "☾", title: "Dark" },
  { value: "system", label: "◐", title: "Match system" },
];

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // Syncing the <html> class is a genuine external-system update, which is what
  // an effect is for — and it sets no React state.
  useEffect(() => {
    const dark =
      theme === "dark" ||
      (theme === "system" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
  }, [theme]);

  return (
    <div className="no-print inline-flex rounded-md border border-edge-strong p-0.5">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          title={option.title}
          aria-label={option.title}
          aria-pressed={theme === option.value}
          onClick={() => setTheme(option.value)}
          className={
            "rounded px-2 py-0.5 text-sm transition-colors " +
            (theme === option.value
              ? "bg-accent text-accent-ink"
              : "text-ink-muted hover:bg-panel-raised hover:text-ink")
          }
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
