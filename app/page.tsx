import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import OrderBuilder from "./OrderBuilder";

// Permite que esta página tenga una navegación que espera la carga de Supabase.
export const instant = false;

type Product = {
  code: string;
  name: string;
  price: number;
  category: string;
  description: string;
  image: string;
  available: boolean;
  order: number;
};

type Addon = {
  code: string;
  name: string;
  price: number;
  type: string;
  description: string;
  image: string;
  available: boolean;
  min: number;
  max: number;
  requiresFile: boolean;
  customText: boolean;
  allowsFile: boolean;
  order: number;
};

type StoreCategory = {
  id: string;
  name: string;
  slug: string;
  category_type: string;
  description: string | null;
  sort_order: number;
  allow_customization: boolean;
};

type ProductAssignment = {
  product_code: string;
  category_id: string;
  sort_order: number;
};

type GalleryItem = {
  url: string;
  mediaType: "image" | "video";
  description: string | null;
  sortOrder: number;
};

type AddonGalleryItem = {
  url: string;
  description: string | null;
};

type DeliveryRateOption = {
  neighborhood: string;
  commune: string | null;
  delivery_fee: number;
  requires_quote: boolean;
};

function formatCOP(value: number) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value);
}

async function getStoreData(
  supabase: Awaited<ReturnType<typeof createClient>>
) {
  const [productsResult, addonsResult] = await Promise.all([
    supabase
      .from("store_products")
      .select(
        "product_code, name, price, category, description, image_url, is_available, sort_order"
      )
      .eq("is_available", true)
      .order("sort_order", { ascending: true }),

    supabase
      .from("store_addons")
      .select(
        "addon_code, name, price, addon_type, description, image_url, is_available, min_quantity, max_quantity, requires_file, allows_custom_text, allows_file, sort_order"
      )
      .eq("is_available", true)
      .order("sort_order", { ascending: true }),
  ]);

  if (productsResult.error) {
    throw new Error(
      "Error consultando productos: " + productsResult.error.message
    );
  }

  if (addonsResult.error) {
    throw new Error(
      "Error consultando adicionales: " + addonsResult.error.message
    );
  }

  const products: Product[] = (productsResult.data ?? []).map((row) => ({
    code: row.product_code,
    name: row.name,
    price: Number(row.price ?? 0),
    category: row.category ?? "",
    description: row.description ?? "",
    image: row.image_url ?? "",
    available: row.is_available,
    order: row.sort_order ?? 0,
  }));

  const addons: Addon[] = (addonsResult.data ?? []).map((row) => ({
    code: row.addon_code,
    name: row.name,
    price: Number(row.price ?? 0),
    type: row.addon_type ?? "",
    description: row.description ?? "",
    image: row.image_url ?? "",
    available: row.is_available,
    min: row.min_quantity ?? 1,
    max: row.max_quantity ?? 1,
    requiresFile: row.requires_file,
    customText: row.allows_custom_text,
    allowsFile: row.allows_file,
    order: row.sort_order ?? 0,
  }));

  return { products, addons };
}

