import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { VolunteerApp } from "@junkiri/volunteer";

// Cache the app shell so it opens with no signal after the first visit.
registerSW({ immediate: true });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <VolunteerApp />
  </StrictMode>,
);
