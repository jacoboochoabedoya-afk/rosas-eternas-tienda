
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type CategoryOption = {
  id: string;
  name: string;
};

type Props = {
  productCode: string;
  categories: CategoryOption[];
  initialCategoryId: string | null;
  initialSortOrder: number;
};

export default function ProductCategorySelector({
  productCode,
  categories,
  initialCategoryId,
  initialSortOrder,
}: Props) {
  const router = useRouter();
  const supabase = createClient();

  const [categoryId, setCategoryId] = useState(
    initialCategoryId ?? ""
  );
  const [sortOrder, setSortOrder] = useState(
    String(initialSortOrder)
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function saveAssignment() {
    setMessage("");

    if (!categoryId) {
      setMessage("Selecciona una categoría.");
      return;
    }

    const parsedOrder = Number(sortOrder);

    if (
      !Number.isInteger(parsedOrder) ||
      parsedOrder < 1
    ) {
      setMessage("El orden debe ser un número entero mayor que cero.");
      return;
    }

    setSaving(true);

    try {
      const { error } = await supabase
        .from("product_category_assignments")
        .upsert(
          {
            product_code: productCode,
            category_id: categoryId,
            sort_order: parsedOrder,
            updated_at: new Date().toISOString(),
          },
          {
            onConflict: "product_code",
          }
        );

      if (error) {
        throw new Error(error.message);
      }

      setMessage("¡Categoría y orden guardados correctamente!");

      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? "No se pudo guardar: " + error.message
          : "Ocurrió un error al guardar la categoría."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-5 rounded-xl border border-pink-100 bg-pink-50/50 p-4">
      <h3 className="font-semibold text-gray-800">
        Organización de la publicación
      </h3>

      <p className="mt-1 text-xs leading-5 text-gray-500">
        Selecciona dónde aparecerá este producto en la tienda y
        establece su posición dentro de esa categoría.
      </p>

      <div className="mt-4 space-y-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">
            Categoría del producto
          </label>

          <select
            value={categoryId}
            onChange={(event) => {
              setCategoryId(event.target.value);
              setMessage("");
            }}
            disabled={saving}
            className="w-full rounded-lg border border-gray-200 bg-white p-3 text-sm"
          >
            <option value="">Seleccionar categoría</option>

            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">
            Orden dentro de la categoría
          </label>

          <input
            type="number"
            min="1"
            step="1"
            value={sortOrder}
            onChange={(event) => {
              setSortOrder(event.target.value);
              setMessage("");
            }}
            disabled={saving}
            className="w-full rounded-lg border border-gray-200 bg-white p-3 text-sm"
          />
        </div>

        {message && (
          <p
            className="rounded-lg bg-white p-3 text-xs text-pink-800"
            role="status"
          >
            {message}
          </p>
        )}

        <button
          type="button"
          onClick={saveAssignment}
          disabled={saving || categories.length === 0}
          className="w-full rounded-lg bg-pink-600 p-3 text-sm font-semibold text-white hover:bg-pink-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Guardando..." : "Guardar categoría y orden"}
        </button>
      </div>
    </div>
  );
}
