import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PalikaApp } from "@junkiri/palika";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PalikaApp />
  </StrictMode>,
);
