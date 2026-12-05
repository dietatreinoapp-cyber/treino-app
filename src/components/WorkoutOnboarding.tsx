import { useEffect, useState, type ReactNode } from "react";
import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SpotlightTour, type SpotlightStep } from "@/components/SpotlightTour";

export const workoutOnboardingKey = (userId: string) => `ccg-workout-onboarding-v1:${userId}`;
const dismissedUsers = new Set<string>();

const steps: SpotlightStep[] = [
  {
    title: "Bem-vindo(a) ao seu diário de treino!",
    description: "Sua ficha, suas cargas e sua evolução, juntas em um só lugar.",
    tips: ["Siga as fichas preparadas pelo seu treinador.", "Acompanhe no Histórico o que fez em cada treino."],
  },
  {
    title: "Fichas e divisão do treino",
    description: "Selecione sua ficha e o dia de treino: A, B, C…",
    target: "workout-day-select",
    tips: ["Confira o foco muscular do dia e os exercícios prescritos.", "Leia as orientações dos exercícios e a aba Diretrizes antes de começar."],
  },
  {
    title: "Hora de iniciar",
    description: "Toque em “Iniciar treino” para começar sua sessão.",
    target: "workout-start",
    tips: ["O preenchimento das séries e o cronômetro de descanso ficam disponíveis.", "Use os botões de descanso entre as séries. O tempo do treino é acompanhado na tela."],
  },
  {
    title: "Registre séries e cargas",
    description: "Toque no exercício para abrir e preencher cada série.",
    target: "workout-exercise",
    tips: ["Informe a carga em quilos e as repetições que realmente fez.", "A indicação “última vez” lembra sua carga e suas repetições anteriores para acompanhar a progressão.", "No card aberto, o botão 📈 mostra a evolução da carga."],
  },
  {
    title: "Seu cardio também conta",
    description: "Registre o cardio pós-treino ou uma sessão só de cardio.",
    target: "workout-cardio",
    tips: ["Escolha a modalidade e informe o tempo em minutos e a distância, se souber.", "Anote velocidade e inclinação no campo Observação, quando fizer sentido.", "Para cardio avulso, toque em “Registrar apenas cardio” ou “Iniciar cardio”."],
  },
  {
    title: "Finalize e siga com o seu dia",
    description: "Toque em “Finalizar treino” ou “Salvar cardio” para guardar sua sessão.",
    target: "workout-finish",
    tips: ["A atividade salva é enviada automaticamente ao app de nutrição para o cálculo de calorias, sem sincronização manual.", "Se o envio falhar, o app tenta novamente ao reabrir. Na nutrição, use o mesmo e-mail e mantenha seu peso cadastrado."],
  },
  {
    title: "Tudo pronto!",
    description: "Constância e progressão fazem a diferença. Um treino de cada vez, no seu ritmo.",
    tips: ["Respeite as orientações do seu treinador e comemore sua evolução.", "Sempre que precisar, reveja este tutorial em “Como usar o app”."],
  },
];

/** Completion is device- and account-scoped; tutorial never changes workout drafts. */
export function WorkoutOnboarding({ userId, embedded = false, children }: { userId: string; embedded?: boolean; children?: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(workoutOnboardingKey(userId)) === "1";
    } catch {
      seen = dismissedUsers.has(userId);
    }
    if (!seen) {
      try {
        seen = sessionStorage.getItem(workoutOnboardingKey(userId)) === "1";
      } catch {
        /* Ignore restricted session storage. */
      }
    }
    setStep(0);
    setOpen(!embedded && !seen);
    setReady(true);
  }, [userId, embedded]);

  const close = () => {
    dismissedUsers.add(userId);
    try {
      localStorage.setItem(workoutOnboardingKey(userId), "1");
    } catch {
      /* Closing must not depend on storage availability. */
    }
    try {
      sessionStorage.setItem(workoutOnboardingKey(userId), "1");
    } catch {
      /* Ignore restricted session storage. */
    }
    setOpen(false);
  };
  const current = steps[step] ?? steps[0]!;
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground"
        onClick={() => {
          setStep(0);
          setOpen(true);
        }}
      >
        <CircleHelp />
        Como usar o app
      </Button>
      <SpotlightTour
        open={open}
        step={current}
        stepIndex={step}
        stepCount={steps.length}
        onClose={close}
        onPrev={() => setStep((value) => Math.max(0, value - 1))}
        onNext={() => setStep((value) => Math.min(steps.length - 1, value + 1))}
        onJump={setStep}
      />
      {ready && children}
    </>
  );
}
