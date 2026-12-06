
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

type CategoryType = "product" | "addons";

type StoreCategory = {
  id: string;
  name: string;
  slug: string;
  category_type: CategoryType;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  allow_customization: boolean;
};

const SELECT_FIELDS =
  "id, name, slug, category_type, description, sort_order, is_active, allow_customization";

function createSlug(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-pink-500 focus:outline-none focus:ring-2 focus:ring-pink-100";

export default function CategoryManager() {
  const supabase = createClient();

  const [categories, setCategories] = useState<StoreCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryType, setCategoryType] =
    useState<CategoryType>("product");

  useEffect(() => {
    let active = true;

    async function loadCategories() {
      setLoading(true);

      const { data, error } = await supabase
        .from("store_categories")
        .select(SELECT_FIELDS)
        .order("sort_order", { ascending: true });

      if (!active) return;

      if (error) {
        setMessage("No se pudieron cargar las categorías: " + error.message);
      } else {
        setCategories((data ?? []) as StoreCategory[]);
      }

      setLoading(false);
    }

    void loadCategories();

    return () => {
      active = false;
    };
  }, []);

  async function createCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    const cleanName = name.trim();
    const slug = createSlug(cleanName);

    if (!cleanName || !slug) {
      setMessage("Escribe un nombre válido para la categoría.");
      return;
    }

    if (categories.some((category) => category.slug === slug)) {
      setMessage("Ya existe una categoría con ese nombre.");
      return;
    }

    setCreating(true);

    try {
      const sameType = categories.filter(
        (category) => category.category_type === categoryType
      );

      const nextOrder =
        Math.max(0, ...sameType.map((item) => item.sort_order)) + 10;

      const { data, error } = await supabase
        .from("store_categories")
        .insert({
          name: cleanName,
          slug,
          category_type: categoryType,
          description: description.trim() || null,
          sort_order: nextOrder,
          is_active: true,
          allow_customization: categoryType === "product",
        })
        .select(SELECT_FIELDS)
        .single();

      if (error) throw new Error(error.message);

      setCategories((current) =>
        [...current, data as StoreCategory].sort(
          (a, b) => a.sort_order - b.sort_order
        )
      );

      setName("");
      setDescription("");
      setCategoryType("product");

      setMessage("¡Categoría creada correctamente!");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? "No se pudo crear la categoría: " + error.message
          : "Ocurrió un error al crear la categoría."
      );
    } finally {
      setCreating(false);
    }
  }

  function updateLocalCategory(
    id: string,
    changes: Partial<StoreCategory>
  ) {
    setCategories((current) =>
      current.map((category) =>
        category.id === id ? { ...category, ...changes } : category
      )
    );
  }

  async function saveCategory(category: StoreCategory) {
    const cleanName = category.name.trim();
    const slug = createSlug(cleanName);

    if (!cleanName || !slug) {
      setMessage("El nombre de la categoría no puede estar vacío.");
      return;
    }

    if (
      categories.some(
        (item) => item.id !== category.id && item.slug === slug
      )
    ) {
      setMessage("Ya existe otra categoría con ese nombre.");
      return;
    }

    setSavingId(category.id);
    setMessage("");

    try {
      const { data, error } = await supabase
        .from("store_categories")
        .update({
          name: cleanName,
          slug,
          description: category.description?.trim() || null,
          is_active: category.is_active,
          allow_customization: category.allow_customization,
        })
        .eq("id", category.id)
        .select(SELECT_FIELDS)
        .single();

      if (error) throw new Error(error.message);

      setCategories((current) =>
        current.map((item) =>
          item.id === category.id ? (data as StoreCategory) : item
        )
      );

      setMessage(`La categoría "${cleanName}" se guardó correctamente.`);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? "No se pudo guardar: " + error.message
          : "Ocurrió un error al guardar la categoría."
      );
    } finally {
      setSavingId(null);
    }
  }

  async function moveCategory(
    category: StoreCategory,
    direction: -1 | 1
  ) {
    if (savingId || creating) return;

    const group = categories
      .filter((item) => item.category_type === category.category_type)
      .sort((a, b) => a.sort_order - b.sort_order);

    const currentIndex = group.findIndex(
      (item) => item.id === category.id
    );

    const targetIndex = currentIndex + direction;

    if (
      currentIndex < 0 ||
      targetIndex < 0 ||
      targetIndex >= group.length
    ) {
      return;
    }

    const reordered = [...group];

    [reordered[currentIndex], reordered[targetIndex]] = [
      reordered[targetIndex],
      reordered[currentIndex],
    ];

    const updated = reordered.map((item, index) => ({
      ...item,
      sort_order: (index + 1) * 10,
    }));

    setSavingId(category.id);
    setMessage("");

    try {
      for (const item of updated) {
        const { error } = await supabase
          .from("store_categories")
          .update({ sort_order: item.sort_order })
          .eq("id", item.id);

        if (error) throw new Error(error.message);
      }

      setCategories((current) =>
        current.map((item) => {
          const changed = updated.find(
            (ordered) => ordered.id === item.id
          );

          return changed ?? item;
        })
      );

      setMessage("Orden de categorías actualizado.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? "No se pudo cambiar el orden: " + error.message
          : "Ocurrió un error al ordenar."
      );
    } finally {
      setSavingId(null);
    }
  }

  const productCategories = categories
    .filter((item) => item.category_type === "product")
    .sort((a, b) => a.sort_order - b.sort_order);

  const addonCategories = categories
    .filter((item) => item.category_type === "addons")
    .sort((a, b) => a.sort_order - b.sort_order);

  function renderCategoryList(
    title: string,
    items: StoreCategory[]
  ) {
    return (
      <section className="mt-6">
        <h3 className="mb-3 font-semibold text-gray-800">{title}</h3>

        {items.length === 0 ? (
          <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-600">
            Todavía no hay categorías en esta sección.
          </p>
        ) : (
          <div className="space-y-3">
            {items.map((category, index) => (
              <article
                key={category.id}
                className="rounded-xl border border-pink-100 bg-white p-4"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-pink-50 px-2 py-1 text-xs font-semibold text-pink-700">
                      {index + 1}
                    </span>

                    <span
                      className={`rounded-full px-2 py-1 text-xs ${
                        category.is_active
                          ? "bg-green-100 text-green-700"
                          : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {category.is_active ? "Activa" : "Inactiva"}
                    </span>
                  </div>

                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => moveCategory(category, -1)}
                      disabled={index === 0 || savingId !== null}
                      className="rounded-md bg-gray-100 px-3 py-2 text-sm text-gray-800 disabled:opacity-40"
                      aria-label="Mover categoría hacia arriba"
                    >
                      ↑
                    </button>

                    <button
                      type="button"
                      onClick={() => moveCategory(category, 1)}
                      disabled={
                        index === items.length - 1 || savingId !== null
                      }
                      className="rounded-md bg-gray-100 px-3 py-2 text-sm text-gray-800 disabled:opacity-40"
                      aria-label="Mover categoría hacia abajo"
                    >
                      ↓
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-700">
                      Nombre
                    </label>

                    <input
                      value={category.name}
                      onChange={(event) =>
                        updateLocalCategory(category.id, {
                          name: event.target.value,
                        })
                      }
                      maxLength={80}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-700">
                      Descripción opcional
                    </label>

                    <textarea
                      value={category.description ?? ""}
                      onChange={(event) =>
                        updateLocalCategory(category.id, {
                          description: event.target.value,
                        })
                      }
                      rows={2}
                      maxLength={250}
                      className={inputClass}
                      placeholder="Describe qué encontrará el cliente en esta categoría."
                    />
                  </div>

                  {category.category_type === "product" && (
                    <label className="flex items-center gap-2 text-sm text-gray-800">
                      <input
                        type="checkbox"
                        checked={category.allow_customization}
                        onChange={(event) =>
                          updateLocalCategory(category.id, {
                            allow_customization: event.target.checked,
                          })
                        }
                        className="accent-pink-600"
                      />
                      Mostrar personalización al final de esta categoría
                    </label>
                  )}

                  <label className="flex items-center gap-2 text-sm text-gray-800">
                    <input
                      type="checkbox"
                      checked={category.is_active}
                      onChange={(event) =>
                        updateLocalCategory(category.id, {
                          is_active: event.target.checked,
                        })
                      }
                      className="accent-pink-600"
                    />
                    Categoría visible en la tienda
                  </label>

                  <button
                    type="button"
                    onClick={() => saveCategory(category)}
                    disabled={savingId !== null}
                    className="w-full rounded-lg bg-pink-600 p-2.5 text-sm font-semibold text-white hover:bg-pink-700 disabled:opacity-50"
                  >
                    {savingId === category.id
                      ? "Guardando..."
                      : "Guardar categoría"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    );
  }

  return (
    <div className="mt-8 rounded-2xl border border-pink-100 bg-white p-5 shadow-sm sm:p-7">
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-widest text-pink-600">
          Organización de la tienda
        </p>

        <h2 className="mt-2 text-2xl font-bold text-pink-800">
          Administrar categorías
        </h2>

        <p className="mt-2 text-sm leading-6 text-gray-600">
          Crea nuevas secciones, cambia sus nombres, organiza su orden
          y decide cuáles estarán visibles para los clientes.
        </p>
      </div>

      <div className="rounded-xl border border-pink-100 bg-pink-50/50 p-4">
        <h3 className="mb-3 font-semibold text-gray-800">
          + Agregar nueva categoría
        </h3>

        <form onSubmit={createCategory} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">
              Nombre de la categoría
            </label>

            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ej. Ramos de aniversario"
              maxLength={80}
              required
              className={inputClass}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">
              Tipo de sección
            </label>

            <select
              value={categoryType}
              onChange={(event) =>
                setCategoryType(event.target.value as CategoryType)
              }
              className={inputClass}
            >
              <option value="product">Categoría de productos</option>
              <option value="addons">Sección de adicionales</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">
              Descripción opcional
            </label>

            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              maxLength={250}
              placeholder="¿Qué productos tendrá esta sección?"
              className={inputClass}
            />
          </div>

          <button
            type="submit"
            disabled={creating || loading}
            className="w-full rounded-lg bg-pink-600 p-3 text-sm font-semibold text-white hover:bg-pink-700 disabled:opacity-50"
          >
            {creating ? "Creando categoría..." : "+ Crear categoría"}
          </button>
        </form>
      </div>

      {message && (
        <p className="mt-4 rounded-lg bg-pink-50 p-3 text-sm text-pink-900">
          {message}
        </p>
      )}

      {loading ? (
        <p className="py-8 text-center text-sm text-gray-600">
          Cargando categorías...
        </p>
      ) : (
        <>
          {renderCategoryList(
            "Categorías de productos",
            productCategories
          )}

          {renderCategoryList(
            "Secciones de adicionales",
            addonCategories
          )}
        </>
      )}

      <p className="mt-6 text-xs leading-5 text-gray-500">
        Consejo: desactiva una categoría cuando no quieras mostrarla.
        Así conservas su información para utilizarla nuevamente.
      </p>
    </div>
  );
}
