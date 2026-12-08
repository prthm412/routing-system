# 0006: Dashboard data flow

Status: accepted

## Context
The dashboard is one React page. It has to show the live fleet, draw the routes of deliveries it did not create, and let a visitor request a delivery. The realtime feed (0005) keeps no history, the API has no CORS middleware, and the page will later be served over HTTPS next to the API.

## Decision
Data
- New endpoint `GET /deliveries/active`: every delivery that is not delivered yet, in the shape of `GET /deliveries/{id}`, sorted by id and declared before the `{id}` route. It closes the gap named in 0005: a page that opens mid-delivery can tell which delivery a car serves and draw its routes.
- On load and after every reconnect: open the WebSocket first and keep what arrives, fetch `GET /vehicles` and `GET /deliveries/active`, apply the snapshot, then apply what was kept. Positions: the latest wins. A delivery status only moves forward. During a refresh, events are applied at once and replayed again afterwards.
- A `delivery_update` for a delivery the page does not know is fetched by id, and a 404 drops it. An active delivery missing from a fresh list is asked for again by id, so one that finished while the page was away disappears.
- A generation counter makes answers from a dead connection harmless. This also covers React StrictMode's double mount in development.
- Reconnecting waits 1 s, doubling to 30 s. The wait resets only after a connection stayed open for 10 s, because the server accepts a client and then closes it with 1013 when it is full or Redis is down. The snapshot is also refreshed every 30 s and whenever the tab becomes visible again, to repair anything missed.
- A visitor's own new delivery arrives through its `assigned` event like any other; the answer to `POST /deliveries` is not injected into the page state. Its id is kept in `sessionStorage` (newest 20) so the highlight survives a refresh. Nothing about it is sent to the server.

Same origin
- The page uses relative paths (`/vehicles`, `/deliveries`, `/ws/fleet`) and builds the WebSocket address from the page's own address (`wss` on HTTPS). In development, Vite's proxy forwards them to the API; later the reverse proxy will. No CORS middleware is added.

Map
- Leaflet through react-leaflet, with the public OpenStreetMap tile server. The credit is always visible and the browser's normal Referer is never suppressed, as the tile policy asks.
- The four service-area numbers are copied into `frontend/src/map/bounds.ts` from the API's constants. A click outside the box is refused on the page with the API's own wording, and the API stays the authority for every other check.
- A car's state is shown by a letter and a fill, never by color alone. The way to the pickup is a dashed line and the way on to the drop-off is solid.

Page
- Plain CSS with the colors of the main site as variables. No Tailwind and no state library: the state is one module of pure functions and one hook.
- The numbers in the Results section come from one file and show "not measured yet" until they are measured.

Not chosen: polling; enabling CORS; a state library; injecting the `POST /deliveries` answer into the page; storing a visitor's own deliveries on the server.

## Consequences
- A missed event is repaired at the next reconnect or the 30 s refresh, not immediately.
- The public tile server is a shared service meant for light use. If traffic grows, the fix is another tile provider.
- The service-area box exists in two places and must be changed in both.
- The own-delivery highlight belongs to one browser tab.
- `eta` is always null, so no arrival time is shown yet.
- Mouse-wheel zoom is off so the page can scroll; on a touch screen one finger moves the map.
- The connection loop and the state rules are covered by unit tests with a fake socket and fake timers. There is no browser test in the repository; the look was checked by hand.