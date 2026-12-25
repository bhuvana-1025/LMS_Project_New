-- Run as the schema owner. Use a dedicated non-superuser for the app.
CREATE TABLE IF NOT EXISTS edu_records(id text PRIMARY KEY,data text NOT NULL);
CREATE TABLE IF NOT EXISTS edu_revisions(rev integer PRIMARY KEY);
ALTER TABLE edu_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE edu_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE edu_records FORCE ROW LEVEL SECURITY;
ALTER TABLE edu_revisions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON edu_records,edu_revisions FROM PUBLIC;
DROP POLICY IF EXISTS app_access ON edu_records;
DROP POLICY IF EXISTS app_revision ON edu_revisions;
CREATE POLICY app_access ON edu_records FOR ALL USING(current_setting('edu.server',true)='trusted') WITH CHECK(current_setting('edu.server',true)='trusted');
CREATE POLICY app_revision ON edu_revisions FOR ALL USING(current_setting('edu.server',true)='trusted') WITH CHECK(current_setting('edu.server',true)='trusted');
