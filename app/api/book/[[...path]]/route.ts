import portrait from "../../../../lib/default-portrait.webp?inline";
import { env } from "cloudflare:workers";
import { handleBook } from "../../../../lib/book-api.mjs";
export const dynamic = "force-dynamic";
function handle(request: Request) {
  const localAdmin = process.env.NODE_ENV === "development" && ["127.0.0.1","localhost","[::1]"].includes(new URL(request.url).hostname);
  return handleBook(request, {DB:env.DB, BUCKET:env.BUCKET, OWNER_EMAIL:env.OWNER_EMAIL, ADMIN_EMAILS:env.ADMIN_EMAILS, GOOGLE_CLIENT_ID:env.GOOGLE_CLIENT_ID, AIRTABLE_TOKEN:env.AIRTABLE_TOKEN, AIRTABLE_HOOK_SECRET:env.AIRTABLE_HOOK_SECRET, DEFAULT_PORTRAIT:portrait.split(",")[1]}, localAdmin);
}
export const GET = handle;
export const POST = handle;
