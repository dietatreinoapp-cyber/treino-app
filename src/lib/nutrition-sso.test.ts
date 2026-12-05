import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { allowNutritionFrame, validateNutritionSso } from "./nutrition-sso";

const fixtureKey = "test-only-sso-key";
const now = 1800000000;
async function signed(claims: object) {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const key = await webcrypto.subtle.importKey("raw", new TextEncoder().encode(fixtureKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await webcrypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return payload + "." + Buffer.from(signature).toString("base64url");
}
beforeEach(() => vi.stubGlobal("crypto", webcrypto));
afterEach(() => vi.unstubAllGlobals());
it("accepts signed claims with a two-minute validity and normalizes email", async () => {
  const token = await signed({ email: "STUDENT@example.test", exp: now + 120, nonce: "one-use" });
  expect(await validateNutritionSso(token, fixtureKey, now)).toEqual({ email: "student@example.test", exp: now + 120, nonce: "one-use" });
});
it("rejects a modified signature", async () => {
  const token = await signed({ email: "student@example.test", exp: now + 120, nonce: "one-use" });
  const [payload, signature] = token.split(".");
  if (!signature) throw new Error("Missing fixture signature");
  await expect(validateNutritionSso(`${payload}.${signature[0] === "A" ? "B" : "A"}${signature.slice(1)}`, fixtureKey, now)).rejects.toThrow();
});
it("rejects tokens at their Unix expiry", async () => {
  await expect(validateNutritionSso(await signed({ email: "student@example.test", exp: now, nonce: "one-use" }), fixtureKey, now)).rejects.toThrow();
});
it("rejects lifetimes longer than 120 seconds", async () => {
  await expect(validateNutritionSso(await signed({ email: "student@example.test", exp: now + 121, nonce: "one-use" }), fixtureKey, now)).rejects.toThrow();
});
it("requires a nonce", async () => {
  await expect(validateNutritionSso(await signed({ email: "student@example.test", exp: now + 120 }), fixtureKey, now)).rejects.toThrow();
});
it("restricts frame ancestors while preserving unrelated CSP directives", () => {
  const response = allowNutritionFrame(new Response("ok", { headers: { "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'", "X-Frame-Options": "DENY" } }));
  expect(response.headers.get("Content-Security-Policy")).toBe(
    "default-src 'self'; frame-ancestors 'self' https://dietaetreino.app.br https://*.dietaetreino.app.br https://nutrition-hub-kit.lovable.app https://*.lovable.app http://localhost:8080 http://localhost:8081 http://127.0.0.1:8080 http://127.0.0.1:8081",
  );
  expect(response.headers.has("X-Frame-Options")).toBe(false);
});