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
      `¿Estás seguro de eliminar "${productName}" (${productCode})?

Se eliminarán el producto, sus presentaciones, fotografías, videos y categorías.

Los pedidos históricos no se modificarán.

Esta acción no se puede deshacer.`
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

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error || "No fue posible eliminar el producto."
        );
      }

      window.alert(
        result?.warning ||
          `El producto ${productCode} se eliminó correctamente.`
      );

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Ocurrió un error al eliminar el producto."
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
        <p className="mt-2 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
