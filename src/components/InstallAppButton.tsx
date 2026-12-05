import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const DISMISS_KEY = "workout.install.dismissed";

/** Offers app installation: native prompt on Android/desktop, step-by-step guide on iPhone/iPad. */
export function InstallAppButton() {
  const [deferred, setDeferred] = useState<InstallEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [ios, setIos] = useState(false);
  const [guide, setGuide] = useState(false);

  useEffect(() => {
    const nav = window.navigator as Navigator & { standalone?: boolean };
    const standalone = window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
    if (standalone || localStorage.getItem(DISMISS_KEY) === "1") return;
    const ua = nav.userAgent;
    const isIos = /iphone|ipad|ipod/i.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
    setIos(isIos);
    if (isIos) setVisible(true);
    const onPrompt = (e: Event) => { e.preventDefault(); setDeferred(e as InstallEvent); setVisible(true); };
    const onInstalled = () => { setVisible(false); setDeferred(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  if (!visible) return null;
  const dismiss = () => { localStorage.setItem(DISMISS_KEY, "1"); setVisible(false); setGuide(false); };
  const install = async () => {
    if (ios) { setGuide(true); return; }
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === "accepted") setVisible(false);
    setDeferred(null);
  };

  return <>
    <div className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-md items-center gap-2 rounded-lg border-2 border-accent bg-card p-3 shadow-lg">
      <p className="min-w-0 flex-1 text-sm">Instale o app na tela inicial.</p>
      <Button size="sm" onClick={() => void install()}><Download size={16}/>Instalar app</Button>
      <Button size="icon" variant="ghost" aria-label="Fechar" onClick={dismiss}><X size={16}/></Button>
    </div>
    {guide && <div role="dialog" aria-modal="true" aria-label="Como instalar no iPhone" className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 p-4 sm:items-center">
      <div className="w-full max-w-md space-y-4 rounded-lg border-2 border-accent bg-card p-5 shadow-lg">
        <h2 className="text-lg font-bold">Instalar no iPhone ou iPad</h2>
        <h3 className="text-sm font-bold">No Safari</h3>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>Toque em <strong>Compartilhar</strong> <Share size={14} className="inline align-text-bottom"/> na barra do Safari.</li>
          <li>Escolha <strong>"Adicionar à Tela de Início"</strong>.</li>
          <li>Toque em <strong>"Adicionar"</strong>.</li>
        </ol>
        <h3 className="text-sm font-bold">No Google Chrome</h3>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>Toque em <strong>Compartilhar</strong> <Share size={14} className="inline align-text-bottom"/> ao lado da barra de endereço (ou no menu <strong>···</strong>).</li>
          <li>Escolha <strong>"Adicionar à Tela de Início"</strong>.</li>
          <li>Toque em <strong>"Adicionar"</strong>.</li>
        </ol>
        <p className="text-xs text-muted-foreground">Requer iOS 16.4 ou mais recente.</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={dismiss}>Não mostrar mais</Button>
          <Button onClick={() => setGuide(false)}>Entendi</Button>
        </div>
      </div>
    </div>}
  </>;
}
