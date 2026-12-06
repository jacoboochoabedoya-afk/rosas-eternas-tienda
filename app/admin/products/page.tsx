
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

import ProductMediaManager from "./ProductMediaManager";
import ProductCategorySelector from "./ProductCategorySelector";
import ProductEditor from "./ProductEditor";
import ProductVariantsManager from "./ProductVariantsManager";

// Permite esperar los datos dinámicos durante cada solicitud.
export const instant = false;

type Product = {
  product_code: string;
  name: string;
  price: number | string;
  category: string | null;
  description: string | null;
  image_url: string | null;
  is_available: boolean;
  sort_order: number;
};

type ProductMedia = {
  product_code: string;
  storage_path: string;
  media_type: string;
  description: string | null;
  sort_order: number | null;
  variant_id: string | null;
};

type ProductVariant = {
  id: string;
  product_code: string;
  name: string;
  color: string | null;
  price_override: number | string | null;
  is_available: boolean;
  sort_order: number;
};

type ProductCategory = {
  id: string;
  name: string;
};

type ProductAssignment = {
  product_code: string;
  category_id: string;
  sort_order: number;
};

function formatCOP(value: number | string) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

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

  // CONSULTAR PRODUCTOS, GALERÍAS, CATEGORÍAS Y PRESENTACIONES
  const [
    productsResult,
    mediaResult,
    categoriesResult,
    assignmentsResult,
    variantsResult,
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
      .select("id, name")
      .eq("category_type", "product")
      .order("sort_order", { ascending: true }),

    supabase
      .from("product_category_assignments")
      .select("product_code, category_id, sort_order"),

    supabase
      .from("product_variants")
      .select(
        "id, product_code, name, color, price_override, is_available, sort_order"
      )
      .order("sort_order", { ascending: true }),
  ]);

  let error = "";

  if (productsResult.error) {
    error = "Error consultando productos: " + productsResult.error.message;
  } else if (mediaResult.error) {
    error = "Error consultando fotografías: " + mediaResult.error.message;
  } else if (categoriesResult.error) {
    error = "Error consultando categorías: " + categoriesResult.error.message;
  } else if (assignmentsResult.error) {
    error =
      "Error consultando asignaciones: " +
      assignmentsResult.error.message;
  } else if (variantsResult.error) {
    error =
      "Error consultando presentaciones: " +
      variantsResult.error.message;
  }

  const products = (productsResult.data ?? []) as Product[];
  const mediaRows = (mediaResult.data ?? []) as ProductMedia[];
  const categories = (categoriesResult.data ?? []) as ProductCategory[];
  const assignments = (assignmentsResult.data ?? []) as ProductAssignment[];
  const variants = (variantsResult.data ?? []) as ProductVariant[];

  // AGRUPAR FOTOGRAFÍAS Y VIDEOS POR PRODUCTO
  const mediaByProduct = new Map<string, ProductMedia[]>();

  for (const item of mediaRows) {
    const current = mediaByProduct.get(item.product_code) ?? [];
    current.push(item);
    mediaByProduct.set(item.product_code, current);
  }

  // AGRUPAR PRESENTACIONES POR PRODUCTO
  const variantsByProduct = new Map<string, ProductVariant[]>();

  for (const variant of variants) {
    const current =
      variantsByProduct.get(variant.product_code) ?? [];

    current.push(variant);
    variantsByProduct.set(variant.product_code, current);
  }

  // RELACIONAR CATEGORÍAS CON PRODUCTOS
  const assignmentByProduct = new Map(
    assignments.map((item) => [item.product_code, item])
  );

  const categoryById = new Map(
    categories.map((item) => [item.id, item.name])
  );

  const assignedCount = products.filter((product) =>
    assignmentByProduct.has(product.product_code)
  ).length;

  const availableCount = products.filter(
    (product) => product.is_available
  ).length;

  return (
    <main className="min-h-screen bg-[#fff8fa] p-4 text-gray-800 sm:p-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium tracking-widest text-pink-500">
              ROSAS ETERNAS
            </p>

            <h1 className="mt-2 text-2xl font-bold text-pink-800 sm:text-3xl">
              Administración de productos
            </h1>

            <p className="mt-2 text-sm text-gray-600">
              Organiza publicaciones, categorías, fotografías, videos y presentaciones.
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
            <div className="mb-6 grid gap-4 sm:grid-cols-3">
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
                  Productos organizados
                </p>

                <p className="mt-1 text-3xl font-bold text-pink-700">
                  {assignedCount} / {products.length}
                </p>
              </div>
            </div>

            <div className="mb-6 rounded-xl border border-pink-100 bg-pink-50 p-4 text-sm leading-6 text-pink-900">
              <strong>Administración:</strong> cada publicación conserva
              su código y precio principal. Puedes crear y duplicar
              presentaciones con galerías independientes.
            </div>

            {/* FORMULARIO PARA CREAR PRODUCTOS */}
            <ProductEditor product={null} />

            {products.length === 0 ? (
              <div className="rounded-xl bg-white p-8 text-center text-gray-600">
                No se encontraron productos en Supabase.
              </div>
            ) : (
              <div className="grid items-start gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {products.map((product) => {
                  const productMedia =
                    mediaByProduct.get(product.product_code) ?? [];

                  const productVariants =
                    variantsByProduct.get(product.product_code) ?? [];

                  const assignment =
                    assignmentByProduct.get(product.product_code);

                  const assignedCategory = assignment
                    ? categoryById.get(assignment.category_id)
                    : null;

                  const generalCover = productMedia.find(
                    (item) =>
                      item.media_type === "image" &&
                      item.variant_id === null
                  );

                  const storageImage = generalCover
                    ? supabase.storage
                        .from("product-media")
                        .getPublicUrl(generalCover.storage_path)
                        .data.publicUrl
                    : "";

                  const imageUrl = storageImage || product.image_url || "";

                  return (
                    <article
                      key={product.product_code}
                      className="overflow-hidden rounded-2xl border border-pink-100 bg-white shadow-sm"
                    >
                      {/* PORTADA */}
                      <div className="flex h-64 items-center justify-center overflow-hidden bg-pink-50">
                        {imageUrl.startsWith("http") ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={imageUrl}
                            alt={product.name}
                            className="h-full w-full object-contain p-2"
                          />
                        ) : (
                          <span className="text-7xl">🌹</span>
                        )}
                      </div>

                      <div className="p-5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-pink-600">
                            {product.product_code}
                          </span>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-medium ${
                              product.is_available
                                ? "bg-green-100 text-green-700"
                                : "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {product.is_available
                              ? "Disponible"
                              : "Desactivado"}
                          </span>
                        </div>

                        <h2 className="mt-3 text-lg font-semibold text-gray-900">
                          {product.name}
                        </h2>

                        <p className="mt-1 text-xl font-bold text-pink-700">
                          {formatCOP(product.price)}
                        </p>

                        <p className="mt-2 text-xs text-gray-600">
                          {assignedCategory
                            ? `Categoría: ${assignedCategory}`
                            : "Este producto todavía no tiene categoría asignada."}
                        </p>

                        {product.description && (
                          <p className="mt-3 text-sm leading-6 text-gray-600">
                            {product.description}
                          </p>
                        )}

                        {/* EDITAR PRODUCTO */}
                        <ProductEditor product={product} />

                        {/* CATEGORÍA */}
                        <ProductCategorySelector
                          key={`${product.product_code}-category`}
                          productCode={product.product_code}
                          categories={categories}
                          initialCategoryId={assignment?.category_id ?? null}
                          initialSortOrder={
                            assignment?.sort_order ??
                            Math.max(1, product.sort_order)
                          }
                        />

                        {/* GALERÍA GENERAL DEL PRODUCTO */}
                        <ProductMediaManager
                          key={`${product.product_code}-general`}
                          productCode={product.product_code}
                          media={productMedia}
                        />

                        {/* ADMINISTRACIÓN DE PRESENTACIONES */}
                        <ProductVariantsManager
                          key={`${product.product_code}-variants`}
                          productCode={product.product_code}
                          basePrice={Number(product.price) || 0}
                          variants={productVariants}
                          media={productMedia}
                        />
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
