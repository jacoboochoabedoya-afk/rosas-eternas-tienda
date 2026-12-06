import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAdminActivity } from "@/lib/admin-activity";
import DeleteOrderButton from "./DeleteOrderButton";

export const instant = false;

type Order = {
  id: string;
  order_number: number;
  customer_name: string;
  customer_phone: string;
  delivery_method: string;
  delivery_address: string | null;
  delivery_neighborhood: string | null;
  requested_delivery_date: string | null;
  customer_notes: string | null;
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  deposit_amount: number;
  balance_amount: number;
  status: string;
  payment_status: string;
  created_at: string;
};

type OrderItem = {
  id: string;
  order_id: string;
  item_type: string;
  item_code: string;
  item_name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  custom_text: string | null;
  metadata: Record<string, unknown> | null;
};

type OrderFile = {
  id: string;
  order_id: string;
  order_item_id: string | null;
  file_type: string;
  storage_path: string;
  original_name: string;
  content_type: string;
  size_bytes: number;
};

type DisplayFile = OrderFile & {
  signedUrl: string | null;
};

type SearchParams = {
  q?: string;
  status?: string;
  payment?: string;
};

const ORDER_STATUSES = [
  "received",
  "confirmed",
  "in_preparation",
  "ready",
  "delivered",
  "cancelled",
] as const;

const PAYMENT_STATUSES = [
  "pending",
  "proof_received",
  "paid",
] as const;

function money(value: number) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function dateLabel(value: string | null) {
  if (!value) return "No especificada";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Bogota",
  }).format(date);
}

function orderStatusLabel(value: string) {
  const labels: Record<string, string> = {
    received: "Recibido",
    confirmed: "Confirmado",
    in_preparation: "En preparación",
    ready: "Listo para entregar",
    delivered: "Entregado",
    cancelled: "Cancelado",
  };

  return labels[value] ?? value ?? "Sin estado";
}

function paymentStatusLabel(value: string) {
  const labels: Record<string, string> = {
    pending: "Pendiente",
    proof_received: "Comprobante recibido",
    paid: "Pagado",
  };

  return labels[value] ?? value ?? "Sin información";
}

function metadataText(
  metadata: Record<string, unknown> | null,
  key: string
) {
  const value = metadata?.[key];
  return typeof value === "string" ? value : "";
}

