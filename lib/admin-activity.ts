import { createAdminClient } from "@/lib/supabase/admin";

export type AdminActivity =
  | "created"
  | "status_changed"
  | "payment_status_changed"
  | "moved_to_trash"
  | "restored"
  | "permanently_deleted";

type LogActivityParams = {
  actorUserId?: string | null;
  orderId?: string | null;
  orderNumber?: number | null;
  action: AdminActivity;
  details?: Record<string, unknown>;
};

export async function logAdminActivity({
  actorUserId = null,
  orderId = null,
  orderNumber = null,
  action,
  details = {},
}: LogActivityParams) {
  try {
    const supabase = createAdminClient();

    const { error } = await supabase
      .from("store_admin_activity_log")
      .insert({
        actor_user_id: actorUserId,
        order_id: orderId,
        order_number: orderNumber,
        action,
        details,
      });

    if (error) {
      console.error("Error guardando actividad:", error);
    }
  } catch (error) {
    console.error("No se pudo guardar la actividad:", error);
  }
}