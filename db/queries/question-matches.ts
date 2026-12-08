import { sql } from "drizzle-orm";

export function exactQuestionIds(statementHash: string | null, statement: string) {
  if (!statementHash) return sql`SELECT NULL AS id WHERE 0`;
  return sql`
    SELECT id FROM questions
    WHERE fingerprint_version = 1 AND statement_hash = ${statementHash} AND deleted_at IS NULL
    UNION ALL
    SELECT id FROM questions WHERE statement_hash IS NULL AND deleted_at IS NULL
      AND trim(replace(replace(statement_md, char(13)||char(10), char(10)), char(13), char(10)),
        char(9)||char(10)||char(32)) = ${statement}`;
}
