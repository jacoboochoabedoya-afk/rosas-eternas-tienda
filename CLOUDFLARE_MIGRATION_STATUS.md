# Estado de migración a Cloudflare

Actualizado: 2027-01-02

## Hecho
- Base D1 `rosas-eternas-db` creada.
- Esquema SQL inicial aplicado.
- 34 productos del catálogo público importados a `store_products`.
- 12 adicionales importados a `store_addons`.
- Conteo comprobado en D1: 34 productos, 12 adicionales, 0 pedidos.
- Worker `rosas-eternas-api` desplegado y con binding D1 `DB`.
- Ruta pública de solo lectura implementada: `GET /api/catalog`.
- Ruta de salud implementada: `GET /health`.
- `workers.dev` habilitado para el Worker.
- Migraciones SQL guardadas en `migrations/`.

## Pendiente antes de sustituir el sitio actual
- Probar desde navegador las rutas públicas del Worker.
- Rehacer autenticación del administrador sin Supabase.
- Rehacer CRUD de productos, adicionales, categorías y tarifas en D1.
- Definir almacenamiento persistente para fotos/videos de productos y archivos de pedidos. R2 no está habilitado; no usar D1 como sustituto improvisado para archivos grandes.
- Migrar flujo de pedidos, comprobantes, adjuntos y notificaciones.
- Migrar consulta de estado, papelera e historial.
- Ejecutar build y pruebas integrales del proyecto.
- Desplegar la aplicación completa en Cloudflare y verificarla antes de cambiar el dominio.

## Seguridad de la migración
- Los cambios están aislados en `cloudflare-migration`.
- La rama principal y el despliegue actual no se han reemplazado.
- No se ha borrado ni modificado Supabase.
- No se han importado fotos ni videos; los archivos originales deben recuperarse o volver a cargarse.
- No habilitar operaciones de escritura públicas sin autenticación y validación de precios en servidor.
