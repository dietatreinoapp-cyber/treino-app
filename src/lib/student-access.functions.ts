import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const changeStudentAccess = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({email:z.string().email(),enabled:z.boolean()}))
  .handler(async ({data,context}) => {
    const role = await context.supabase.rpc("is_trainer");
    if(role.error || role.data !== true) throw new Error("Administrator required");
    const email=data.email.trim().toLowerCase();
    const target=await context.supabase.from("student_access").select("user_id,active").eq("email",email).single();
    if(target.error) throw new Error("Student not found");
    const result=await context.supabase.rpc("manage_student_access",{student_email:email,enabled:data.enabled});
    if(result.error) throw new Error("Cannot change access");
    if(target.data.user_id) {
      const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
      const banned=await supabaseAdmin.auth.admin.updateUserById(target.data.user_id,{ban_duration:data.enabled ? "none" : "876000h"});
      if(banned.error) {
        await context.supabase.rpc("manage_student_access",{student_email:email,enabled:target.data.active});
        throw new Error("Cannot change login access");
      }
    }
    return {ok:true};
  });
export const removeStudent = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({email:z.string().email()}))
  .handler(async ({data,context}) => {
    const role = await context.supabase.rpc("is_trainer");
    if(role.error || role.data !== true) throw new Error("Administrator required");
    const removed=await context.supabase.rpc("remove_student",{student_email:data.email.trim().toLowerCase()});
    if(removed.error) throw new Error("Cannot remove student");
    if(removed.data) {
      const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
      await supabaseAdmin.auth.admin.updateUserById(removed.data,{ban_duration:"876000h"});
    }
    return {ok:true};
  });
