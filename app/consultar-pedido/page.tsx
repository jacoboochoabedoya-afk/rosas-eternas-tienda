
"use client";

import { useEffect, useState, type FormEvent } from "react";

type OrderResult = {
  orderNumber: number;
  status: string;
  paymentStatus: string;
};

const ORDER_STEPS = [
  {
    key: "received",
    label: "Pedido recibido",
    description: "Recibimos tu pedido correctamente.",
  },
  {
    key: "confirmed",
    label: "Pedido confirmado",
    description: "Tu pedido fue revisado y confirmado.",
  },
  {
    key: "in_preparation",
    label: "En preparación",
    description: "Estamos elaborando tu pedido.",
  },
  {
    key: "ready",
    label: "Listo para entregar",
    description: "Tu pedido está listo.",
  },
  {
    key: "delivered",
    label: "Entregado",
    description: "Tu pedido fue entregado.",
  },
];

function getStatusLabel(status: string) {
  return (
    ORDER_STEPS.find((step) => step.key === status)?.label ??
    (status === "cancelled" ? "Pedido cancelado" : "Estado actualizado")
  );
}

function getPaymentInfo(status: string) {
  if (status === "paid") {
    return {
      title: "Pago verificado",
      description: "Confirmamos que el dinero llegó correctamente.",
    };
  }

  if (status === "proof_received") {
    return {
      title: "Comprobante recibido",
      description:
        "Recibimos tu comprobante. Estamos verificando que el dinero haya llegado a nuestra cuenta.",
    };
  }

  return {
    title: "Pago pendiente",
    description: "Tu pago todavía no aparece como verificado.",
  };
}

export default function ConsultarPedidoPage() {
  const [orderNumber, setOrderNumber] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  const [order, setOrder] = useState<OrderResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Permite abrir la página con el número del pedido ya escrito.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const number = params.get("pedido");

    if (number && /^\d{1,12}$/.test(number)) {
      setOrderNumber(number);
    }
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setOrder(null);
    setLoading(true);

    try {
      const response = await fetch("/api/orders/status", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        cache: "no-store",
        body: JSON.stringify({
          orderNumber,
          customerPhone,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success || !result.order) {
        throw new Error(
          result.message || "No se pudo consultar el pedido."
        );
      }

      setOrder(result.order as OrderResult);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Ocurrió un error al consultar el pedido."
      );
    } finally {
      setLoading(false);
    }
  }

  const currentStep = order
    ? ORDER_STEPS.findIndex((step) => step.key === order.status)
    : -1;

  const paymentInfo = order
    ? getPaymentInfo(order.paymentStatus)
    : null;

  return (
    <main className="min-h-screen bg-[#fffdfc] px-5 py-12 sm:px-6">
      <div className="mx-auto max-w-xl">
        <div className="text-center">
          <p className="text-xs uppercase tracking-[0.3em] text-[#ad7887]">
            Rosas Eternas
          </p>

          <h1 className="mt-3 text-3xl font-light text-[#674852]">
            Consulta tu pedido
          </h1>

          <p className="mt-3 text-sm leading-6 text-[#846e73]">
            Consulta el estado de tu compra ingresando el número de pedido
            y el celular que registraste al comprar.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mt-8 rounded-2xl border border-[#f0e3e4] bg-white p-5 shadow-sm sm:p-7"
        >
          <label className="block text-sm font-semibold text-[#76525d]">
            Número de pedido

            <input
              type="text"
              inputMode="numeric"
              value={orderNumber}
              onChange={(event) => setOrderNumber(event.target.value)}
              placeholder="Ej. 10025"
              required
              className="mt-2 block w-full rounded-lg border border-gray-300 p-3 font-normal"
            />
          </label>

          <label className="mt-5 block text-sm font-semibold text-[#76525d]">
            Celular registrado en la compra

            <input
              type="tel"
              value={customerPhone}
              onChange={(event) => setCustomerPhone(event.target.value)}
              placeholder="300 000 0000"
              required
              className="mt-2 block w-full rounded-lg border border-gray-300 p-3 font-normal"
            />
          </label>

          {error && (
            <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-6 w-full rounded-full bg-[#a96f80] px-6 py-4 font-semibold text-white transition hover:bg-[#8d5969] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading
              ? "Consultando..."
              : order
                ? "Actualizar estado"
                : "Consultar estado"}
          </button>
        </form>

        {order && paymentInfo && (
          <section className="mt-6 rounded-2xl border border-[#f0e3e4] bg-white p-5 shadow-sm sm:p-7">
            <div className="text-center">
              <p className="text-xs uppercase tracking-wide text-[#ad7887]">
                Número de pedido
              </p>

              <h2 className="mt-1 text-2xl font-semibold text-[#76525d]">
                #{order.orderNumber}
              </h2>

              <p className="mt-3 text-lg font-semibold text-[#9d6475]">
                {getStatusLabel(order.status)}
              </p>
            </div>

            {order.status === "cancelled" ? (
              <div className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">
                Este pedido fue cancelado. Comunícate con Rosas Eternas
                para obtener más información.
              </div>
            ) : (
              <div className="mt-7 space-y-5">
                {ORDER_STEPS.map((step, index) => {
                  const completed = currentStep >= index;
                  const active = currentStep === index;

                  return (
                    <div key={step.key} className="flex gap-3">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                          completed
                            ? "bg-[#a96f80] text-white"
                            : "bg-[#f0e3e4] text-[#947e83]"
                        }`}
                      >
                        {completed ? "✓" : index + 1}
                      </div>

                      <div>
                        <p
                          className={`text-sm font-semibold ${
                            active
                              ? "text-[#9d6475]"
                              : completed
                                ? "text-[#76525d]"
                                : "text-gray-400"
                          }`}
                        >
                          {step.label}
                        </p>

                        <p className="mt-1 text-xs text-gray-500">
                          {completed ? step.description : "Pendiente"}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-7 rounded-xl bg-[#fff8f8] p-4">
              <p className="text-sm font-semibold text-[#76525d]">
                Estado del pago: {paymentInfo.title}
              </p>

              <p className="mt-2 text-sm leading-6 text-[#846e73]">
                {paymentInfo.description}
              </p>
            </div>

            <p className="mt-5 text-center text-xs text-gray-500">
              Puedes volver a consultar esta página para revisar los cambios
              en tu pedido.
            </p>
          </section>
        )}

        <div className="mt-8 text-center">
          <a
            href="/"
            className="text-sm font-semibold text-[#9d6475] hover:underline"
          >
            ← Volver a Rosas Eternas
          </a>
        </div>
      </div>
    </main>
  );
}
