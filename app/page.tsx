"use client";

import { useEffect, useState } from "react";
import OrderBuilder from "./OrderBuilder";

const initialProducts = [
  {
    "code": "ROS001",
    "name": "Rosa individual",
    "price": 15000,
    "category": "Rosas individuales",
    "description": "",
    "image": "",
    "available": true,
    "order": 1,
    "categorySlug": "rosas-individuales",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS002",
    "name": "Ramo mediano (5 rosas)",
    "price": 35000,
    "category": "Ramos medianos",
    "description": "",
    "image": "",
    "available": true,
    "order": 2,
    "categorySlug": "ramos-medianos",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS003",
    "name": "Ramo mediano (6 rosas)",
    "price": 40000,
    "category": "Ramos medianos",
    "description": "",
    "image": "",
    "available": true,
    "order": 3,
    "categorySlug": "ramos-medianos",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS004",
    "name": "Caja de rosas y girasoles (6 rosas)",
    "price": 55000,
    "category": "Cajas especiales",
    "description": "",
    "image": "",
    "available": true,
    "order": 4,
    "categorySlug": "cajas-especiales",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS005",
    "name": "Rosa koreana (1 rosa)",
    "price": 35000,
    "category": "Rosas individuales",
    "description": "",
    "image": "",
    "available": true,
    "order": 5,
    "categorySlug": "rosas-individuales",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS006",
    "name": "Ramo grande (11 rosas)",
    "price": 75000,
    "category": "Ramos grandes",
    "description": "",
    "image": "",
    "available": true,
    "order": 6,
    "categorySlug": "ramos-grandes",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS007",
    "name": "Ramo grande (12 rosas)",
    "price": 80000,
    "category": "Ramos grandes",
    "description": "",
    "image": "",
    "available": true,
    "order": 7,
    "categorySlug": "ramos-grandes",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS008",
    "name": "Ramo grande de 18 rosas",
    "price": 85000,
    "category": "Ramos grandes",
    "description": "",
    "image": "",
    "available": true,
    "order": 8,
    "categorySlug": "ramos-grandes",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS009",
    "name": "Ramo grande corazón (13 rosas)",
    "price": 80000,
    "category": "Ramos grandes",
    "description": "",
    "image": "",
    "available": true,
    "order": 9,
    "categorySlug": "ramos-grandes",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS010",
    "name": "Ramo pequeño de plumerias (6 unidades)",
    "price": 26000,
    "category": "Ramos pequeños",
    "description": "",
    "image": "",
    "available": true,
    "order": 10,
    "categorySlug": "ramos-pequenos",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS011",
    "name": "Canasta de rosas grande (22 rosas)",
    "price": 115000,
    "category": "Canastas y centros",
    "description": "",
    "image": "",
    "available": true,
    "order": 11,
    "categorySlug": "canastas-y-centros",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS012",
    "name": "Ramo grande de 50 rosas",
    "price": 250000,
    "category": "Ramos de lujo",
    "description": "",
    "image": "",
    "available": true,
    "order": 12,
    "categorySlug": "ramos-de-lujo",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS013",
    "name": "Ramo miniatura (6 rosas)",
    "price": 15000,
    "category": "Ramos pequeños",
    "description": "",
    "image": "",
    "available": true,
    "order": 13,
    "categorySlug": "ramos-pequenos",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS014",
    "name": "Ramo grande centro Dalia (20 rosas)",
    "price": 110000,
    "category": "Ramos grandes",
    "description": "",
    "image": "",
    "available": true,
    "order": 14,
    "categorySlug": "ramos-grandes",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS015",
    "name": "Ramo grande (20 rosas)",
    "price": 130000,
    "category": "Ramos grandes",
    "description": "",
    "image": "",
    "available": true,
    "order": 15,
    "categorySlug": "ramos-grandes",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS016",
    "name": "Centro de mesa (8 rosas)",
    "price": 56000,
    "category": "Canastas y centros",
    "description": "",
    "image": "",
    "available": true,
    "order": 16,
    "categorySlug": "canastas-y-centros",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS017",
    "name": "Oso con rosa individual",
    "price": 55000,
    "category": "Peluches y figuras",
    "description": "",
    "image": "",
    "available": true,
    "order": 17,
    "categorySlug": "peluches-y-figuras",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS018",
    "name": "Ramo de 13 rosas y chocolates",
    "price": 100000,
    "category": "Ramos combinados",
    "description": "",
    "image": "",
    "available": true,
    "order": 18,
    "categorySlug": "ramos-combinados",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS019",
    "name": "Caja Día del Padre",
    "price": 60000,
    "category": "Cajas especiales",
    "description": "",
    "image": "",
    "available": true,
    "order": 19,
    "categorySlug": "cajas-especiales",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS020",
    "name": "Caja Día del Padre con taza",
    "price": 55000,
    "category": "Cajas especiales",
    "description": "",
    "image": "",
    "available": true,
    "order": 20,
    "categorySlug": "cajas-especiales",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS021",
    "name": "Ramo de corazón y chocolates",
    "price": 100000,
    "category": "Ramos combinados",
    "description": "",
    "image": "",
    "available": true,
    "order": 21,
    "categorySlug": "ramos-combinados",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS022",
    "name": "Ramo de 7 rosas con peluche",
    "price": 95000,
    "category": "Ramos combinados",
    "description": "",
    "image": "",
    "available": true,
    "order": 22,
    "categorySlug": "ramos-combinados",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS023",
    "name": "Moto y rosas (pequeña)",
    "price": 60000,
    "category": "Diseños temáticos",
    "description": "",
    "image": "",
    "available": true,
    "order": 23,
    "categorySlug": "disenos-tematicos",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS024",
    "name": "Moto y rosas (grande)",
    "price": 90000,
    "category": "Diseños temáticos",
    "description": "",
    "image": "",
    "available": true,
    "order": 24,
    "categorySlug": "disenos-tematicos",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS025",
    "name": "Ramo grande de girasoles (8 unidades)",
    "price": 85000,
    "category": "Ramos grandes",
    "description": "",
    "image": "",
    "available": true,
    "order": 25,
    "categorySlug": "ramos-grandes",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS026",
    "name": "Ramo de rosas y masmelos",
    "price": 30000,
    "category": "Ramos combinados",
    "description": "",
    "image": "",
    "available": true,
    "order": 26,
    "categorySlug": "ramos-combinados",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS027",
    "name": "Ramo de rosas y girasol",
    "price": 90000,
    "category": "Ramos combinados",
    "description": "",
    "image": "",
    "available": true,
    "order": 27,
    "categorySlug": "ramos-combinados",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS028",
    "name": "Ramo de 2 rosas y 2 girasoles",
    "price": 35000,
    "category": "Ramos medianos",
    "description": "",
    "image": "",
    "available": true,
    "order": 28,
    "categorySlug": "ramos-medianos",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS029",
    "name": "Hot Wheels x2 y rosas x4",
    "price": 55000,
    "category": "Diseños temáticos",
    "description": "",
    "image": "",
    "available": true,
    "order": 29,
    "categorySlug": "disenos-tematicos",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS030",
    "name": "Oso de pétalos (linterna) pequeño",
    "price": 35000,
    "category": "Peluches y figuras",
    "description": "",
    "image": "",
    "available": true,
    "order": 30,
    "categorySlug": "peluches-y-figuras",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS031",
    "name": "Oso de pétalos (linterna) grande",
    "price": 40000,
    "category": "Peluches y figuras",
    "description": "",
    "image": "",
    "available": true,
    "order": 31,
    "categorySlug": "peluches-y-figuras",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS032",
    "name": "Ramo de Hot Wheels y Rosas",
    "price": 80000,
    "category": "Ramos combinados",
    "description": "",
    "image": "",
    "available": true,
    "order": 32,
    "categorySlug": "ramos-combinados",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS033",
    "name": "Ramo de Hot Wheels y Rosas",
    "price": 80000,
    "category": "Diseños temáticos",
    "description": "",
    "image": "",
    "available": true,
    "order": 33,
    "categorySlug": "disenos-tematicos",
    "allowCustomization": true,
    "media": []
  },
  {
    "code": "ROS034",
    "name": "Ramo 21 rosas y anillo",
    "price": 150000,
    "category": "Otros diseños",
    "description": "",
    "image": "",
    "available": true,
    "order": 34,
    "categorySlug": "otros-disenos",
    "allowCustomization": true,
    "media": []
  }
] as const;
const initialAddons = [
  {
    "code": "AD001",
    "name": "Corona pequeña",
    "price": 5000,
    "type": "Accesorio decorativo",
    "description": "Corona metálica pequeña con pedrería para ramos y cajas",
    "image": "",
    "available": true,
    "min": 1,
    "max": 5,
    "requiresFile": false,
    "customText": false,
    "allowsFile": false,
    "order": 1,
    "media": []
  },
  {
    "code": "AD002",
    "name": "Corona mediana",
    "price": 8000,
    "type": "Accesorio decorativo",
    "description": "Corona mediana con pedrería fina para ramos y arreglos medianos",
    "image": "",
    "available": true,
    "min": 1,
    "max": 5,
    "requiresFile": false,
    "customText": false,
    "allowsFile": false,
    "order": 2,
    "media": []
  },
  {
    "code": "AD003",
    "name": "Corona grande",
    "price": 11000,
    "type": "Accesorio decorativo",
    "description": "Corona grande de lujo con incrustaciones brillantes para ramos especiales",
    "image": "",
    "available": true,
    "min": 1,
    "max": 3,
    "requiresFile": false,
    "customText": false,
    "allowsFile": false,
    "order": 3,
    "media": []
  },
  {
    "code": "AD004",
    "name": "Mariposa",
    "price": 600,
    "type": "Accesorio decorativo",
    "description": "Mariposa decorativa 3D troquelada (precio por unidad, permite múltiples unidades)",
    "image": "",
    "available": true,
    "min": 1,
    "max": 20,
    "requiresFile": false,
    "customText": false,
    "allowsFile": false,
    "order": 4,
    "media": []
  },
  {
    "code": "AD005",
    "name": "Carta",
    "price": 2000,
    "type": "Mensaje personalizado",
    "description": "Carta con sobre especial, dedicatoria impresa o mensaje personalizable",
    "image": "",
    "available": true,
    "min": 1,
    "max": 5,
    "requiresFile": false,
    "customText": true,
    "allowsFile": true,
    "order": 5,
    "media": []
  },
  {
    "code": "AD006",
    "name": "Fotografía",
    "price": 4000,
    "type": "Fotografía impresa",
    "description": "Impresión fotográfica de alta calidad (precio por fotografía adjunta)",
    "image": "",
    "available": true,
    "min": 1,
    "max": 10,
    "requiresFile": true,
    "customText": false,
    "allowsFile": true,
    "order": 6,
    "media": []
  },
  {
    "code": "AD007",
    "name": "Oso de pétalos sin luces",
    "price": 25000,
    "type": "Peluche artesanal",
    "description": "Oso elaborado con pétalos eternos, apto como adicional o producto independiente",
    "image": "",
    "available": true,
    "min": 1,
    "max": 3,
    "requiresFile": false,
    "customText": false,
    "allowsFile": false,
    "order": 7,
    "media": []
  },
  {
    "code": "AD008",
    "name": "Tiara",
    "price": 15000,
    "type": "Accesorio decorativo",
    "description": "Tiara elegante brillante con pedrería fina para ocasiones especiales",
    "image": "",
    "available": true,
    "min": 1,
    "max": 2,
    "requiresFile": false,
    "customText": false,
    "allowsFile": false,
    "order": 8,
    "media": []
  },
  {
    "code": "AD009",
    "name": "Texto en cinta",
    "price": 5000,
    "type": "Mensaje personalizado",
    "description": "Cinta de satín con mensaje o dedicatoria personalizada estampada",
    "image": "",
    "available": true,
    "min": 1,
    "max": 3,
    "requiresFile": false,
    "customText": true,
    "allowsFile": false,
    "order": 9,
    "media": []
  },
  {
    "code": "AD010",
    "name": "Luces para ramos",
    "price": 10000,
    "type": "Iluminación",
    "description": "Serie de luces LED micro-alambre de tono cálido con batería incluida",
    "image": "",
    "available": true,
    "min": 1,
    "max": 3,
    "requiresFile": false,
    "customText": false,
    "allowsFile": false,
    "order": 10,
    "media": []
  },
  {
    "code": "AD011",
    "name": "Peluche gigante",
    "price": 75000,
    "type": "Peluche",
    "description": "Peluche gigante suave de excelente calidad para regalo complementario",
    "image": "",
    "available": true,
    "min": 1,
    "max": 2,
    "requiresFile": false,
    "customText": false,
    "allowsFile": false,
    "order": 11,
    "media": []
  },
  {
    "code": "AD012",
    "name": "Chocolates",
    "price": 1000,
    "type": "Dulces y chocolates",
    "description": "Chocolates finos individuales para acompañar el arreglo (precio por unidad)",
    "image": "",
    "available": true,
    "min": 1,
    "max": 30,
    "requiresFile": false,
    "customText": false,
    "allowsFile": false,
    "order": 12,
    "media": []
  }
] as const;

