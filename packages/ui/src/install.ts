import { useEffect, useState } from "react";

// "Install this app" for the volunteer app and the palika console. Each has its
// own manifest (id and scope), so they install as two separate apps.
// Chromium fires beforeinstallprompt, sometimes before React mounts, so it is
// caught at load. Safari and Firefox never fire it: they get written steps.

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => { for (const l of listeners) l(); };

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    notify();
  });
}

export type InstallState = "installed" | "prompt" | "ios" | "manual";

const standalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

const isIos = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent) && !/CriOS|FxiOS/.test(navigator.userAgent);

function current(): InstallState {
  if (standalone()) return "installed";
  if (deferred) return "prompt";
  return isIos() ? "ios" : "manual";
}

export function useInstall(): { state: InstallState; install: () => Promise<boolean> } {
  const [state, setState] = useState<InstallState>(current);
  useEffect(() => {
    const on = () => setState(current());
    listeners.add(on);
    on();
    return () => { listeners.delete(on); };
  }, []);
  const install = async () => {
    if (!deferred) return false;
    const e = deferred;
    deferred = null;
    await e.prompt();
    const { outcome } = await e.userChoice;
    setState(current());
    return outcome === "accepted";
  };
  return { state, install };
}
