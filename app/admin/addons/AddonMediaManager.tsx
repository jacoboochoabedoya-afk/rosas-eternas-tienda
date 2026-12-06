
"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type AddonMediaItem = {
  id: string;
  addon_code: string;
  storage_path: string;
  media_type: string;
  description: string | null;
  sort_order: number;
};

type Props = {
  addonCode: string;
  media: AddonMediaItem[];
};

export default function AddonMediaManager({
  addonCode,
  media: initialMedia,
}: Props) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const supabase = createClient();

  const [media, setMedia] = useState<AddonMediaItem[]>(() =>
    [...initialMedia].sort((a, b) => a.sort_order - b.sort_order)
  );

  const [files, setFiles] = useState<File[]>([]);
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const orderedMedia = [...media].sort(
    (a, b) => a.sort_order - b.sort_order
  );

  function selectFiles(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);

    const invalid = selected.find(
      (file) =>
        !file.type.startsWith("image/") ||
        file.size > 50 * 1024 * 1024
    );

    if (invalid) {
      setMessage(
        "Selecciona solamente imágenes de máximo 50 MB cada una."
      );
    } else {
      setFiles((current) => [...current, ...selected]);
      setMessage("");
    }

    event.target.value = "";
  }

  function removeSelectedFile(index: number) {
    setFiles((current) =>
      current.filter((_, fileIndex) => fileIndex !== index)
    );
  }

  // Subir fotografías a Supabase Storage.
  async function uploadImages(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (files.length === 0) {
      setMessage("Primero selecciona al menos una fotografía.");
      return;
    }

    setLoading(true);

    const uploadedPaths: string[] = [];

    try {
      const nextMedia: AddonMediaItem[] = [];

      let nextOrder =
        orderedMedia.reduce(
          (highest, item) => Math.max(highest, item.sort_order),
          0
        ) + 1;

      for (const file of files) {
        const safeName = file.name.replace(
          /[^a-zA-Z0-9._-]/g,
          "_"
        );

        const storagePath =
          `addons/${addonCode}/${crypto.randomUUID()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from("product-media")
          .upload(storagePath, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type,
          });

        if (uploadError) {
          throw new Error(uploadError.message);
        }

        uploadedPaths.push(storagePath);

        nextMedia.push({
          id: crypto.randomUUID(),
          addon_code: addonCode,
          storage_path: storagePath,
          media_type: "image",
          description: description.trim() || null,
          sort_order: nextOrder++,
        });
      }

      const rowsToInsert = nextMedia.map((item) => ({
        addon_code: item.addon_code,
        storage_path: item.storage_path,
        media_type: item.media_type,
        description: item.description,
        sort_order: item.sort_order,
      }));

      const { data, error } = await supabase
        .from("addon_media")
        .insert(rowsToInsert)
        .select(
          "id, addon_code, storage_path, media_type, description, sort_order"
        );

      if (error) {
        throw new Error(error.message);
      }

      setMedia((current) =>
        [...current, ...(data ?? [])].sort(
          (a, b) => a.sort_order - b.sort_order
        )
      );

      setFiles([]);
      setDescription("");
      setMessage("¡Fotografías guardadas correctamente!");

      router.refresh();
    } catch (error) {
      if (uploadedPaths.length > 0) {
        await supabase.storage
          .from("product-media")
          .remove(uploadedPaths);
      }

      setMessage(
        error instanceof Error
          ? "No se pudieron subir las fotografías: " + error.message
          : "Ocurrió un error al subir las fotografías."
      );
    } finally {
      setLoading(false);
    }
  }

  // Cambiar la fotografía principal y el orden.
  async function persistOrder(
    nextMedia: AddonMediaItem[],
    successMessage: string
  ) {
    setBusy(true);
    setMessage("");

    try {
      const normalized = nextMedia.map((item, index) => ({
        ...item,
        sort_order: index + 1,
      }));

      for (const item of normalized) {
        const { data, error } = await supabase
          .from("addon_media")
          .update({ sort_order: item.sort_order })
          .eq("id", item.id)
          .eq("addon_code", addonCode)
          .select("id")
          .maybeSingle();

        if (error) throw new Error(error.message);

        if (!data) {
          throw new Error(
            "No se pudo actualizar una fotografía. Comprueba los permisos."
          );
        }
      }

      setMedia(normalized);
      setMessage(successMessage);
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? "No se pudo organizar la galería: " + error.message
          : "Ocurrió un error al organizar las fotografías."
      );
    } finally {
      setBusy(false);
    }
  }

  async function setAsCover(item: AddonMediaItem) {
    if (busy) return;

    const nextMedia = [
      item,
      ...orderedMedia.filter((photo) => photo.id !== item.id),
    ];

    await persistOrder(
      nextMedia,
      "¡Fotografía principal actualizada!"
    );
  }

  async function moveMedia(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;

    if (
      busy ||
      targetIndex < 0 ||
      targetIndex >= orderedMedia.length ||
      targetIndex === 0
    ) {
      return;
    }

    const nextMedia = [...orderedMedia];

    [nextMedia[index], nextMedia[targetIndex]] = [
      nextMedia[targetIndex],
      nextMedia[index],
    ];

    await persistOrder(
      nextMedia,
      "Orden de fotografías actualizado."
    );
  }

  // Eliminar fotografía de Supabase.
  async function deleteMedia(item: AddonMediaItem) {
    const confirmed = window.confirm(
      "¿Deseas eliminar esta fotografía definitivamente?"
    );

    if (!confirmed || busy) return;

    setBusy(true);
    setMessage("");

    try {
      const { data, error } = await supabase
        .from("addon_media")
        .delete()
        .eq("id", item.id)
        .eq("addon_code", addonCode)
        .select("storage_path")
        .maybeSingle();

      if (error) throw new Error(error.message);

      if (!data) {
        throw new Error(
          "No se encontró la fotografía o no tienes permiso para eliminarla."
        );
      }

      setMedia((current) =>
        current
          .filter((photo) => photo.id !== item.id)
          .map((photo, index) => ({
            ...photo,
            sort_order: index + 1,
          }))
      );

      const { error: storageError } = await supabase.storage
        .from("product-media")
        .remove([item.storage_path]);

      if (storageError) {
        setMessage(
          "Se eliminó de la galería, pero no del almacenamiento: " +
            storageError.message
        );
      } else {
        setMessage("Fotografía eliminada correctamente.");
      }

      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? "No se pudo eliminar: " + error.message
          : "Ocurrió un error al eliminar la fotografía."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-5 border-t border-gray-100 pt-5">
      <h3 className="font-semibold text-gray-800">
        Fotografías del adicional
      </h3>

      <p className="mt-1 text-xs leading-5 text-gray-500">
        Puedes agregar varias fotografías. La primera será la portada
        que aparecerá en el catálogo.
      </p>

      {orderedMedia.length > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          {orderedMedia.map((item, index) => {
            const url = supabase.storage
              .from("product-media")
              .getPublicUrl(item.storage_path).data.publicUrl;

            const isCover = index === 0;

            return (
              <div
                key={item.id}
                className={`overflow-hidden rounded-lg bg-white ${
                  isCover
                    ? "border-2 border-pink-500 shadow-md"
                    : "border border-pink-100"
                }`}
              >
                <img
                  src={url}
                  alt={item.description || "Fotografía del adicional"}
                  className="h-36 w-full bg-pink-50 object-contain"
                />

                <div className="p-2">
                  <p
                    className={`text-xs font-semibold ${
                      isCover ? "text-pink-700" : "text-gray-500"
                    }`}
                  >
                    {isCover ? "★ PORTADA" : `Foto ${index + 1}`}
                  </p>

                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => moveMedia(index, -1)}
                      disabled={busy || index <= 1}
                      className="flex-1 rounded-md bg-gray-100 p-2 text-xs text-gray-700 disabled:opacity-40"
                    >
                      ↑ Subir
                    </button>

                    <button
                      type="button"
                      onClick={() => moveMedia(index, 1)}
                      disabled={
                        busy || index === orderedMedia.length - 1
                      }
                      className="flex-1 rounded-md bg-gray-100 p-2 text-xs text-gray-700 disabled:opacity-40"
                    >
                      ↓ Bajar
                    </button>
                  </div>

                  {!isCover && (
                    <button
                      type="button"
                      onClick={() => setAsCover(item)}
                      disabled={busy}
                      className="mt-2 w-full rounded-md bg-pink-50 p-2 text-xs font-semibold text-pink-700 disabled:opacity-40"
                    >
                      Usar como portada
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => deleteMedia(item)}
                    disabled={busy}
                    className="mt-2 w-full rounded-md bg-red-50 p-2 text-xs font-semibold text-red-600 disabled:opacity-40"
                  >
                    Eliminar fotografía
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <form onSubmit={uploadImages} className="mt-4 space-y-3">
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          onChange={selectFiles}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={loading || busy}
          className="w-full rounded-lg border-2 border-dashed border-pink-300 bg-pink-50 p-4 font-medium text-pink-700 hover:bg-pink-100 disabled:opacity-50"
        >
          + Seleccionar fotografías
        </button>

        {files.length > 0 && (
          <div className="rounded-lg bg-gray-50 p-3">
            <p className="mb-2 text-sm font-semibold text-gray-800">
              Fotografías seleccionadas: {files.length}
            </p>

            {files.map((file, index) => (
              <div
                key={`${file.name}-${index}`}
                className="flex items-center justify-between gap-2 border-b border-gray-200 py-2 last:border-0"
              >
                <p className="min-w-0 truncate text-xs text-gray-600">
                  {file.name}
                </p>

                <button
                  type="button"
                  onClick={() => removeSelectedFile(index)}
                  className="shrink-0 text-xs font-semibold text-red-600"
                >
                  Quitar
                </button>
              </div>
            ))}
          </div>
        )}

        <input
          type="text"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Descripción de las fotografías (opcional)"
          className="w-full rounded-lg border border-gray-300 p-3 text-sm text-gray-900"
        />

        {message && (
          <p className="rounded-lg bg-pink-50 p-3 text-sm text-pink-800">
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={loading || busy || files.length === 0}
          className="w-full rounded-lg bg-pink-600 p-3 text-sm font-semibold text-white hover:bg-pink-700 disabled:opacity-50"
        >
          {loading ? "Subiendo fotografías..." : "Guardar fotografías"}
        </button>

        <p className="text-xs text-gray-500">
          Solo imágenes. Máximo 50 MB por archivo.
        </p>
      </form>
    </div>
  );
}
