import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const MAX_BODY_BYTES = 8192;
const PLATFORM_OWNER_EMAILS = new Set(["caio.correa.goulart@gmail.com", "jlgoulart@gmail.com"]);

const requestSchema = z.object({
  email: z.string().trim().email().max(254),
  full_name: z.string().trim().max(200).nullable().optional(),
  active: z.boolean(),
});

function webhookSecret(): string | undefined {
  return process.env["NUTRITION_WEBHOOK_TOKEN"] ?? process.env["WORKOUT_WEBHOOK_SECRET"];
}

async function authorizeWebhook(request: Request): Promise<boolean> {
  const secret = webhookSecret();
  if (!secret) return false;
  const match = /^Bearer ([^\s,]+)$/.exec(request.headers.get("authorization") ?? "");
  const token = match?.[1];
  if (!token) return false;
  const { timingSafeEqual } = await import("node:crypto");
  const provided = Buffer.from(token, "utf8");
  const expected = Buffer.from(secret, "utf8");
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}

export async function handleNutritionProfessionals(request: Request): Promise<Response> {
  const reply = (body: object, status: number) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });

  try {
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return reply({ error: "Access denied" }, 403);
    if (!webhookSecret()) return reply({ error: "Unavailable" }, 503);
    if (!(await authorizeWebhook(request))) return reply({ error: "Access denied" }, 403);

    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return reply({ error: "Access denied" }, 403);
    const parsed = requestSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return reply({ error: "Invalid request" }, 400);

    const email = parsed.data.email.toLowerCase();
    if (PLATFORM_OWNER_EMAILS.has(email) && !parsed.data.active) {
      return reply({ error: "Forbidden" }, 403);
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const upsertTrainer = await supabaseAdmin.from("approved_trainers").upsert({
      email,
      full_name: parsed.data.full_name?.trim() || null,
      active: parsed.data.active,
    });
    if (upsertTrainer.error) return reply({ error: "Failed to sync professional" }, 500);

    const link = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email });
    const user = link.data.user;
    if (link.error || !user?.email_confirmed_at || user.email?.trim().toLowerCase() !== email) {
      return reply({ ok: true, synced: true }, 200);
    }

    if (parsed.data.active) {
      const role = await supabaseAdmin.from("user_roles").upsert({ user_id: user.id, role: "admin" });
      if (role.error) return reply({ error: "Failed to sync professional" }, 500);
    } else {
      const access = await supabaseAdmin.from("student_access").select("email").eq("email", email).maybeSingle();
      if (access.error) return reply({ error: "Failed to sync professional" }, 500);
      if (access.data) {
        const role = await supabaseAdmin.from("user_roles").upsert({ user_id: user.id, role: "student" });
        if (role.error) return reply({ error: "Failed to sync professional" }, 500);
      } else {
        const role = await supabaseAdmin.from("user_roles").delete().eq("user_id", user.id);
        if (role.error) return reply({ error: "Failed to sync professional" }, 500);
      }
    }

    return reply({ ok: true, synced: true }, 200);
  } catch {
    return reply({ error: "Access denied" }, 403);
  }
}

export const Route = createFileRoute("/api/public/nutrition-professionals")({
  server: { handlers: { POST: ({ request }) => handleNutritionProfessionals(request) } },
});