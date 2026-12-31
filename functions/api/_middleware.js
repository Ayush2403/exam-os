export async function onRequest(context) {
  const origin = context.request.headers.get("Origin") || "";

  // Allow the deployed PWA, Tauri macOS/Windows, and local dev
  const allowed = [
    "https://exam-os.pages.dev",
    "tauri://localhost",
    "http://tauri.localhost",
    "https://tauri.localhost"
  ];

  const cors = {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : "https://exam-os.pages.dev",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };

  if (context.request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }

  const response = await context.next();
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(cors)) headers.set(k, v);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
