-- Active questions without a V1 digest still use the original exact comparison.
CREATE INDEX questions_legacy_statement ON questions (
  trim(replace(replace(statement_md, char(13)||char(10), char(10)), char(13), char(10)), char(9)||char(10)||char(32))
) WHERE statement_hash IS NULL AND deleted_at IS NULL;
--> statement-breakpoint
CREATE INDEX questions_search_title ON questions (lower(trim(title)), primary_course_id) WHERE deleted_at IS NULL;
