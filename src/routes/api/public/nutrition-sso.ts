import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { validateNutritionSso } from "@/lib/nutrition-sso";

export async function handleNutritionSso(request: Request): Promise<Response> {
  const reply = (body: object, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  // Never echo tokens, identities, or provider errors.
  try {
    if (Number(request.headers.get("content-length") ?? 0) > 8192) return reply({ error: "Access denied" }, 403);
    const raw = await request.text();
    if (raw.length > 8192) return reply({ error: "Access denied" }, 403);
    const { token } = z.object({ token: z.string().min(1).max(4096) }).parse(JSON.parse(raw));
    const secret = process.env['NUTRITION_WEBHOOK_TOKEN'];
    if (!secret) return reply({ error: "Unavailable" }, 503);
    const claims = await validateNutritionSso(token, secret, Date.now() / 1000);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Unique insert in the database serializes simultaneous replay attempts.
    const consumed = await supabaseAdmin.rpc("consume_nutrition_sso_nonce", { sso_nonce: claims.nonce, sso_exp: claims.exp });
    if (consumed.error || consumed.data !== true) return reply({ error: "Access denied" }, 403);
    // Generating a magic link does not send email or create an account; it resolves the existing identity.
    const link = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email: claims.email });
    const user = link.data.user;
    if (link.error || !user?.email_confirmed_at || user.email?.trim().toLowerCase() !== claims.email || !link.data.properties?.hashed_token) {
      return reply({ error: "Access denied" }, 403);
    }
    const role = await supabaseAdmin.from("user_roles").select("role").eq("user_id", user.id).maybeSingle();
    if (role.error) return reply({ error: "Access denied" }, 403);
    // Trainer authorization comes exclusively from the protected role table, never an email allowlist.
    if (role.data?.role !== "admin") {
      const access = await supabaseAdmin.from("student_access").select("user_id,active").eq("email", claims.email).maybeSingle();
      if (access.error || !access.data?.active || access.data.user_id !== user.id) return reply({ error: "Access denied" }, 403);
    }
    return reply({ hashed_token: link.data.properties.hashed_token }, 200);
  } catch {
    return reply({ error: "Access denied" }, 403);
  }
}

export const Route = createFileRoute("/api/public/nutrition-sso")({
  server: { handlers: { POST: ({ request }) => handleNutritionSso(request) } },
});