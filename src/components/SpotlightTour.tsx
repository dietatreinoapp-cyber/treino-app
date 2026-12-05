import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";

export type SpotlightStep = {
  title: string;
  description: string;
  tips?: string[];
  target?: string;
};

type Rect = { top: number; left: number; width: number; height: number };

function readTarget(selector?: string): Rect | null {
  if (!selector || typeof document === "undefined") return null;
  const el = document.querySelector(selector);
  if (!el) return null;
  el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  const fresh = el.getBoundingClientRect();
  if (fresh.width < 2 && fresh.height < 2) return null;
  const pad = 8;
  return {
    top: Math.max(8, fresh.top - pad),
    left: Math.max(8, fresh.left - pad),
    width: Math.min(window.innerWidth - 16, fresh.width + pad * 2),
    height: Math.min(window.innerHeight - 16, fresh.height + pad * 2),
  };
}

export function SpotlightTour({
  open,
  step,
  stepIndex,
  stepCount,
  onClose,
  onPrev,
  onNext,
  onJump,
}: {
  open: boolean;
  step: SpotlightStep;
  stepIndex: number;
  stepCount: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onJump: (index: number) => void;
  footerStart?: ReactNode;
}) {
  const [rect, setRect] = useState<Rect | null>(null);
  const last = stepIndex === stepCount - 1;

  useLayoutEffect(() => {
    if (!open) return;
    const sync = () => setRect(readTarget(step.target ? `[data-tour="${step.target}"]` : undefined));
    const timer = window.setTimeout(sync, 80);
    window.addEventListener("resize", sync);
    window.addEventListener("scroll", sync, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", sync);
      window.removeEventListener("scroll", sync, true);
    };
  }, [open, step.target, stepIndex]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  const cardTop = rect
    ? Math.min(window.innerHeight - 280, rect.top + rect.height + 12)
    : Math.max(24, window.innerHeight * 0.2);
  const preferAbove = rect && rect.top + rect.height + 260 > window.innerHeight && rect.top > 220;
  const finalTop = preferAbove ? Math.max(16, rect!.top - 220) : cardTop;

  return createPortal(
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-labelledby="workout-spotlight-title">
      <div className="absolute inset-0 bg-black/55" onClick={onClose} aria-hidden />
      {rect && (
        <div
          aria-hidden
          className="pointer-events-none absolute z-[81] rounded-2xl ring-2 ring-accent ring-offset-2 ring-offset-transparent"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
          }}
        />
      )}
      <div
        className={`absolute z-[82] mx-4 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border/60 bg-card p-4 shadow-xl ${!rect ? "left-1/2 -translate-x-1/2" : ""}`}
        style={rect ? { top: finalTop, left: Math.min(Math.max(16, rect.left), window.innerWidth - 360) } : { top: finalTop }}
      >
        <p className="text-xs text-muted-foreground">
          Passo {stepIndex + 1} de {stepCount}
        </p>
        <h2 id="workout-spotlight-title" className="mt-1 font-display text-xl leading-snug tracking-normal">
          {step.title}
        </h2>
        <p className="mt-2 text-base text-foreground/80">{step.description}</p>
        {!!step.tips?.length && (
          <ul className="mt-3 space-y-2 rounded-lg bg-muted/50 p-3 text-left text-sm">
            {step.tips.map((tip) => (
              <li key={tip}>• {tip}</li>
            ))}
          </ul>
        )}
        {!rect && step.target && (
          <p className="mt-2 text-xs text-muted-foreground">
            O destaque aparece quando o controle estiver visível nesta tela.
          </p>
        )}
        <nav aria-label="Passos do tutorial" className="mt-3 flex items-center justify-center gap-1.5">
          {Array.from({ length: stepCount }, (_, index) => (
            <Button
              key={index}
              variant="workout"
              size="content"
              className="flex size-7 items-center justify-center rounded-md"
              aria-label={`Passo ${index + 1}`}
              aria-current={stepIndex === index ? "step" : undefined}
              onClick={() => onJump(index)}
            >
              <span className={`h-2 rounded-full transition-all ${stepIndex === index ? "w-6 bg-primary" : "w-2 bg-muted-foreground/30"}`} />
            </Button>
          ))}
        </nav>
        <div className="mt-3 flex w-full gap-2">
          <Button variant={stepIndex === 0 ? "ghost" : "outline"} className="h-11 flex-1" onClick={() => (stepIndex === 0 ? onClose() : onPrev())}>
            {stepIndex === 0 ? "Pular" : "Voltar"}
          </Button>
          <Button className="h-11 flex-1" onClick={() => (last ? onClose() : onNext())}>
            {last ? "Começar" : "Próximo"}
          </Button>
        </div>
        {stepIndex > 0 && (
          <Button variant="ghost" size="sm" className="mt-1 w-full text-muted-foreground" onClick={onClose}>
            Pular
          </Button>
        )}
      </div>
    </div>,
    document.body,
  );
}
