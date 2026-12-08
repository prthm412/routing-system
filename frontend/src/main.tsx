import "@fontsource/cantarell/latin-400.css";
import "@fontsource/cantarell/latin-700.css";
import "@fontsource/doto/latin-700.css";
import "@fontsource/geist-mono/latin-500.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/space-grotesk/latin-500.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "leaflet/dist/leaflet.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);