// Las tarifas de domicilio se confirmarán por Instagram mientras recuperamos
// la configuración anterior. No se cobra un valor estimado en esta etapa.
const deliveryRates: { neighborhood: string; commune: string | null; delivery_fee: number; requires_quote: boolean }[] = [];

export default function Home() {
  const [catalogProducts, setCatalogProducts] = useState<(typeof initialProducts)[number][]>(initialProducts as (typeof initialProducts)[number][]);
  const [catalogAddons, setCatalogAddons] = useState<(typeof initialAddons)[number][]>(initialAddons as (typeof initialAddons)[number][]);
  const [catalogDeliveryRates, setCatalogDeliveryRates] = useState(deliveryRates);

  useEffect(() => {
    let active = true;
    fetch("https://rosas-eternas-api.jacoboochoabedoya.workers.dev/api/catalog", { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("No se pudo cargar el catálogo actualizado");
        return response.json();
      })
      .then((data) => {
        if (!active) return;
        setCatalogProducts((data.products ?? []).map((product: any) => ({
          ...product,
          image: "",
          media: [],
          order: product.sortOrder ?? 0,
        })));
        setCatalogAddons((data.addons ?? []).map((addon: any) => ({
          ...addon,
          type: "",
          image: "",
          media: [],
          order: addon.sortOrder ?? 0,
        })));
        setCatalogDeliveryRates((data.deliveryRates ?? []).map((rate: any) => ({
          ...rate,
          requires_quote: Boolean(rate.requires_quote),
        })));
      })
      .catch(() => {
        // Si el servicio no responde, se conserva el catálogo de respaldo.
      });
    return () => { active = false; };
  }, []);

  return (
    <main className="min-h-screen bg-[#fffdfc] text-[#49383d]">
      <header className="sticky top-0 z-50 border-b border-[#f1e5e5] bg-[#fffdfc]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <a href="#inicio" className="text-xl font-semibold tracking-wide text-[#9d6475]">
            ROSAS ETERNAS
            <span className="block text-[9px] tracking-[0.35em] text-[#b99b83]">DETALLES QUE PERDURAN</span>
          </a>
          <a href="#realizar-pedido" className="rounded-full border border-[#bd8997] px-4 py-2 text-sm text-[#9d6475]">Ver catálogo</a>
        </div>
      </header>

      <section id="inicio" className="bg-[#f8edef]">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-16 sm:px-6 md:grid-cols-2 md:py-24">
          <div>
            <p className="mb-5 text-xs font-semibold uppercase tracking-[0.3em] text-[#ad7887]">Hecho a mano con amor · Manizales</p>
            <h1 className="text-4xl font-light leading-tight text-[#674852] sm:text-5xl md:text-6xl">Regala momentos que duran <span className="font-semibold italic text-[#b87589]">para siempre.</span></h1>
            <p className="mt-6 max-w-lg leading-8 text-[#846e73]">Descubre nuestros arreglos de rosas eternas y detalles personalizados. Elige tus diseños y agrega los complementos que más te gusten.</p>
            <a href="#realizar-pedido" className="mt-8 inline-block rounded-full bg-[#a96f80] px-8 py-4 text-sm text-white">Explorar catálogo</a>
          </div>
          <div className="flex aspect-square items-center justify-center rounded-t-full rounded-b-[45%] border border-[#e8cbd1] bg-gradient-to-br from-[#f3dce1] via-[#f9e9e9] to-[#e8c8cf]">
            <div className="text-center"><div className="text-8xl sm:text-9xl">🌹</div><p className="mt-5 tracking-[0.3em] text-[#9d6475]">ROSAS ETERNAS</p><p className="mt-2 text-sm italic text-[#a9878e]">Un detalle inolvidable</p></div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 pt-10 sm:px-6">
        <div className="rounded-2xl border border-[#ead5d9] bg-[#fff8f8] p-5 sm:p-6">
          <h2 className="font-semibold text-[#805967]">Información importante</h2>
          <p className="mt-2 text-sm leading-7 text-[#846e73]">Los precios están expresados en pesos colombianos. Los adicionales se seleccionan por separado. El costo y la disponibilidad del domicilio se confirman al coordinar el pedido por Instagram.</p>
        </div>
      </section>

      <OrderBuilder products={catalogProducts as any} addons={catalogAddons as any} deliveryRates={catalogDeliveryRates} />

      <footer className="bg-[#674852] px-6 py-12 text-center text-white">
        <h2 className="text-xl font-semibold tracking-widest">ROSAS ETERNAS</h2>
        <p className="mt-3 text-sm text-[#ead8dc]">Detalles artesanales hechos en Manizales, Colombia.</p>
        <a href="https://www.instagram.com/la_rosa_eterna_mzl/" target="_blank" rel="noopener noreferrer" className="mt-4 inline-block text-sm text-white underline underline-offset-4">@la_rosa_eterna_mzl · Escríbenos por Instagram</a>
        <p className="mt-6 text-xs tracking-wider text-[#d7b9c1]">© 2027 ROSAS ETERNAS. TODOS LOS DERECHOS RESERVADOS.</p>
        <a href="/admin/login" className="mt-5 inline-block text-[10px] text-[#b99da4] opacity-60 hover:opacity-100">Acceso administrativo</a>
      </footer>
    </main>
  );
}
