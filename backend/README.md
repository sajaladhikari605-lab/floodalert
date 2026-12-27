# Flood Alert Backend

CommonJS Express/Mongoose backend for a Nepal-focused flood alert MVP. Real measurements and warning thresholds must come from configured sources and verified local configuration; the backend does not provide official measurements or thresholds.

## Run locally

1. Install Node.js and MongoDB.
2. Copy `.env.example` to `.env` and configure `MONGO_URI`, a random `JWT_SECRET` of at least 32 bytes, email settings, and frontend origins. Keep `.env` private.
3. Install packages with `npm ci`.
4. Run tests with `npm test`.
5. Start the backend with `npm start` (development) or `node app.js`.

`GET /health` reports whether MongoDB is connected. It never returns connection details.

## Flood data configuration

The default data mode is `external`. Configure an HTTPS provider URL, source name, and the provider response contract described in `.env.example`. Polling is disabled unless `FLOOD_COLLECTION_INTERVAL_MINUTES` is configured.

Simulation mode is explicitly synthetic and is rejected when `NODE_ENV=production`. Use it only for demonstrations. Configure thresholds on monitored locations using values verified for that location; no threshold defaults are invented.
Unmonitored locations can be added for community report selection without configuring flood thresholds.

For a local-only demonstration, set `FLOOD_DATA_MODE=simulation`, configure synthetic measurement values, and run `npm run seed:demo:narayani`. This creates an explicitly labeled approximate Narayani demo site and one synthetic reading. Simulation data never represents a real gauge observation, is not an all-clear, and cannot create automatic public alerts. Do not use the demo configuration or its thresholds for real flood monitoring.

## APIs

- Authentication: `/api/auth`
- Public alert download/incremental updates: `GET /api/alerts`
- Active/location alerts: `GET /api/alerts/active` and `GET /api/alerts/location/:locationId`
- Emergency instructions: `GET /api/alerts/instructions`
- Public monitored-location discovery: `GET /api/locations` and `GET /api/locations/:locationId`
- User reports and offline report upload: `POST /api/reports` and `POST /api/reports/sync`
- User SOS: `POST /api/reports/sos` with current coordinates, `GET /api/reports/sos/active`, and authenticated location updates at `PUT /api/reports/sos/:reportId/location`; users or admins can resolve active SOS reports
- One shared emergency chat for guests, authenticated users, and admins, with ordered retrieval, offline upload, and rate-limited guest posting: `/api/chat`
- Location-specific email preferences and push subscription registration: `/api/notifications/locations`
- Admin overview/users/locations/reports/readings/alerts/audit activity and delivery status: `/api/admin`
- Publish an administrator-issued public flood alert: `POST /api/admin/alerts` (admin role required)

Alert responses include server timestamps and an incremental `meta.syncCursor`; use it as the pair `updatedSince` and `afterId` on the next request, including when the server returned no further pages. Alert and API responses use `Cache-Control: no-store`. A PWA may store data locally, but it must display the retrieval time and clearly mark cached data as stale/offline rather than live.
Reports can identify a saved location, a coordinate pair, or a district/province. District-level reports intentionally have no precise map coordinates.
SOS reports appear in the admin reports list. While an SOS is active, the user's browser shares location updates with authenticated admins over the private `admins` Socket.IO room; the user can end sharing by resolving the SOS. Browser geolocation permission and an internet connection are required for live updates.

Chat clients should keep unsent messages in IndexedDB with a stable UUID `clientMessageId`, then submit them through `/api/chat/sync` once connected. Guest messages include a stable guest UUID and optional display name; they do not create user accounts. The shared room is visible to everyone, so guests should not post phone numbers, addresses, or other private information. Reports remain authenticated and are reviewed by administrators. Socket.IO broadcasts new messages to all connected chat clients. Devices that are fully disconnected from the internet need a separate local-network or peer-to-peer transport.

## Admin bootstrap

Email verification is not required to register, log in, or access authenticated routes. Public registration always assigns the `user` role. Register the account using the desired admin email, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`, then run the promotion script:

```powershell
node scripts\promoteAdmin.js
```

The script updates the password, marks the account verified, and assigns the `admin` role; register the account before running it. It can be safely rerun. Keep `ADMIN_PASSWORD` private and do not expose an API that lets users assign themselves the admin role. Administrators can publish location-specific alerts for 1–72 hours; they appear in the public alert feed and trigger configured realtime, email, and push notifications for subscribers to that location. Publishing is separate from automatic monitoring and synthetic readings. Admins should confirm conditions with a trusted source before publishing; an administrator-issued notice is not an official government warning. Administrative changes to locations, report reviews, and alerts are recorded in the audit log.
Admin alert corrections are stored separately from automatic measurements and thresholds, then presented as effective alert content. A material automated risk change clears a stale correction; automatic monitoring remains the source of risk assessments.
Alert emails are sent only to verified users who subscribed to that location; each alert event has a deduplicated delivery record. Push subscriptions are stored with secrets excluded from API responses. Push delivery remains queued until a deployment configures a provider through `setPushSender`; no push provider is included or implied.

## Production checklist

- Set `NODE_ENV=production`; use HTTPS at the reverse proxy and restrict `CORS_ORIGINS` to the deployed frontend.
- Use a managed MongoDB deployment with authentication, network restrictions, backups, and the model indexes created before serving traffic.
- Use a high-entropy JWT secret and dedicated SMTP credentials; never commit `.env`.
- Configure an actual trusted proxy hop count in Express if deployed behind a reverse proxy, and use a shared rate-limit store when running multiple backend instances.
- Configure a verified external flood data source and location-specific thresholds before enabling polling. Do not run in simulation mode.
- Monitor process logs and `/health`; logs intentionally omit request bodies, query strings, and credentials.
- Review local/regional safety instructions and thresholds with responsible authorities before public deployment. This MVP is not an official warning service.

## Tests

`npm test` runs the Node.js test suite. Tests cover validation, model rules, data-provider contracts, risk evaluation, alert lifecycle, and synchronization behavior. A production deployment should additionally run MongoDB-backed integration tests and a live Socket.IO client test against its configured infrastructure.
