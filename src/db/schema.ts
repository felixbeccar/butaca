import { sql } from "drizzle-orm";
import {
  integer,
  primaryKey,
  sqliteTable,
  text,
  real,
  index,
} from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(), // "home" (one shared household account)
  name: text("name").notNull(),
  email: text("email"), // comma-separated addresses we forward from
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

export type Provider = { id: number; name: string; logo: string | null };

// Cached TMDB metadata. id is "movie:603" or "tv:1396".
export const titles = sqliteTable("titles", {
  id: text("id").primaryKey(),
  tmdbId: integer("tmdb_id").notNull(),
  mediaType: text("media_type", { enum: ["movie", "tv"] }).notNull(),
  title: text("title").notNull(),
  originalTitle: text("original_title"),
  year: integer("year"),
  posterPath: text("poster_path"),
  backdropPath: text("backdrop_path"),
  overview: text("overview"),
  genres: text("genres", { mode: "json" }).$type<string[]>(),
  runtime: integer("runtime"), // minutes (episode runtime for tv)
  seasons: integer("seasons"),
  voteAverage: real("vote_average"),
  // Flatrate (subscription) providers in the configured region.
  providers: text("providers", { mode: "json" }).$type<Provider[]>(),
  providersLink: text("providers_link"),
  // Services we've confirmed by hand when TMDB's data is missing or late.
  manualProviders: text("manual_providers", { mode: "json" }).$type<Provider[]>(),
  // Services TMDB lists that we've found aren't actually there.
  hiddenProviderIds: text("hidden_provider_ids", { mode: "json" }).$type<number[]>(),
  // When it last went from "not on our services" to "on our services".
  availableSince: integer("available_since", { mode: "timestamp" }),
  detailsUpdatedAt: integer("details_updated_at", { mode: "timestamp" }),
  providersUpdatedAt: integer("providers_updated_at", { mode: "timestamp" }),
  // Per-service links that open the title directly in each app (Watchmode).
  links: text("links", { mode: "json" }).$type<ServiceLink[]>(),
  linksUpdatedAt: integer("links_updated_at", { mode: "timestamp" }),
});

export type ServiceKey = "netflix" | "prime" | "apple" | "movistar";
// url: best link (plays directly when possible); alt: the title page, if different.
export type ServiceLink = { service: ServiceKey; name: string; url: string; alt?: string };

export const STATUSES = ["watchlist", "watching", "watched", "dropped"] as const;
export type Status = (typeof STATUSES)[number];

// 1 = disliked, 2 = ok, 3 = liked, 4 = loved
export const RATINGS = [1, 2, 3, 4] as const;
export type Rating = (typeof RATINGS)[number];

export const entries = sqliteTable(
  "entries",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    titleId: text("title_id")
      .notNull()
      .references(() => titles.id),
    status: text("status", { enum: STATUSES }).notNull(),
    rating: integer("rating").$type<Rating | null>(),
    note: text("note"),
    recommendedBy: text("recommended_by"),
    source: text("source").notNull().default("manual"), // manual | netflix | email
    addedAt: integer("added_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    watchedAt: integer("watched_at", { mode: "timestamp" }),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.titleId] }),
    index("entries_user_status").on(t.userId, t.status),
  ],
);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).notNull(),
});

export type Title = typeof titles.$inferSelect;
export type Entry = typeof entries.$inferSelect;

// Emails forwarded to the inbound address. id is the provider's email id, so
// webhook retries are idempotent.
export const inboundEmails = sqliteTable("inbound_emails", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => users.id),
  from: text("from").notNull(),
  subject: text("subject"),
  status: text("status", { enum: ["processing", "done", "ignored", "failed"] }).notNull(),
  result: text("result", { mode: "json" }).$type<InboundResult>(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

export type InboundResult = {
  added: { id: string; title: string; year: number | null; services: string[] }[];
  alreadyHad: { id: string; title: string }[];
  notFound: string[];
  error?: string;
};

// One-time codes that let a TV sign in by scanning a QR code on a phone.
export const tvPairings = sqliteTable("tv_pairings", {
  code: text("code").primaryKey(),
  status: text("status", { enum: ["pending", "approved", "claimed"] }).notNull(),
  userId: text("user_id").references(() => users.id),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
});

// Recommendations we couldn't match to a title yet (often not released).
// Retried in the background; added to the lists once found.
export const pendingTitles = sqliteTable("pending_titles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  year: integer("year"),
  kind: text("kind", { enum: ["movie", "tv", "unknown"] }).notNull().default("unknown"),
  userIds: text("user_ids", { mode: "json" }).$type<string[]>().notNull(),
  recommendedBy: text("recommended_by"),
  note: text("note"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  lastTriedAt: integer("last_tried_at", { mode: "timestamp" }),
});

export type PendingTitle = typeof pendingTitles.$inferSelect;
