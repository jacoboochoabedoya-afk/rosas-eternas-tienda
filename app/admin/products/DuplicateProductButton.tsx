"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export type DuplicateProductResult = {
  originalCode: string;
  originalName: string;
  newCode: string;
  newName: string;
};

type Props = {
  productCode: string;
  productName: string;
  onDuplicated?: (result: DuplicateProductResult) => void;
};

export default function DuplicateProductButton({
  productCode,
  productName,
  onDuplicated,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [lastDuplicate, setLastDuplicate] =
    useState<DuplicateProductResult | null>(null);
  const [error, setError] = useState("");

  async function duplicateProduct() {
    setLoading(true);
    setLastDuplicate(null);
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

      if (!response.ok || !result?.product_code) {
        throw new Error(
          result?.error || "No fue posible duplicar el producto."
        );
      }

      const duplicateInfo: DuplicateProductResult = {
        originalCode: result.original_code || productCode,
        originalName: result.original_name || productName,
        newCode: result.product_code,
        newName: result.name || `${productName} (copia)`,
      };

      setLastDuplicate(duplicateInfo);
      onDuplicated?.(duplicateInfo);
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
        {loading ? "Duplicando..." : "Duplicar producto"}
      </button>

      {lastDuplicate && (
        <div
          role="status"
          className="mt-2 rounded-lg border border-green-200 bg-green-50 p-2.5 text-xs leading-5 text-green-800"
        >
          <p className="font-semibold">
            Copia creada correctamente ({lastDuplicate.newCode})
          </p>
          <p className="mt-0.5 break-words">
            Original:{" "}
            <span className="font-medium">{lastDuplicate.originalCode}</span>{" "}
            → Copia:{" "}
            <span className="font-medium">{lastDuplicate.newName}</span>
          </p>
        </div>
      )}

      {error && (
        <p className="mt-2 text-xs text-red-600 break-words">{error}</p>
      )}
    </div>
  );
}
