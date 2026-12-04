import { createHmac, randomInt } from "node:crypto";
import nodemailer from "npm:nodemailer@9";

const origins = new Set([
  "https://playtest-match.vercel.app",
  "http://127.0.0.1:5173",
  "http://localhost:5173",
]);
const url = Deno.env.get("SUPABASE_URL");
const publicKey = Deno.env.get("SUPABASE_ANON_KEY");
const serverKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const sender = Deno.env.get("AJOU_SMTP_USER");
const password = Deno.env.get("AJOU_SMTP_PASSWORD");
const mail = sender && password ? nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  auth: { user: sender, pass: password.replace(/\s/g, "") },
  connectionTimeout: 5000,
  greetingTimeout: 5000,
  socketTimeout: 8000,
}) : null;

Deno.serve(async (request) => {
  const origin = request.headers.get("origin");
  const headers = new Headers({ "Cache-Control": "no-store", Vary: "Origin" });
  const respond = (status: string, http = 200) => Response.json({ status }, { status: http, headers });
  if (!origin || !origins.has(origin)) return respond("invalid_request", 403);
  headers.set("Access-Control-Allow-Origin", origin);
  if (request.method === "OPTIONS") {
    headers.set("Access-Control-Allow-Headers", "authorization, apikey, x-client-info, content-type");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    return new Response(null, { status: 204, headers });
  }
  if (request.method !== "POST") return respond("invalid_request", 405);
  if (!url || !publicKey || !serverKey) return respond("unavailable", 503);
  const bearer = request.headers.get("authorization");
  if (!bearer?.startsWith("Bearer ")) return respond("sign_in", 401);
  if (Number(request.headers.get("content-length")) > 1024) return respond("invalid_request", 413);

  try {
    const auth = await fetch(url + "/auth/v1/user", {
      headers: { apikey: publicKey, Authorization: bearer },
      signal: AbortSignal.timeout(5000),
    });
    if (!auth.ok) return respond("sign_in", 401);
    const member = await auth.json();
    if (typeof member.id !== "string" || member.is_anonymous) return respond("sign_in", 401);

    const body = await request.json();
    const action = body?.action;
    if (!["status", "start", "confirm"].includes(action)) return respond("invalid_request", 400);
    let email: string | null = null;
    let code: string | null = null;
    if (action === "start") {
      email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (email.length > 80 || !/^[a-z0-9][a-z0-9._+%-]*@ajou\.ac\.kr$/.test(email)) {
        return respond("invalid_email");
      }
      if (!mail) return respond("unavailable");
      code = String(randomInt(100000000)).padStart(8, "0");
    } else if (action === "confirm") {
      if (typeof body.code !== "string" || !/^[0-9]{8}$/.test(body.code)) return respond("invalid_code");
      code = body.code;
    }

    const digest = code === null ? null : createHmac("sha256", serverKey)
      .update(`indietest-ajou-v1:${member.id}:${code}`).digest("hex");
    const result = await fetch(url + "/rest/v1/rpc/pt_ajou_verification", {
      method: "POST",
      headers: { apikey: serverKey, Authorization: "Bearer " + serverKey, "Content-Type": "application/json" },
      body: JSON.stringify({ p_user: member.id, p_action: action, p_email: email, p_digest: digest }),
      signal: AbortSignal.timeout(5000),
    });
    if (!result.ok) return respond("unavailable", 503);
    const status = await result.json();
    if (status !== "send") return respond(status);
    if (!mail || !email || !code) return respond("unavailable", 503);
    await mail.sendMail({
      from: { name: "IndieTest", address: sender! },
      to: email,
      subject: "IndieTest 아주대 이메일 인증 코드",
      text: `아주대 이메일 인증 코드: ${code}\n\nIndieTest 계정 설정 화면에 입력해 주세요. 코드는 발급 후 10분 동안 사용할 수 있습니다.\n직접 요청하지 않았다면 이 메일을 무시해 주세요.`,
    });
    return respond("sent");
  } catch {
    return respond("unavailable", 503);
  }
});
