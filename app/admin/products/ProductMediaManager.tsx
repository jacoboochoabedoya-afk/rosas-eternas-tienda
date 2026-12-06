
"use client";

import {
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type MediaItem = {
  product_code: string;
  storage_path: string;
  media_type: string;
  description: string | null;
  sort_order: number | null;
  variant_id?: string | null;
};

type Props = {
  productCode: string;
  media: MediaItem[];
  variantId?: string | null;
};

// Ordena los archivos y coloca la primera fotografía como portada.
function sortAndPinCover(items: MediaItem[]) {
  const sorted = [...items].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
  );

  const coverIndex = sorted.findIndex(
    (item) => item.media_type === "image"
  );

  if (coverIndex <= 0) return sorted;

  const [cover] = sorted.splice(coverIndex, 1);

  return [cover, ...sorted];
}

// Respeta el orden seleccionado por el administrador.
function keepRequestedOrder(items: MediaItem[]) {
  const ordered = [...items];

  const coverIndex = ordered.findIndex(
    (item) => item.media_type === "image"
  );

  if (coverIndex > 0) {
    const [cover] = ordered.splice(coverIndex, 1);
    ordered.unshift(cover);
  }

  return ordered;
}

export default function ProductMediaManager({
  productCode,
  media: initialMedia,
  variantId = null,
}: Props) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const supabase = createClient();

  // Cada galería carga solamente sus propias fotografías y videos.
  const [media, setMedia] = useState<MediaItem[]>(() =>
    sortAndPinCover(
      initialMedia.filter(
        (item) => (item.variant_id ?? null) === variantId
      )
    )
  );

  const [files, setFiles] = useState<File[]>([]);
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [deletingPath, setDeletingPath] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const orderedMedia = sortAndPinCover(media);

  const coverItem = orderedMedia.find(
    (item) => item.media_type === "image"
  );

  const hasCover = Boolean(coverItem);

  const busy = loading || reordering || deletingPath !== null;

  function selectFiles(event: ChangeEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(event.target.files ?? []);

    setFiles((current) => [...current, ...selectedFiles]);
    setMessage("");

    event.target.value = "";
  }

  function removeSelectedFile(indexToRemove: number) {
    setFiles((current) =>
      current.filter((_, index) => index !== indexToRemove)
    );

    setMessage("");
  }

  // Guarda el orden exclusivamente dentro de esta galería.
  async function persistOrder(
    nextMedia: MediaItem[],
    successMessage: string
  ) {
    setReordering(true);
    setMessage("");

    try {
      const normalized = keepRequestedOrder(nextMedia);

      for (let index = 0; index < normalized.length; index++) {
        const item = normalized[index];

        const baseQuery = supabase
          .from("product_media")
          .update({ sort_order: index + 1 })
          .eq("product_code", productCode)
          .eq("storage_path", item.storage_path);

        const { data, error } = variantId
          ? await baseQuery
              .eq("variant_id", variantId)
              .select("storage_path")
              .maybeSingle()
          : await baseQuery
              .is("variant_id", null)
              .select("storage_path")
              .maybeSingle();

        if (error) {
          throw new Error(error.message);
        }

        if (!data) {
          throw new Error(
            "No se encontró el archivo para actualizar. Comprueba los permisos de Supabase."
          );
        }
      }

      const updatedMedia = normalized.map((item, index) => ({
        ...item,
        sort_order: index + 1,
      }));

      setMedia(updatedMedia);
      setMessage(successMessage);

      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? "No se pudo guardar el orden: " + error.message
          : "Ocurrió un error al organizar la galería."
      );
    } finally {
      setReordering(false);
    }
  }

  // Selecciona una fotografía como portada.
  async function setAsCover(item: MediaItem) {
    if (item.media_type !== "image" || busy) return;

    const nextMedia = [
      item,
      ...orderedMedia.filter(
        (mediaItem) => mediaItem.storage_path !== item.storage_path
      ),
    ];

    await persistOrder(
      nextMedia,
      "¡Portada actualizada correctamente!"
    );
  }

  // Cambia el orden de las fotografías y videos.
  async function moveMedia(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;

    if (targetIndex < 0 || targetIndex >= orderedMedia.length) {
      return;
    }

    // La portada se cambia únicamente con su botón específico.
    if (hasCover && (index === 0 || targetIndex === 0)) {
      return;
    }

    const nextMedia = [...orderedMedia];

    [nextMedia[index], nextMedia[targetIndex]] = [
      nextMedia[targetIndex],
      nextMedia[index],
    ];

    await persistOrder(
      nextMedia,
      "El orden de la galería se actualizó correctamente."
    );
  }

  // Sube fotografías y videos.
  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (files.length === 0) {
      setMessage("Primero selecciona fotografías o videos.");
      return;
    }

    const invalidFile = files.find(
      (file) =>
        (!file.type.startsWith("image/") &&
          !file.type.startsWith("video/")) ||
        file.size > 50 * 1024 * 1024
    );

    if (invalidFile) {
      setMessage(
        "Todos los archivos deben ser imágenes o videos de máximo 50 MB."
      );
      return;
    }

    setLoading(true);

    const uploadedPaths: string[] = [];

    try {
      const newMedia: MediaItem[] = [];

      let nextOrder =
        orderedMedia.reduce(
          (highest, item) =>
            Math.max(highest, item.sort_order ?? 0),
          0
        ) + 1;

      for (const file of files) {
        const mediaType = file.type.startsWith("video/")
          ? "video"
          : "image";

        const safeName = file.name.replace(
          /[^a-zA-Z0-9._-]/g,
          "_"
        );

        const storagePath =
          `${productCode}/${crypto.randomUUID()}-${safeName}`;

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

        newMedia.push({
          product_code: productCode,
          storage_path: storagePath,
          media_type: mediaType,
          description: description.trim() || null,
          sort_order: nextOrder++,
          variant_id: variantId,
        });
      }

      const { error: databaseError } = await supabase
        .from("product_media")
        .insert(newMedia);

      if (databaseError) {
        throw new Error(databaseError.message);
      }

      setMedia((current) =>
        sortAndPinCover([...current, ...newMedia])
      );

      setFiles([]);
      setDescription("");

      setMessage("¡Todos los archivos se subieron correctamente!");

      router.refresh();
    } catch (error) {
      if (uploadedPaths.length > 0) {
        await supabase.storage
          .from("product-media")
          .remove(uploadedPaths);
      }

      setMessage(
        error instanceof Error
          ? "No se pudieron subir los archivos: " + error.message
          : "Ocurrió un error al subir los archivos."
      );
    } finally {
      setLoading(false);
    }
  }

  // Elimina un archivo únicamente de la galería actual.
  async function deleteMedia(item: MediaItem) {
    const confirmed = window.confirm(
      "¿Estás seguro de que deseas eliminar este archivo? Esta acción no se puede deshacer."
    );

    if (!confirmed) return;

    setDeletingPath(item.storage_path);
    setMessage("");

    try {
      const baseQuery = supabase
        .from("product_media")
        .delete()
        .eq("product_code", productCode)
        .eq("storage_path", item.storage_path);

      const { data, error: databaseError } = variantId
        ? await baseQuery
            .eq("variant_id", variantId)
            .select("storage_path")
            .maybeSingle()
        : await baseQuery
            .is("variant_id", null)
            .select("storage_path")
            .maybeSingle();

      if (databaseError) {
        throw new Error(databaseError.message);
      }

      if (!data) {
        throw new Error(
          "No se encontró el archivo o no tienes permiso para eliminarlo."
        );
      }

      setMedia((current) =>
        sortAndPinCover(
          current.filter(
            (mediaItem) =>
              mediaItem.storage_path !== item.storage_path
          )
        )
      );

      const { error: storageError } = await supabase.storage
        .from("product-media")
        .remove([item.storage_path]);

      if (storageError) {
        setMessage(
          "Se quitó de la galería, pero no se pudo borrar del almacenamiento: " +
            storageError.message
        );
      } else {
        setMessage("El archivo se eliminó correctamente.");
      }

      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? "No se pudo eliminar el archivo: " + error.message
          : "Ocurrió un error al eliminar el archivo."
      );
    } finally {
      setDeletingPath(null);
    }
  }

  return (
    <div className="mt-5 border-t border-gray-100 pt-5">
      <h3 className="mb-2 font-semibold text-gray-800">
        {variantId
          ? "Fotografías de esta presentación"
          : "Galería general del producto"}
      </h3>

      <p className="mb-4 text-xs text-gray-500">
        {variantId
          ? "Estas fotografías pertenecen exclusivamente a esta variante."
          : "Estas fotografías pertenecen al producto general."}
        {" "}
        La primera fotografía será la portada de esta galería.
      </p>

      {orderedMedia.length > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-3">
          {orderedMedia.map((item, index) => {
            const url = supabase.storage
              .from("product-media")
              .getPublicUrl(item.storage_path).data.publicUrl;

            const isCover =
              item.media_type === "image" &&
              coverItem?.storage_path === item.storage_path;

            const cannotMoveUp =
              busy ||
              index === 0 ||
              (hasCover && index === 1);

            const cannotMoveDown =
              busy ||
              index === orderedMedia.length - 1 ||
              (hasCover && isCover);

            return (
              <div
                key={item.storage_path}
                className={`overflow-hidden rounded-lg bg-white transition ${
                  isCover
                    ? "border-2 border-pink-500 shadow-md ring-2 ring-pink-200"
                    : "border border-pink-100"
                }`}
              >
                {item.media_type === "video" ? (
                  <video
                    src={url}
                    controls
                    preload="metadata"
                    className="h-32 w-full bg-black object-cover"
                  />
                ) : (
                  <img
                    src={url}
                    alt={item.description || "Fotografía del producto"}
                    className="h-32 w-full object-cover"
                  />
                )}

                <div className="flex items-center justify-between gap-1 p-2">
                  <span
                    className={`text-xs font-semibold ${
                      isCover ? "text-pink-700" : "text-gray-500"
                    }`}
                  >
                    {isCover ? "★ PORTADA" : `Posición ${index + 1}`}
                  </span>

                  <span className="text-xs text-gray-400">
                    {item.media_type === "video" ? "Video" : "Foto"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 px-2 pb-2">
                  <button
                    type="button"
                    onClick={() => moveMedia(index, -1)}
                    disabled={cannotMoveUp}
                    className="rounded-md bg-gray-100 p-2 text-xs font-medium text-gray-700 hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    ↑ Subir
                  </button>

                  <button
                    type="button"
                    onClick={() => moveMedia(index, 1)}
                    disabled={cannotMoveDown}
                    className="rounded-md bg-gray-100 p-2 text-xs font-medium text-gray-700 hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    ↓ Bajar
                  </button>
                </div>

                {item.media_type === "image" && !isCover && (
                  <button
                    type="button"
                    onClick={() => setAsCover(item)}
                    disabled={busy}
                    className="w-full border-t border-pink-100 bg-pink-50 p-2 text-xs font-semibold text-pink-700 hover:bg-pink-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    ★ Usar como portada
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => deleteMedia(item)}
                  disabled={busy}
                  className="w-full border-t border-red-100 bg-red-50 p-2 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {deletingPath === item.storage_path
                    ? "Eliminando..."
                    : "Eliminar archivo"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <form onSubmit={handleUpload} className="space-y-3">
        <input
          ref={fileInput}
          type="file"
          accept="image/*,video/*"
          multiple
          onChange={selectFiles}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={busy}
          className="w-full rounded-lg border-2 border-dashed border-pink-300 bg-pink-50 p-4 font-medium text-pink-700 hover:bg-pink-100 disabled:opacity-50"
        >
          + Seleccionar fotos y videos
        </button>

        {files.length > 0 && (
          <div className="rounded-lg bg-gray-50 p-3">
            <p className="mb-3 text-sm font-semibold text-gray-700">
              Archivos seleccionados: {files.length}
            </p>

            <div className="space-y-2">
              {files.map((file, index) => (
                <div
                  key={`${file.name}-${index}`}
                  className="flex items-center justify-between gap-2 rounded-md bg-white p-2"
                >
                  <p className="min-w-0 truncate text-xs text-gray-600">
                    {file.type.startsWith("video/") ? "🎬" : "🖼️"}{" "}
                    {file.name}
                  </p>

                  <button
                    type="button"
                    onClick={() => removeSelectedFile(index)}
                    disabled={busy}
                    className="shrink-0 rounded-md bg-red-50 px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:opacity-50"
                  >
                    Quitar ✕
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <input
          type="text"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Descripción (opcional)"
          className="w-full rounded-lg border p-3 text-sm"
        />

        {message && (
          <p className="rounded-lg bg-pink-50 p-3 text-sm text-pink-800">
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={busy || files.length === 0}
          className="w-full rounded-lg bg-pink-600 p-3 font-semibold text-white hover:bg-pink-700 disabled:opacity-50"
        >
          {loading
            ? "Subiendo archivos..."
            : "Guardar fotografías y videos"}
        </button>

        <p className="text-xs text-gray-400">
          Puedes seleccionar varios archivos. Máximo 50 MB por archivo.
        </p>
      </form>
    </div>
  );
}
