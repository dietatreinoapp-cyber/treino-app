import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";
import { validateNutritionSso } from "@/lib/nutrition-sso";
import { newId, normalizeBisets, normalizeMuscleGroup, TEMPLATE_BANK_ID, type Day, type Exercise } from "@/lib/workout";

async function ensureTrainerStudentAccess(
  supabaseAdmin: Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"],
  trainerId: string,
  studentEmail: string,
): Promise<{ ok: true; userId: string | null } | { ok: false; status: number; error: string }> {
  const email = studentEmail.toLowerCase();
  const access = await supabaseAdmin.from("student_access").select("user_id,trainer_id").eq("email", email).maybeSingle();
  if (access.error) return { ok: false, status: 500, error: "Failed to locate student" };

  if (access.data) {
    const owner = access.data.trainer_id;
    if (owner && owner !== trainerId) return { ok: false, status: 403, error: "Access denied" };
    if (!owner) {
      const claim = await supabaseAdmin.from("student_access").update({ trainer_id: trainerId }).eq("email", email);
      if (claim.error) return { ok: false, status: 500, error: "Failed to locate student" };
    }
    return { ok: true, userId: access.data.user_id };
  }

  const studentLink = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email });
  const studentUser = studentLink.data.user;
  const userId =
    !studentLink.error && studentUser?.email?.trim().toLowerCase() === email ? studentUser.id : null;

  const enrolled = await supabaseAdmin.from("student_access").insert({
    email,
    user_id: userId,
    trainer_id: trainerId,
  });
  if (enrolled.error) return { ok: false, status: 500, error: "Failed to enroll student" };
  return { ok: true, userId };
}

const MAX_BODY_BYTES = 262_144;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const exerciseInputSchema = z.object({
  id: z.string().trim().min(1).max(64).optional(),
  name: z.string().trim().min(1).max(160),
  group: z.string().trim().max(60).optional(),
  muscle_group: z.string().trim().max(60).optional(),
  sets: z.coerce.number().int().min(1).max(20).default(3),
  reps: z.coerce.number().int().min(1).max(200).default(10),
  rir: z.string().trim().max(40).optional().default(""),
  note: z.string().trim().max(500).optional().default(""),
  guidance: z.string().trim().max(500).optional(),
  biset: z.string().trim().max(64).nullable().optional(),
  targets: z.array(z.string().trim().max(40)).max(20).optional(),
  alternative: z.object({
    name: z.string().trim().min(1).max(160),
    group: z.string().trim().max(60).optional(),
  }).optional(),
});

const dayInputSchema = z.object({
  id: z.string().trim().min(1).max(32).optional(),
  label: z.string().trim().max(24).optional(),
  weekday: z.string().trim().max(40).optional(),
  title: z.string().trim().max(100).optional(),
  subtitle: z.string().trim().max(120).optional(),
  focus: z.string().trim().max(160).optional().default(""),
  cardioOnly: z.boolean().optional(),
  cardioGuidance: z.string().trim().max(500).optional(),
  exercises: z.array(exerciseInputSchema).max(40).optional().default([]),
});

const guidelineInputSchema = z.union([
  z.tuple([z.string().trim().max(160), z.string().trim().max(2000)]),
  z.object({ title: z.string().trim().max(160).optional().default("Diretriz"), description: z.string().trim().max(2000).optional().default("") }),
]);

const saveSheetPayloadSchema = z.object({
  name: z.string().trim().min(1).max(120),
  student_email: z.string().trim().email().max(254),
  starts_on: z.string().regex(DATE_RE).nullable().optional(),
  ends_on: z.string().regex(DATE_RE).nullable().optional(),
  cardio_goal_minutes: z.coerce.number().int().min(0).max(2000).nullable().optional(),
  guidelines: z.array(guidelineInputSchema).max(30).nullable().optional(),
  plan: z.array(dayInputSchema).min(1).max(14).optional(),
  days: z.array(dayInputSchema).min(1).max(14).optional(),
  active: z.boolean().optional().default(true),
}).refine(d => Boolean(d.plan?.length || d.days?.length), { message: "plan or days required" });

const requestSchema = z.discriminatedUnion("action", [
  z.object({ token: z.string().min(1).max(4096), action: z.literal("list_exercises") }),
  z.object({ token: z.string().min(1).max(4096), action: z.literal("list_sheets"), student_email: z.string().trim().email().max(254).optional() }),
  z.object({ token: z.string().min(1).max(4096), action: z.literal("save_sheet"), sheet: saveSheetPayloadSchema.optional() }).passthrough(),
]);

