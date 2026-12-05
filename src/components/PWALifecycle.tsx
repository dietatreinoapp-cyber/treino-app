import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

const SW_URL = "/sw.js";

function registrationRefused(): boolean {
  const host = window.location.hostname;
  const inIframe = (() => { try { return window.self !== window.top; } catch { return true; } })();
  return !import.meta.env.PROD || inIframe
    || host.startsWith("id-preview--") || host.startsWith("preview--")
    || host === "lovableproject.com" || host.endsWith(".lovableproject.com")
    || host === "lovableproject-dev.com" || host.endsWith(".lovableproject-dev.com")
    || host === "beta.lovable.dev" || host.endsWith(".beta.lovable.dev")
    || new URLSearchParams(window.location.search).get("sw") === "off";
}

async function unregisterAppWorkers() {
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(regs.filter(r => [r.active, r.waiting, r.installing].some(w => w?.scriptURL.endsWith(SW_URL))).map(r => r.unregister()));
}

/** Single place that registers the app service worker and offers updates. */
export function PWALifecycle() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (registrationRefused()) { void unregisterAppWorkers(); return; }
    let reloading = false;
    const onChange = () => { if (!reloading) { reloading = true; window.location.reload(); } };
    navigator.serviceWorker.addEventListener("controllerchange", onChange);
    void navigator.serviceWorker.register(SW_URL).then(reg => {
      if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const next = reg.installing;
        next?.addEventListener("statechange", () => { if (next.state === "installed" && navigator.serviceWorker.controller) setWaiting(next); });
      });
      const check = () => { void reg.update(); };
      const timer = setInterval(check, 60 * 60 * 1000);
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
      return () => clearInterval(timer);
    }).catch(() => {});
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onChange);
  }, []);
  if (!waiting) return null;
  return <div role="status" className="fixed inset-x-4 top-4 z-50 mx-auto flex max-w-md items-center gap-3 rounded-lg border-2 border-accent bg-card p-4 shadow-lg">
    <p className="min-w-0 flex-1 text-sm">Nova versão do aplicativo disponível.</p>
    <Button size="sm" onClick={() => waiting.postMessage({ type: "SKIP_WAITING" })}><RefreshCw size={16}/>Atualizar</Button>
  </div>;
}
