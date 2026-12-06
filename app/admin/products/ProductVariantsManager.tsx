
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import ProductMediaManager from "./ProductMediaManager";

type ProductVariant = {
  id: string;
  product_code: string;
  name: string;
  color: string | null;
  price_override: number | string | null;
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

type Props = {
  productCode: string;
  basePrice: number;
  variants: ProductVariant[];
  media: ProductMedia[];
};

function formatCOP(value: number) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value);
}

function parsePrice(value: number | string | null): number | null {
  const raw = String(value ?? "").trim();

  if (!raw) return null;

  const parsed = Number(raw.replace(/[^\d]/g, ""));

  return Number.isFinite(parsed) ? parsed : NaN;
}

export default function ProductVariantsManager({
  productCode,
  basePrice,
  variants: initialVariants,
  media,
}: Props) {
  const router = useRouter();
  const supabase = createClient();

  const [variants, setVariants] = useState<ProductVariant[]>(() =>
    [...initialVariants].sort(
      (a, b) => a.sort_order - b.sort_order
    )
  );

  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [duplicatingFrom, setDuplicatingFrom] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const busy =
    creating ||
    savingId !== null ||
    deletingId !== null;

  function updateVariant(
    id: string,
    field: keyof ProductVariant,
    value: string | boolean | number | null
  ) {
    setVariants((current) =>
      current.map((variant) =>
        variant.id === id
          ? { ...variant, [field]: value }
          : variant
      )
    );
  }

  // PREPARAR UNA COPIA DE LA PRESENTACIÓN
  function duplicateVariant(variant: ProductVariant) {
    setNewName(`${variant.name} (copia)`);
    setNewColor(variant.color ?? "");
    setNewPrice(
      variant.price_override == null
        ? ""
        : String(variant.price_override)
    );

    setDuplicatingFrom(variant.name);
    setMessage("");

    document
      .getElementById(`form-presentacion-${productCode}`)
      ?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
  }

  // CREAR UNA PRESENTACIÓN NUEVA O DUPLICADA
  async function createVariant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    const name = newName.trim();

    if (!name) {
      setMessage("Escribe el nombre de la presentación.");
      return;
    }

    const price = parsePrice(newPrice);

    if (Number.isNaN(price)) {
      setMessage("El precio debe ser un número válido.");
      return;
    }

    setCreating(true);

    try {
      const nextOrder =
        variants.reduce(
          (highest, variant) =>
            Math.max(highest, variant.sort_order ?? 0),
          0
        ) + 1;

      const { data, error } = await supabase
        .from("product_variants")
        .insert({
          product_code: productCode,
          name,
          color: newColor.trim() || null,
          price_override: price,
          is_available: true,
          sort_order: nextOrder,
        })
        .select(
          "id, product_code, name, color, price_override, is_available, sort_order"
        )
        .single();

      if (error) {
        throw new Error(error.message);
      }

      setVariants((current) => [...current, data as ProductVariant]);

      setNewName("");
      setNewColor("");
      setNewPrice("");

      setMessage(
        duplicatingFrom
          ? `¡Presentación duplicada desde ${duplicatingFrom}! Ahora puedes subir sus propias fotografías.`
          : "¡Presentación creada correctamente!"
      );

      setDuplicatingFrom(null);

      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? "No se pudo crear la presentación: " + error.message
          : "Ocurrió un error al crear la presentación."
      );
    } finally {
      setCreating(false);
    }
  }

  // GUARDAR CAMBIOS DE UNA PRESENTACIÓN
  async function saveVariant(variant: ProductVariant) {
    setSavingId(variant.id);
    setMessage("");

    const price = parsePrice(variant.price_override);

    if (Number.isNaN(price)) {
      setMessage("El precio de la presentación no es válido.");
      setSavingId(null);
      return;
    }

    if (!variant.name.trim()) {
      setMessage("El nombre de la presentación no puede estar vacío.");
      setSavingId(null);
      return;
    }

    try {
      const { data, error } = await supabase
        .from("product_variants")
        .update({
          name: variant.name.trim(),
          color: variant.color?.trim() || null,
          price_override: price,
          is_available: variant.is_available,
          sort_order: variant.sort_order,
        })
        .eq("id", variant.id)
        .eq("product_code", productCode)
        .select(
          "id, product_code, name, color, price_override, is_available, sort_order"
        )
        .maybeSingle();

      if (error) {
        throw new Error(error.message);
      }

      if (!data) {
        throw new Error(
          "No se pudo actualizar la presentación. Comprueba los permisos de Supabase."
        );
      }

      setVariants((current) =>
        current.map((item) =>
          item.id === variant.id
            ? (data as ProductVariant)
            : item
        )
      );

      setMessage("¡Presentación actualizada correctamente!");

      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? "No se pudo guardar: " + error.message
          : "Ocurrió un error al guardar la presentación."
      );
    } finally {
      setSavingId(null);
    }
  }

  // ELIMINAR UNA PRESENTACIÓN
  async function deleteVariant(variant: ProductVariant) {
    const confirmed = window.confirm(
      `¿Deseas eliminar la presentación "${variant.name}" y todas sus fotografías? Esta acción no se puede deshacer.`
    );

    if (!confirmed) return;

    setDeletingId(variant.id);
    setMessage("");

    try {
      const { data: files, error: mediaError } = await supabase
        .from("product_media")
        .select("storage_path")
        .eq("product_code", productCode)
        .eq("variant_id", variant.id);

      if (mediaError) {
        throw new Error(mediaError.message);
      }

      const { data, error } = await supabase
        .from("product_variants")
        .delete()
        .eq("id", variant.id)
        .eq("product_code", productCode)
        .select("id")
        .maybeSingle();

      if (error) {
        throw new Error(error.message);
      }

      if (!data) {
        throw new Error("No se pudo eliminar la presentación.");
      }

      setVariants((current) =>
        current.filter((item) => item.id !== variant.id)
      );

      const paths = (files ?? []).map(
        (file) => file.storage_path
      );

      let storageWarning = "";

      if (paths.length > 0) {
        const { error: storageError } = await supabase.storage
          .from("product-media")
          .remove(paths);

        if (storageError) {
          storageWarning =
            " La presentación se eliminó, pero algunos archivos quedaron en almacenamiento: " +
            storageError.message;
        }
      }

      setMessage(
        storageWarning ||
          "La presentación y sus fotografías se eliminaron correctamente."
      );

      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? "No se pudo eliminar: " + error.message
          : "Ocurrió un error al eliminar la presentación."
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="mt-5 border-t border-pink-100 pt-5">
      <h3 className="mb-2 text-lg font-semibold text-gray-800">
        Presentaciones y colores
      </h3>

      <p className="mb-4 text-xs leading-5 text-gray-500">
        Crea y duplica diseños. Cada presentación tiene su propia galería
        de fotografías y videos.
      </p>

      <div className="mb-5 rounded-lg bg-pink-50 p-3">
        <p className="text-xs text-pink-700">
          Precio original del producto
        </p>

        <p className="mt-1 text-lg font-bold text-pink-800">
          {formatCOP(basePrice)}
        </p>

        <p className="mt-1 text-xs text-pink-600">
          Si una presentación no tiene precio propio, utilizará este valor.
        </p>
      </div>

      {/* FORMULARIO PARA CREAR O DUPLICAR */}
      <div
        id={`form-presentacion-${productCode}`}
        className="mb-6 rounded-xl border border-gray-200 bg-white p-4"
      >
        <h4 className="mb-3 font-semibold text-gray-800">
          {duplicatingFrom
            ? `Duplicar: ${duplicatingFrom}`
            : "+ Crear nueva presentación"}
        </h4>

        {duplicatingFrom && (
          <p className="mb-3 rounded-lg bg-purple-50 p-3 text-xs text-purple-800">
            Se copiarán el nombre, color y precio. La nueva presentación
            tendrá una galería independiente y vacía. Cambia el nombre
            antes de guardarla.
          </p>
        )}

        <form onSubmit={createVariant} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              Nombre de la presentación
            </label>

            <input
              type="text"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="Ej. Aurora, Místico, Cielo eterno..."
              className="w-full rounded-lg border border-gray-200 p-3 text-sm outline-none focus:border-pink-400"
              maxLength={100}
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              Color
            </label>

            <input
              type="text"
              value={newColor}
              onChange={(event) => setNewColor(event.target.value)}
              placeholder="Ej. Rosa rosa, azul, verde..."
              className="w-full rounded-lg border border-gray-200 p-3 text-sm outline-none focus:border-pink-400"
              maxLength={60}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              Precio especial (opcional)
            </label>

            <input
              type="number"
              min="0"
              step="1000"
              value={newPrice}
              onChange={(event) => setNewPrice(event.target.value)}
              placeholder={`Vacío = ${formatCOP(basePrice)}`}
              className="w-full rounded-lg border border-gray-200 p-3 text-sm outline-none focus:border-pink-400"
            />

            <p className="mt-1 text-xs text-gray-400">
              Déjalo vacío si mantiene el precio original.
            </p>
          </div>

          {message && (
            <p className="rounded-lg bg-pink-50 p-3 text-sm text-pink-800">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-pink-600 p-3 text-sm font-semibold text-white hover:bg-pink-700 disabled:opacity-50"
          >
            {creating
              ? "Guardando..."
              : duplicatingFrom
                ? "Crear presentación duplicada"
                : "Crear presentación"}
          </button>

          {duplicatingFrom && (
            <button
              type="button"
              onClick={() => {
                setDuplicatingFrom(null);
                setNewName("");
                setNewColor("");
                setNewPrice("");
                setMessage("");
              }}
              className="w-full rounded-lg border border-gray-200 p-3 text-sm text-gray-600"
            >
              Cancelar duplicación
            </button>
          )}
        </form>
      </div>

      {/* PRESENTACIONES REGISTRADAS */}
      <div className="space-y-5">
        {variants.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 p-6 text-center">
            <p className="text-sm font-medium text-gray-600">
              Todavía no hay presentaciones.
            </p>
          </div>
        ) : (
          [...variants]
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((variant, index) => {
              const variantPrice =
                variant.price_override === null ||
                variant.price_override === ""
                  ? basePrice
                  : Number(variant.price_override);

              const variantMedia = media.filter(
                (item) => item.variant_id === variant.id
              );

              return (
                <section
                  key={variant.id}
                  className="overflow-hidden rounded-xl border border-pink-100 bg-white"
                >
                  <div className="border-b border-pink-100 bg-pink-50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="font-semibold text-pink-800">
                          {variant.name}
                        </h4>

                        <p className="mt-1 text-xs text-gray-500">
                          {variant.color || "Sin color especificado"}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-1 text-xs ${
                            variant.is_available
                              ? "bg-green-100 text-green-700"
                              : "bg-gray-200 text-gray-600"
                          }`}
                        >
                          {variant.is_available
                            ? "Disponible"
                            : "Desactivada"}
                        </span>

                        <button
                          type="button"
                          onClick={() => duplicateVariant(variant)}
                          disabled={busy}
                          className="rounded-lg bg-purple-700 px-3 py-2 text-xs font-semibold text-white hover:bg-purple-800 disabled:opacity-50"
                        >
                          Duplicar
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 p-4">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Nombre
                      </label>

                      <input
                        type="text"
                        value={variant.name}
                        onChange={(event) =>
                          updateVariant(
                            variant.id,
                            "name",
                            event.target.value
                          )
                        }
                        maxLength={100}
                        className="w-full rounded-lg border p-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Color
                      </label>

                      <input
                        type="text"
                        value={variant.color ?? ""}
                        onChange={(event) =>
                          updateVariant(
                            variant.id,
                            "color",
                            event.target.value
                          )
                        }
                        maxLength={60}
                        className="w-full rounded-lg border p-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Precio especial
                      </label>

                      <input
                        type="number"
                        min="0"
                        step="1000"
                        value={variant.price_override ?? ""}
                        onChange={(event) =>
                          updateVariant(
                            variant.id,
                            "price_override",
                            event.target.value
                          )
                        }
                        className="w-full rounded-lg border p-2 text-sm"
                      />

                      <p className="mt-1 text-xs text-gray-400">
                        Precio aplicado: {formatCOP(variantPrice)}
                      </p>
                    </div>

                    <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        checked={variant.is_available}
                        onChange={(event) =>
                          updateVariant(
                            variant.id,
                            "is_available",
                            event.target.checked
                          )
                        }
                        className="h-4 w-4 accent-pink-600"
                      />
                      Disponible
                    </label>

                    <button
                      type="button"
                      onClick={() => saveVariant(variant)}
                      disabled={busy}
                      className="w-full rounded-lg bg-pink-600 p-3 text-sm font-semibold text-white hover:bg-pink-700 disabled:opacity-50"
                    >
                      {savingId === variant.id
                        ? "Guardando..."
                        : "Guardar cambios"}
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteVariant(variant)}
                      disabled={busy}
                      className="w-full rounded-lg border border-red-200 bg-red-50 p-2 text-sm font-medium text-red-600 hover:bg-red-100 disabled:opacity-50"
                    >
                      {deletingId === variant.id
                        ? "Eliminando..."
                        : "Eliminar presentación"}
                    </button>
                  </div>

                  <div className="border-t border-gray-100 px-4 pb-4">
                    <ProductMediaManager
                      key={variant.id}
                      productCode={productCode}
                      variantId={variant.id}
                      media={variantMedia}
                    />
                  </div>
                </section>
              );
            })
        )}
      </div>
    </div>
  );
}
