import { createFileRoute } from "@tanstack/react-router";
import { AuthGate } from "@/components/AuthGate";
import { WorkoutExperience } from "@/components/WorkoutExperience";
import { useEffect, useState } from "react";

function readEmbedParams() {
  if (typeof window === "undefined") return { embedded: false, trainer: false };
  const params = new URLSearchParams(window.location.search);
  return { embedded: params.get("embed") === "1", trainer: params.get("trainer") === "1" };
}

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Caio Correa Goulart | Diário de treino" },
      { name: "description", content: "Fichas individuais de musculação, orientações do treinador e registro de cargas e repetições com histórico e volume semanal." },
      { property: "og:title", content: "Caio Correa Goulart | Diário de treino" },
      { property: "og:description", content: "Acompanhe seus treinos, registros por série e evolução com fichas individuais do treinador." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  ssr: false,
  component: WorkoutPage,
});

function WorkoutPage() {
  const [{ embedded, trainer }] = useState(readEmbedParams);
  useEffect(() => {
    document.documentElement.classList.toggle("embed-mode", embedded);
    if (!embedded) return () => document.documentElement.classList.remove("embed-mode");
    const resetScroll = () => {
      document.documentElement.scrollLeft = 0;
      document.body.scrollLeft = 0;
    };
    resetScroll();
    window.addEventListener("resize", resetScroll);
    return () => {
      window.removeEventListener("resize", resetScroll);
      document.documentElement.classList.remove("embed-mode");
    };
  }, [embedded]);
  return (
    <AuthGate>
      {u => embedded ? (
        <div className="workout-embed-root workout-embed-bound min-h-full w-full max-w-full min-w-0">
          <WorkoutExperience key={u.id} userId={u.id} email={u.email ?? ""} embedded={embedded} trainer={trainer} />
        </div>
      ) : (
        <WorkoutExperience key={u.id} userId={u.id} email={u.email ?? ""} embedded={embedded} trainer={trainer} />
      )}
    </AuthGate>
  );
}