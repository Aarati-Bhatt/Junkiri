import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { VolunteerApp } from "@junkiri/volunteer";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <VolunteerApp />
  </StrictMode>,
);
