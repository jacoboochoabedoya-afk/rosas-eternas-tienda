
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  orderId: string;
  orderNumber: number;
};

export default function PermanentDeleteButton({
  orderId,
  orderNumber,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleDelete() {
    const confirmed = window.confirm(
      `¿Eliminar definitivamente el pedido #${orderNumber}? Esta acción no se puede deshacer.`
    );

    if (!confirmed) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/orders/${orderId}/permanent`,
        { method: "DELETE" }
      );

      const result = await response.json();

      if (!response.ok) {
        setError(result.message || "No se pudo eliminar el pedido.");
        return;
      }

      router.refresh();
    } catch {
      setError("Error de conexión al eliminar el pedido.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleDelete}
        disabled={loading}
        className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
      >
        {loading ? "Eliminando..." : "Borrar definitivamente"}
      </button>

      {error && (
        <p className="mt-2 text-xs text-red-700">{error}</p>
      )}
    </div>
  );
}
