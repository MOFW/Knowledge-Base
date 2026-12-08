-- Derived data. Export the source tables for a portable restore and rebuild this
-- index from search_document_source. Keep the projection in sync with search.ts.
CREATE VIEW search_document_source AS
SELECT 'topic' AS kind, id, NULL AS question_id,
  title || char(10) || summary_md || char(10) || body_md AS primary_text, '' AS secondary_text
FROM topics WHERE deleted_at IS NULL
UNION ALL
SELECT 'question', q.id, q.id,
  q.title || char(10) || q.statement_md,
  coalesce(json_extract(q.solution_document_json, '$.bodyMd'),
    nullif(trim(q.final_answer_md, char(9, 10, 13, 32)), ''),
    (SELECT group_concat(json_extract(step.value, '$.bodyMd'), char(10))
     FROM json_each(q.solution_steps_json) AS step WHERE step.type = 'object'), '') ||
    char(10) || q.key_techniques_md || char(10) ||
    coalesce((SELECT group_concat(content.atom, char(10)) FROM json_tree(q.solution_layers_json) AS content
      WHERE content.key IN ('title', 'markdown') AND content.type = 'text'), '')
FROM questions AS q WHERE q.deleted_at IS NULL
UNION ALL
SELECT 'attempt', id, question_id, '',
  coalesce(original_work_md, '') || char(10) || coalesce(error_analysis_md, '') || char(10) ||
  coalesce(correction_md, '') || char(10) || coalesce(insight_md, '')
FROM attempts WHERE deleted_at IS NULL;
--> statement-breakpoint
CREATE VIRTUAL TABLE search_fts USING fts5(
  lookup_key, kind UNINDEXED, id UNINDEXED, question_id UNINDEXED, primary_text, secondary_text,
  tokenize='trigram case_sensitive 1'
);
--> statement-breakpoint
-- Use source IDs instead of SQLite rowids, which can change during a restore.
-- The suffix lets FTS also retain documents whose indexable prefix contains NUL.
CREATE VIEW search_document_rows AS
SELECT kind || ':' || lower(id) ||
  CASE WHEN instr(primary_text, char(0)) > 0 OR instr(secondary_text, char(0)) > 0 THEN ':contains-nul' ELSE '' END AS lookup_key,
  kind, id, question_id, lower(primary_text) AS primary_text, lower(secondary_text) AS secondary_text
FROM search_document_source;
--> statement-breakpoint
INSERT INTO search_fts SELECT * FROM search_document_rows WHERE kind = 'topic';
--> statement-breakpoint
INSERT INTO search_fts SELECT * FROM search_document_rows WHERE kind = 'question';
--> statement-breakpoint
INSERT INTO search_fts SELECT * FROM search_document_rows WHERE kind = 'attempt';
--> statement-breakpoint
CREATE TRIGGER search_topic_insert AFTER INSERT ON topics
WHEN NEW.deleted_at IS NULL BEGIN
  INSERT INTO search_fts SELECT * FROM search_document_rows WHERE kind = 'topic' AND id = NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER search_topic_update AFTER UPDATE OF id, deleted_at, title, summary_md, body_md ON topics BEGIN
  DELETE FROM search_fts WHERE search_fts MATCH ('lookup_key : "' || 'topic:' || replace(lower(OLD.id), '"', '""') || '"')
    AND kind = 'topic' AND id = OLD.id;
  INSERT INTO search_fts SELECT * FROM search_document_rows WHERE kind = 'topic' AND id = NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER search_topic_delete AFTER DELETE ON topics BEGIN
  DELETE FROM search_fts WHERE search_fts MATCH ('lookup_key : "' || 'topic:' || replace(lower(OLD.id), '"', '""') || '"')
    AND kind = 'topic' AND id = OLD.id;
END;
--> statement-breakpoint
CREATE TRIGGER search_question_insert AFTER INSERT ON questions
WHEN NEW.deleted_at IS NULL BEGIN
  INSERT INTO search_fts SELECT * FROM search_document_rows WHERE kind = 'question' AND id = NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER search_question_update AFTER UPDATE OF id, deleted_at, title, statement_md, final_answer_md, key_techniques_md, solution_document_json, solution_steps_json, solution_layers_json ON questions BEGIN
  DELETE FROM search_fts WHERE search_fts MATCH ('lookup_key : "' || 'question:' || replace(lower(OLD.id), '"', '""') || '"')
    AND kind = 'question' AND id = OLD.id;
  INSERT INTO search_fts SELECT * FROM search_document_rows WHERE kind = 'question' AND id = NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER search_question_delete AFTER DELETE ON questions BEGIN
  DELETE FROM search_fts WHERE search_fts MATCH ('lookup_key : "' || 'question:' || replace(lower(OLD.id), '"', '""') || '"')
    AND kind = 'question' AND id = OLD.id;
END;
--> statement-breakpoint
CREATE TRIGGER search_attempt_insert AFTER INSERT ON attempts
WHEN NEW.deleted_at IS NULL BEGIN
  INSERT INTO search_fts SELECT * FROM search_document_rows WHERE kind = 'attempt' AND id = NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER search_attempt_update AFTER UPDATE OF id, deleted_at, question_id, original_work_md, error_analysis_md, correction_md, insight_md ON attempts BEGIN
  DELETE FROM search_fts WHERE search_fts MATCH ('lookup_key : "' || 'attempt:' || replace(lower(OLD.id), '"', '""') || '"')
    AND kind = 'attempt' AND id = OLD.id;
  INSERT INTO search_fts SELECT * FROM search_document_rows WHERE kind = 'attempt' AND id = NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER search_attempt_delete AFTER DELETE ON attempts BEGIN
  DELETE FROM search_fts WHERE search_fts MATCH ('lookup_key : "' || 'attempt:' || replace(lower(OLD.id), '"', '""') || '"')
    AND kind = 'attempt' AND id = OLD.id;
END;
