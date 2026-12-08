import { sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { exactQuestionIds } from "@/db/queries/question-matches";
import { containsAllTerms, searchFtsRows, searchFtsTerm } from "@/db/queries/search";
import type { ImportLookup } from "@/domain/knowledge-mcp";

type Candidate = { id: string; title: string; rowVersion: number; excerpt: string; matchReason: string };
type Placement = { courseId: string | null; courseName: string };
type QuestionRow = Candidate & Placement & { relatedTopics: string };
type TopicRow = Candidate & Placement & { chapterPath: string };

const termsCte = (terms: string[]) => sql`terms AS (SELECT lower(value) AS word FROM json_each(${JSON.stringify(terms)}))`;
const activeCourse = sql`c.deleted_at IS NULL AND c.archived_at IS NULL`;
const courseName = sql`coalesce(c.name, '未归类')`;

function ftsIds(kind: "question" | "topic", terms: string[]) {
  const phrase = searchFtsTerm(terms, true);
  return phrase ? sql`AND ${kind === "question" ? sql`q.id` : sql`t.id`} IN (
    SELECT id FROM (${searchFtsRows(phrase)}) WHERE kind = ${kind}
  )` : sql``;
}

function preview(value: SQL) {
  const start = sql`max(1, coalesce((SELECT min(nullif(instr(lower(${value}), word), 0)) FROM terms), 1) - 35)`;
  return sql`(CASE WHEN ${start} > 1 THEN '…' ELSE '' END) ||
    trim(replace(substr(${value}, ${start}, 240), char(10), ' ')) ||
    (CASE WHEN length(${value}) >= ${start} + 240 THEN '…' ELSE '' END)`;
}

export function importQuestionRows({ statement, hash, title, terms, limit }: {
  statement: string; hash: string | null; title?: string; terms: string[]; limit: number;
}) {
  const statementMatch = containsAllTerms([sql`q.statement_md`], terms);
  const titleMatch = title ? sql`lower(trim(q.title)) = lower(${title})` : sql`0`;
  const branches = [sql`SELECT id, 0 AS score FROM (${exactQuestionIds(hash, statement)})`];
  if (title) branches.push(sql`SELECT q.id, CASE WHEN ${terms.length ? statementMatch : sql`0`} THEN 1 ELSE 3 END AS score
    FROM questions AS q WHERE q.deleted_at IS NULL AND ${titleMatch}`);
  if (terms.length) branches.push(sql`
    SELECT q.id, CASE WHEN ${statementMatch} THEN 2 ELSE 4 END AS score
    FROM questions AS q WHERE q.deleted_at IS NULL ${ftsIds("question", terms)}
      AND ${containsAllTerms([sql`q.title`, sql`q.statement_md`], terms)}`);

  return getDb().all<QuestionRow>(sql`
    WITH ${termsCte(terms)},
    candidates AS MATERIALIZED (
      SELECT q.id, q.title, q.row_version, q.statement_md, q.updated_at, c.id AS course_id, ${courseName} AS course_name, hits.score
      FROM (SELECT id, min(score) AS score FROM (${sql.join(branches, sql` UNION ALL `)}) GROUP BY id) AS hits
      JOIN questions AS q ON q.id = hits.id LEFT JOIN courses AS c ON c.id = q.primary_course_id
      WHERE ${activeCourse}
      ORDER BY hits.score, q.updated_at DESC, q.id LIMIT ${limit + 1}
    )
    SELECT id, title, row_version AS rowVersion, course_id AS courseId, course_name AS courseName,
      ${preview(sql`statement_md`)} AS excerpt,
      CASE score WHEN 0 THEN 'exact_statement' WHEN 1 THEN 'title_and_statement'
        WHEN 2 THEN 'statement_terms' WHEN 3 THEN 'title' ELSE 'text_terms' END AS matchReason,
      (SELECT json_group_array(json_object('id', id, 'title', title, 'courseId', course_id)) FROM (
        SELECT t.id, t.title, t.course_id
        FROM question_topics AS qt JOIN topics AS t ON t.id = qt.topic_id AND t.deleted_at IS NULL
        LEFT JOIN courses AS c ON c.id = t.course_id
        WHERE qt.question_id = candidates.id AND ${activeCourse}
        ORDER BY t.title, t.id LIMIT 5
      )) AS relatedTopics
    FROM candidates ORDER BY score, updated_at DESC, id`);
}

export function importTopicRows(input: NonNullable<ImportLookup["topic"]>, terms: string[], limit: number) {
  return getDb().all<TopicRow>(sql`
    WITH RECURSIVE ${termsCte(terms)},
    candidates AS MATERIALIZED (
      SELECT t.id, t.title, t.row_version, t.course_id, ${courseName} AS course_name,
        t.chapter_id, t.summary_md, t.body_md, t.updated_at,
        CASE WHEN lower(trim(t.title)) = lower(${input.query}) THEN 0
          WHEN ${containsAllTerms([sql`t.title`], terms)} THEN 1
          WHEN ${containsAllTerms([sql`t.summary_md`], terms)} THEN 2 ELSE 3 END AS score
      FROM topics AS t LEFT JOIN courses AS c ON c.id = t.course_id
      WHERE t.deleted_at IS NULL AND ${activeCourse}
        ${input.courseId ? sql`AND t.course_id = ${input.courseId}` : sql``}
        ${input.chapterId ? sql`AND t.chapter_id = ${input.chapterId}` : sql``}
        ${input.chapterId ? sql`` : ftsIds("topic", terms)}
        AND ${containsAllTerms([sql`t.title`, sql`t.summary_md`, sql`t.body_md`], terms)}
      ORDER BY score, t.updated_at DESC, t.id LIMIT ${limit}
    ),
    path(topic_id, id, title, parent_id, course_id, depth) AS (
      SELECT t.id, ch.id, ch.title, ch.parent_id, ch.course_id, 0
      FROM candidates AS t JOIN chapters AS ch ON ch.id = t.chapter_id AND ch.course_id = t.course_id
      WHERE ch.deleted_at IS NULL
      UNION ALL
      SELECT p.topic_id, ch.id, ch.title, ch.parent_id, ch.course_id, p.depth + 1
      FROM path AS p JOIN chapters AS ch ON ch.id = p.parent_id AND ch.course_id = p.course_id
      WHERE ch.deleted_at IS NULL AND p.depth < 99
    )
    SELECT id, title, row_version AS rowVersion, course_id AS courseId, course_name AS courseName,
      ${preview(sql`(CASE score WHEN 3 THEN body_md ELSE coalesce(nullif(summary_md, ''), body_md) END)`)} AS excerpt,
      CASE score WHEN 0 THEN 'title' WHEN 1 THEN 'title_terms' WHEN 2 THEN 'summary_terms' ELSE 'body_terms' END AS matchReason,
      (SELECT json_group_array(json_object('id', id, 'title', title)) FROM (
        SELECT id, title FROM path WHERE topic_id = candidates.id ORDER BY depth DESC
      )) AS chapterPath
    FROM candidates ORDER BY score, updated_at DESC, id`);
}

export function importCourseRows(query: string, terms: string[], limit: number) {
  const sameTitle = sql`lower(trim(c.name)) = lower(${query})`;
  return getDb().all<Candidate>(sql`
    WITH ${termsCte(terms)}
    SELECT c.id, c.name AS title, c.row_version AS rowVersion, ${preview(sql`c.description_md`)} AS excerpt,
      CASE WHEN ${sameTitle} THEN 'title' ELSE 'text_terms' END AS matchReason
    FROM courses AS c WHERE ${activeCourse}
      AND ${containsAllTerms([sql`c.name`, sql`c.description_md`], terms)}
    ORDER BY ${sameTitle} DESC, c.sort_order, c.id LIMIT ${limit}`);
}
