import { expect, it } from "vitest";
import { nutritionDeliveryQueue } from "./nutrition-delivery";

it("retains failed saved workout IDs across reopening without duplicating them", () => {
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
  const queue = nutritionDeliveryQueue("student", storage);
  queue.add("workout-unique"); queue.add("workout-unique");
  const reopened = nutritionDeliveryQueue("student", storage);
  expect(reopened.read()).toEqual(["workout-unique"]);
  expect(nutritionDeliveryQueue("another-student", storage).read()).toEqual([]);
  reopened.remove("workout-unique");
  expect(queue.read()).toEqual([]);
});