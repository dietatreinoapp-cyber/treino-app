import { TEMPLATE_BANK_ID } from "@/lib/workout";

/** PostgREST OR filter: own trainer sheets plus optional global template bank models. */
export function trainerOwnedSheetsOrFilter(trainerId: string): string {
  return `trainer_id.eq.${trainerId},and(student_id.eq.${TEMPLATE_BANK_ID},trainer_id.is.null)`;
}