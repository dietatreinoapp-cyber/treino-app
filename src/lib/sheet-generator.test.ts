import { describe, expect, it } from "vitest";
import { parseGeneratedSheetPayload } from "@/lib/sheet-generator";

describe("parseGeneratedSheetPayload", () => {
  it("normaliza dias, grupos musculares, limites de séries/reps e diretrizes", () => {
    const parsed = parseGeneratedSheetPayload({
      name: "Protocolo Fullbody Ciência 2026",
      cardioGoalMinutes: 150,
      days: [
        {
          label: "A",
          title: "Fullbody A",
          focus: "Peito, Costas e Quadríceps",
          cardioOnly: false,
          cardioGuidance: "",
          exercises: [
            { name: "Supino inclinado", group: "peito", sets: 3, reps: 8, rir: "1-2", note: "Pausa 2 min", guidance: "Descer controlado" },
            { name: "Agachamento livre", group: "quadriceps", sets: 99, reps: 0, rir: "2", note: "", guidance: "" },
          ],
        },
        {
          label: "Cardio",
          title: "Aeróbio Zona 2",
          focus: "Recuperação ativa",
          cardioOnly: true,
          cardioGuidance: "40 min esteira inclinada",
          exercises: [],
        },
      ],
      guidelines: [
        { title: "Sobrecarga progressiva", description: "Aumente 2,5 kg ao atingir o topo da faixa." },
        { title: "", description: "" },
      ],
    });

    expect(parsed.name).toBe("Protocolo Fullbody Ciência 2026");
    expect(parsed.cardioGoalMinutes).toBe(150);
    expect(parsed.days).toHaveLength(2);
    expect(parsed.days[0]?.id).toBe("A");
    expect(parsed.days[0]?.exercises[0]?.group).toBe("Peito");
    expect(parsed.days[0]?.exercises[0]?.guidance).toBe("Descer controlado");
    expect(parsed.days[0]?.exercises[1]?.group).toBe("Quadríceps");
    expect(parsed.days[0]?.exercises[1]?.sets).toBe(12);
    expect(parsed.days[0]?.exercises[1]?.reps).toBe(1);
    expect(parsed.days[1]?.id).toBe("B");
    expect(parsed.days[1]?.cardioOnly).toBe(true);
    expect(parsed.days[1]?.cardioGuidance).toBe("40 min esteira inclinada");
    expect(parsed.guidelines).toEqual([["Sobrecarga progressiva", "Aumente 2,5 kg ao atingir o topo da faixa."]]);
  });

  it("falha quando não há dias ou exercícios válidos", () => {
    expect(() => parseGeneratedSheetPayload({ name: "Vazia", days: [] })).toThrow(/Não foi possível identificar/);
  });

  it("vincula exercícios consecutivos marcados como bi-set", () => {
    const parsed = parseGeneratedSheetPayload({
      name: "Treino Bi-set",
      days: [{
        label: "A",
        title: "Treino A",
        focus: "Peito",
        exercises: [
          { name: "Supino reto", group: "Peito", sets: 3, reps: 10, biset: "bs1" },
          { name: "Crucifixo", group: "Peito", sets: 3, reps: 12, biset: "bs1" },
          { name: "Tríceps corda", group: "Tríceps", sets: 3, reps: 12, biset: "" },
        ],
      }],
    });
    const exs = parsed.days[0]?.exercises ?? [];
    expect(exs[0]?.biset).toBeTruthy();
    expect(exs[0]?.biset).toBe(exs[1]?.biset);
    expect(exs[2]?.biset).toBeUndefined();
  });
});