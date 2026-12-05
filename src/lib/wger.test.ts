import { describe, expect, it } from "vitest";
import { demoFromExerciseInfo, normalizeExerciseName, pickBestExerciseId, scoreExerciseName, findExerciseDemo } from "./wger";

describe("normalizeExerciseName", () => {
  it("strips accents punctuation and collapses spaces", () => {
    expect(normalizeExerciseName("  Supino Inclinado com Halteres. ")).toBe("supino inclinado com halteres");
    expect(normalizeExerciseName("Crucifixo — peito")).toBe("crucifixo peito");
  });
});

describe("scoreExerciseName / pickBestExerciseId", () => {
  const index = [
    { id: 537, names: ["Supino Inclinado com Halteres.", "Incline Dumbbell Press"] },
    { id: 75, names: ["Supino com halteres", "Dumbbell Bench Press"] },
    { id: 538, names: ["Supino inclinado com barra", "Incline Barbell Press"] },
    { id: 31, names: ["Isometria lateral com halteres"] },
  ];

  it("prefers the incline dumbbell variant for that query", () => {
    expect(pickBestExerciseId("supino inclinado com halteres", index)[0]).toBe(537);
  });

  it("scores exact normalized names highest", () => {
    expect(scoreExerciseName("Supino com halteres", "Supino com halteres")).toBeGreaterThan(
      scoreExerciseName("Supino com halteres", "Supino Inclinado com Halteres."),
    );
  });
});

describe("demoFromExerciseInfo", () => {
  it("returns null when there is no media", () => {
    expect(demoFromExerciseInfo({ id: 1, translations: [{ name: "X", language: 2 }], images: [], videos: [] })).toBeNull();
  });

  it("prefers portuguese name and keeps attribution", () => {
    const demo = demoFromExerciseInfo({
      id: 537,
      license: { short_name: "CC-BY-SA 3", url: "https://creativecommons.org/licenses/by-sa/3.0/deed.en" },
      license_author: "wger.de",
      images: [{ image: "https://wger.de/img.png", is_main: true }],
      videos: [{ video: "https://wger.de/vid.mp4", is_main: true }],
      translations: [
        { name: "Incline Dumbbell Press", language: 2, description: "<p>English</p>" },
        { name: "Supino Inclinado com Halteres.", language: 7, description: "<ol><li>Deite</li></ol>" },
      ],
    });
    expect(demo).toMatchObject({
      id: 537,
      name: "Supino Inclinado com Halteres.",
      videoUrl: "https://wger.de/vid.mp4",
      imageUrl: "https://wger.de/img.png",
      licenseName: "CC-BY-SA 3",
      author: "wger.de",
    });
    expect(demo?.description).toContain("Deite");
    expect(demo?.description).not.toContain("<li>");
  });
});

describe("findExerciseDemo", () => {
  it("walks ranked candidates until one has media", async () => {
    const storage = {
      store: "" as string,
      getItem() { return this.store || null; },
      setItem(_: string, value: string) { this.store = value; },
    };
    storage.setItem("wger-exercise-index-v1", JSON.stringify({
      fetchedAt: Date.now(),
      entries: [
        { id: 1, names: ["Supino inclinado com halteres"] },
        { id: 2, names: ["Supino com halteres"] },
      ],
    }));
    const demo = await findExerciseDemo("supino inclinado com halteres", {
      storage,
      fetchInfo: async (id) => id === 1
        ? { id: 1, translations: [{ name: "Sem midia", language: 7 }], images: [], videos: [] }
        : {
            id: 2,
            license: { short_name: "CC-BY-SA 4", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
            license_author: "author",
            translations: [{ name: "Supino com halteres", language: 7 }],
            images: [{ image: "https://wger.de/a.png", is_main: true }],
            videos: [],
          },
    });
    expect(demo?.id).toBe(2);
    expect(demo?.imageUrl).toBe("https://wger.de/a.png");
  });
});
