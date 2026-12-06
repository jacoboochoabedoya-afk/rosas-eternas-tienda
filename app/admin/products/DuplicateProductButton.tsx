
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  productCode: string;
};

export default function DuplicateProductButton({ productCode }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function duplicateProduct() {
    setLoading(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/admin/products/duplicate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ productCode }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error || "No fue posible duplicar el producto."
        );
      }

      setMessage("Producto duplicado correctamente.");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Ocurrió un error al duplicar."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={duplicateProduct}
        disabled={loading}
        className="w-full rounded-lg border border-pink-300 bg-pink-50 px-4 py-2.5 text-sm font-semibold text-pink-700 transition hover:bg-pink-100 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Duplicando..." : "Duplicar"}
      </button>

      {message && (
        <p className="mt-2 text-xs text-green-700">{message}</p>
      )}

      {error && (
        <p className="mt-2 text-xs text-red-600">{error}</p>
      )}
    </div>
  );
}
