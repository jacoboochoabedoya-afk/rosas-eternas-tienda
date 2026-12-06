import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

type Activity = {
  id: string;
  actor_user_id: string | null;
  order_id: string | null;
  order_number: number | null;
  action: string;
  details: Record<string, unknown> | null;
  created_at: string;
};

const STATUS_LABELS: Record<string, string> = {
  received: "Recibido",
  confirmed: "Confirmado",
  in_preparation: "En preparación",
  ready: "Listo para entregar",
  delivered: "Entregado",
  cancelled: "Cancelado",
  pending: "Pendiente",
  proof_received: "Comprobante recibido",
  paid: "Pagado",
};

function statusLabel(value: unknown) {
  if (typeof value !== "string") return "Sin información";
  return STATUS_LABELS[value] ?? value;
}

function actionLabel(action: string) {
  const labels: Record<string, string> = {
    created: "Pedido creado",
    status_changed: "Estado del pedido modificado",
    payment_status_changed: "Estado del pago modificado",
    moved_to_trash: "Pedido enviado a la papelera",
    restored: "Pedido restaurado",
    permanently_deleted: "Pedido eliminado definitivamente",
  };

  return labels[action] ?? "Actividad registrada";
}

function activityDetails(activity: Activity) {
  const details = activity.details ?? {};

  if (activity.action === "status_changed") {
    return `Estado: ${statusLabel(details.previous_status)} → ${statusLabel(details.new_status)}`;
  }

  if (activity.action === "payment_status_changed") {
    return `Pago: ${statusLabel(details.previous_payment_status)} → ${statusLabel(details.new_payment_status)}`;
  }

  if (typeof details.description === "string") {
    return details.description;
  }

  return "Se registró una actividad administrativa.";
}

function dateLabel(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "America/Bogota",
  }).format(date);
}

export default async function ActivityPage() {
  await connection();

  // VERIFICAR ADMINISTRADOR
  const authClient = await createClient();

  const {
    data: { user },
  } = await authClient.auth.getUser();

  if (!user) {
    redirect("/admin/login");
  }

  const { data: admin } = await authClient
    .from("store_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!admin) {
    redirect("/");
  }

  // CONSULTAR HISTORIAL
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("store_admin_activity_log")
    .select(
      "id,actor_user_id,order_id,order_number,action,details,created_at"
    )
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    console.error("Error consultando historial:", error);
    throw new Error("No se pudo consultar el historial de actividad.");
  }

  const activities = (data ?? []) as Activity[];

  return (
    <main className="min-h-screen bg-pink-50 p-5 sm:p-8">
      <div className="mx-auto max-w-5xl">

        <Link
          href="/admin"
          className="text-sm font-semibold text-pink-700 hover:underline"
        >
          ← Volver al panel
        </Link>

        <header className="mt-6">
          <p className="text-sm font-semibold tracking-widest text-pink-500">
            ROSAS ETERNAS
          </p>

          <h1 className="mt-2 text-3xl font-bold text-pink-800">
            Historial de actividad
          </h1>

          <p className="mt-2 text-sm text-gray-600">
            Consulta los movimientos realizados en la administración de tu tienda.
          </p>
        </header>

        <section className="mt-7 rounded-2xl bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">
            Movimientos registrados
          </p>

          <p className="mt-1 text-3xl font-bold text-gray-900">
            {activities.length}
          </p>

          <p className="mt-1 text-xs text-gray-500">
            Se muestran los últimos 200 movimientos.
          </p>
        </section>

        <section className="mt-7 space-y-4">
          {activities.length === 0 ? (
            <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
              <div className="text-5xl">📋</div>

              <h2 className="mt-4 text-xl font-semibold text-gray-800">
                Todavía no hay movimientos
              </h2>

              <p className="mt-2 text-sm text-gray-500">
                Cuando se registren cambios en los pedidos, aparecerán aquí.
              </p>
            </div>
          ) : (
            activities.map((activity) => (
              <article
                key={activity.id}
                className="rounded-xl border border-pink-100 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-gray-900">
                      {actionLabel(activity.action)}
                    </h2>

                    <p className="mt-1 text-sm text-gray-700">
                      {activity.order_number
                        ? `Pedido #${activity.order_number}`
                        : "Actividad general"}
                    </p>
                  </div>

                  <span className="rounded-full bg-pink-100 px-3 py-1 text-xs font-semibold text-pink-800">
                    Registrado
                  </span>
                </div>

                <p className="mt-3 text-sm text-gray-700">
                  {activityDetails(activity)}
                </p>

                <div className="mt-4 border-t border-gray-100 pt-3">
                  <p className="text-xs text-gray-500">
                    Fecha: {dateLabel(activity.created_at)}
                  </p>

                  <p className="mt-1 break-all text-xs text-gray-500">
                    Administrador:{" "}
                    {activity.actor_user_id
                      ? activity.actor_user_id
                      : "No identificado"}
                  </p>
                </div>
              </article>
            ))
          )}
        </section>

        <footer className="mt-8 border-t border-pink-100 pt-5 text-center text-xs text-gray-500">
          ROSAS ETERNAS · HISTORIAL DE ACTIVIDAD
        </footer>
      </div>
    </main>
  );
}