import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
export const records = sqliteTable('edu_records', {
  id: text('id').primaryKey(),
  data: text('data').notNull(),
})
export const revisions = sqliteTable('edu_revisions', { rev: integer('rev').primaryKey() })
