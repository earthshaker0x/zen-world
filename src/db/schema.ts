import { relations } from 'drizzle-orm';
import {
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  dharmaName: text('dharma_name').notNull().default('栖云行者'),
  woodfishTotal: integer('woodfish_total').notNull().default(0),
  meditatedSeconds: integer('meditated_seconds').notNull().default(0),
  preferredSeason: text('preferred_season').notNull().default('autumn'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const practiceLogs = pgTable('practice_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  activityType: text('activity_type').notNull(),
  durationSeconds: integer('duration_seconds').notNull().default(0),
  season: text('season').notNull().default('autumn'),
  reflection: text('reflection').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const lanternWishes = pgTable('lantern_wishes', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  dharmaName: text('dharma_name').notNull(),
  wishText: text('wish_text').notNull(),
  season: text('season').notNull().default('autumn'),
  posX: doublePrecision('pos_x').notNull().default(16),
  posZ: doublePrecision('pos_z').notNull().default(14),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  practiceLogs: many(practiceLogs),
  lanternWishes: many(lanternWishes),
}));

export const practiceLogsRelations = relations(practiceLogs, ({ one }) => ({
  user: one(users, {
    fields: [practiceLogs.userId],
    references: [users.id],
  }),
}));

export const lanternWishesRelations = relations(lanternWishes, ({ one }) => ({
  user: one(users, {
    fields: [lanternWishes.userId],
    references: [users.id],
  }),
}));
