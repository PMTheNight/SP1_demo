/*
 * AU SmartBike frontend runtime configuration.
 *
 * Teammates: this is the ONLY file you must edit to connect the real backend and the
 * authentication system. See API_INTEGRATION_GUIDE.md for the full walkthrough.
 */
window.SMARTBIKE_CONFIG = {
  // 'mock'  → browser-local demonstration data (no network). Default for this phase.
  // 'http'  → every request goes to `apiBaseUrl` using the same REST contract.
  mode: 'mock',

  // Used only in 'http' mode. Example: 'https://smartbike.example.edu' (no trailing slash).
  // Leave '' when the API is served from the same origin as this frontend.
  apiBaseUrl: '',

  // AUTH HOOK (not implemented in this phase): return the bearer token issued by the login screen.
  // It is sent as `Authorization: Bearer <token>` on every request in 'http' mode.
  getAuthToken: function () { return null; },

  // AUTH HOOK: called when the API answers 401. Redirect to the login screen here.
  onUnauthorized: function () {},

  // Artificial delay (ms) so loading states are visible in 'mock' mode. Can be changed in Demo settings.
  mockLatencyMs: 180,

  // Which roles may open which screens. The session itself comes from GET /api/session.
  // Replace nothing here when wiring auth; only make sure /api/session returns { role: 'admin' | 'staff' }.
  routeRoles: {
    overview: ['admin'], 'bike-fleet': ['admin'], stations: ['admin'], rentals: ['admin'], transfers: ['admin'], reports: ['admin'],
    'staff-transfers': ['admin', 'staff'], 'staff-transfer': ['admin', 'staff']
  }
};
