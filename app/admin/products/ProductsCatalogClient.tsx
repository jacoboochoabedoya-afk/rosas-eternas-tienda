"use client";

import { useMemo, useState } from "react";

import ProductMediaManager from "./ProductMediaManager";
import ProductCategorySelector from "./ProductCategorySelector";
import ProductEditor from "./ProductEditor";
import DuplicateProductButton, {
  type DuplicateProductResult,
} from "./DuplicateProductButton";
import DeleteProductButton from "./DeleteProductButton";

export type AdminProduct = {
  product_code: string;
  name: string;
  price: number | string;
  category: string | null;
  description: string | null;
  image_url: string | null;
  is_available: boolean;
  sort_order: number;
};

export type AdminProductMedia = {
  product_code: string;
  storage_path: string;
  media_type: string;
  description: string | null;
  sort_order: number | null;
  variant_id: string | null;
};

export type AdminProductCategory = {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
};

export type AdminProductAssignment = {
  product_code: string;
  category_id: string;
  sort_order: number;
};

type AvailabilityFilter = "all" | "available" | "unavailable";

const UNCATEGORIZED_ID = "__uncategorized__";

type Props = {
  products: AdminProduct[];
  categories: AdminProductCategory[];
  assignmentsByProduct: Record<string, AdminProductAssignment>;
  mediaByProduct: Record<string, AdminProductMedia[]>;
  coverUrlByProduct: Record<string, string>;
};

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function formatCOP(value: number | string) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function isNamedCopy(name: string) {
  return /\(copia\)\s*$/i.test(name.trim());
}

