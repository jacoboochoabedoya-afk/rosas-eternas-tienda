
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import PermanentDeleteButton from "./PermanentDeleteButton";

export const instant = false;

type DeletedOrder = {
  id: string;
  order_number: number;
  customer_name: string;
  customer_phone: string;
  delivery_method: string;
  delivery_address: string | null;
  delivery_neighborhood: string | null;
  total_amount: number;
  deleted_at: string | null;
  status: string;
};

function money(value: number) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function dateLabel(value: string | null) {
  if (!value) return "Fecha no disponible";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Bogota",
  }).format(date);
}

export default async function TrashPage() {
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

  const supabase = createAdminClient();

  // CONSULTAR PEDIDOS EN PAPELERA
  const { data: ordersData, error: ordersError } = await supabase
    .from("store_orders")
    .select(
      "id,order_number,customer_name,customer_phone,delivery_method,delivery_address,delivery_neighborhood,total_amount,deleted_at,status"
    )
    .not("deleted_at", "is", null)
    .order("deleted_at", { ascending: false })
    .limit(100);

  if (ordersError) {
    console.error("Error consultando papelera:", ordersError);
    throw new Error("No se pudieron consultar los pedidos eliminados.");
  }

  const orders = (ordersData ?? []) as DeletedOrder[];

  // RESTAURAR PEDIDO
  async function restoreOrder(formData: FormData) {
    "use server";

    const authClient = await createClient();

    const {
      data: { user },
    } = await authClient.auth.getUser();

    if (!user) {
      throw new Error("Debes iniciar sesión.");
    }

    const { data: admin, error: adminError } = await authClient
      .from("store_admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (adminError) throw adminError;

    if (!admin) {
      throw new Error("No tienes permiso para restaurar pedidos.");
    }

    const orderId = String(formData.get("orderId") ?? "").trim();

    const validUUID =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!validUUID.test(orderId)) {
      throw new Error("Identificador del pedido no válido.");
    }

    const db = createAdminClient();

    const { data, error } = await db
      .from("store_orders")
      .update({
        deleted_at: null,
        deleted_by: null,
      })
      .eq("id", orderId)
      .not("deleted_at", "is", null)
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("Error restaurando pedido:", error);
      throw new Error("No se pudo restaurar el pedido.");
    }

    if (!data) {
      throw new Error("El pedido no está en la papelera.");
    }

    revalidatePath("/admin/orders");
    revalidatePath("/admin/orders/trash");
    revalidatePath("/admin");
  }

  return (
    <main className="min-h-screen bg-pink-50 p-5 sm:p-8">
      <div className="mx-auto max-w-5xl">

        {/* VOLVER */}
        <Link
          href="/admin/orders"
          className="text-sm font-semibold text-pink-700 hover:underline"
        >
          ← Volver a pedidos
        </Link>

        {/* ENCABEZADO */}
        <header className="mt-6">
          <p className="text-sm font-semibold tracking-widest text-pink-500">
            ROSAS ETERNAS
          </p>

          <h1 className="mt-2 text-3xl font-bold text-pink-800">
            Papelera de pedidos
          </h1>

          <p className="mt-2 text-sm text-gray-600">
            Aquí puedes consultar los pedidos eliminados y restaurarlos o borrarlos definitivamente.
          </p>
        </header>

        {/* INDICADOR */}
        <section className="mt-7 rounded-xl bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">
            Pedidos en la papelera
          </p>

          <p className="mt-1 text-3xl font-bold text-gray-900">
            {orders.length}
          </p>

          <p className="mt-1 text-xs text-gray-500">
            Últimos 100 pedidos enviados a la papelera
          </p>
        </section>

        {/* LISTA DE PEDIDOS */}
        <section className="mt-7 space-y-4">
          {orders.length === 0 ? (
            <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
              <div className="text-5xl">🗑️</div>

              <h2 className="mt-4 text-xl font-semibold text-gray-900">
                La papelera está vacía
              </h2>

              <p className="mt-2 text-sm text-gray-500">
                Cuando elimines un pedido, aparecerá aquí.
              </p>

              <Link
                href="/admin/orders"
                className="mt-5 inline-block rounded-full bg-pink-700 px-6 py-3 text-sm font-semibold text-white hover:bg-pink-800"
              >
                Volver a pedidos
              </Link>
            </div>
          ) : (
            orders.map((order) => (
              <article
                key={order.id}
                className="rounded-2xl border border-pink-100 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">

                  {/* INFORMACIÓN DEL PEDIDO */}
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-pink-500">
                      Pedido eliminado
                    </p>

                    <h2 className="mt-1 text-2xl font-bold text-gray-900">
                      #{order.order_number}
                    </h2>

                    <p className="mt-2 text-sm font-semibold text-gray-900">
                      {order.customer_name}
                    </p>

                    <p className="mt-1 text-sm text-gray-600">
                      Teléfono: {order.customer_phone}
                    </p>

                    <p className="mt-1 text-sm text-gray-600">
                      Entrega: {order.delivery_method === "delivery"
                        ? "Domicilio"
                        : "Recoger"}
                    </p>

                    {order.delivery_method === "delivery" && (
                      <>
                        <p className="mt-1 text-sm text-gray-600">
                          Barrio: {order.delivery_neighborhood ?? "No registrado"}
                        </p>

                        <p className="mt-1 text-sm text-gray-600">
                          Dirección: {order.delivery_address ?? "No registrada"}
                        </p>
                      </>
                    )}

                    <p className="mt-2 text-sm font-semibold text-pink-800">
                      Total: {money(order.total_amount)}
                    </p>

                    <p className="mt-2 text-xs text-gray-500">
                      Eliminado: {dateLabel(order.deleted_at)}
                    </p>
                  </div>

                  {/* BOTONES DE ACCIÓN */}
                  <div className="flex flex-wrap items-center gap-2">

                    {/* RESTAURAR */}
                    <form action={restoreOrder}>
                      <input
                        type="hidden"
                        name="orderId"
                        value={order.id}
                      />

                      <button
                        type="submit"
                        className="rounded-lg border border-green-200 bg-green-50 px-4 py-2.5 text-sm font-semibold text-green-800 transition hover:bg-green-100"
                      >
                        ↩ Restaurar pedido
                      </button>
                    </form>

                    {/* BORRAR DEFINITIVAMENTE */}
                    <PermanentDeleteButton
                      orderId={order.id}
                      orderNumber={order.order_number}
                    />

                  </div>
                </div>
              </article>
            ))
          )}
        </section>

        <footer className="mt-8 border-t border-pink-100 pt-5 text-center text-xs text-gray-500">
          ROSAS ETERNAS · PAPELERA DE PEDIDOS
        </footer>
      </div>
    </main>
  );
}