function normalizeDays(rawDays: z.infer<typeof dayInputSchema>[]): Day[] {
  return rawDays.map((item, idx) => {
    const id = item.id || (idx < LETTERS.length ? LETTERS[idx]! : `D${idx + 1}`);
    const label = item.label || id;
    const bisetIds = new Map<string, string>();
    const exercises: Exercise[] = item.cardioOnly ? [] : item.exercises.map(ex => {
      const rawBiset = ex.biset?.trim() || "";
      const biset = rawBiset ? (bisetIds.get(rawBiset) ?? (() => { const bid = newId(); bisetIds.set(rawBiset, bid); return bid; })()) : undefined;
      const group = normalizeMuscleGroup(ex.group || ex.muscle_group || "Peito");
      return {
        id: ex.id || newId(),
        name: ex.name,
        group,
        sets: ex.sets,
        reps: ex.reps,
        rir: ex.rir,
        note: ex.note,
        ...(ex.guidance ? { guidance: ex.guidance } : {}),
        ...(ex.targets?.length ? { targets: ex.targets } : {}),
        ...(ex.alternative ? { alternative: { name: ex.alternative.name, group: normalizeMuscleGroup(ex.alternative.group || group) } } : {}),
        ...(biset ? { biset } : {}),
      };
    });
    return {
      id,
      label,
      weekday: item.weekday || `Dia ${idx + 1}`,
      title: item.title || `Treino ${label}`,
      focus: item.focus,
      exercises: normalizeBisets(exercises),
      ...(item.subtitle ? { subtitle: item.subtitle } : {}),
      ...(item.cardioOnly ? { cardioOnly: true } : {}),
      ...(item.cardioGuidance ? { cardioGuidance: item.cardioGuidance } : {}),
    };
  });
}

function normalizeGuidelines(raw: z.infer<typeof guidelineInputSchema>[] | null | undefined): string[][] | null {
  if (!raw) return null;
  const items: string[][] = [];
  for (const g of raw) {
    if (Array.isArray(g)) {
      if (g[0] || g[1]) items.push([g[0] || "Diretriz", g[1]]);
    } else if (g.title || g.description) {
      items.push([g.title || "Diretriz", g.description]);
    }
  }
  return items.length ? items : null;
}

function summarizeDays(plan: Json) {
  if (!Array.isArray(plan)) return [];
  return plan.map((item, idx) => {
    const d = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const exercises = Array.isArray(d["exercises"]) ? d["exercises"] : [];
    const id = typeof d["id"] === "string" ? d["id"] : `D${idx + 1}`;
    return {
      id,
      label: typeof d["label"] === "string" ? d["label"] : id,
      title: typeof d["title"] === "string" ? d["title"] : `Treino ${id}`,
      focus: typeof d["focus"] === "string" ? d["focus"] : "",
      exercises_count: exercises.length,
      cardio_only: d["cardioOnly"] === true,
    };
  });
}

