export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=60",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, OPTIONS",
      "access-control-allow-headers": "content-type"
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "GET") return Response.json({ error: "Method not allowed" }, { status: 405, headers });
    try {
      if (url.pathname === "/health") {
        const row = await env.DB.prepare("SELECT 1 AS ok").first();
        return Response.json({ ok: row?.ok === 1, service: "rosas-eternas-api" }, { headers });
      }
      if (url.pathname === "/api/catalog") {
        const [products, addons] = await Promise.all([
          env.DB.prepare("SELECT product_code AS code, name, price, description, category, category_slug AS categorySlug, is_available AS available, sort_order AS sortOrder, allow_customization AS allowCustomization FROM store_products WHERE is_available = 1 ORDER BY sort_order, product_code").all(),
          env.DB.prepare("SELECT addon_code AS code, name, price, description, is_available AS available, min_quantity AS min, max_quantity AS max, requires_file AS requiresFile, allows_file AS allowsFile, allows_custom_text AS customText, sort_order AS sortOrder FROM store_addons WHERE is_available = 1 ORDER BY sort_order, addon_code").all()
        ]);
        return Response.json({ products: products.results, addons: addons.results, counts: { products: products.results.length, addons: addons.results.length } }, { headers });
      }
      return Response.json({ error: "Not found" }, { status: 404, headers });
    } catch (error) {
      return Response.json({ error: "Database unavailable" }, { status: 503, headers });
    }
  }
};