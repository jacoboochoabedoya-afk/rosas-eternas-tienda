import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import CategoryManager from "./CategoryManager";

export const instant = false;

export default async function AdminPage() {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/admin/login");
  }

  const { data: admin } = await supabase
    .from("store_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!admin) {
    redirect("/");
  }

  return (
    <main className="min-h-screen bg-pink-50 p-6 sm:p-8">
      <div className="mx-auto max-w-5xl">
        <header>
          <p className="text-sm font-semibold tracking-widest text-pink-500">
            ROSAS ETERNAS
          </p>

          <h1 className="mt-2 text-3xl font-bold text-pink-800">
            Panel de administración
          </h1>

          <p className="mt-2 text-gray-600">
            Administra tu tienda, productos, complementos, pedidos y domicilios.
          </p>
        </header>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* PRODUCTOS */}
          <Link
            href="/admin/products"
            className="rounded-xl bg-white p-6 shadow transition hover:-translate-y-1 hover:shadow-md"
          >
            <h2 className="font-bold text-gray-900">Productos</h2>

            <p className="mt-2 text-sm text-gray-600">
              Crea productos, modifica precios y administra fotografías y videos.
            </p>

            <p className="mt-4 text-sm font-semibold text-pink-700">
              Administrar productos →
            </p>
          </Link>

          {/* ADICIONALES */}
          <Link
            href="/admin/addons"
            className="rounded-xl bg-white p-6 shadow transition hover:-translate-y-1 hover:shadow-md"
          >
            <h2 className="font-bold text-gray-900">Adicionales</h2>

            <p className="mt-2 text-sm text-gray-600">
              Administra coronas, cartas, fotografías, tiaras, luces y chocolates.
            </p>

            <p className="mt-4 text-sm font-semibold text-pink-700">
              Administrar adicionales →
            </p>
          </Link>

          {/* DOMICILIOS */}
          <Link
            href="/admin/domicilios"
            className="rounded-xl bg-white p-6 shadow transition hover:-translate-y-1 hover:shadow-md"
          >
            <h2 className="font-bold text-gray-900">Domicilios</h2>

            <p className="mt-2 text-sm text-gray-600">
              Administra los barrios de Manizales, registra recorridos y establece tarifas.
            </p>

            <p className="mt-4 text-sm font-semibold text-pink-700">
              Administrar domicilios →
            </p>
          </Link>

          {/* PEDIDOS */}
          <Link
            href="/admin/orders"
            className="rounded-xl border border-pink-200 bg-white p-6 shadow transition hover:-translate-y-1 hover:border-pink-400 hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-gray-900">Pedidos</h2>
              <span className="text-2xl">📦</span>
            </div>

            <p className="mt-2 text-sm text-gray-600">
              Consulta las compras, datos de clientes, productos, colores,
              adicionales y pagos.
            </p>

            <p className="mt-4 text-sm font-semibold text-pink-700">
              Ver pedidos →
            </p>
          </Link>

          {/* HISTORIAL DE ACTIVIDAD */}
          <Link
            href="/admin/activity"
            className="rounded-xl border border-pink-200 bg-white p-6 shadow transition hover:-translate-y-1 hover:border-pink-400 hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-gray-900">
                Historial de actividad
              </h2>
              <span className="text-2xl">📋</span>
            </div>

            <p className="mt-2 text-sm text-gray-600">
              Consulta los cambios de pedidos, pagos, movimientos a la papelera y restauraciones.
            </p>

            <p className="mt-4 text-sm font-semibold text-pink-700">
              Consultar historial →
            </p>
          </Link>
        </div>

        {/* CATEGORÍAS */}
        <CategoryManager />

        <footer className="mt-8 border-t border-pink-100 pt-5 text-center text-xs text-gray-500">
          ROSAS ETERNAS · PANEL DE ADMINISTRACIÓN
        </footer>
      </div>
    </main>
  );
}