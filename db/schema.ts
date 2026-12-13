import { sql } from "drizzle-orm";
import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";

export const airtableSync = sqliteTable("airtable_sync", {
  id:text("id").primaryKey(), stamp:text("stamp"), lease:text("lease"),
  expires:integer("expires").notNull().default(0), syncedAt:integer("synced_at")
});

export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(), deletedAt: integer("deleted_at"), ownerKey: text("owner_key"), ownerKeyHash: text("owner_key_hash"), ownerUser: text("owner_user"), slug: text("slug").notNull().default("book").unique(), content: text("content").notNull(), revision: integer("revision").notNull()
});
export const pages = sqliteTable("pages", {
  id: text("id").primaryKey(), owner: text("owner").notNull(), name: text("name").notNull(),
  bookKey: text("book_key").notNull().default("book"), deleted: integer("deleted").notNull().default(0),
  content: text("content").notNull(), published: integer("published").notNull(), hidden: integer("hidden").notNull(),
  revision: integer("revision").notNull(), created: integer("created").notNull(),
  publishSeq: integer("publish_seq"), publishedAt: integer("published_at")
}, t => [
  index("pages_book_created").on(t.bookKey, t.created),
  index("pages_book_order").on(t.bookKey, t.publishSeq, t.id),
  uniqueIndex("pages_book_publish_seq").on(t.bookKey, t.publishSeq).where(sql`${t.publishSeq} IS NOT NULL`)
]);
export const gifts = sqliteTable("gifts", {
  page: text("page").primaryKey().references(()=>pages.id), recipient: text("recipient").notNull(),
  reference: text("reference").notNull(), receipt: text("receipt").notNull(),
  status: text("status").notNull(), fils: integer("fils"), confirmed: text("confirmed").unique(),
  // Reference read from the receipt, normalised; unique so one CliQ transfer can back one gift only.
  refKey: text("ref_key").unique(), receiptName: text("receipt_name"), receiptFils: integer("receipt_fils"),
  receiptDate: text("receipt_date"), auto: integer("auto").notNull().default(0)
});

// Book owners and admins, signed in with Google. The e-mail is the owner identifier.
export const users = sqliteTable("users", {
  id: text("id").primaryKey(), email: text("email").notNull().unique(), name: text("name"), picture: text("picture"),
  role: text("role").notNull().default("owner"), created: integer("created").notNull(), lastLogin: integer("last_login").notNull()
});
// Only a SHA-256 of the session token is stored.
export const authSessions = sqliteTable("auth_sessions", {
  tokenHash: text("token_hash").primaryKey(), userId: text("user_id").notNull().references(()=>users.id),
  created: integer("created").notNull(), expires: integer("expires").notNull()
}, t => [index("auth_sessions_user").on(t.userId)]);
// Cursor for pulling edits made in Airtable back into the site.
export const airtablePull = sqliteTable("airtable_pull", { id: text("id").primaryKey(), value: text("value") });
