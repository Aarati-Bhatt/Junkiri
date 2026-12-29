import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { OfficeApp } from "@junkiri/office";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <OfficeApp />
  </StrictMode>,
);
