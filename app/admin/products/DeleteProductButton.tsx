"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  productCode: string;
  productName: string;
};

export default function DeleteProductButton({
  productCode,
  productName,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function deleteProduct() {
    const confirmed = window.confirm(
      "¿Eliminar " + productName + " (" + productCode + ")?\n\n" +
      "Se eliminarán sus presentaciones, fotografías, videos y categorías.\n" +
      "Los pedidos históricos no se modificarán."
    );

    if (!confirmed) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/products/delete", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ productCode }),
      });

      const rawResponse = await response.text();

      let result: {
        error?: string;
        warning?: string | null;
        success?: boolean;
      } | null = null;

      try {
        result = rawResponse ? JSON.parse(rawResponse) : null;
      } catch {
        result = null;
      }

      if (!response.ok) {
        const detail =
          result?.error ||
          rawResponse ||
          "La API no devolvió detalles.";

        throw new Error(
          "Error HTTP " + response.status + ": " + detail
        );
      }

      if (!result || !result.success) {
        throw new Error(
          "La API respondió, pero no confirmó la eliminación."
        );
      }

      window.alert(
        result.warning ||
        "La presentación " + productCode + " se eliminó correctamente."
      );

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Ocurrió un error desconocido."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={deleteProduct}
        disabled={loading}
        className="w-full rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Eliminando..." : "Eliminar presentación"}
      </button>

      {error && (
        <p className="mt-2 rounded-lg bg-red-50 p-3 text-xs text-red-700 break-words">
          {error}
        </p>
      )}
    </div>
  );
}
