
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  orderId: string;
  orderNumber: number;
};

export default function DeleteOrderButton({
  orderId,
  orderNumber,
}: Props) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState("");

  async function handleDelete() {
    const confirmed = window.confirm(
      `¿Enviar el pedido #${orderNumber} a la papelera? Podrás restaurarlo después. Sus comprobantes y fotografías se conservarán.`
    );

    if (!confirmed) return;

    setIsDeleting(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/orders/${orderId}`,
        {
          method: "DELETE",
          headers: {
            Accept: "application/json",
          },
        }
      );

      const result = await response.json();

      if (!response.ok) {
        setError(result.message || "No se pudo mover el pedido.");
        return;
      }

      router.refresh();
    } catch {
      setError("No se pudo conectar con el servidor.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={handleDelete}
        disabled={isDeleting}
        className="rounded-lg border border-orange-200 bg-white px-3 py-2 text-xs font-semibold text-orange-700 transition hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isDeleting ? "Enviando..." : "Enviar a papelera"}
      </button>

      {error && (
        <p className="max-w-xs text-xs text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
