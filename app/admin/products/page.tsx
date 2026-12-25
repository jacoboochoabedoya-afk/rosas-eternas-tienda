import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

import ProductEditor from "./ProductEditor";
import ProductsCatalogClient, {
  type AdminProduct,
  type AdminProductAssignment,
  type AdminProductCategory,
  type AdminProductMedia,
} from "./ProductsCatalogClient";

export const instant = false;

export default async function AdminProductsPage() {
  await connection();

  const supabase = await createClient();

  // VERIFICAR SESIÓN
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/admin/login");
  }

  // VERIFICAR ADMINISTRADOR
  const { data: admin } = await supabase
    .from("store_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!admin) {
    redirect("/");
  }

  // CONSULTAR INFORMACIÓN
  const [
    productsResult,
    mediaResult,
    categoriesResult,
    assignmentsResult,
  ] = await Promise.all([
    supabase
      .from("store_products")
      .select(
        "product_code, name, price, category, description, image_url, is_available, sort_order"
      )
      .order("sort_order", { ascending: true }),

    supabase
      .from("product_media")
      .select(
        "product_code, storage_path, media_type, description, sort_order, variant_id"
      )
      .order("sort_order", { ascending: true }),

    supabase
      .from("store_categories")
      .select("id, name, description, sort_order, is_active")
      .eq("category_type", "product")
      .order("sort_order", { ascending: true }),

    supabase
      .from("product_category_assignments")
      .select("product_code, category_id, sort_order"),
  ]);

  // MANEJAR ERRORES
  let error = "";

  if (productsResult.error) {
    error =
      "Error consultando productos: " +
      productsResult.error.message;
  } else if (mediaResult.error) {
    error =
      "Error consultando fotografías: " +
      mediaResult.error.message;
  } else if (categoriesResult.error) {
    error =
      "Error consultando categorías: " +
      categoriesResult.error.message;
  } else if (assignmentsResult.error) {
    error =
      "Error consultando asignaciones: " +
      assignmentsResult.error.message;
  }

  const products = (productsResult.data ?? []) as AdminProduct[];
  const mediaRows = (mediaResult.data ?? []) as AdminProductMedia[];
  const categories = (categoriesResult.data ?? []) as AdminProductCategory[];
  const assignments = (assignmentsResult.data ?? []) as AdminProductAssignment[];

  // AGRUPAR GALERÍAS EN OBJETO SERIALIZABLE
  const mediaByProduct: Record<string, AdminProductMedia[]> = {};

  for (const item of mediaRows) {
    if (!mediaByProduct[item.product_code]) {
      mediaByProduct[item.product_code] = [];
    }
    mediaByProduct[item.product_code].push(item);
  }

  // ORGANIZAR ASIGNACIONES EN OBJETO SERIALIZABLE
  const assignmentsByProduct: Record<string, AdminProductAssignment> = {};

  for (const item of assignments) {
    assignmentsByProduct[item.product_code] = item;
  }

  const validCategoryIds = new Set(categories.map((category) => category.id));

  // CALCULAR URL PÚBLICA DE PORTADA POR PRODUCTO EN EL SERVIDOR
  const coverUrlByProduct: Record<string, string> = {};

  for (const product of products) {
    const productMedia = mediaByProduct[product.product_code] ?? [];
    const generalCover = productMedia.find(
      (item) => item.media_type === "image" && item.variant_id === null
    );

    const storageImage = generalCover
      ? supabase.storage
          .from("product-media")
          .getPublicUrl(generalCover.storage_path).data.publicUrl
      : "";

    coverUrlByProduct[product.product_code] =
      storageImage || product.image_url || "";
  }

  const assignedCount = products.filter((product) => {
    const assignment = assignmentsByProduct[product.product_code];
    return Boolean(assignment && validCategoryIds.has(assignment.category_id));
  }).length;

  const availableCount = products.filter(
    (product) => product.is_available
  ).length;

  return (
    <main className="min-h-screen bg-[#fff8fa] p-4 text-gray-800 sm:p-6">
      <div className="mx-auto max-w-7xl">

        {/* ENCABEZADO */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium tracking-widest text-pink-500">
              ROSAS ETERNAS
            </p>

            <h1 className="mt-2 text-2xl font-bold text-pink-800 sm:text-3xl">
              Administración de productos
            </h1>

            <p className="mt-2 text-sm text-gray-600">
              Administra productos, categorías, fotografías y videos.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin"
              className="rounded-lg border border-pink-200 bg-white px-4 py-2 text-sm text-pink-700 hover:bg-pink-50"
            >
              Volver al panel
            </Link>

            <Link
              href="/"
              className="rounded-lg bg-pink-600 px-4 py-2 text-sm text-white hover:bg-pink-700"
            >
              Ver tienda
            </Link>
          </div>
        </header>

        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">
            <h2 className="font-semibold">
              No pudimos cargar toda la información
            </h2>

            <p className="mt-2 text-sm">{error}</p>
          </div>
        ) : (
          <>
            {/* RESUMEN */}
            <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-pink-100 bg-white p-5 shadow-sm">
                <p className="text-sm text-gray-600">
                  Productos registrados
                </p>

                <p className="mt-1 text-3xl font-bold text-pink-700">
                  {products.length}
                </p>
              </div>

              <div className="rounded-xl border border-pink-100 bg-white p-5 shadow-sm">
                <p className="text-sm text-gray-600">
                  Productos disponibles
                </p>

                <p className="mt-1 text-3xl font-bold text-pink-700">
                  {availableCount}
                </p>
              </div>

              <div className="rounded-xl border border-pink-100 bg-white p-5 shadow-sm">
                <p className="text-sm text-gray-600">
                  Categorías de productos
                </p>

                <p className="mt-1 text-3xl font-bold text-pink-700">
                  {categories.length}
                </p>
              </div>

              <div className="rounded-xl border border-pink-100 bg-white p-5 shadow-sm">
                <p className="text-sm text-gray-600">
                  Productos organizados
                </p>

                <p className="mt-1 text-3xl font-bold text-pink-700">
                  {assignedCount} / {products.length}
                </p>
              </div>
            </div>

            {/* INFORMACIÓN DE DUPLICACIÓN */}
            <div className="mb-6 rounded-xl border border-pink-100 bg-pink-50 p-4 text-sm leading-6 text-pink-900">
              <strong>Duplicar productos:</strong>{" "}
              crea una copia independiente con un nuevo código y el texto{" "}
              <strong>(copia)</strong> en el nombre, conservando su categoría
              para que puedas distinguirla fácilmente del original sin
              modificarlo.
            </div>

            {/* CREAR PRODUCTO */}
            <ProductEditor product={null} />

            {/* CATÁLOGO ORGANIZADO POR CATEGORÍAS */}
            <ProductsCatalogClient
              products={products}
              categories={categories}
              assignmentsByProduct={assignmentsByProduct}
              mediaByProduct={mediaByProduct}
              coverUrlByProduct={coverUrlByProduct}
            />
          </>
        )}
      </div>
    </main>
  );
}