// VERIFICAR ADMINISTRADOR Y OBTENER SU IDENTIFICADOR
async function getAuthorizedAdminContext() {
  const authClient = await createClient();

  const {
    data: { user },
  } = await authClient.auth.getUser();

  if (!user) {
    throw new Error("Debes iniciar sesión.");
  }

  const { data: admin } = await authClient
    .from("store_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!admin) {
    throw new Error("No tienes permiso para administrar pedidos.");
  }

  return {
    db: createAdminClient(),
    actorUserId: user.id,
  };
}

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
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

  // LEER FILTROS
  const params = await searchParams;

  const query = (params.q ?? "").trim();
  const statusFilter = params.status ?? "";
  const paymentFilter = params.payment ?? "";

  // CONSULTAR PEDIDOS ACTIVOS
  const supabase = createAdminClient();

  const { data: ordersData, error: ordersError } = await supabase
    .from("store_orders")
    .select(
      "id,order_number,customer_name,customer_phone,delivery_method,delivery_address,delivery_neighborhood,requested_delivery_date,customer_notes,subtotal,delivery_fee,total_amount,deposit_amount,balance_amount,status,payment_status,created_at"
    )
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(100);

  if (ordersError) {
    console.error("Error consultando pedidos:", ordersError);
    throw new Error("No se pudieron consultar los pedidos.");
  }

  const orders = (ordersData ?? []) as Order[];
  const orderIds = orders.map((order) => order.id);

  let items: OrderItem[] = [];
  let displayFiles: DisplayFile[] = [];

  // CONSULTAR PRODUCTOS, ADICIONALES Y ARCHIVOS
  if (orderIds.length > 0) {
    const [itemsResult, filesResult] = await Promise.all([
      supabase
        .from("store_order_items")
        .select(
          "id,order_id,item_type,item_code,item_name,unit_price,quantity,line_total,custom_text,metadata"
        )
        .in("order_id", orderIds),

      supabase
        .from("store_order_files")
        .select(
          "id,order_id,order_item_id,file_type,storage_path,original_name,content_type,size_bytes"
        )
        .in("order_id", orderIds),
    ]);

    if (itemsResult.error) {
      console.error("Error consultando artículos:", itemsResult.error);
      throw new Error("No se pudieron consultar los artículos de los pedidos.");
    }

    if (filesResult.error) {
      console.error("Error consultando archivos:", filesResult.error);
      throw new Error("No se pudieron consultar los archivos de los pedidos.");
    }

    items = (itemsResult.data ?? []) as OrderItem[];

    const files = (filesResult.data ?? []) as OrderFile[];

    displayFiles = await Promise.all(
      files.map(async (file) => {
        const { data, error } = await supabase.storage
          .from("order-uploads")
          .createSignedUrl(file.storage_path, 60 * 60);

        if (error) {
          console.error(
            "No se pudo generar el enlace del archivo:",
            error.message
          );
        }

        return {
          ...file,
          signedUrl: data?.signedUrl ?? null,
        };
      })
    );
  }

  // ORGANIZAR ARTÍCULOS Y ARCHIVOS
  const itemsByOrder = new Map<string, OrderItem[]>();
  const filesByOrderItem = new Map<string, DisplayFile[]>();
  const filesByOrder = new Map<string, DisplayFile[]>();

  for (const item of items) {
    const current = itemsByOrder.get(item.order_id) ?? [];
    current.push(item);
    itemsByOrder.set(item.order_id, current);
  }

  for (const file of displayFiles) {
    if (file.order_item_id) {
      const current = filesByOrderItem.get(file.order_item_id) ?? [];
      current.push(file);
      filesByOrderItem.set(file.order_item_id, current);
    }

    const currentOrderFiles = filesByOrder.get(file.order_id) ?? [];
    currentOrderFiles.push(file);
    filesByOrder.set(file.order_id, currentOrderFiles);
  }

  // ACTUALIZAR ESTADO DEL PEDIDO Y REGISTRAR ACTIVIDAD
  async function updateOrderStatus(formData: FormData) {
    "use server";

    const { db, actorUserId } = await getAuthorizedAdminContext();

    const orderId = String(formData.get("orderId") ?? "").trim();
    const status = String(formData.get("status") ?? "").trim();

    if (!orderId) {
      throw new Error("No se recibió el identificador del pedido.");
    }

    if (!ORDER_STATUSES.includes(status as (typeof ORDER_STATUSES)[number])) {
      throw new Error(`El estado "${status}" no es válido.`);
    }

    // CONSULTAR ESTADO ANTERIOR
    const { data: currentOrder, error: currentOrderError } = await db
      .from("store_orders")
      .select("id,order_number,status")
      .eq("id", orderId)
      .is("deleted_at", null)
      .maybeSingle();

    if (currentOrderError) {
      throw currentOrderError;
    }

    if (!currentOrder) {
      throw new Error("No se encontró el pedido activo.");
    }

    // ACTUALIZAR SOLAMENTE SI CAMBIÓ
    if (currentOrder.status !== status) {
      const { data, error } = await db
        .from("store_orders")
        .update({ status })
        .eq("id", orderId)
        .is("deleted_at", null)
        .select("id")
        .maybeSingle();

      if (error) {
        console.error("Error actualizando estado del pedido:", error);

        throw new Error(
          `Supabase rechazó la actualización del estado: ${error.message}`
        );
      }

      if (!data) {
        throw new Error("No se pudo actualizar el pedido.");
      }

      // REGISTRAR CAMBIO EN EL HISTORIAL
      await logAdminActivity({
        actorUserId,
        orderId,
        orderNumber: currentOrder.order_number,
        action: "status_changed",
        details: {
          previous_status: currentOrder.status,
          new_status: status,
        },
      });
    }

    revalidatePath("/admin/orders");
    revalidatePath("/admin");
  }

  // ACTUALIZAR ESTADO DEL PAGO Y REGISTRAR ACTIVIDAD
  async function updatePaymentStatus(formData: FormData) {
    "use server";

    const { db, actorUserId } = await getAuthorizedAdminContext();

    const orderId = String(formData.get("orderId") ?? "").trim();
    const paymentStatus = String(
      formData.get("paymentStatus") ?? ""
    ).trim();

    if (!orderId) {
      throw new Error("No se recibió el identificador del pedido.");
    }

    if (
      !PAYMENT_STATUSES.includes(
        paymentStatus as (typeof PAYMENT_STATUSES)[number]
      )
    ) {
      throw new Error(`El estado de pago "${paymentStatus}" no es válido.`);
    }

    // CONSULTAR ESTADO DE PAGO ANTERIOR
    const { data: currentOrder, error: currentOrderError } = await db
      .from("store_orders")
      .select("id,order_number,payment_status")
      .eq("id", orderId)
      .is("deleted_at", null)
      .maybeSingle();

    if (currentOrderError) {
      throw currentOrderError;
    }

    if (!currentOrder) {
      throw new Error("No se encontró el pedido activo.");
    }

    // ACTUALIZAR SOLAMENTE SI CAMBIÓ
    if (currentOrder.payment_status !== paymentStatus) {
      const { data, error } = await db
        .from("store_orders")
        .update({ payment_status: paymentStatus })
        .eq("id", orderId)
        .is("deleted_at", null)
        .select("id")
        .maybeSingle();

      if (error) {
        console.error("Error actualizando estado del pago:", error);

        throw new Error(
          `Supabase rechazó la actualización del pago: ${error.message}`
        );
      }

      if (!data) {
        throw new Error("No se pudo actualizar el estado del pago.");
      }

      // REGISTRAR CAMBIO EN EL HISTORIAL
      await logAdminActivity({
        actorUserId,
        orderId,
        orderNumber: currentOrder.order_number,
        action: "payment_status_changed",
        details: {
          previous_payment_status: currentOrder.payment_status,
          new_payment_status: paymentStatus,
        },
      });
    }

    revalidatePath("/admin/orders");
    revalidatePath("/admin");
  }

  // FILTRAR PEDIDOS
  const filteredOrders = orders.filter((order) => {
    const search = query.toLowerCase();

    const matchesSearch =
      !search ||
      String(order.order_number).includes(search) ||
      order.customer_name.toLowerCase().includes(search) ||
      order.customer_phone.toLowerCase().includes(search);

    const matchesStatus =
      !statusFilter || order.status === statusFilter;

    const matchesPayment =
      !paymentFilter || order.payment_status === paymentFilter;

    return matchesSearch && matchesStatus && matchesPayment;
  });

  const receivedCount = orders.filter(
    (order) => order.status === "received"
  ).length;

  const preparingCount = orders.filter(
    (order) => order.status === "in_preparation"
  ).length;

  const unpaidCount = orders.filter(
    (order) => order.payment_status !== "paid"
  ).length;

  return (
    <main className="min-h-screen bg-pink-50 p-5 sm:p-8">
      <div className="mx-auto max-w-6xl">

        {/* VOLVER */}
        <Link
          href="/admin"
          className="text-sm font-semibold text-pink-700 hover:underline"
        >
          ← Volver al panel
        </Link>

        {/* ENCABEZADO */}
        <header className="mt-6">
          <p className="text-sm font-semibold tracking-widest text-pink-500">
            ROSAS ETERNAS
          </p>

          <h1 className="mt-2 text-3xl font-bold text-pink-800">
            Administración de pedidos
          </h1>

          <p className="mt-2 text-sm text-gray-600">
            Consulta las compras, controla su preparación y administra los pagos.
          </p>
        </header>

        {/* INDICADORES */}
        <section className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Pedidos consultados
            </p>
            <p className="mt-2 text-3xl font-bold text-gray-900">
              {orders.length}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Últimos 100 registrados
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Recién recibidos
            </p>
            <p className="mt-2 text-3xl font-bold text-orange-600">
              {receivedCount}
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              En preparación
            </p>
            <p className="mt-2 text-3xl font-bold text-blue-700">
              {preparingCount}
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Pagos sin marcar como completos
            </p>
            <p className="mt-2 text-3xl font-bold text-red-600">
              {unpaidCount}
            </p>
          </div>
        </section>

        {/* BUSCADOR Y FILTROS */}
        <section className="mt-8 rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-gray-900">
            Buscar y filtrar pedidos
          </h2>

          <form
            action="/admin/orders"
            method="get"
            className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <input
              type="search"
              name="q"
              defaultValue={query}
              placeholder="Número, nombre o teléfono"
              className="rounded-lg border border-gray-400 bg-white p-3 text-sm font-medium text-black placeholder:text-gray-600 focus:border-pink-600 focus:outline-none focus:ring-2 focus:ring-pink-200"
            />

            <select
              name="status"
              defaultValue={statusFilter}
              className="rounded-lg border border-gray-400 bg-white p-3 text-sm font-medium text-black focus:border-pink-600 focus:outline-none focus:ring-2 focus:ring-pink-200"
            >
              <option value="">Todos los estados</option>
              <option value="received">Recibido</option>
              <option value="confirmed">Confirmado</option>
              <option value="in_preparation">En preparación</option>
              <option value="ready">Listo para entregar</option>
              <option value="delivered">Entregado</option>
              <option value="cancelled">Cancelado</option>
            </select>

            <select
              name="payment"
              defaultValue={paymentFilter}
              className="rounded-lg border border-gray-400 bg-white p-3 text-sm font-medium text-black focus:border-pink-600 focus:outline-none focus:ring-2 focus:ring-pink-200"
            >
              <option value="">Todos los pagos</option>
              <option value="pending">Pendiente</option>
              <option value="proof_received">Comprobante recibido</option>
              <option value="paid">Pagado</option>
            </select>

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-pink-700 px-4 py-3 text-sm font-semibold text-white hover:bg-pink-800"
              >
                Buscar
              </button>

              <Link
                href="/admin/orders"
                className="rounded-lg border border-gray-400 bg-white px-4 py-3 text-sm font-semibold text-gray-900 hover:bg-gray-100"
              >
                Limpiar
              </Link>
            </div>
          </form>

          <p className="mt-3 text-xs font-medium text-gray-800">
            Mostrando {filteredOrders.length} de {orders.length} pedidos consultados.
          </p>
        </section>

        {/* ACCESO A PAPELERA */}
        <div className="mt-4 flex justify-end">
          <Link
            href="/admin/orders/trash"
            className="rounded-lg border border-pink-200 bg-white px-4 py-2.5 text-sm font-semibold text-pink-800 shadow-sm hover:bg-pink-50"
          >
            🗑️ Papelera de pedidos
          </Link>
        </div>

        {/* LISTA DE PEDIDOS */}
        <section className="mt-8 space-y-6">
          {filteredOrders.length === 0 ? (
            <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
              <div className="text-5xl">📦</div>

              <h2 className="mt-4 text-xl font-semibold text-gray-800">
                No encontramos pedidos
              </h2>

              <p className="mt-2 text-sm text-gray-500">
                Prueba con otros filtros o revisa si hay compras registradas.
              </p>

              <Link
                href="/admin/orders"
                className="mt-5 inline-block rounded-full bg-pink-700 px-6 py-3 text-sm font-semibold text-white"
              >
                Ver todos los pedidos
              </Link>
            </div>
          ) : (
            filteredOrders.map((order) => {
              const orderItems = itemsByOrder.get(order.id) ?? [];

              const productItems = orderItems.filter(
                (item) => item.item_type === "product"
              );

              const addonItems = orderItems.filter(
                (item) => item.item_type === "addon"
              );

              const orderFiles = filesByOrder.get(order.id) ?? [];

              const linkedAddonIds = new Set<string>();

              return (
                <article
                  key={order.id}
                  className="overflow-hidden rounded-2xl border border-pink-100 bg-white shadow-sm"
                >
                  {/* CABECERA DEL PEDIDO */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-pink-100 p-5 sm:px-6">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-pink-500">
                        Pedido
                      </p>

                      <h2 className="mt-1 text-2xl font-bold text-gray-900">
                        #{order.order_number}
                      </h2>

                      <p className="mt-1 text-xs text-gray-500">
                        Recibido: {dateLabel(order.created_at)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-orange-100 px-3 py-1.5 text-xs font-semibold text-orange-800">
                        {orderStatusLabel(order.status)}
                      </span>

                      <span className="rounded-full bg-blue-100 px-3 py-1.5 text-xs font-semibold text-blue-800">
                        {paymentStatusLabel(order.payment_status)}
                      </span>

                      {/* BOTÓN PARA ELIMINAR PEDIDO */}
                      <DeleteOrderButton
                        orderId={order.id}
                        orderNumber={order.order_number}
                      />
                    </div>
                  </div>

                  {/* CONTROLES DE ADMINISTRACIÓN */}
                  <div className="grid gap-4 border-b border-pink-100 bg-pink-50/50 p-5 sm:grid-cols-2 sm:px-6">

                    <form
                      action={updateOrderStatus}
                      className="rounded-xl border border-pink-100 bg-white p-4"
                    >
                      <input
                        type="hidden"
                        name="orderId"
                        value={order.id}
                      />

                      <label className="block text-sm font-semibold text-gray-800">
                        Estado del pedido

                        <select
                          name="status"
                          defaultValue={order.status}
                          className="mt-2 block w-full rounded-lg border border-gray-300 bg-white p-3 text-sm"
                        >
                          <option value="received">Recibido</option>
                          <option value="confirmed">Confirmado</option>
                          <option value="in_preparation">En preparación</option>
                          <option value="ready">Listo para entregar</option>
                          <option value="delivered">Entregado</option>
                          <option value="cancelled">Cancelado</option>
                        </select>
                      </label>

                      <button
                        type="submit"
                        className="mt-3 w-full rounded-lg bg-pink-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-pink-800"
                      >
                        Guardar estado
                      </button>
                    </form>

                    <form
                      action={updatePaymentStatus}
                      className="rounded-xl border border-pink-100 bg-white p-4"
                    >
                      <input
                        type="hidden"
                        name="orderId"
                        value={order.id}
                      />

                      <label className="block text-sm font-semibold text-gray-800">
                        Estado del pago

                        <select
                          name="paymentStatus"
                          defaultValue={order.payment_status}
                          className="mt-2 block w-full rounded-lg border border-gray-300 bg-white p-3 text-sm"
                        >
                          <option value="pending">Pendiente</option>
                          <option value="proof_received">
                            Comprobante recibido
                          </option>
                          <option value="paid">Pagado completamente</option>
                        </select>
                      </label>

                      <button
                        type="submit"
                        className="mt-3 w-full rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-800"
                      >
                        Guardar pago
                      </button>
                    </form>

                  </div>

                  <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-2">

                    {/* DATOS DEL CLIENTE */}
                    <section>
                      <h3 className="font-semibold text-gray-900">
                        Datos del cliente
                      </h3>

                      <div className="mt-3 space-y-2 text-sm">
                        <p>
                          <span className="text-gray-500">Nombre: </span>
                          <strong className="text-gray-900">
                            {order.customer_name}
                          </strong>
                        </p>

                        <p>
                          <span className="text-gray-500">Teléfono: </span>

                          <a
                            href={`tel:${order.customer_phone}`}
                            className="font-semibold text-pink-700 hover:underline"
                          >
                            {order.customer_phone}
                          </a>
                        </p>

                        <p>
                          <span className="text-gray-500">Entrega: </span>

                          <strong className="text-gray-900">
                            {order.delivery_method === "delivery"
                              ? "Domicilio"
                              : "Recoger"}
                          </strong>
                        </p>

                        {order.delivery_method === "delivery" && (
                          <>
                            <p>
                              <span className="text-gray-500">Barrio: </span>

                              <strong className="text-gray-900">
                                {order.delivery_neighborhood ?? "No registrado"}
                              </strong>
                            </p>

                            <p>
                              <span className="text-gray-500">Dirección: </span>

                              <strong className="text-gray-900">
                                {order.delivery_address ?? "No registrada"}
                              </strong>
                            </p>
                          </>
                        )}

                        <p>
                          <span className="text-gray-500">
                            Fecha solicitada:{" "}
                          </span>

                          <strong className="text-gray-900">
                            {order.requested_delivery_date ?? "No especificada"}
                          </strong>
                        </p>

                        {order.customer_notes && (
                          <div className="mt-3 rounded-lg bg-gray-50 p-3">
                            <p className="text-xs font-semibold text-gray-600">
                              Indicaciones del cliente
                            </p>

                            <p className="mt-1 whitespace-pre-wrap text-sm text-gray-800">
                              {order.customer_notes}
                            </p>
                          </div>
                        )}
                      </div>
                    </section>

                    {/* RESUMEN DE PAGO */}
                    <section>
                      <h3 className="font-semibold text-gray-900">
                        Resumen de pago
                      </h3>

                      <div className="mt-3 space-y-2 rounded-xl bg-pink-50 p-4 text-sm">
                        <div className="flex justify-between gap-3">
                          <span className="text-gray-600">
                            Productos y adicionales
                          </span>
                          <strong>{money(order.subtotal)}</strong>
                        </div>

                        <div className="flex justify-between gap-3">
                          <span className="text-gray-600">Domicilio</span>
                          <strong>{money(order.delivery_fee)}</strong>
                        </div>

                        <div className="flex justify-between gap-3 border-t border-pink-200 pt-3 text-base">
                          <span className="font-semibold text-gray-900">
                            Total
                          </span>

                          <strong className="text-lg text-pink-800">
                            {money(order.total_amount)}
                          </strong>
                        </div>

                        <div className="flex justify-between gap-3">
                          <span className="text-gray-600">Anticipo previsto</span>
                          <strong>{money(order.deposit_amount)}</strong>
                        </div>

                        <div className="flex justify-between gap-3">
                          <span className="text-gray-600">
                            Restante inicial
                          </span>

                          <strong className="text-orange-700">
                            {money(order.balance_amount)}
                          </strong>
                        </div>

                        <p className="border-t border-pink-200 pt-2 text-xs text-gray-500">
                          El estado del pago indica si confirmaste el pago completo.
                          Los valores originales del pedido se conservan.
                        </p>
                      </div>
                    </section>

                    {/* PRODUCTOS Y ADICIONALES */}
                    <section className="lg:col-span-2">
                      <h3 className="font-semibold text-gray-900">
                        Productos del pedido
                      </h3>

                      {productItems.length === 0 ? (
                        <p className="mt-3 text-sm text-gray-500">
                          No se encontraron productos en este pedido.
                        </p>
                      ) : (
                        <div className="mt-4 space-y-4">
                          {productItems.map((product, index) => {
                            const clientLineId = metadataText(
                              product.metadata,
                              "client_line_id"
                            );

                            const customizationMode = metadataText(
                              product.metadata,
                              "customization_mode"
                            );

                            const requestedColors = metadataText(
                              product.metadata,
                              "requested_colors"
                            );

                            const productAddons = addonItems.filter(
                              (addon) => {
                                const parentLineId = metadataText(
                                  addon.metadata,
                                  "parent_product_line_id"
                                );

                                const belongs =
                                  Boolean(clientLineId) &&
                                  parentLineId === clientLineId;

                                if (belongs) {
                                  linkedAddonIds.add(addon.id);
                                }

                                return belongs;
                              }
                            );

                            return (
                              <div
                                key={product.id}
                                className="rounded-xl border border-pink-100 p-4 sm:p-5"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div>
                                    <p className="text-xs font-semibold uppercase tracking-wide text-pink-500">
                                      Producto {index + 1}
                                    </p>

                                    <h4 className="mt-1 text-lg font-semibold text-gray-900">
                                      {product.item_name}
                                    </h4>

                                    <p className="mt-1 text-xs text-gray-500">
                                      Código: {product.item_code}
                                    </p>
                                  </div>

                                  <div className="text-right">
                                    <p className="font-semibold text-pink-700">
                                      {money(product.line_total)}
                                    </p>

                                    <p className="text-xs text-gray-500">
                                      Cantidad: {product.quantity}
                                    </p>
                                  </div>
                                </div>

                                <div className="mt-3 rounded-lg bg-gray-50 p-3">
                                  <p className="text-xs font-semibold text-gray-600">
                                    Diseño solicitado
                                  </p>

                                  {customizationMode === "custom" ? (
                                    <p className="mt-1 whitespace-pre-wrap text-sm font-medium text-gray-900">
                                      Personalizado: {requestedColors || "Sin colores registrados"}
                                    </p>
                                  ) : (
                                    <p className="mt-1 text-sm text-gray-800">
                                      Como aparece en la fotografía original.
                                    </p>
                                  )}
                                </div>

                                {/* ADICIONALES ASOCIADOS */}
                                <div className="mt-4">
                                  <p className="text-xs font-semibold uppercase tracking-wide text-pink-700">
                                    Adicionales de este producto
                                  </p>

                                  {productAddons.length === 0 ? (
                                    <p className="mt-2 text-sm text-gray-500">
                                      Este producto no tiene adicionales.
                                    </p>
                                  ) : (
                                    <div className="mt-2 space-y-3">
                                      {productAddons.map((addon) => {
                                        const addonFiles =
                                          filesByOrderItem.get(addon.id) ?? [];

                                        return (
                                          <div
                                            key={addon.id}
                                            className="rounded-lg bg-pink-50 p-3"
                                          >
                                            <div className="flex flex-wrap justify-between gap-2">
                                              <div>
                                                <p className="font-medium text-gray-900">
                                                  {addon.quantity} × {addon.item_name}
                                                </p>

                                                <p className="mt-1 text-xs text-gray-500">
                                                  Código: {addon.item_code}
                                                </p>
                                              </div>

                                              <strong className="text-pink-700">
                                                {money(addon.line_total)}
                                              </strong>
                                            </div>

                                            {addon.custom_text && (
                                              <div className="mt-2 rounded-md bg-white p-3">
                                                <p className="text-xs font-semibold text-gray-600">
                                                  Texto o dedicatoria
                                                </p>

                                                <p className="mt-1 whitespace-pre-wrap text-sm text-gray-800">
                                                  {addon.custom_text}
                                                </p>
                                              </div>
                                            )}

                                            {addonFiles.length > 0 && (
                                              <div className="mt-3 space-y-2">
                                                <p className="text-xs font-semibold text-gray-600">
                                                  Archivos adjuntos
                                                </p>

                                                {addonFiles.map((file) => (
                                                  <div
                                                    key={file.id}
                                                    className="text-sm"
                                                  >
                                                    {file.signedUrl ? (
                                                      <a
                                                        href={file.signedUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="font-medium text-pink-700 hover:underline"
                                                      >
                                                        Ver {file.original_name} ↗
                                                      </a>
                                                    ) : (
                                                      <span className="text-gray-500">
                                                        {file.original_name} (archivo no disponible)
                                                      </span>
                                                    )}
                                                  </div>
                                                ))}
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* ADICIONALES SIN PRODUCTO ASOCIADO */}
                      {addonItems.some(
                        (addon) => !linkedAddonIds.has(addon.id)
                      ) && (
                        <div className="mt-5 rounded-xl border border-orange-200 bg-orange-50 p-4">
                          <h4 className="font-semibold text-orange-900">
                            Adicionales sin producto asociado
                          </h4>

                          <div className="mt-3 space-y-2">
                            {addonItems
                              .filter(
                                (addon) => !linkedAddonIds.has(addon.id)
                              )
                              .map((addon) => (
                                <p
                                  key={addon.id}
                                  className="text-sm text-gray-800"
                                >
                                  {addon.quantity} × {addon.item_name} —{" "}
                                  {money(addon.line_total)}
                                </p>
                              ))}
                          </div>
                        </div>
                      )}
                    </section>

                    {/* ARCHIVOS Y COMPROBANTES */}
                    <section className="lg:col-span-2">
                      <h3 className="font-semibold text-gray-900">
                        Comprobantes y archivos del pedido
                      </h3>

                      {orderFiles.length === 0 ? (
                        <p className="mt-2 text-sm text-gray-500">
                          No se adjuntaron archivos a este pedido.
                        </p>
                      ) : (
                        <div className="mt-3 flex flex-wrap gap-3">
                          {orderFiles
                            .filter(
                              (file) => file.file_type === "payment_proof"
                            )
                            .map((file) => (
                              <div
                                key={file.id}
                                className="rounded-lg border border-green-200 bg-green-50 p-3"
                              >
                                <p className="text-xs font-semibold text-green-800">
                                  Comprobante de pago
                                </p>

                                {file.signedUrl ? (
                                  <a
                                    href={file.signedUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="mt-1 block text-sm font-medium text-green-800 hover:underline"
                                  >
                                    Ver {file.original_name} ↗
                                  </a>
                                ) : (
                                  <p className="mt-1 text-xs text-gray-500">
                                    Archivo no disponible
                                  </p>
                                )}
                              </div>
                            ))}
                        </div>
                      )}
                    </section>
                  </div>
                </article>
              );
            })
          )}
        </section>

        <footer className="mt-8 border-t border-pink-100 pt-5 text-center text-xs text-gray-500">
          ROSAS ETERNAS · ADMINISTRACIÓN DE PEDIDOS
        </footer>
      </div>
    </main>
  );
}