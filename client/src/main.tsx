import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { FontLibraryProvider } from "./FontLibrary";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import "@fontsource/noto-sans-devanagari/devanagari-600.css";
import "@fontsource/noto-sans-devanagari/devanagari-700.css";
import "@fontsource/noto-serif-devanagari/devanagari-700.css";
import "@fontsource/mukta/devanagari-700.css";
import "@fontsource/amita/devanagari-400.css";
import "@fontsource/modak/devanagari-400.css";
import "@fontsource/rajdhani/devanagari-700.css";
import "@fontsource/kalam/devanagari-700.css";
import "@fontsource/tiro-devanagari-marathi/devanagari-400.css";
import "@fontsource/martel/devanagari-700.css";
import "@fontsource/baloo-2/devanagari-700.css";
import "@fontsource/yatra-one/devanagari-400.css";
import "@fontsource/eczar/devanagari-700.css";
import "@fontsource/gotu/devanagari-400.css";
import "@fontsource/khand/devanagari-700.css";
import "@fontsource/kurale/devanagari-400.css";
import "@fontsource/laila/devanagari-700.css";
import "@fontsource/rozha-one/devanagari-400.css";
import "@fontsource/sahitya/devanagari-700.css";
import "@fontsource/sarpanch/devanagari-700.css";
import "@fontsource/tiro-devanagari-hindi/devanagari-400.css";
import "@fontsource/hind/devanagari-700.css";
import "@fontsource/poppins/latin-700.css";
import "@fontsource/bebas-neue/latin-400.css";
import "@fontsource/montserrat/latin-700.css";
import "./styles.css";
import "./workspace.css";
import "./reelEditor.css";
import "./logoStudio.css";

const CareerWorkspace = React.lazy(() => import("./CareerWorkspace"));

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {/^\/career\/?$/.test(window.location.pathname)
      ? <React.Suspense fallback={<p>Loading Career workspace…</p>}><CareerWorkspace /></React.Suspense>
      : <FontLibraryProvider><App /></FontLibraryProvider>}
  </React.StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .catch((error: unknown) => {
        console.error("PWA service worker registration failed:", error);
      });
  });
}