export default function ProductsCatalogClient({
  products,
  categories,
  assignmentsByProduct,
  mediaByProduct,
  coverUrlByProduct,
}: Props) {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [availabilityFilter, setAvailabilityFilter] =
    useState<AvailabilityFilter>("all");
  const [collapsedCategories, setCollapsedCategories] = useState<
    Record<string, boolean>
  >({});

  const [lastDuplicate, setLastDuplicate] =
    useState<DuplicateProductResult | null>(null);
  const [copiedFromByCode, setCopiedFromByCode] = useState<
    Record<string, string>
  >({});
  const [copiesByOriginal, setCopiesByOriginal] = useState<
    Record<string, string[]>
  >({});
  const [highlightedCode, setHighlightedCode] = useState<string | null>(null);

  const validCategoryIds = useMemo(
    () => new Set(categories.map((category) => category.id)),
    [categories]
  );

  // Obtener la categoría real asignada a un producto (o sin categoría).
  const getProductGroupId = useMemo(() => {
    return (productCode: string) => {
      const assignment = assignmentsByProduct[productCode];
      if (assignment && validCategoryIds.has(assignment.category_id)) {
        return assignment.category_id;
      }
      return UNCATEGORIZED_ID;
    };
  }, [assignmentsByProduct, validCategoryIds]);

  const normalizedSearch = normalizeText(search);
  const hasActiveFilters =
    normalizedSearch.length > 0 ||
    selectedCategory !== "all" ||
    availabilityFilter !== "all";

  // Conteos totales reales (antes de aplicar filtros).
  const availabilityCounts = useMemo(() => {
    let available = 0;
    let unavailable = 0;
    for (const product of products) {
      if (product.is_available) {
        available += 1;
      } else {
        unavailable += 1;
      }
    }
    return { total: products.length, available, unavailable };
  }, [products]);

  const totalCountByCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const category of categories) {
      counts[category.id] = 0;
    }
    counts[UNCATEGORIZED_ID] = 0;

    for (const product of products) {
      const groupId = getProductGroupId(product.product_code);
      counts[groupId] = (counts[groupId] ?? 0) + 1;
    }

    return counts;
  }, [categories, products, getProductGroupId]);

  // Ordenar productos dentro de cada categoría usando el orden real guardado.
  const allProductsByGroup = useMemo(() => {
    const groups: Record<string, AdminProduct[]> = {};
    for (const category of categories) {
      groups[category.id] = [];
    }
    groups[UNCATEGORIZED_ID] = [];

    for (const product of products) {
      const groupId = getProductGroupId(product.product_code);
      if (!groups[groupId]) {
        groups[groupId] = [];
      }
      groups[groupId].push(product);
    }

    for (const groupId of Object.keys(groups)) {
      groups[groupId].sort((a, b) => {
        if (groupId !== UNCATEGORIZED_ID) {
          const orderA =
            assignmentsByProduct[a.product_code]?.sort_order ?? a.sort_order;
          const orderB =
            assignmentsByProduct[b.product_code]?.sort_order ?? b.sort_order;
          if (orderA !== orderB) {
            return orderA - orderB;
          }
        } else if (a.sort_order !== b.sort_order) {
          return a.sort_order - b.sort_order;
        }

        return a.product_code.localeCompare(b.product_code, "es");
      });
    }

    return groups;
  }, [categories, products, assignmentsByProduct, getProductGroupId]);

  const filteredProductsCount = useMemo(() => {
    return products.filter((product) => {
      const groupId = getProductGroupId(product.product_code);

      if (selectedCategory !== "all" && groupId !== selectedCategory) {
        return false;
      }

      if (availabilityFilter === "available" && !product.is_available) {
        return false;
      }

      if (availabilityFilter === "unavailable" && product.is_available) {
        return false;
      }

      if (normalizedSearch) {
        const matchesName = normalizeText(product.name).includes(
          normalizedSearch
        );
        const matchesCode = normalizeText(product.product_code).includes(
          normalizedSearch
        );
        if (!matchesName && !matchesCode) {
          return false;
        }
      }

      return true;
    }).length;
  }, [
    products,
    selectedCategory,
    availabilityFilter,
    normalizedSearch,
    getProductGroupId,
  ]);

  // Construir las secciones visibles respetando el orden de categorías de Supabase.
  const sections = useMemo(() => {
    const filterProduct = (product: AdminProduct) => {
      if (availabilityFilter === "available" && !product.is_available) {
        return false;
      }

      if (availabilityFilter === "unavailable" && product.is_available) {
        return false;
      }

      if (normalizedSearch) {
        const matchesName = normalizeText(product.name).includes(
          normalizedSearch
        );
        const matchesCode = normalizeText(product.product_code).includes(
          normalizedSearch
        );
        if (!matchesName && !matchesCode) {
          return false;
        }
      }

      return true;
    };

    const result: {
      id: string;
      name: string;
      description: string | null;
      isActive: boolean;
      isUncategorized: boolean;
      totalCount: number;
      items: AdminProduct[];
    }[] = [];

    for (const category of categories) {
      if (selectedCategory !== "all" && selectedCategory !== category.id) {
        continue;
      }

      const allItems = allProductsByGroup[category.id] ?? [];
      const items = allItems.filter(filterProduct);

      // Al buscar o filtrar por disponibilidad, ocultar secciones sin coincidencias
      // salvo que el usuario haya seleccionado explícitamente esa categoría.
      if (
        items.length === 0 &&
        selectedCategory !== category.id &&
        (normalizedSearch.length > 0 || availabilityFilter !== "all")
      ) {
        continue;
      }

      result.push({
        id: category.id,
        name: category.name,
        description: category.description,
        isActive: category.is_active,
        isUncategorized: false,
        totalCount: allItems.length,
        items,
      });
    }

    const uncategorizedAll = allProductsByGroup[UNCATEGORIZED_ID] ?? [];
    if (
      (uncategorizedAll.length > 0 && selectedCategory === "all") ||
      selectedCategory === UNCATEGORIZED_ID
    ) {
      const uncategorizedItems = uncategorizedAll.filter(filterProduct);
      const shouldShow =
        selectedCategory === UNCATEGORIZED_ID ||
        uncategorizedItems.length > 0 ||
        (!normalizedSearch && availabilityFilter === "all");

      if (shouldShow) {
        result.push({
          id: UNCATEGORIZED_ID,
          name: "Sin categoría asignada",
          description:
            "Productos que todavía no tienen una categoría asignada en Supabase.",
          isActive: true,
          isUncategorized: true,
          totalCount: uncategorizedAll.length,
          items: uncategorizedItems,
        });
      }
    }

    return result;
  }, [
    categories,
    allProductsByGroup,
    selectedCategory,
    availabilityFilter,
    normalizedSearch,
  ]);

  function clearFilters() {
    setSearch("");
    setSelectedCategory("all");
    setAvailabilityFilter("all");
  }

  function toggleCategoryCollapse(categoryId: string) {
    setCollapsedCategories((current) => ({
      ...current,
      [categoryId]: !current[categoryId],
    }));
  }

  function expandAllCategories() {
    setCollapsedCategories({});
  }

  function collapseAllCategories() {
    const next: Record<string, boolean> = {};
    for (const section of sections) {
      next[section.id] = true;
    }
    setCollapsedCategories(next);
  }

  function handleProductDuplicated(info: DuplicateProductResult) {
    setLastDuplicate(info);
    setCopiedFromByCode((current) => ({
      ...current,
      [info.newCode]: info.originalCode,
    }));
    setCopiesByOriginal((current) => {
      const existing = current[info.originalCode] ?? [];
      if (existing.includes(info.newCode)) return current;
      return {
        ...current,
        [info.originalCode]: [...existing, info.newCode],
      };
    });
    setHighlightedCode(info.newCode);
  }

  function jumpToProduct(productCode: string) {
    const targetGroupId = getProductGroupId(productCode);

    // Asegurar que la sección esté desplegada y visible aunque haya filtros activos.
    if (selectedCategory !== "all" && selectedCategory !== targetGroupId) {
      setSelectedCategory("all");
    }
    if (normalizedSearch) {
      const matchesCurrent = normalizeText(productCode).includes(
        normalizedSearch
      );
      if (!matchesCurrent) {
        setSearch("");
      }
    }
    if (availabilityFilter !== "all") {
      setAvailabilityFilter("all");
    }

    setCollapsedCategories((current) => ({
      ...current,
      [targetGroupId]: false,
    }));
    setHighlightedCode(productCode);

    // Dar tiempo al re-renderizado si se limpiaron filtros o se expandió la sección.
    window.setTimeout(() => {
      document
        .getElementById(`product-card-${productCode}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 120);
  }

  const uncategorizedTotal = totalCountByCategory[UNCATEGORIZED_ID] ?? 0;

  return (
    <section className="mt-6">
      {/* NOTIFICACIÓN DESTACADA DE DUPLICACIÓN */}
      {lastDuplicate && (
        <div
          role="status"
          className="mb-6 rounded-2xl border border-purple-200 bg-purple-50 p-4 text-sm text-purple-950 shadow-sm sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-purple-700">
                Producto duplicado
              </p>

              <p className="mt-1 break-words leading-6">
                <strong>Original:</strong> {lastDuplicate.originalName}{" "}
                <span className="rounded bg-white px-2 py-0.5 font-mono text-xs font-semibold text-gray-800">
                  {lastDuplicate.originalCode}
                </span>
              </p>

              <p className="mt-1 break-words leading-6">
                <strong>Copia creada:</strong> {lastDuplicate.newName}{" "}
                <span className="rounded bg-purple-700 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                  {lastDuplicate.newCode}
                </span>
              </p>

              <p className="mt-1.5 text-xs text-purple-800">
                La copia tiene el texto <strong>(copia)</strong> en el nombre y
                un código independiente para distinguirla fácilmente. Cambia el
                nombre, precio o fotos cuando estés lista.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setLastDuplicate(null)}
              className="shrink-0 rounded-lg border border-purple-200 bg-white px-3 py-1.5 text-xs font-medium text-purple-800 hover:bg-purple-100"
            >
              Cerrar
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => jumpToProduct(lastDuplicate.newCode)}
              className="rounded-lg bg-purple-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-purple-800"
            >
              Ir a la copia ({lastDuplicate.newCode})
            </button>

            <button
              type="button"
              onClick={() => jumpToProduct(lastDuplicate.originalCode)}
              className="rounded-lg border border-purple-300 bg-white px-3.5 py-2 text-xs font-semibold text-purple-800 hover:bg-purple-100"
            >
              Ir al original ({lastDuplicate.originalCode})
            </button>
          </div>
        </div>
      )}

      {/* BARRA DE BÚSQUEDA Y FILTROS */}
      <div className="mb-6 rounded-2xl border border-pink-100 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-pink-800">
              Explorar y filtrar productos
            </h2>
            <p className="mt-0.5 text-xs text-gray-600">
              Busca por nombre o código y filtra por categoría o disponibilidad.
            </p>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg border border-pink-200 bg-pink-50 px-3 py-1.5 text-xs font-semibold text-pink-700 hover:bg-pink-100"
            >
              Limpiar filtros
            </button>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {/* BUSCADOR */}
          <div className="sm:col-span-2 lg:col-span-1">
            <label
              htmlFor="admin-product-search"
              className="mb-1 block text-xs font-semibold text-gray-700"
            >
              Buscar por nombre o código
            </label>

            <div className="relative flex items-center">
              <input
                id="admin-product-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Ej. Ramo rojo o ROS001"
                className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-pink-500 focus:outline-none focus:ring-2 focus:ring-pink-100"
              />
            </div>
          </div>

          {/* FILTRO CATEGORÍA */}
          <div>
            <label
              htmlFor="admin-category-filter"
              className="mb-1 block text-xs font-semibold text-gray-700"
            >
              Categoría
            </label>

            <select
              id="admin-category-filter"
              value={selectedCategory}
              onChange={(event) => setSelectedCategory(event.target.value)}
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:border-pink-500 focus:outline-none focus:ring-2 focus:ring-pink-100"
            >
              <option value="all">
                Mostrar todos ({products.length})
              </option>

              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name} ({totalCountByCategory[category.id] ?? 0})
                  {category.is_active ? "" : " — Inactiva"}
                </option>
              ))}

              {uncategorizedTotal > 0 && (
                <option value={UNCATEGORIZED_ID}>
                  Sin categoría asignada ({uncategorizedTotal})
                </option>
              )}
            </select>
          </div>

          {/* FILTRO DISPONIBILIDAD */}
          <div>
            <label
              htmlFor="admin-availability-filter"
              className="mb-1 block text-xs font-semibold text-gray-700"
            >
              Disponibilidad
            </label>

            <select
              id="admin-availability-filter"
              value={availabilityFilter}
              onChange={(event) =>
                setAvailabilityFilter(event.target.value as AvailabilityFilter)
              }
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:border-pink-500 focus:outline-none focus:ring-2 focus:ring-pink-100"
            >
              <option value="all">
                Todos los estados ({availabilityCounts.total})
              </option>
              <option value="available">
                Disponibles ({availabilityCounts.available})
              </option>
              <option value="unavailable">
                Desactivados ({availabilityCounts.unavailable})
              </option>
            </select>
          </div>
        </div>

        {/* ACCESOS RÁPIDOS POR CATEGORÍA CON CANTIDADES */}
        <div className="mt-4 border-t border-pink-50 pt-4">
          <p className="mb-2 text-xs font-semibold text-gray-600">
            Categorías de tu tienda ({categories.length})
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedCategory === "all"
                  ? "border-pink-600 bg-pink-600 text-white shadow-sm"
                  : "border-pink-200 bg-pink-50 text-pink-800 hover:bg-pink-100"
              }`}
            >
              <span>Mostrar todos</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                  selectedCategory === "all"
                    ? "bg-white/25 text-white"
                    : "bg-white text-pink-700"
                }`}
              >
                {products.length}
              </span>
            </button>

            {categories.map((category) => {
              const count = totalCountByCategory[category.id] ?? 0;
              const isSelected = selectedCategory === category.id;

              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(category.id);
                    setCollapsedCategories((current) => ({
                      ...current,
                      [category.id]: false,
                    }));
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    isSelected
                      ? "border-pink-600 bg-pink-600 text-white shadow-sm"
                      : "border-pink-200 bg-white text-gray-800 hover:border-pink-300 hover:bg-pink-50"
                  }`}
                >
                  <span>{category.name}</span>

                  {!category.is_active && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      Inactiva
                    </span>
                  )}

                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                      isSelected
                        ? "bg-white/25 text-white"
                        : "bg-pink-100 text-pink-700"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}

            {uncategorizedTotal > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory(UNCATEGORIZED_ID);
                  setCollapsedCategories((current) => ({
                    ...current,
                    [UNCATEGORIZED_ID]: false,
                  }));
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  selectedCategory === UNCATEGORIZED_ID
                    ? "border-amber-600 bg-amber-600 text-white shadow-sm"
                    : "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
                }`}
              >
                <span>Sin categoría</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                    selectedCategory === UNCATEGORIZED_ID
                      ? "bg-white/25 text-white"
                      : "bg-white text-amber-800"
                  }`}
                >
                  {uncategorizedTotal}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* ESTADO DEL FILTRO Y CONTROLES DE SECCIONES */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs text-gray-600">
          <p role="status">
            Mostrando{" "}
            <strong className="text-pink-800">{filteredProductsCount}</strong>{" "}
            de <strong>{products.length}</strong> productos
            {hasActiveFilters ? " con los filtros actuales." : "."}
          </p>

          {sections.length > 1 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={expandAllCategories}
                className="rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 font-medium text-gray-700 hover:bg-gray-100"
              >
                Expandir todas
              </button>
              <button
                type="button"
                onClick={collapseAllCategories}
                className="rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 font-medium text-gray-700 hover:bg-gray-100"
              >
                Contraer todas
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ESTADO VACÍO GENERAL */}
      {products.length === 0 ? (
        <div className="rounded-2xl border border-pink-100 bg-white p-8 text-center text-gray-600 shadow-sm">
          No se encontraron productos en Supabase.
        </div>
      ) : filteredProductsCount === 0 &&
        (normalizedSearch.length > 0 || availabilityFilter !== "all") ? (
        <div className="rounded-2xl border border-dashed border-pink-200 bg-white p-8 text-center shadow-sm">
          <p className="text-base font-semibold text-gray-800">
            No encontramos productos con esos filtros.
          </p>
          <p className="mt-1 text-sm text-gray-600">
            Prueba con otro nombre, otro código o limpia los filtros activos.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-4 rounded-lg bg-pink-600 px-4 py-2 text-sm font-semibold text-white hover:bg-pink-700"
          >
            Limpiar filtros
          </button>
        </div>
      ) : (
        /* SECCIONES SEPARADAS POR CATEGORÍA REAL */
        <div className="space-y-8">
          {sections.map((section) => {
            const isCollapsed = Boolean(collapsedCategories[section.id]);
            const isFilteredSection =
              section.items.length !== section.totalCount;

            return (
              <section
                key={section.id}
                id={`category-section-${section.id}`}
                className={`overflow-hidden rounded-2xl border shadow-sm ${
                  section.isUncategorized
                    ? "border-amber-200 bg-amber-50/40"
                    : "border-pink-100 bg-white/80"
                }`}
              >
                {/* ENCABEZADO DE LA CATEGORÍA */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-6 ${
                    section.isUncategorized
                      ? "border-amber-200 bg-amber-50"
                      : "border-pink-100 bg-pink-50/70"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!section.isUncategorized && (
                        <span className="rounded-md bg-white px-2 py-0.5 text-xs font-bold text-[#9d6475] shadow-sm">
                          #{categories.findIndex((c) => c.id === section.id) + 1}
                        </span>
                      )}

                      <h2
                        className={`text-lg font-bold sm:text-xl ${
                          section.isUncategorized
                            ? "text-amber-900"
                            : "text-[#674852]"
                        }`}
                      >
                        {section.name}
                      </h2>

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          section.isUncategorized
                            ? "bg-amber-200/70 text-amber-950"
                            : "bg-pink-600 text-white"
                        }`}
                      >
                        {isFilteredSection
                          ? `${section.items.length} de ${section.totalCount}`
                          : section.totalCount}{" "}
                        {section.totalCount === 1 ? "producto" : "productos"}
                      </span>

                      {!section.isUncategorized && !section.isActive && (
                        <span className="rounded-full bg-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700">
                          Inactiva en tienda
                        </span>
                      )}
                    </div>

                    {section.description && (
                      <p className="mt-1 text-xs leading-5 text-gray-600 sm:text-sm">
                        {section.description}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleCategoryCollapse(section.id)}
                    aria-expanded={!isCollapsed}
                    className={`shrink-0 rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
                      section.isUncategorized
                        ? "border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                        : "border-pink-200 bg-white text-pink-700 hover:bg-pink-100"
                    }`}
                  >
                    {isCollapsed ? "Mostrar ▼" : "Contraer ▲"}
                  </button>
                </div>

                {/* PRODUCTOS DE LA CATEGORÍA */}
                {!isCollapsed && (
                  <div className="p-4 sm:p-6">
                    {section.items.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-gray-300 bg-white p-6 text-center text-sm text-gray-600">
                        {section.totalCount === 0
                          ? "Todavía no hay productos asignados a esta categoría."
                          : "No hay productos en esta categoría que coincidan con los filtros."}
                      </div>
                    ) : (
                      <div className="grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {section.items.map((product) => {
                          const productMedia =
                            mediaByProduct[product.product_code] ?? [];
                          const assignment =
                            assignmentsByProduct[product.product_code];
                          const imageUrl =
                            coverUrlByProduct[product.product_code] ?? "";

                          const generalMedia = productMedia.filter(
                            (item) => (item.variant_id ?? null) === null
                          );
                          const generalPhotosCount = generalMedia.filter(
                            (item) => item.media_type === "image"
                          ).length;
                          const generalVideosCount = generalMedia.filter(
                            (item) => item.media_type === "video"
                          ).length;

                          const copiedFromCode =
                            copiedFromByCode[product.product_code];
                          const createdCopies =
                            copiesByOriginal[product.product_code] ?? [];
                          const appearsToBeCopy =
                            Boolean(copiedFromCode) ||
                            isNamedCopy(product.name);
                          const isHighlighted =
                            highlightedCode === product.product_code;

                          return (
                            <article
                              key={product.product_code}
                              id={`product-card-${product.product_code}`}
                              className={`min-w-0 overflow-hidden rounded-2xl border bg-white shadow-sm transition ${
                                isHighlighted
                                  ? "border-purple-400 ring-2 ring-purple-200"
                                  : appearsToBeCopy
                                    ? "border-purple-200"
                                    : "border-pink-100"
                              }`}
                            >
                              {/* PORTADA (misma paleta y proporción limpia que el catálogo público) */}
                              <div className="relative flex h-64 items-center justify-center overflow-hidden bg-gradient-to-br from-[#f8e8eb] to-[#ecd0d7] sm:h-72">
                                {imageUrl.startsWith("http") ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={imageUrl}
                                    alt={product.name}
                                    className="h-full w-full object-contain p-2"
                                  />
                                ) : (
                                  <span className="text-7xl">🌹</span>
                                )}

                                {appearsToBeCopy && (
                                  <span className="absolute left-3 top-3 rounded-full bg-purple-700 px-3 py-1 text-[11px] font-bold text-white shadow">
                                    {copiedFromCode
                                      ? `Copia de ${copiedFromCode}`
                                      : "Copia"}
                                  </span>
                                )}

                                {!appearsToBeCopy &&
                                  createdCopies.length > 0 && (
                                    <span className="absolute left-3 top-3 rounded-full bg-pink-700 px-3 py-1 text-[11px] font-bold text-white shadow">
                                      Original
                                    </span>
                                  )}
                              </div>

                              <div className="p-4 sm:p-5">
                                {/* AVISO ORIGINAL / COPIA */}
                                {copiedFromCode && (
                                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-purple-200 bg-purple-50 px-3 py-2 text-xs text-purple-900">
                                    <span>
                                      Copia creada de{" "}
                                      <strong className="font-mono">
                                        {copiedFromCode}
                                      </strong>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        jumpToProduct(copiedFromCode)
                                      }
                                      className="font-semibold underline hover:text-purple-700"
                                    >
                                      Ver original
                                    </button>
                                  </div>
                                )}

                                {createdCopies.length > 0 && (
                                  <div className="mb-3 rounded-lg border border-pink-200 bg-pink-50 px-3 py-2 text-xs text-pink-900">
                                    <p className="font-semibold">
                                      Producto original duplicado:
                                    </p>
                                    <div className="mt-1 flex flex-wrap gap-1.5">
                                      {createdCopies.map((copyCode) => (
                                        <button
                                          key={copyCode}
                                          type="button"
                                          onClick={() =>
                                            jumpToProduct(copyCode)
                                          }
                                          className="rounded bg-white px-2 py-0.5 font-mono font-semibold text-purple-800 underline hover:bg-purple-50"
                                        >
                                          Ir a copia {copyCode}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* CÓDIGO Y DISPONIBILIDAD */}
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="rounded-md bg-pink-50 px-2 py-0.5 font-mono text-xs font-semibold text-pink-700">
                                    {product.product_code}
                                  </span>

                                  <span
                                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                                      product.is_available
                                        ? "bg-green-100 text-green-700"
                                        : "bg-gray-100 text-gray-700"
                                    }`}
                                  >
                                    {product.is_available
                                      ? "Disponible"
                                      : "Desactivado"}
                                  </span>
                                </div>

                                <h3 className="mt-3 break-words text-lg font-semibold text-gray-900">
                                  {product.name}
                                </h3>

                                <p className="mt-1 text-xl font-bold text-pink-700">
                                  {formatCOP(product.price)}
                                </p>

                                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-600">
                                  <span>
                                    {section.isUncategorized
                                      ? "Sin categoría asignada"
                                      : `Categoría: ${section.name}`}
                                  </span>

                                  {assignment && (
                                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700">
                                      Orden: {assignment.sort_order}
                                    </span>
                                  )}
                                </div>

                                {(generalPhotosCount > 0 ||
                                  generalVideosCount > 0) && (
                                  <p className="mt-1.5 text-xs text-gray-500">
                                    {generalPhotosCount}{" "}
                                    {generalPhotosCount === 1
                                      ? "foto"
                                      : "fotos"}
                                    {generalVideosCount > 0
                                      ? ` · ${generalVideosCount} ${
                                          generalVideosCount === 1
                                            ? "video"
                                            : "videos"
                                        }`
                                      : ""}
                                  </p>
                                )}

                                {product.description && (
                                  <p className="mt-3 break-words text-sm leading-6 text-gray-600">
                                    {product.description}
                                  </p>
                                )}

                                {/* BOTÓN DUPLICAR */}
                                <div className="mt-4">
                                  <DuplicateProductButton
                                    productCode={product.product_code}
                                    productName={product.name}
                                    onDuplicated={handleProductDuplicated}
                                  />
                                </div>

                                {/* BOTÓN ELIMINAR */}
                                <div className="mt-2">
                                  <DeleteProductButton
                                    productCode={product.product_code}
                                    productName={product.name}
                                  />
                                </div>

                                {/* EDITAR PRODUCTO */}
                                <ProductEditor product={product} />

                                {/* CATEGORÍA */}
                                <ProductCategorySelector
                                  key={`${product.product_code}-category`}
                                  productCode={product.product_code}
                                  categories={categories.map((category) => ({
                                    id: category.id,
                                    name: category.name,
                                  }))}
                                  initialCategoryId={
                                    assignment?.category_id ?? null
                                  }
                                  initialSortOrder={
                                    assignment?.sort_order ??
                                    Math.max(1, product.sort_order)
                                  }
                                />

                                {/* GALERÍA GENERAL */}
                                <ProductMediaManager
                                  key={`${product.product_code}-general`}
                                  productCode={product.product_code}
                                  media={productMedia}
                                />
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
