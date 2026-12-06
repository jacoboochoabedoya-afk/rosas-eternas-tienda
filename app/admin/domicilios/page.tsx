
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import DeliveryRateSearch from "./DeliveryRateSearch";

export const instant = false;

type DeliveryRate = {
  id: string;
  neighborhood: string;
  commune: string | null;
  delivery_fee: number;
  regular_fee: number | null;
  is_active: boolean;
  requires_quote: boolean;
};

type DeliveryTrip = {
  id: string;
  delivery_rate_id: string;
  trip_date: string;
  actual_cost: number;
  customer_delivery_fee: number | null;
  notes: string | null;
};

type TripStats = {
  count: number;
  total: number;
};

function money(value: number) {
  return "$" + Math.round(value).toLocaleString("es-CO");
}

async function getAuthorizedAdminClient() {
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
    throw new Error(
      "No tienes permiso para administrar domicilios."
    );
  }

  return createAdminClient();
}

export default async function DomiciliosPage() {
  await connection();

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

  const [ratesResult, tripsResult] = await Promise.all([
    supabase
      .from("store_delivery_rates")
      .select(
        "id,neighborhood,commune,delivery_fee,regular_fee,is_active,requires_quote"
      )
      .order("commune")
      .order("neighborhood"),

    supabase
      .from("store_delivery_trip_costs")
      .select(
        "id,delivery_rate_id,trip_date,actual_cost,customer_delivery_fee,notes"
      )
      .order("trip_date", { ascending: false }),
  ]);

  if (ratesResult.error) {
    throw new Error("No se pudieron consultar los barrios.");
  }

  if (tripsResult.error) {
    throw new Error("No se pudieron consultar los recorridos.");
  }

  const rates = (ratesResult.data ?? []) as DeliveryRate[];
  const trips = (tripsResult.data ?? []) as DeliveryTrip[];

  const stats = new Map<string, TripStats>();

  for (const trip of trips) {
    const current = stats.get(trip.delivery_rate_id) ?? {
      count: 0,
      total: 0,
    };

    current.count += 1;
    current.total += Number(trip.actual_cost);

    stats.set(trip.delivery_rate_id, current);
  }

  const configuredRates = rates.filter(
    (rate) => !rate.requires_quote && rate.is_active
  ).length;

  const pendingRates = rates.length - configuredRates;

  const globalAverage =
    trips.length > 0
      ? trips.reduce(
          (total, trip) => total + Number(trip.actual_cost),
          0
        ) / trips.length
      : 0;

  // Preparar los promedios individuales para el buscador.
  const rateStats = rates.map((rate) => {
    const result = stats.get(rate.id);

    return {
      rateId: rate.id,
      count: result?.count ?? 0,
      average:
        result && result.count > 0
          ? result.total / result.count
          : null,
    };
  });

  // GUARDAR LA TARIFA DE UN BARRIO
  async function saveRate(formData: FormData) {
    "use server";

    const db = await getAuthorizedAdminClient();

    const rateId = String(
      formData.get("rateId") ?? ""
    );

    const feeText = String(
      formData.get("deliveryFee") ?? ""
    ).trim();

    const regularText = String(
      formData.get("regularFee") ?? ""
    ).trim();

    const deliveryFee = Number(feeText);

    const regularFee =
      regularText === "" ? null : Number(regularText);

    if (
      !rateId ||
      feeText === "" ||
      !Number.isFinite(deliveryFee) ||
      deliveryFee < 0 ||
      deliveryFee > 100000
    ) {
      throw new Error(
        "El valor del domicilio no es válido."
      );
    }

    if (
      regularFee !== null &&
      (
        !Number.isFinite(regularFee) ||
        regularFee < deliveryFee ||
        regularFee > 100000
      )
    ) {
      throw new Error(
        "La tarifa habitual debe ser igual o superior a la tarifa actual."
      );
    }

    const { error } = await db
      .from("store_delivery_rates")
      .update({
        delivery_fee: deliveryFee,
        regular_fee: regularFee,
        is_active: true,
        requires_quote: false,
        updated_at: new Date().toISOString(),
      })
      .eq("id", rateId);

    if (error) {
      throw new Error(
        "No se pudo actualizar la tarifa."
      );
    }

    revalidatePath("/admin/domicilios");
    revalidatePath("/");
  }

  // DEJAR UN BARRIO PENDIENTE DE COTIZACIÓN
  async function resetRate(formData: FormData) {
    "use server";

    const db = await getAuthorizedAdminClient();

    const rateId = String(
      formData.get("rateId") ?? ""
    );

    if (!rateId) {
      throw new Error("No se encontró el barrio.");
    }

    const { error } = await db
      .from("store_delivery_rates")
      .update({
        delivery_fee: 0,
        regular_fee: null,
        requires_quote: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", rateId);

    if (error) {
      throw new Error(
        "No se pudo restablecer la tarifa."
      );
    }

    revalidatePath("/admin/domicilios");
    revalidatePath("/");
  }

  // REGISTRAR EL COSTO REAL DE UN RECORRIDO
  async function registerTrip(formData: FormData) {
    "use server";

    const db = await getAuthorizedAdminClient();

    const rateId = String(
      formData.get("rateId") ?? ""
    );

    const costText = String(
      formData.get("actualCost") ?? ""
    ).trim();

    const customerFeeText = String(
      formData.get("customerFee") ?? ""
    ).trim();

    const tripDate = String(
      formData.get("tripDate") ?? ""
    ).trim();

    const notes = String(
      formData.get("notes") ?? ""
    ).trim();

    const actualCost = Number(costText);

    const customerFee =
      customerFeeText === ""
        ? null
        : Number(customerFeeText);

    if (
      !rateId ||
      costText === "" ||
      !Number.isFinite(actualCost) ||
      actualCost <= 0 ||
      actualCost > 100000
    ) {
      throw new Error(
        "Comprueba el costo real del recorrido."
      );
    }

    if (
      customerFee !== null &&
      (
        !Number.isFinite(customerFee) ||
        customerFee < 0 ||
        customerFee > 100000
      )
    ) {
      throw new Error(
        "El cobro al cliente no es válido."
      );
    }

    if (
      tripDate &&
      !/^\d{4}-\d{2}-\d{2}$/.test(tripDate)
    ) {
      throw new Error(
        "La fecha del recorrido no es válida."
      );
    }

    const { error } = await db
      .from("store_delivery_trip_costs")
      .insert({
        delivery_rate_id: rateId,
        actual_cost: actualCost,
        customer_delivery_fee: customerFee,
        trip_date: tripDate || undefined,
        notes: notes || null,
        origin_address:
          "Cra. 29 # 17-11, barrio El Carmen, Manizales",
      });

    if (error) {
      throw new Error(
        "No se pudo guardar el recorrido."
      );
    }

    revalidatePath("/admin/domicilios");
  }

  const recentTrips = trips.slice(0, 15);

  return (
    <main className="min-h-screen bg-pink-50 p-5 sm:p-8">
      <div className="mx-auto max-w-7xl">

        {/* VOLVER AL PANEL */}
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
            Administración de domicilios
          </h1>

          <p className="mt-2 text-sm text-gray-600">
            Administra los barrios, registra recorridos y establece las
            tarifas para tus clientes.
          </p>
        </header>

        {/* PUNTO DE ORIGEN */}
        <section className="mt-6 rounded-2xl border border-pink-100 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Punto de origen de todos los recorridos
          </p>

          <p className="mt-2 font-bold text-gray-900">
            Cra. 29 # 17-11, barrio El Carmen
          </p>

          <p className="text-sm text-gray-500">
            Manizales, Caldas, Colombia
          </p>
        </section>

        {/* RESUMEN */}
        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Barrios registrados
            </p>

            <p className="mt-2 text-3xl font-bold text-gray-900">
              {rates.length}
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Tarifas configuradas
            </p>

            <p className="mt-2 text-3xl font-bold text-green-700">
              {configuredRates}
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Pendientes de tarifa
            </p>

            <p className="mt-2 text-3xl font-bold text-orange-600">
              {pendingRates}
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Costo promedio registrado
            </p>

            <p className="mt-2 text-2xl font-bold text-pink-700">
              {trips.length > 0
                ? money(globalAverage)
                : "Sin datos"}
            </p>

            <p className="mt-1 text-xs text-gray-500">
              {trips.length} recorridos registrados
            </p>
          </div>

        </section>

        {/* REGISTRAR RECORRIDO */}
        <section className="mt-8 rounded-2xl bg-white p-5 shadow-sm sm:p-6">

          <h2 className="text-xl font-bold text-gray-900">
            Registrar un recorrido
          </h2>

          <p className="mt-1 text-sm text-gray-600">
            Registra cuánto te costó llevar un pedido a un barrio y cuánto
            pagó el cliente por el domicilio.
          </p>

          <form
            action={registerTrip}
            className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >

            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-800">
                Barrio de destino
              </label>

              <select
                name="rateId"
                required
                defaultValue=""
                className="w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900"
              >
                <option value="" disabled>
                  Selecciona un barrio
                </option>

                {rates.map((rate) => (
                  <option key={rate.id} value={rate.id}>
                    {rate.neighborhood}
                    {rate.commune
                      ? ` - ${rate.commune}`
                      : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-800">
                Costo real del recorrido
              </label>

              <input
                name="actualCost"
                type="number"
                min="1"
                max="100000"
                step="1"
                required
                placeholder="Ej. 8000"
                className="w-full rounded-lg border border-gray-300 p-3 text-gray-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-800">
                Cobro al cliente
              </label>

              <input
                name="customerFee"
                type="number"
                min="0"
                max="100000"
                step="1"
                placeholder="Ej. 8000"
                className="w-full rounded-lg border border-gray-300 p-3 text-gray-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-800">
                Fecha del recorrido
              </label>

              <input
                name="tripDate"
                type="date"
                className="w-full rounded-lg border border-gray-300 p-3 text-gray-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-semibold text-gray-800">
                Observaciones
              </label>

              <input
                name="notes"
                maxLength={500}
                placeholder="Ej. Entrega en conjunto, lluvia, segundo intento..."
                className="w-full rounded-lg border border-gray-300 p-3 text-gray-900"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <button
                type="submit"
                className="rounded-lg bg-pink-700 px-6 py-3 font-semibold text-white hover:bg-pink-800"
              >
                Guardar recorrido
              </button>
            </div>

          </form>
        </section>

        {/* BUSCADOR DE TARIFAS */}
        <DeliveryRateSearch
          rates={rates}
          stats={rateStats}
          saveRate={saveRate}
          resetRate={resetRate}
        />

        {/* HISTORIAL DE RECORRIDOS */}
        <section className="mt-10 rounded-2xl bg-white p-5 shadow-sm">

          <h2 className="text-xl font-bold text-gray-900">
            Últimos recorridos registrados
          </h2>

          {recentTrips.length === 0 ? (
            <p className="mt-3 text-sm text-gray-500">
              Todavía no has registrado recorridos.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">

              <table className="w-full min-w-[650px] text-left text-sm">

                <thead>
                  <tr className="border-b bg-gray-50 text-gray-600">
                    <th className="p-3">Fecha</th>
                    <th className="p-3">Barrio</th>
                    <th className="p-3">Costo real</th>
                    <th className="p-3">Cobro al cliente</th>
                    <th className="p-3">Observaciones</th>
                  </tr>
                </thead>

                <tbody>
                  {recentTrips.map((trip) => {
                    const rate = rates.find(
                      (item) => item.id === trip.delivery_rate_id
                    );

                    return (
                      <tr key={trip.id} className="border-b">

                        <td className="p-3 text-gray-700">
                          {String(trip.trip_date)}
                        </td>

                        <td className="p-3 font-medium text-gray-900">
                          {rate?.neighborhood ??
                            "Barrio no encontrado"}
                        </td>

                        <td className="p-3 text-gray-700">
                          {money(Number(trip.actual_cost))}
                        </td>

                        <td className="p-3 text-gray-700">
                          {trip.customer_delivery_fee !== null
                            ? money(
                                Number(trip.customer_delivery_fee)
                              )
                            : "No registrado"}
                        </td>

                        <td className="p-3 text-gray-600">
                          {trip.notes || "—"}
                        </td>

                      </tr>
                    );
                  })}
                </tbody>

              </table>
            </div>
          )}

        </section>

        <p className="mt-8 text-center text-xs text-gray-500">
          ROSAS ETERNAS · ADMINISTRACIÓN DE DOMICILIOS
        </p>

      </div>
    </main>
  );
}
