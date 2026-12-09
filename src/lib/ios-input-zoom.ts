import { postTrainingEmbedZoomResetToParent } from "@/lib/training-embed-chrome";

function bumpViewportMeta(doc: Document) {
  const meta = doc.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta) return;
  const original = meta.content;
  const base = original.replace(/,?\s*maximum-scale=\d+(\.\d+)?/gi, "");
  meta.content = `${base}, maximum-scale=1`;
  window.setTimeout(() => {
    meta.content = original;
  }, 300);
}

/** Restaura o zoom da página após foco em inputs pequenos no iOS Safari (inclui reset no app pai do embed). */
export function resetIosInputZoom() {
  if (typeof window === "undefined") return;
  bumpViewportMeta(document);
  const { scrollX, scrollY } = window;
  window.scrollTo(scrollX, Math.max(0, scrollY - 1));
  window.scrollTo(scrollX, scrollY);
  postTrainingEmbedZoomResetToParent();
}

/** Ao focar, detecta fechamento do teclado (resize do visual viewport) e restaura o zoom. */
export function recoverIosInputZoomOnFocus(event: FocusEvent) {
  const target = event.currentTarget;
  if (!(target instanceof HTMLElement)) return;
  const viewport = window.visualViewport;
  if (!viewport) return;

  let baseline = viewport.height;
  const onViewportResize = () => {
    if (viewport.height > baseline + 80) {
      detach();
      resetIosInputZoom();
    }
    baseline = viewport.height;
  };
  const onBlur = () => {
    detach();
    resetIosInputZoom();
  };
  const detach = () => {
    viewport.removeEventListener("resize", onViewportResize);
    target.removeEventListener("blur", onBlur);
  };
  viewport.addEventListener("resize", onViewportResize);
  target.addEventListener("blur", onBlur);
}