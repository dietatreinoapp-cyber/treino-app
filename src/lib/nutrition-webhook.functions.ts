import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { NUTRITION_WORKOUTS_WEBHOOK_URL } from "@/lib/partner-apps";

// Only identifiers cross the browser boundary; email and workout values are read
// from authenticated, persisted data, never from a caller-supplied payload.
export const sendCompletedWorkout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ sessionId: z.string().min(1).max(128), studentId: z.string().min(1).max(128).optional() }))
  .handler(async ({ data, context }) => {
    const token = process.env['NUTRITION_WEBHOOK_TOKEN'];
    if (!token) return { ok: false };
    const isOtherStudent = Boolean(data.studentId && data.studentId !== context.userId);
    let targetUserId = context.userId;
    let targetEmail: string;
    if (isOtherStudent && data.studentId) {
      const role = await context.supabase.rpc("is_trainer");
      if (role.error || role.data !== true) throw new Error("Administrator required");
      const student = await context.supabase.from("student_access").select("email").eq("user_id", data.studentId).maybeSingle();
      if (student.error || !student.data?.email) return { ok: false };
      targetUserId = data.studentId;
      targetEmail = student.data.email;
    } else {
      const account = await context.supabase.auth.getUser();
      if (account.error || account.data.user?.id !== context.userId || !account.data.user.email) {
        throw new Error("Authenticated student required");
      }
      targetEmail = account.data.user.email;
    }
    const result = await context.supabase.from("user_data").select("history").eq("user_id", targetUserId).maybeSingle();
    if (result.error || !Array.isArray(result.data?.history)) return { ok: false };
    const session = result.data.history.find(item => item !== null && typeof item === "object" && !Array.isArray(item) && item['id'] === data.sessionId);
    const { buildNutritionSessions } = await import("./nutrition-sync");
    const sessions = buildNutritionSessions([session]);
    if (!sessions.length) return { ok: false };
    // Keep the single-activity contract; mixed sessions use the same batch as history sync.
    const payload = sessions.length === 1
      ? { email: targetEmail, ...sessions[0] }
      : { email: targetEmail, sessions };
    try {
      const response = await fetch(NUTRITION_WORKOUTS_WEBHOOK_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });
      const ok = response.ok;
      // Never forward provider bodies (which may contain sensitive information).
      await response.body?.cancel();
      return { ok };
    } catch {
      return { ok: false };
    }
  });
// Sends the signed-in student's whole saved history in one call.
export const syncNutritionHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const token = process.env['NUTRITION_WEBHOOK_TOKEN'];
    if (!token) return { ok: false, count: 0 };
    const account = await context.supabase.auth.getUser();
    if (account.error || account.data.user?.id !== context.userId || !account.data.user.email) {
      throw new Error("Authenticated student required");
    }
    const result = await context.supabase.from("user_data").select("history").eq("user_id", context.userId).maybeSingle();
    if (result.error) return { ok: false, count: 0 };
    const { buildNutritionSessions } = await import("./nutrition-sync");
    const sessions = buildNutritionSessions(Array.isArray(result.data?.history) ? result.data.history : []);
    if (!sessions.length) return { ok: true, count: 0 };
    try {
      const response = await fetch(NUTRITION_WORKOUTS_WEBHOOK_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ email: account.data.user.email, sessions }),
        signal: AbortSignal.timeout(15000),
      });
      const ok = response.ok;
      await response.body?.cancel();
      return { ok, count: ok ? sessions.length : 0 };
    } catch {
      return { ok: false, count: 0 };
    }
  });
