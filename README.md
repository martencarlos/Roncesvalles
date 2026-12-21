# Sociedad Roncesvalles — reserva de espacios comunitarios

Aplicación Next.js 16 para reservar mesas, horno y servicios de conserjería. La interfaz está en español y usa NextAuth v4, Tailwind v4 y shadcn/ui.

## Desarrollo

Requisitos: Node.js 24 y pnpm. Configura en `.env.local` (nunca lo subas al repositorio):

- `DATABASE_URL`: URL de PostgreSQL de Neon (usa el endpoint *pooled* para la app).
- `NEXTAUTH_SECRET` y `NEXTAUTH_URL`.
- Opcionales: `EMAIL_USER`/`EMAIL_PASSWORD` y las claves VAPID para notificaciones push.

```bash
pnpm install
pnpm dev
```

Abre [http://localhost:3000](http://localhost:3000). Comprobaciones: `pnpm lint`, `pnpm exec tsc --noEmit` y `pnpm build`.

## Base de datos: Neon PostgreSQL

El acceso a datos está en `src/lib/repositories/`, el pool en `src/lib/postgres.ts` y el esquema relacional en `db/schema.sql`. Las rutas de API y la autenticación usan estos repositorios; no hay conexión MongoDB/Mongoose en tiempo de ejecución.

```bash
# Crea o actualiza las tablas (idempotente) en la rama apuntada por DATABASE_URL
pnpm db:schema

# Copia una base MongoDB a una rama de Neon vacía
MONGODB_URI="..." MONGODB_DB=production DATABASE_URL="..." pnpm db:import

# Comprueba fila por fila que todos los campos coinciden
MONGODB_URI="..." MONGODB_DB=production DATABASE_URL="..." pnpm db:verify
```

`pnpm db:import --replace` vacía las tablas de destino antes de importar; úsalo solo en una rama desechable. La importación es transaccional. Los documentos históricos de reservas contienen campos que ya no usa la aplicación (`__v`, `finalAttendees`, `notes`, `reservaBrasa`), que se conservan en `bookings.legacy_data`. El estado histórico `confirmed` se normaliza a `completed` durante la importación y los asistentes finales confirmados (`finalAttendees`) pasan a ser `number_of_people`; si el aforo cambió, la estimación original queda en `legacy_data.originalNumberOfPeople`. El índice TTL de `password_resets` se sustituye por una limpieza de tokens caducados hace más de 30 días al solicitar un restablecimiento.

Para reparar una base ya migrada que aún tenga reservas `confirmed`:

```bash
DATABASE_URL="postgresql://…" pnpm db:repair-legacy-bookings          # simulación, no escribe
DATABASE_URL="postgresql://…" pnpm db:repair-legacy-bookings -- --apply
```

La reparación es transaccional e idempotente: pasa esas reservas a `completed`, sustituye `number_of_people` por `finalAttendees` cuando existe y endurece `bookings_status_check` para aceptar solo `pending`, `completed` y `cancelled`. No modifica las reservas que ya están en un estado canónico.

## Despliegue

La app se despliega en Vercel. La rama de preproducción es `staging`; su entorno de Vercel usa una `DATABASE_URL` propia (endpoint *pooled*) que apunta a la rama `preproduction` del proyecto Neon `roncesvalles` en `aws-eu-central-1` (Fráncfort, la región europea más rápida medida desde Madrid). `vercel.json` fija las funciones en `fra1` (Fráncfort), junto a la base de datos; Madrid ya no figura entre las regiones de cómputo vigentes de Vercel. No configures la base de datos de producción de Neon en el entorno Preview.
