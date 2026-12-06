
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

import AddonEditor from "./AddonEditor";
import AddonMediaManager from "./AddonMediaManager";

// Permite que esta página espere los datos dinámicos durante la solicitud.
export const instant = false;

type Addon = {
  addon_code: string;
  name: string;
  price: number | string;
  addon_type: string;
  description: string | null;
  image_url: string | null;
  is_available: boolean;
  min_quantity: number;
  max_quantity: number;
  compatible_with_all: boolean;
  requires_file: boolean;
  allows_custom_text: boolean;
  allows_file: boolean;
  sort_order: number;
};

type AddonMedia = {
  id: string;
  addon_code: string;
  storage_path: string;
  media_type: string;
  description: string | null;
  sort_order: number;
};

function formatCOP(value: number | string) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

export default async function AdminAddonsPage() {
  await connection();

  const supabase = await createClient();

  // 1. Verificar sesión.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/admin/login");
  }

  // 2. Verificar administrador.
  const { data: admin } = await supabase
    .from("store_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!admin) {
    redirect("/");
  }

  // 3. Consultar adicionales y sus fotografías.
  const [addonsResult, mediaResult] = await Promise.all([
    supabase
      .from("store_addons")
      .select(
        "addon_code, name, price, addon_type, description, image_url, is_available, min_quantity, max_quantity, compatible_with_all, requires_file, allows_custom_text, allows_file, sort_order"
      )
      .order("sort_order", { ascending: true }),

    supabase
      .from("addon_media")
      .select(
        "id, addon_code, storage_path, media_type, description, sort_order"
      )
      .order("sort_order", { ascending: true }),
  ]);

  let error = "";

  if (addonsResult.error) {
    error =
      "No se pudieron consultar los adicionales: " +
      addonsResult.error.message;
  } else if (mediaResult.error) {
    error =
      "No se pudieron consultar las fotografías: " +
      mediaResult.error.message;
  }

  const addons = (addonsResult.data ?? []) as Addon[];
  const mediaRows = (mediaResult.data ?? []) as AddonMedia[];

  const availableCount = addons.filter(
    (addon) => addon.is_available
  ).length;

  // 4. Agrupar fotografías por código de adicional.
  const mediaByAddon = new Map<string, AddonMedia[]>();

  for (const item of mediaRows) {
    const current = mediaByAddon.get(item.addon_code) ?? [];
    current.push(item);
    mediaByAddon.set(item.addon_code, current);
  }

  return (
    <main className="min-h-screen bg-[#fff8fa] p-4 text-gray-800 sm:p-6">
      <div className="mx-auto max-w-6xl">
        {/* ENCABEZADO */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium tracking-widest text-pink-500">
              ROSAS ETERNAS
            </p>

            <h1 className="mt-2 text-2xl font-bold text-pink-800 sm:text-3xl">
              Administración de adicionales
            </h1>

            <p className="mt-2 text-sm text-gray-600">
              Administra complementos, precios y fotografías.
            </p>
          </div>

          <div className="flex gap-2">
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
            <div className="mb-6 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-pink-100 bg-white p-5 shadow-sm">
                <p className="text-sm text-gray-600">
                  Adicionales registrados
                </p>

                <p className="mt-1 text-3xl font-bold text-pink-700">
                  {addons.length}
                </p>
              </div>

              <div className="rounded-xl border border-pink-100 bg-white p-5 shadow-sm">
                <p className="text-sm text-gray-600">
                  Adicionales disponibles
                </p>

                <p className="mt-1 text-3xl font-bold text-pink-700">
                  {availableCount}
                </p>
              </div>
            </div>

            {/* CREAR ADICIONAL */}
            <div className="mb-8 rounded-2xl border border-pink-100 bg-white p-5 shadow-sm">
              <AddonEditor addon={null} />
            </div>

            {/* LISTA DE ADICIONALES */}
            <div className="mb-5">
              <h2 className="text-xl font-bold text-pink-800">
                Tus adicionales
              </h2>

              <p className="mt-1 text-sm text-gray-600">
                Cada complemento tiene su propia información y galería.
              </p>
            </div>

            {addons.length === 0 ? (
              <div className="rounded-xl bg-white p-8 text-center text-gray-600">
                Todavía no hay adicionales registrados.
              </div>
            ) : (
              <div className="grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {addons.map((addon) => {
                  const addonMedia =
                    mediaByAddon.get(addon.addon_code) ?? [];

                  // Primera fotografía de la galería.
                  const cover = addonMedia.find(
                    (item) => item.media_type === "image"
                  );

                  const galleryImage = cover
                    ? supabase.storage
                        .from("product-media")
                        .getPublicUrl(cover.storage_path)
                        .data.publicUrl
                    : "";

                  // Utilizar el enlace antiguo como respaldo.
                  const fallbackImage =
                    addon.image_url &&
                    /^https?:\/\//i.test(addon.image_url)
                      ? addon.image_url
                      : "";

                  const imageUrl = galleryImage || fallbackImage;

                  return (
                    <article
                      key={addon.addon_code}
                      className="overflow-hidden rounded-2xl border border-pink-100 bg-white shadow-sm"
                    >
                      {/* PORTADA DEL ADICIONAL */}
                      <div className="flex h-56 items-center justify-center overflow-hidden bg-pink-50">
                        {imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={imageUrl}
                            alt={addon.name}
                            className="h-full w-full object-contain p-2"
                          />
                        ) : (
                          <div className="text-center">
                            <span className="text-6xl">🎀</span>
                            <p className="mt-2 text-xs text-gray-500">
                              Sin fotografía
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="p-5">
                        {/* INFORMACIÓN */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-pink-600">
                            {addon.addon_code}
                          </span>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-medium ${
                              addon.is_available
                                ? "bg-green-100 text-green-700"
                                : "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {addon.is_available
                              ? "Disponible"
                              : "Desactivado"}
                          </span>
                        </div>

                        <h2 className="mt-3 text-lg font-semibold text-gray-900">
                          {addon.name}
                        </h2>

                        <p className="mt-1 text-xl font-bold text-pink-700">
                          {formatCOP(addon.price)}
                        </p>

                        {addon.addon_type && (
                          <p className="mt-2 text-xs text-gray-600">
                            Tipo: {addon.addon_type}
                          </p>
                        )}

                        <p className="mt-2 text-xs text-gray-600">
                          Cantidad permitida: {addon.min_quantity} a{" "}
                          {addon.max_quantity}
                        </p>

                        {addon.description && (
                          <p className="mt-3 text-sm leading-6 text-gray-600">
                            {addon.description}
                          </p>
                        )}

                        {/* EDITAR INFORMACIÓN */}
                        <div className="mt-5 border-t border-gray-100 pt-4">
                          <AddonEditor addon={addon} />
                        </div>

                        {/* ADMINISTRAR FOTOGRAFÍAS */}
                        <AddonMediaManager
                          key={addon.addon_code}
                          addonCode={addon.addon_code}
                          media={addonMedia}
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
