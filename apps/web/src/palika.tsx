import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { PalikaApp } from "@junkiri/palika";

// The same service worker as the volunteer app: it caches the console's files,
// so the installed console opens fast. Data still needs the network.
registerSW({ immediate: true });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PalikaApp />
  </StrictMode>,
);
