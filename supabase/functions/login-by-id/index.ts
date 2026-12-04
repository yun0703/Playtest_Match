const origins = new Set([
  "https://playtest-match.vercel.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serverKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const publicKey = Deno.env.get("SUPABASE_ANON_KEY");
const invalid = { code: "invalid_credentials" };

Deno.serve(async (request) => {
  const origin = request.headers.get("origin");
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  });
  const respond = (data: unknown, status: number) =>
    Response.json(data, { status, headers });

  if (!origin || !origins.has(origin)) return respond(invalid, 403);
  headers.set("Access-Control-Allow-Origin", origin);
  if (request.method === "OPTIONS") {
    headers.set("Access-Control-Allow-Headers", "content-type, apikey");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    return new Response(null, { status: 204, headers });
  }
  if (request.method !== "POST") return respond(invalid, 405);
  if (!supabaseUrl || !serverKey || !publicKey) return respond({ code: "unavailable" }, 503);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return respond(invalid, 400);
  if (Number(request.headers.get("content-length")) > 1024) return respond(invalid, 413);

  const started = Date.now();
  const rejectCredentials = async () => {
    const delay = 450 - (Date.now() - started);
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    return respond(invalid, 401);
  };
  try {
    const { loginId, password } = await request.json();
    if (typeof loginId !== "string" || !/^[a-z0-9][a-z0-9_]{3,19}$/.test(loginId) ||
        typeof password !== "string" || password.length < 8 || password.length > 16 ||
        /[^!-~]/.test(password)) return rejectCredentials();

    const lookup = await fetch(supabaseUrl + "/rest/v1/rpc/pt_resolve_login_id", {
      method: "POST",
      headers: { apikey: serverKey, Authorization: "Bearer " + serverKey, "Content-Type": "application/json" },
      body: JSON.stringify({ p_login_id: loginId }),
      signal: AbortSignal.timeout(5000),
    });
    if (!lookup.ok) return respond({ code: "unavailable" }, 503);
    const email = await lookup.json();
    if (typeof email !== "string") return rejectCredentials();

    const authentication = await fetch(supabaseUrl + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: { apikey: publicKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(8000),
    });
    if (authentication.status === 429) return respond({ code: "over_request_rate_limit" }, 429);
    if (!authentication.ok) return rejectCredentials();
    const { access_token, refresh_token } = await authentication.json();
    if (typeof access_token !== "string" || typeof refresh_token !== "string") {
      return respond({ code: "unavailable" }, 503);
    }
    return respond({ access_token, refresh_token }, 200);
  } catch {
    return respond({ code: "unavailable" }, 503);
  }
});
