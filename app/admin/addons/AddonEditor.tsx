
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type AddonData = {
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

type Props = {
  addon: AddonData | null;
};

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-pink-500 focus:outline-none";

export default function AddonEditor({ addon }: Props) {
  const router = useRouter();

  const [open, setOpen] = useState(!addon);
  const [name, setName] = useState(addon?.name ?? "");
  const [price, setPrice] = useState(String(addon?.price ?? ""));
  const [type, setType] = useState(addon?.addon_type ?? "");
  const [description, setDescription] = useState(
    addon?.description ?? ""
  );
  const [imageUrl, setImageUrl] = useState(
    addon?.image_url ?? ""
  );

  const [minQuantity, setMinQuantity] = useState(
    String(addon?.min_quantity ?? 1)
  );
  const [maxQuantity, setMaxQuantity] = useState(
    String(addon?.max_quantity ?? 1)
  );

  const [available, setAvailable] = useState(
    addon?.is_available ?? true
  );
  const [compatibleWithAll, setCompatibleWithAll] = useState(
    addon?.compatible_with_all ?? true
  );
  const [requiresFile, setRequiresFile] = useState(
    addon?.requires_file ?? false
  );
  const [customText, setCustomText] = useState(
    addon?.allows_custom_text ?? false
  );
  const [allowsFile, setAllowsFile] = useState(
    addon?.allows_file ?? false
  );

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function saveAddon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    const cleanName = name.trim();
    const numericPrice = Number(price);
    const minimum = Number(minQuantity);
    const maximum = Number(maxQuantity);

    if (!cleanName) {
      setMessage("Escribe el nombre del adicional.");
      return;
    }

    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setMessage("Escribe un precio válido mayor que cero.");
      return;
    }

    if (
      !Number.isInteger(minimum) ||
      !Number.isInteger(maximum) ||
      minimum < 1 ||
      maximum < minimum
    ) {
      setMessage(
        "Revisa las cantidades. La mínima debe ser al menos 1 y la máxima no puede ser menor."
      );
      return;
    }

    setSaving(true);

    try {
      const supabase = createClient();

      const addonData = {
        name: cleanName,
        price: numericPrice,
        addon_type: type.trim(),
        description: description.trim(),
        image_url: imageUrl.trim(),
        is_available: available,
        min_quantity: minimum,
        max_quantity: maximum,
        compatible_with_all: compatibleWithAll,
        requires_file: requiresFile,
        allows_custom_text: customText,
        allows_file: allowsFile,
        updated_at: new Date().toISOString(),
      };

      if (addon) {
        const { error } = await supabase
          .from("store_addons")
          .update(addonData)
          .eq("addon_code", addon.addon_code);

        if (error) throw new Error(error.message);

        setMessage("Adicional actualizado correctamente.");
      } else {
        // Generar el siguiente código AD automáticamente.
        const { data: existingCodes, error: codesError } =
          await supabase
            .from("store_addons")
            .select("addon_code");

        if (codesError) throw new Error(codesError.message);

        const highestNumber = (existingCodes ?? []).reduce(
          (highest, item) => {
            const match = item.addon_code.match(/^AD(\d+)$/);

            return match
              ? Math.max(highest, Number(match[1]))
              : highest;
          },
          0
        );

        const newCode = `AD${String(highestNumber + 1).padStart(3, "0")}`;

        // Obtener el siguiente orden.
        const { data: lastAddon, error: orderError } =
          await supabase
            .from("store_addons")
            .select("sort_order")
            .order("sort_order", { ascending: false })
            .limit(1)
            .maybeSingle();

        if (orderError) throw new Error(orderError.message);

        const nextOrder = Number(lastAddon?.sort_order ?? 0) + 10;

        const { error } = await supabase
          .from("store_addons")
          .insert({
            addon_code: newCode,
            ...addonData,
            sort_order: nextOrder,
          });

        if (error) throw new Error(error.message);

        setName("");
        setPrice("");
        setType("");
        setDescription("");
        setImageUrl("");
        setMinQuantity("1");
        setMaxQuantity("1");
        setAvailable(true);
        setCompatibleWithAll(true);
        setRequiresFile(false);
        setCustomText(false);
        setAllowsFile(false);

        setMessage(`¡Adicional creado correctamente! Código: ${newCode}`);
      }

      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? "No se pudo guardar: " + error.message
          : "Ocurrió un error al guardar el adicional."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mb-5">
      {addon ? (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="w-full rounded-lg border border-pink-200 bg-pink-50 px-4 py-3 text-sm font-semibold text-pink-800 hover:bg-pink-100"
        >
          {open ? "Cerrar edición ▲" : "Editar adicional"}
        </button>
      ) : (
        <div className="mb-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-pink-600">
            Nuevos complementos
          </p>
          <h2 className="mt-1 text-xl font-bold text-pink-800">
            Agregar un adicional
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            Registra un nuevo complemento para tus productos.
          </p>
        </div>
      )}

      {open && (
        <form
          onSubmit={saveAddon}
          className="mt-3 space-y-3 rounded-xl border border-pink-100 bg-pink-50/50 p-4"
        >
          {addon && (
            <div className="rounded-lg bg-white p-3 text-xs font-semibold text-pink-700">
              Código: {addon.addon_code}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-800">
              Nombre del adicional
            </label>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={120}
              placeholder="Ej. Corona pequeña"
              className={inputClass}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-800">
              Precio en COP
            </label>
            <input
              type="number"
              min="1"
              step="1"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              required
              placeholder="Ej. 5000"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-gray-500">
              Escribe el valor sin puntos. Ejemplo: 5000.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-800">
              Tipo de adicional
            </label>
            <input
              value={type}
              onChange={(event) => setType(event.target.value)}
              placeholder="Ej. Decoración"
              className={inputClass}
            />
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
              placeholder="Información sobre este complemento."
              className={inputClass}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-800">
              Enlace de fotografía (opcional)
            </label>
            <input
              type="url"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.target.value)}
              placeholder="https://..."
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-800">
                Cantidad mínima
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={minQuantity}
                onChange={(event) => setMinQuantity(event.target.value)}
                required
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-800">
                Cantidad máxima
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={maxQuantity}
                onChange={(event) => setMaxQuantity(event.target.value)}
                required
                className={inputClass}
              />
            </div>
          </div>

          <div className="space-y-3 rounded-lg bg-white p-3">
            <p className="text-sm font-semibold text-gray-800">
              Opciones del adicional
            </p>

            <label className="flex items-center gap-2 text-sm text-gray-800">
              <input
                type="checkbox"
                checked={compatibleWithAll}
                onChange={(event) =>
                  setCompatibleWithAll(event.target.checked)
                }
                className="accent-pink-600"
              />
              Compatible con todos los productos
            </label>

            <label className="flex items-center gap-2 text-sm text-gray-800">
              <input
                type="checkbox"
                checked={requiresFile}
                onChange={(event) =>
                  setRequiresFile(event.target.checked)
                }
                className="accent-pink-600"
              />
              Requiere que el cliente adjunte un archivo
            </label>

            <label className="flex items-center gap-2 text-sm text-gray-800">
              <input
                type="checkbox"
                checked={allowsFile}
                onChange={(event) =>
                  setAllowsFile(event.target.checked)
                }
                className="accent-pink-600"
              />
              Permite adjuntar un archivo
            </label>

            <label className="flex items-center gap-2 text-sm text-gray-800">
              <input
                type="checkbox"
                checked={customText}
                onChange={(event) =>
                  setCustomText(event.target.checked)
                }
                className="accent-pink-600"
              />
              Permite escribir un texto personalizado
            </label>

            <label className="flex items-center gap-2 text-sm font-medium text-gray-800">
              <input
                type="checkbox"
                checked={available}
                onChange={(event) => setAvailable(event.target.checked)}
                className="accent-pink-600"
              />
              Adicional visible en la tienda
            </label>
          </div>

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
              : addon
                ? "Guardar cambios"
                : "Crear adicional"}
          </button>

          {addon && (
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
