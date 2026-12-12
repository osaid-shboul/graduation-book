declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    OWNER_EMAIL?: string;
    AIRTABLE_TOKEN?: string;
    GOOGLE_CLIENT_ID?: string;
    ADMIN_EMAILS?: string;
    AIRTABLE_HOOK_SECRET?: string;
  }
}
declare module "*.webp?inline" {
  const dataUrl: string;
  export default dataUrl;
}
