const KEY = "__lendloopTrail";

type Trail = { url: string; previous: string[] };

type NavLike = {
  currentEntry: { index: number } | null;
  entries: () => { url: string | null }[];
};

function currentUrl(): string {
  return window.location.pathname + window.location.search + window.location.hash;
}

function readTrail(): string[] {
  const state: unknown = window.history.state;
  if (!state || typeof state !== "object") return [];
  const trail = (state as Record<string, unknown>)[KEY] as Trail | undefined;
  if (!trail || !Array.isArray(trail.previous) || typeof trail.url !== "string") return [];
  const previous = trail.previous.filter((url): url is string => typeof url === "string");
  const now = currentUrl();
  if (trail.url !== now) {
    // Fragment links create a new entry that inherits the previous entry's state.
    const before = new URL(trail.url, window.location.origin);
    if (before.pathname + before.search === window.location.pathname + window.location.search) {
      return [...previous, trail.url].slice(-50);
    }
  }
  return previous;
}

let installed = false;
let last: { url: string; state: Record<string, unknown> } | null = null;

function remember() {
  const state: unknown = window.history.state;
  if (state && typeof state === "object" && (state as Record<string, unknown>)[KEY]) {
    last = { url: currentUrl(), state: state as Record<string, unknown> };
  }
}

/** Records in-app history so Back never sends a visitor to an external site. */
export function installNavigationTracking() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const proto = History.prototype;
  const push = proto.pushState;
  const replace = proto.replaceState;

  function wrap(original: History["pushState"], kind: "push" | "replace"): History["pushState"] {
    return function (this: History, data: unknown, unused: string, url?: string | URL | null) {
      let previous: string[] = [];
      try {
        previous = readTrail();
        if (kind === "push") previous = [...previous, currentUrl()].slice(-50);
      } catch {
        previous = [];
      }
      let next = data;
      try {
        const target = new URL(url == null ? window.location.href : String(url), window.location.href);
        if (data && typeof data === "object" && !Array.isArray(data)) {
          next = {
            ...(data as Record<string, unknown>),
            [KEY]: { url: target.pathname + target.search + target.hash, previous },
          };
        }
      } catch {
        next = data;
      }
      original.call(this, next, unused, url);
      remember();
    };
  }

  proto.pushState = wrap(push, "push");
  proto.replaceState = wrap(replace, "replace");

  function syncFragment() {
    try {
      const state: unknown = window.history.state;
      if (!state && last && last.url !== currentUrl()) {
        const before = new URL(last.url, window.location.origin);
        if (before.pathname + before.search === window.location.pathname + window.location.search) {
          const trail = last.state[KEY] as Trail;
          const previous = [...trail.previous, last.url].slice(-50);
          replace.call(window.history, {
            ...last.state,
            [KEY]: { url: currentUrl(), previous },
          }, "");
        }
      }
      remember();
    } catch {
      // Keep native navigation working if history metadata cannot be stored.
    }
  }

  fragmentSync = syncFragment;
  window.addEventListener("popstate", syncFragment, true);
  window.addEventListener("hashchange", syncFragment, true);
}

let fragmentSync: (() => void) | null = null;

/** Previous in-app pages, nearest first. */
export function previousPages(): (string | null)[] {
  const nav = (window as Window & { navigation?: NavLike }).navigation;
  if (nav?.currentEntry && typeof nav.entries === "function") {
    try {
      return nav.entries()
        .slice(0, nav.currentEntry.index)
        .reverse()
        .map((entry) => {
          if (!entry.url) return null;
          const url = new URL(entry.url);
          return url.origin === window.location.origin ? url.pathname + url.search + url.hash : null;
        });
    } catch {
      // Fall back to the recorded trail.
    }
  }
  try {
    fragmentSync?.();
    return [...readTrail()].reverse();
  } catch {
    return [];
  }
}
