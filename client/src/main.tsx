import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then(async (registration) => {
        const ready = await navigator.serviceWorker.ready;
        const worker = registration.active ?? ready.active;
        const urls = Array.from(document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>(
          'script[src], link[rel="stylesheet"][href]',
        ))
          .map((element) => element instanceof HTMLScriptElement ? element.src : element.href)
          .filter((url) => new URL(url).origin === window.location.origin);
        worker?.postMessage({ type: "CACHE_APP_ASSETS", urls });
      })
      .catch((error: unknown) => {
        console.error("PWA service worker registration or asset caching failed:", error);
      });
  });
}
