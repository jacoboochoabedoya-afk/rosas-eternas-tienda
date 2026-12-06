
"use client";

import { useState } from "react";

type DeliveryRate = {
  id: string;
  neighborhood: string;
  commune: string | null;
  delivery_fee: number;
  regular_fee: number | null;
  is_active: boolean;
  requires_quote: boolean;
};

type RateStat = {
  rateId: string;
  count: number;
  average: number | null;
};

type Props = {
  rates: DeliveryRate[];
  stats: RateStat[];
  saveRate: (formData: FormData) => Promise<void>;
  resetRate: (formData: FormData) => Promise<void>;
};

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function money(value: number) {
  return "$" + Math.round(value).toLocaleString("es-CO");
}

export default function DeliveryRateSearch({
  rates,
  stats,
  saveRate,
  resetRate,
}: Props) {
  const [search, setSearch] = useState("");

  const filteredRates = rates.filter((rate) =>
    normalize(rate.neighborhood).includes(normalize(search)) ||
    normalize(rate.commune ?? "").includes(normalize(search))
  );

  const searched = search.trim().length > 0;

  return (
    <section className="mt-8">
      <h2 className="text-xl font-bold text-gray-900">
        Tarifas por barrio
      </h2>

      <p className="mt-1 text-sm text-gray-600">
        Busca un barrio para consultar o modificar su tarifa.
      </p>

      <div className="relative mt-4">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Escribe el nombre del barrio..."
          className="w-full rounded-xl border border-gray-300 bg-white p-4 text-gray-900 outline-none focus:border-pink-500 focus:ring-2 focus:ring-pink-100"
        />
      </div>

      <p className="mt-3 text-sm text-gray-500">
        {!searched
          ? `${rates.length} barrios disponibles. Escribe uno para buscar.`
          : `${filteredRates.length} resultado(s) encontrado(s).`}
      </p>

      {!searched && (
        <div className="mt-4 rounded-xl border border-dashed border-gray-300 bg-white p-6 text-center">
          <p className="font-semibold text-gray-800">
            Busca el barrio que necesitas
          </p>
          <p className="mt-1 text-sm text-gray-500">
            Los 112 barrios no se mostrarán desplegados.
          </p>
        </div>
      )}

      {searched && filteredRates.length === 0 && (
        <div className="mt-4 rounded-xl bg-white p-6 text-center">
          <p className="font-semibold text-gray-800">
            No encontramos ese barrio.
          </p>
          <p className="mt-1 text-sm text-gray-500">
            Comprueba el nombre e inténtalo nuevamente.
          </p>
        </div>
      )}

      <div className="mt-4 space-y-4">
        {filteredRates.map((rate) => {
          const stat = stats.find(
            (item) => item.rateId === rate.id
          );

          return (
            <article
              key={rate.id}
              className="rounded-xl border border-pink-100 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-gray-900">
                    {rate.neighborhood}
                  </h3>

                  <p className="text-xs text-gray-500">
                    {rate.commune ?? "Comuna sin identificar"}
                  </p>
                </div>

                {rate.requires_quote ? (
                  <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-800">
                    Tarifa pendiente
                  </span>
                ) : (
                  <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-800">
                    Tarifa configurada
                  </span>
                )}
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">
                    Costo promedio real
                  </p>
                  <p className="mt-1 font-bold text-gray-900">
                    {stat?.average !== null && stat?.average !== undefined
                      ? money(stat.average)
                      : "Sin recorridos"}
                  </p>
                  <p className="text-xs text-gray-500">
                    {stat?.count ?? 0} recorridos
                  </p>
                </div>

                <div className="rounded-lg bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">
                    Tarifa para el cliente
                  </p>
                  <p className="mt-1 font-bold text-gray-900">
                    {rate.requires_quote
                      ? "Pendiente"
                      : money(Number(rate.delivery_fee))}
                  </p>
                </div>

                <div className="rounded-lg bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">
                    Tarifa habitual
                  </p>
                  <p className="mt-1 font-bold text-gray-900">
                    {rate.regular_fee !== null
                      ? money(Number(rate.regular_fee))
                      : "No registrada"}
                  </p>
                </div>
              </div>

              <form
                action={saveRate}
                className="mt-4 grid gap-3 sm:grid-cols-3"
              >
                <input
                  type="hidden"
                  name="rateId"
                  value={rate.id}
                />

                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Precio del domicilio
                  </label>
                  <input
                    name="deliveryFee"
                    type="number"
                    min="0"
                    max="100000"
                    step="1"
                    required
                    defaultValue={
                      rate.requires_quote
                        ? ""
                        : Number(rate.delivery_fee)
                    }
                    placeholder="Ej. 9000"
                    className="w-full rounded-lg border border-gray-300 p-2 text-gray-900"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Precio habitual (opcional)
                  </label>
                  <input
                    name="regularFee"
                    type="number"
                    min="0"
                    max="100000"
                    step="1"
                    defaultValue={rate.regular_fee ?? ""}
                    placeholder="Ej. 12000"
                    className="w-full rounded-lg border border-gray-300 p-2 text-gray-900"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-pink-700 p-2 font-semibold text-white hover:bg-pink-800"
                  >
                    Guardar tarifa
                  </button>
                </div>
              </form>

              {!rate.requires_quote && (
                <form action={resetRate} className="mt-3">
                  <input
                    type="hidden"
                    name="rateId"
                    value={rate.id}
                  />

                  <button
                    type="submit"
                    className="text-xs font-medium text-orange-700 hover:underline"
                  >
                    Dejar pendiente de cotización
                  </button>
                </form>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
