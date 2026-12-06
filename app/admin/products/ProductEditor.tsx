
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type ProductData = {
  product_code: string;
  name: string;
  price: number | string;
  description: string | null;
  image_url: string | null;
  is_available: boolean;
};

type Props = {
  product: ProductData | null;
};

export default function ProductEditor({ product }: Props) {
  const router = useRouter();

  const [open, setOpen] = useState(!product);
  const [name, setName] = useState(product?.name ?? "");
  const [price, setPrice] = useState(String(product?.price ?? ""));
  const [description, setDescription] = useState(
    product?.description ?? ""
  );
  const [imageUrl, setImageUrl] = useState(
    product?.image_url ?? ""
  );
  const [isAvailable, setIsAvailable] = useState(
    product?.is_available ?? true
  );

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    const cleanName = name.trim();
    const numericPrice = Number(price);

    if (!cleanName) {
      setMessage("Escribe el nombre del producto.");
      return;
    }

    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setMessage("Escribe un precio válido mayor que cero.");
      return;
    }

    setSaving(true);

    try {
      const supabase = createClient();

      const productData = {
        name: cleanName,
        price: numericPrice,
        description: description.trim(),
        image_url: imageUrl.trim(),
        is_available: isAvailable,
        updated_at: new Date().toISOString(),
      };

      if (product) {
        const { error } = await supabase
          .from("store_products")
          .update(productData)
          .eq("product_code", product.product_code);

        if (error) throw new Error(error.message);

        setMessage("Producto actualizado correctamente.");
      } else {
        const { data: existingCodes, error: codesError } =
          await supabase
            .from("store_products")
            .select("product_code");

        if (codesError) throw new Error(codesError.message);

        const highestNumber = (existingCodes ?? []).reduce(
          (highest, item) => {
            const match = item.product_code.match(/^ROS(\d+)$/);
            return match
              ? Math.max(highest, Number(match[1]))
              : highest;
          },
          0
        );

        const newCode = `ROS${String(highestNumber + 1).padStart(3, "0")}`;

        const { data: lastProduct, error: orderError } =
          await supabase
            .from("store_products")
            .select("sort_order")
            .order("sort_order", { ascending: false })
            .limit(1)
            .maybeSingle();

        if (orderError) throw new Error(orderError.message);

        const nextOrder = Number(lastProduct?.sort_order ?? 0) + 10;

        const { error } = await supabase
          .from("store_products")
          .insert({
            product_code: newCode,
            ...productData,
            category: "",
            sort_order: nextOrder,
            is_available: true,
          });

        if (error) throw new Error(error.message);

        setName("");
        setPrice("");
        setDescription("");
        setImageUrl("");
        setIsAvailable(true);

        setMessage(`¡Producto creado correctamente! Código: ${newCode}`);
      }

      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? "No se pudo guardar: " + error.message
          : "Ocurrió un error al guardar el producto."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mb-5">
      {product ? (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="w-full rounded-lg border border-pink-200 bg-pink-50 px-4 py-3 text-sm font-semibold text-pink-800 hover:bg-pink-100"
        >
          {open ? "Cerrar edición ▲" : "Editar información del producto"}
        </button>
      ) : (
        <div className="mb-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-pink-600">
            Nuevas publicaciones
          </p>
          <h2 className="mt-1 text-xl font-bold text-pink-800">
            Agregar un producto
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            Registra un nuevo diseño en tu catálogo.
          </p>
        </div>
      )}

      {open && (
        <form
          onSubmit={saveProduct}
          className="mt-3 space-y-3 rounded-xl border border-pink-100 bg-pink-50/50 p-4"
        >
          {product && (
            <div className="rounded-lg bg-white p-3 text-xs font-semibold text-pink-700">
              Código del producto: {product.product_code}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-800">
              Nombre del producto
            </label>

            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={120}
              placeholder="Ej. Ramo grande de rosas rojas"
              className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-pink-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-800">
              Precio de venta (COP)
            </label>

            <input
              type="number"
              min="1"
              step="1"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              required
              placeholder="Ej. 90000"
              className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-pink-500 focus:outline-none"
            />

            <p className="mt-1 text-xs text-gray-500">
              Escribe el precio sin puntos. Ejemplo: 90000.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-800">
              Descripción
            </label>

            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="Describe el diseño, cantidad de rosas y detalles incluidos."
              className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-pink-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-800">
              Enlace de fotografía principal (opcional)
            </label>

            <input
              type="url"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-pink-500 focus:outline-none"
            />

            <p className="mt-1 text-xs text-gray-500">
              También puedes subir las fotografías desde el administrador
              de galerías que tiene cada producto.
            </p>
          </div>

          <label className="flex items-center gap-2 text-sm font-medium text-gray-800">
            <input
              type="checkbox"
              checked={isAvailable}
              onChange={(event) => setIsAvailable(event.target.checked)}
              className="accent-pink-600"
            />
            Producto visible en la tienda
          </label>

          {message && (
            <p className="rounded-lg bg-white p-3 text-sm text-gray-800">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-pink-600 p-3 text-sm font-semibold text-white hover:bg-pink-700 disabled:opacity-50"
          >
            {saving
              ? "Guardando..."
              : product
                ? "Guardar cambios"
                : "Crear producto"}
          </button>

          {product && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancelar
            </button>
          )}
        </form>
      )}
    </section>
  );
}
