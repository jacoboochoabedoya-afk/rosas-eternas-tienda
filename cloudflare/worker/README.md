# Cloudflare API - Rosas Eternas

Worker desplegado: `rosas-eternas-api`
URL: `https://rosas-eternas-api.jacoboochoabedoya.workers.dev`

## Endpoints públicos (solo lectura)
- `GET /health`: verifica la conexión con D1.
- `GET /api/catalog`: devuelve productos y adicionales activos.

## Base de datos
D1: `rosas-eternas-db`
Binding: `DB`
Migración inicial: `../../migrations/0001_initial.sql`

## Despliegue
Desde esta carpeta:
```sh
npx wrangler deploy
```

El Worker todavía no expone operaciones de administración, pedidos ni carga de archivos. Esas rutas requieren autenticación y almacenamiento duradero antes de habilitarse. No se debe conectar la tienda pública a rutas de escritura sin esas protecciones.