export default async function Home() {
  await connection();

  let products: Product[] = [];
  let addons: Addon[] = [];
  let categories: StoreCategory[] = [];
  let assignments: ProductAssignment[] = [];
  let deliveryRates: DeliveryRateOption[] = [];

  const mediaByProduct = new Map<string, GalleryItem[]>();
  const mediaByAddon = new Map<string, AddonGalleryItem[]>();

  let error = "";

  try {
    const supabase = await createClient();

    const [
      storeData,
      categoriesResult,
      assignmentsResult,
      mediaResult,
      addonMediaResult,
      deliveryRatesResult,
    ] = await Promise.all([
      getStoreData(supabase),

      supabase
        .from("store_categories")
        .select(
          "id, name, slug, category_type, description, sort_order, allow_customization"
        )
        .eq("category_type", "product")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),

      supabase
        .from("product_category_assignments")
        .select("product_code, category_id, sort_order"),

      supabase
        .from("product_media")
        .select(
          "product_code, storage_path, media_type, description, sort_order"
        )
        .is("variant_id", null)
        .order("sort_order", { ascending: true }),

      supabase
        .from("addon_media")
        .select(
          "id, addon_code, storage_path, media_type, description, sort_order"
        )
        .eq("media_type", "image")
        .order("sort_order", { ascending: true }),

      supabase
        .from("store_delivery_rates")
        .select("neighborhood, commune, delivery_fee, requires_quote")
        .eq("is_active", true)
        .order("neighborhood", { ascending: true }),
    ]);

    if (categoriesResult.error) {
      throw new Error(
        "Error consultando categorías: " + categoriesResult.error.message
      );
    }

    if (assignmentsResult.error) {
      throw new Error(
        "Error consultando asignaciones: " + assignmentsResult.error.message
      );
    }

    if (deliveryRatesResult.error) {
      throw new Error(
        "Error consultando tarifas de domicilios: " +
          deliveryRatesResult.error.message
      );
    }

    products = storeData.products;
    addons = storeData.addons;

    categories = (categoriesResult.data ?? []) as StoreCategory[];
    assignments = (assignmentsResult.data ?? []) as ProductAssignment[];

    deliveryRates = (deliveryRatesResult.data ?? []).map((rate) => ({
      neighborhood: rate.neighborhood,
      commune: rate.commune,
      delivery_fee: Number(rate.delivery_fee),
      requires_quote: rate.requires_quote,
    }));

    // GALERÍAS DE PRODUCTOS
    if (mediaResult.error) {
      console.error(
        "No se pudieron consultar las galerías de productos:",
        mediaResult.error
      );
    } else {
      for (const row of mediaResult.data ?? []) {
        const url = supabase.storage
          .from("product-media")
          .getPublicUrl(row.storage_path).data.publicUrl;

        const current = mediaByProduct.get(row.product_code) ?? [];

        current.push({
          url,
          mediaType: row.media_type === "video" ? "video" : "image",
          description: row.description,
          sortOrder: row.sort_order ?? 0,
        });

        mediaByProduct.set(row.product_code, current);
      }

      for (const [code, items] of mediaByProduct) {
        const ordered = [...items].sort(
          (a, b) => a.sortOrder - b.sortOrder
        );

        const coverIndex = ordered.findIndex(
          (item) => item.mediaType === "image"
        );

        if (coverIndex > 0) {
          const [cover] = ordered.splice(coverIndex, 1);
          ordered.unshift(cover);
        }

        mediaByProduct.set(code, ordered);
      }
    }

    // GALERÍAS DE ADICIONALES
    if (addonMediaResult.error) {
      console.error(
        "No se pudieron consultar las galerías de adicionales:",
        addonMediaResult.error
      );
    } else {
      for (const row of addonMediaResult.data ?? []) {
        const url = supabase.storage
          .from("product-media")
          .getPublicUrl(row.storage_path).data.publicUrl;

        const current = mediaByAddon.get(row.addon_code) ?? [];

        current.push({
          url,
          description: row.description,
        });

        mediaByAddon.set(row.addon_code, current);
      }
    }
  } catch (err) {
    error =
      err instanceof Error
        ? err.message
        : "No fue posible cargar la tienda.";
  }

  const categoryById = new Map(
    categories.map((category) => [category.id, category])
  );

  const assignmentByProduct = new Map(
    assignments.map((item) => [item.product_code, item])
  );

  const orderProducts = products
    .map((product) => {
      const assignment = assignmentByProduct.get(product.code);

      const category = assignment
        ? categoryById.get(assignment.category_id)
        : undefined;

      return {
        code: product.code,
        name: product.name,
        price: product.price,
        description: product.description,
        image: product.image,
        category: category?.name ?? "Otros diseños",
        categorySlug: category?.slug ?? "otros-disenos",
        allowCustomization: category?.allow_customization ?? true,
        media: mediaByProduct.get(product.code) ?? [],
        categoryOrder: category?.sort_order ?? 9999,
        productOrder: assignment?.sort_order ?? product.order,
      };
    })
    .sort(
      (a, b) =>
        a.categoryOrder - b.categoryOrder ||
        a.productOrder - b.productOrder
    )
    .map(({ categoryOrder, productOrder, ...product }) => product);

  const orderAddons = addons.map((addon) => ({
    code: addon.code,
    name: addon.name,
    price: addon.price,
    type: addon.type,
    description: addon.description,
    image: addon.image,
    min: addon.min,
    max: addon.max,
    requiresFile: addon.requiresFile,
    customText: addon.customText,
    allowsFile: addon.allowsFile,
    media: mediaByAddon.get(addon.code) ?? [],
  }));

  return (
    <main className="min-h-screen bg-[#fffdfc] text-[#49383d]">
      {/* ENCABEZADO */}
      <header className="sticky top-0 z-50 border-b border-[#f1e5e5] bg-[#fffdfc]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <a
            href="#inicio"
            className="text-xl font-semibold tracking-wide text-[#9d6475]"
          >
            ROSAS ETERNAS
            <span className="block text-[9px] tracking-[0.35em] text-[#b99b83]">
              DETALLES QUE PERDURAN
            </span>
          </a>

          <nav className="hidden items-center gap-6 text-sm md:flex">
            <a href="#inicio" className="hover:text-[#b87589]">
              Inicio
            </a>
            <a href="#realizar-pedido" className="hover:text-[#b87589]">
              Catálogo y pedidos
            </a>
          </nav>

          {/* BOTÓN PARA CONSULTAR EL ESTADO DEL PEDIDO */}
          <a
            href="/consultar-pedido"
            className="rounded-full border border-[#bd8997] px-4 py-2 text-sm text-[#9d6475] transition hover:bg-[#f8edef]"
          >
            Consultar estado
          </a>
        </div>
      </header>

      {/* INICIO */}
      <section id="inicio" className="bg-[#f8edef]">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-16 sm:px-6 md:grid-cols-2 md:py-24">
          <div>
            <p className="mb-5 text-xs font-semibold uppercase tracking-[0.3em] text-[#ad7887]">
              Hecho a mano con amor
            </p>

            <h1 className="text-4xl font-light leading-tight text-[#674852] sm:text-5xl md:text-6xl">
              Regala momentos que duran
              <span className="font-semibold italic text-[#b87589]">
                {" "}para siempre.
              </span>
            </h1>

            <p className="mt-6 max-w-lg leading-8 text-[#846e73]">
              Descubre nuestros arreglos de rosas eternas y detalles
              personalizados. Elige cada ramo, define sus colores y agrega
              los complementos que más te gusten.
            </p>

            <a
              href="#realizar-pedido"
              className="mt-8 inline-block rounded-full bg-[#a96f80] px-8 py-4 text-sm text-white transition hover:bg-[#8d5969]"
            >
              Explorar productos
            </a>

            <p className="mt-8 text-xs tracking-wide text-[#a58d91]">
              MANIZALES, COLOMBIA · ELABORACIÓN ARTESANAL
            </p>
          </div>

          <div className="flex aspect-square items-center justify-center rounded-t-full rounded-b-[45%] border border-[#e8cbd1] bg-gradient-to-br from-[#f3dce1] via-[#f9e9e9] to-[#e8c8cf]">
            <div className="text-center">
              <div className="text-8xl sm:text-9xl">🌹</div>
              <p className="mt-5 tracking-[0.3em] text-[#9d6475]">
                ROSAS ETERNAS
              </p>
              <p className="mt-2 text-sm italic text-[#a9878e]">
                Un detalle inolvidable
              </p>
            </div>
          </div>
        </div>
      </section>

      {error ? (
        <section className="mx-auto max-w-4xl px-5 py-16">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-red-800">
            <h2 className="text-xl font-semibold">
              No pudimos cargar el catálogo
            </h2>
            <p className="mt-2 text-sm">{error}</p>
            <p className="mt-2 text-xs">
              Comprueba los permisos de lectura de las tablas de Supabase.
            </p>
          </div>
        </section>
      ) : (
        <>
          {/* INFORMACIÓN DE LOS PRODUCTOS */}
          <section className="mx-auto max-w-7xl px-5 pt-10 sm:px-6">
            <div className="rounded-2xl border border-[#ead5d9] bg-[#fff8f8] p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <span className="text-2xl">♡</span>

                <div>
                  <h2 className="font-semibold text-[#805967]">
                    Antes de armar tu pedido
                  </h2>

                  <p className="mt-2 text-sm leading-7 text-[#846e73]">
                    Cada ramo incluye únicamente lo indicado en su descripción.
                    Los adicionales se seleccionan por separado durante la
                    personalización y tienen un costo independiente.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* CATÁLOGO Y CARRITO */}
          <OrderBuilder
            products={orderProducts}
            addons={orderAddons}
            deliveryRates={deliveryRates}
          />
        </>
      )}

      {/* PIE DE PÁGINA */}
      <footer className="bg-[#674852] px-6 py-12 text-center text-white">
        <h2 className="text-xl font-semibold tracking-widest">
          ROSAS ETERNAS
        </h2>

        <p className="mt-3 text-sm text-[#ead8dc]">
          Detalles artesanales hechos en Manizales, Colombia.
        </p>

        <a
          href="/admin/login"
          className="mt-7 inline-flex rounded-full border border-[#d7b9c1] px-6 py-2 text-xs tracking-wide text-[#ead8dc] transition hover:bg-white/10"
        >
          Administración
        </a>

        <p className="mt-6 text-xs tracking-wider text-[#d7b9c1]">
          © {new Date().getFullYear()} ROSAS ETERNAS. TODOS LOS DERECHOS
          RESERVADOS.
        </p>
      </footer>
    </main>
  );
}