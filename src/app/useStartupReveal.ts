import { useLayoutEffect, useSyncExternalStore } from "react";

const STARTUP_SPLASH_MINIMUM_MS = 2000;

function subscribe(listener: () => void) {
  const splash = document.getElementById("startup-splash");
  splash?.addEventListener("startup-finished", listener);
  return () => splash?.removeEventListener("startup-finished", listener);
}

const pending = () => !!document.getElementById("startup-splash");

export function useStartupPending() {
  return useSyncExternalStore(subscribe, pending, () => false);
}

export function useStartupReveal(ready: boolean, reloadReady = ready) {
  useLayoutEffect(() => {
    const settingsReload = document.documentElement.hasAttribute("data-settings-reload");
    if (!(settingsReload ? reloadReady : ready)) return;
    const splash = document.getElementById("startup-splash");
    if (!splash || splash.hasAttribute("data-leaving")) return;

    const finish = () => {
      splash.remove();
      document.documentElement.removeAttribute("data-settings-reload");
      document.getElementById("root")?.removeAttribute("inert");
      splash.dispatchEvent(new Event("startup-finished"));
    };
    if (settingsReload) {
      finish();
      return;
    }
    const reveal = () => {
      if (!splash.isConnected || splash.hasAttribute("data-leaving")) return;
      splash.setAttribute("data-leaving", "");
      const fade = splash.getAnimations?.()[0];
      if (fade) void fade.finished.then(finish, finish);
      else finish();
    };
    const readyAt = performance.now();
    let timer: number | undefined;
    const waitForMinimum = () => {
      // A fast auth result can precede the browser's first paint entry.
      const shownAt =
        performance.getEntriesByName("first-contentful-paint", "paint")[0]
          ?.startTime ??
        performance.getEntriesByName("startup-splash-frame", "mark")[0]
          ?.startTime ??
        readyAt;
      const remaining = shownAt + STARTUP_SPLASH_MINIMUM_MS - performance.now();
      if (remaining > 0)
        timer = window.setTimeout(waitForMinimum, Math.ceil(remaining));
      else reveal();
    };
    waitForMinimum();
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [ready, reloadReady]);
}