export async function handleNutritionTraining(request: Request): Promise<Response> {
  const reply = (body: object, status: number) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });

  try {
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return reply({ error: "Payload too large" }, 413);
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return reply({ error: "Payload too large" }, 413);

    const parsedJson = JSON.parse(raw) as unknown;
    const parsed = requestSchema.safeParse(parsedJson);
    if (!parsed.success) return reply({ error: "Invalid request" }, 400);

    const secret = process.env["NUTRITION_WEBHOOK_TOKEN"];
    if (!secret) return reply({ error: "Unavailable" }, 503);

    const claims = await validateNutritionSso(parsed.data.token, secret, Date.now() / 1000);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const consumed = await supabaseAdmin.rpc("consume_nutrition_sso_nonce", { sso_nonce: claims.nonce, sso_exp: claims.exp });
    if (consumed.error || consumed.data !== true) return reply({ error: "Access denied" }, 403);

    // Verify requester is a confirmed trainer/admin via user_roles.
    const link = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email: claims.email });
    const requester = link.data.user;
    if (link.error || !requester?.email_confirmed_at || requester.email?.trim().toLowerCase() !== claims.email) {
      return reply({ error: "Access denied" }, 403);
    }
    const role = await supabaseAdmin.from("user_roles").select("role").eq("user_id", requester.id).maybeSingle();
    if (role.error || role.data?.role !== "admin") return reply({ error: "Access denied" }, 403);

    if (parsed.data.action === "list_exercises") {
      const { data, error } = await supabaseAdmin
        .from("exercise_library")
        .select("id,name,muscle_group")
        .order("name", { ascending: true });
      if (error) return reply({ error: "Failed to load exercises" }, 500);
      return reply({ exercises: data ?? [] }, 200);
    }

    const trainerId = requester.id;

    if (parsed.data.action === "list_sheets") {
      const filterEmail = parsed.data.student_email?.toLowerCase();
      const accessRes = await supabaseAdmin.from("student_access").select("email,user_id").eq("trainer_id", trainerId);
      if (accessRes.error) return reply({ error: "Failed to load students" }, 500);
      const emailByUserId = new Map<string, string>();
      let filterUserId: string | null = null;
      for (const row of accessRes.data ?? []) {
        if (row.user_id) {
          emailByUserId.set(row.user_id, row.email);
          if (filterEmail && row.email.toLowerCase() === filterEmail) filterUserId = row.user_id;
        }
      }
      if (filterEmail && !filterUserId) return reply({ sheets: [] }, 200);

      let query = supabaseAdmin
        .from("training_sheets")
        .select("id,name,student_id,starts_on,ends_on,active,created_at,plan")
        .or(`trainer_id.eq.${trainerId},and(student_id.eq.${TEMPLATE_BANK_ID},trainer_id.is.null)`)
        .order("created_at", { ascending: false });
      if (filterUserId) query = query.eq("student_id", filterUserId);
      const sheetsRes = await query;
      if (sheetsRes.error) return reply({ error: "Failed to load sheets" }, 500);

      const sheets = (sheetsRes.data ?? []).map(s => ({
        id: s.id,
        name: s.name,
        student_email: emailByUserId.get(s.student_id) ?? null,
        starts_on: s.starts_on,
        ends_on: s.ends_on,
        active: s.active,
        created_at: s.created_at,
        days_summary: summarizeDays(s.plan),
      }));
      return reply({ sheets }, 200);
    }

    // action === "save_sheet"
    const rawSheet = parsed.data.sheet ?? parsedJson;
    const sheetParsed = saveSheetPayloadSchema.safeParse(rawSheet);
    if (!sheetParsed.success) return reply({ error: "Invalid sheet payload" }, 400);

    const payload = sheetParsed.data;
    const studentEmail = payload.student_email.toLowerCase();
    const enrolled = await ensureTrainerStudentAccess(supabaseAdmin, trainerId, studentEmail);
    if (!enrolled.ok) return reply({ error: enrolled.error }, enrolled.status);

    let studentId = enrolled.userId;
    if (!studentId) {
      const studentLink = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email: studentEmail });
      const studentUser = studentLink.data.user;
      if (!studentLink.error && studentUser?.email?.trim().toLowerCase() === studentEmail) {
        studentId = studentUser.id;
        await supabaseAdmin.from("student_access").update({ user_id: studentId }).eq("email", studentEmail).eq("trainer_id", trainerId);
      }
    }
    if (!studentId) return reply({ error: "Student not found" }, 404);

    const normalizedPlan = normalizeDays(payload.plan ?? payload.days ?? []);
    const normalizedGuidelines = normalizeGuidelines(payload.guidelines);

    const insertRes = await supabaseAdmin
      .from("training_sheets")
      .insert({
        student_id: studentId,
        trainer_id: trainerId,
        name: payload.name,
        plan: normalizedPlan as unknown as Json,
        active: payload.active,
        starts_on: payload.starts_on ?? null,
        ends_on: payload.ends_on ?? null,
        cardio_goal_minutes: payload.cardio_goal_minutes ?? null,
        guidelines: normalizedGuidelines as unknown as Json,
      })
      .select("id,name,active,starts_on,ends_on,created_at")
      .single();

    // Insert first: a failed write must never leave the student without a sheet.
    if (insertRes.error || !insertRes.data) return reply({ error: "Failed to save sheet" }, 500);

    let deactivationFailed = false;
    if (payload.active) {
      const deactivate = await supabaseAdmin
        .from("training_sheets")
        .update({ active: false })
        .eq("student_id", studentId)
        .eq("trainer_id", trainerId)
        .eq("active", true)
        .neq("id", insertRes.data.id);
      deactivationFailed = Boolean(deactivate.error);
    }

    return reply({
      ok: true,
      id: insertRes.data.id,
      ...(deactivationFailed ? { warning: "Failed to deactivate previous sheet" } : {}),
      sheet: {
        id: insertRes.data.id,
        name: insertRes.data.name,
        student_email: studentEmail,
        active: insertRes.data.active,
        starts_on: insertRes.data.starts_on,
        ends_on: insertRes.data.ends_on,
        created_at: insertRes.data.created_at,
      },
    }, 200);
  } catch {
    return reply({ error: "Access denied" }, 403);
  }
}

export const Route = createFileRoute("/api/public/nutrition-training")({
  server: { handlers: { POST: ({ request }) => handleNutritionTraining(request) } },
});