import { z } from "zod";

const claimsSchema = z.object({
  email: z.string().trim().email().max(254),
  exp: z.number().int().positive().safe(),
  nonce: z.string().min(1).max(128),
});

function decodeBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid SSO");
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

// WebCrypto works in both Workers and tests; compare every byte of the MAC.
export async function validateNutritionSso(token: string, secret: string, nowSeconds: number) {
  if (!secret || token.length > 4096) throw new Error("Invalid SSO");
  const parts = token.split(".");
  const [payload, signature] = parts;
  if (parts.length !== 2 || !payload || !signature) throw new Error("Invalid SSO");
  const mac = decodeBase64Url(signature);
  if (mac.length !== 32) throw new Error("Invalid SSO");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
  let difference = 0;
  for (let i = 0; i < 32; i++) difference |= (expected[i] ?? 0) ^ (mac[i] ?? 0);
  if (difference !== 0) throw new Error("Invalid SSO");
  const claims = claimsSchema.parse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(decodeBase64Url(payload))));
  if (claims.exp <= nowSeconds || claims.exp > nowSeconds + 120) throw new Error("Invalid SSO");
  return { ...claims, email: claims.email.toLowerCase() };
}

const productionFrameAncestors =
  "'self' https://dietaetreino.app.br https://*.dietaetreino.app.br https://nutrition-hub-kit.lovable.app https://*.lovable.app";
const localFrameAncestors = "http://localhost:8080 http://localhost:8081 http://127.0.0.1:8080 http://127.0.0.1:8081";

/** Allow the nutrition app (prod + local Vite) to embed training sheets. */
export function nutritionFrameAncestorsDirective(): string {
  const extra = (typeof process !== "undefined" ? process.env["NUTRITION_FRAME_ANCESTORS"] : undefined)?.trim();
  const hosts = [productionFrameAncestors, localFrameAncestors, extra].filter(Boolean).join(" ");
  return `frame-ancestors ${hosts}`;
}

export const nutritionFrameAncestors = nutritionFrameAncestorsDirective();

export function allowNutritionFrame(response: Response): Response {
  const headers = new Headers(response.headers);
  const directives = (headers.get("Content-Security-Policy") ?? "").split(";").map(s => s.trim()).filter(s => s && !/^frame-ancestors\b/i.test(s));
  headers.set("Content-Security-Policy", [...directives, nutritionFrameAncestorsDirective()].join("; "));
  headers.delete("X-Frame-Options");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}