import {afterEach,expect,it,vi} from "vitest";
const {rpc,single,ban}=vi.hoisted(() => ({rpc:vi.fn(),single:vi.fn(),ban:vi.fn()}));
vi.mock("@/integrations/supabase/auth-middleware",() => ({requireSupabaseAuth:{}}));
vi.mock("@tanstack/react-start",() => ({createServerFn:() => ({middleware:() => ({inputValidator:() => ({handler:(handler:Function) => (input:unknown) => handler({data:input,context:{supabase:{rpc,from:() => ({select:() => ({eq:() => ({single})})})}}})})})})}));
vi.mock("@/integrations/supabase/client.server",() => ({supabaseAdmin:{auth:{admin:{updateUserById:ban}}}}));
import {changeStudentAccess} from "./student-access.functions";
const call=changeStudentAccess as unknown as (input:{email:string;enabled:boolean})=>Promise<unknown>;
afterEach(() => vi.resetAllMocks());
it("bans only the selected student's account",async () => {
  rpc.mockResolvedValueOnce({data:true,error:null}).mockResolvedValue({error:null});single.mockResolvedValue({data:{user_id:"selected-student",active:true},error:null});ban.mockResolvedValue({error:null});
  await call({email:"one@example.test",enabled:false});
  expect(ban).toHaveBeenCalledExactlyOnceWith("selected-student",{ban_duration:"876000h"});
  expect(rpc).toHaveBeenLastCalledWith("manage_student_access",{student_email:"one@example.test",enabled:false});
});
it("unbans the selected student when access is activated",async () => {
  rpc.mockResolvedValueOnce({data:true,error:null}).mockResolvedValue({error:null});single.mockResolvedValue({data:{user_id:"selected-student",active:false},error:null});ban.mockResolvedValue({error:null});
  await call({email:"one@example.test",enabled:true});
  expect(ban).toHaveBeenCalledExactlyOnceWith("selected-student",{ban_duration:"none"});
});
it("rejects login administration by a student",async () => {
  rpc.mockResolvedValue({data:false,error:null});
  await expect(call({email:"one@example.test",enabled:false})).rejects.toThrow("Administrator required");
  expect(ban).not.toHaveBeenCalled();
});