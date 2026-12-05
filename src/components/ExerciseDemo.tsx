import { useEffect, useState } from "react";
import { Clapperboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { findExerciseDemo, type WgerDemo } from "@/lib/wger";

export function ExerciseDemoButton({ exerciseName }: { exerciseName: string }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demo, setDemo] = useState<WgerDemo | null>(null);
  const name = exerciseName.trim();

  useEffect(() => {
    if (!open || !name) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDemo(null);
    void findExerciseDemo(name)
      .then(result => {
        if (cancelled) return;
        if (!result) setError("Não encontrei demonstração para este exercício na base wger.");
        else setDemo(result);
      })
      .catch(() => {
        if (!cancelled) setError("Não foi possível carregar a demonstração agora. Tente de novo.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [open, name]);

  if (!name) return null;

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        className="mt-3 h-10 gap-2 text-xs"
        aria-label={`Ver demonstração de ${name}`}
        onClick={() => setOpen(true)}
      >
        <Clapperboard size={14} />
        Ver demonstração
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display pr-8">{demo?.name || name}</DialogTitle>
            <DialogDescription>
              Demonstração da base aberta wger (licença Creative Commons). Confira a execução e o crédito abaixo.
            </DialogDescription>
          </DialogHeader>
          {loading && <p className="text-sm text-muted-foreground">Buscando demonstração…</p>}
          {!loading && error && <p role="status" className="text-sm text-muted-foreground">{error}</p>}
          {!loading && demo && (
            <div className="space-y-3">
              {demo.videoUrl ? (
                <video
                  className="aspect-video w-full rounded-lg bg-black object-contain"
                  src={demo.videoUrl}
                  controls
                  playsInline
                  preload="metadata"
                  poster={demo.imageUrl ?? undefined}
                >
                  Seu navegador não reproduz este vídeo.
                </video>
              ) : demo.imageUrl ? (
                <img
                  src={demo.imageUrl}
                  alt={`Demonstração de ${demo.name}`}
                  className="max-h-80 w-full rounded-lg object-contain bg-secondary"
                />
              ) : null}
              {demo.description && (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{demo.description}</p>
              )}
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Fonte:{" "}
                <a className="underline underline-offset-2" href={demo.sourceUrl} target="_blank" rel="noreferrer">
                  wger.de
                </a>
                {" · "}Autor: {demo.author}
                {" · "}Licença:{" "}
                <a className="underline underline-offset-2" href={demo.licenseUrl} target="_blank" rel="noreferrer">
                  {demo.licenseName}
                </a>
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
