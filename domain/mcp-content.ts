import { z } from "zod";
import { idSchema } from "@/domain/catalog";

const keyPattern = "^[a-zA-Z0-9_-]{16,128}$";
export const directMcpInput = z.object({
  operations: z.array(z.unknown()).min(1).max(20),
  idempotencyKey: z.string().regex(new RegExp(keyPattern)).optional(),
  preview: z.boolean().optional(),
  skipInvalid: z.boolean().optional(),
}).strict();
export const recentMcpInput = z.object({ operationId: idSchema.optional(),
  idempotencyKey: z.string().regex(new RegExp(keyPattern)).optional() }).strict();

type Schema = Record<string, unknown>;
const obj = (properties: Record<string, Schema>, required: string[] = []) =>
  ({ type: "object", properties, required, additionalProperties: false });
const array = (items: Schema, maxItems: number) => ({ type: "array", items, maxItems });
const enumOf = (...values: string[]) => ({ type: "string", enum: values });
const maybe = (field: Schema) => ({ anyOf: [field, { type: "null" }] });
const str = { type: "string" };
const id = { type: "string", format: "uuid" };
const int = { type: "integer", minimum: 0 };
const version = { type: "integer", minimum: 1, description: "Use the rowVersion from the current record." };
const flag = { type: "boolean" };
const selection = array(id, 100);
const mathMarkdown = { ...str, description: "Markdown math: inline $x^2$; display $$ on separate lines, e.g. a blank line, then $$, x^2, $$ on three lines." };
const local = { type: "string", pattern: "^[a-zA-Z0-9_-]{1,40}$" };
const target = { id, version };
const ordered = {
  slug: { ...str, description: "Omit on creation. If supplied, use lowercase ASCII letters, digits and hyphens." },
  sortOrder: { ...int, maximum: 1_000_000 },
};
const course = { ...ordered, name: str, descriptionMd: str };
const chapter = { ...ordered, courseId: id, parentId: maybe(id), title: str, descriptionMd: str };
const noteFolds = "Optional local detail: start with '> [!定理证明]', '> [!公式推导]', '> [!原理解释]', '> [!方法与技巧]' or '> [!补充说明]'; prefix every content line with >. Example:\n> [!原理解释]\n> 这里解释原因。";
const topic = {
  ...ordered, courseId: maybe(id), chapterId: maybe(id), title: str,
  summaryMd: str, bodyMd: mathMarkdown,
  supplementMd: { ...maybe(mathMarkdown), description: "Optional note-wide supplement. Omit to preserve it on edit; use null to clear." },
};
const textEdit = { find: { ...str, description: "Exact literal text. Must appear once in the selected body." }, replace: str };
const basicSolution = { type: "object", description: "Existing HKB solution document or layer object as returned by edit context." };
const teachingText = obj({
  markdown: str, speaker: enumOf("learner", "assistant", "source_author", "new_ai", "owner"),
  origin: enumOf("quoted", "transcribed", "source_summary", "ai_generated", "owner"), evidence: array(basicSolution, 16),
}, ["markdown", "speaker", "origin"]);
const turn = obj({ id: str, learner: teachingText, replies: array(teachingText, 12) }, ["id", "learner", "replies"]);
const thread = obj({ anchorId: str, turns: array(turn, 32) }, ["anchorId", "turns"]);
const alternative = obj({ id: str, title: str, body: teachingText, stepAnchorIds: array(str, 32), threads: array(thread, 32) },
  ["id", "title", "body", "threads"]);
const supplement = obj({ id: str, title: str, body: teachingText, kind: enumOf("method_summary", "clarification", "comparison", "extension") },
  ["id", "title", "body", "kind"]);
const question = {
  title: str, statementMd: mathMarkdown, primaryCourseId: maybe(id), finalAnswerMd: mathMarkdown, keyTechniquesMd: str,
  difficulty: maybe({ type: "integer", minimum: 1, maximum: 5 }), sourceTitle: maybe(str), sourceLocator: maybe(str),
  sourceDate: maybe({ type: "string", format: "date" }), topicIds: array(id, 80), originalAssetIds: array(id, 8),
  solutionSteps: array(basicSolution, 32),
  solutionDocument: maybe(obj({ bodyMd: str, annotations: array(basicSolution, 32), stepAnchorIds: array(str, 32) }, ["bodyMd"])),
  solutionLayers: maybe(obj({
    mainThreads: array(thread, 32), alternatives: array(alternative, 12), supplements: array(supplement, 24),
  }, ["mainThreads", "alternatives", "supplements"])),
};
const attempt = {
  originalWorkMd: maybe(str), errorAnalysisMd: maybe(str), correctionMd: maybe(str), insightMd: maybe(str),
  attemptedAt: maybe({ type: "string", format: "date-time" }),
  outcome: enumOf("unknown", "correct", "partial", "incorrect"),
  correctionAuthorKind: enumOf("unknown", "user", "ai", "mixed"),
};
const merge = { ...target, sources: array(obj(target, ["id", "version"]), 10) };
const relation = obj({
  questionId: id, expectedQuestionVersion: version,
  changes: maybe(obj({ displayRole: enumOf("related", "featured"), displayOrder: int, placementAnchor: maybe(str),
    noteMd: str, useQuestionTechniques: flag })),
}, ["questionId", "expectedQuestionVersion", "changes"]);
const sourceQuote = obj({ sourceKey: str, sourceTitle: str, locator: str, quote: str,
  speaker: enumOf("learner", "assistant", "source_author", "unknown"), history: basicSolution },
["sourceKey", "locator", "quote", "speaker"]);
const at = { anyOf: [{ ...str, description: "A unique literal formula or short passage in the selected method. Identify the reasoning being asked about. The reader positions the question button automatically." },
  obj({ anchorId: str }, ["anchorId"])] };
const answer = {
  answer: str,
  answerFrom: { ...enumOf("discussion", "new_ai"), description: "Use discussion when reusing or faithfully adapting an existing explanation, including a learner's retelling. Omit for new explanations (defaults to new_ai)." },
  answerEvidence: { ...array(sourceQuote, 8), description: "Optional verbatim quotes from the original assistant for a discussion answer. A learner’s retelling can be summarized with answerFrom:discussion and no answerEvidence." },
};
const followUp = { at, question: str,
  questionEvidence: { ...array(sourceQuote, 8), description: "Optional verbatim quotes of the learner’s actual question." }, ...answer };
const followUpFields = ["at", "question", "answer"];
const methodOrganization = {
  alternatives: array(obj({ title: str, markdown: mathMarkdown, followUps: array(obj(followUp, followUpFields), 64) }, ["title", "markdown"]), 12),
  summary: { ...str, description: "Optional existing whole-problem comparison, insight or method summary. Leave absent when the discussion had none." },
};
const solution = obj({ main: mathMarkdown, followUps: array(obj(followUp, followUpFields), 64), ...methodOrganization }, ["main"]);
const organize = obj({
  followUps: array(obj({ ...followUp, method: str }, followUpFields), 64),
  corrections: array(obj({ method: str, at, question: str, turnId: str, reply: version, ...answer }, ["at", "answer"]), 32),
  ...methodOrganization,
});
const example = {
  role: enumOf("related", "featured"), at: maybe(str), order: int, note: str,
};
const examples = { ...array({ oneOf: [
  obj({ topicId: id, topicVersion: version, ...example }, ["topicId", "topicVersion"]),
  obj({ topicKey: local, ...example }, ["topicKey"]),
] }, 20), description: "For an existing note, supply its current version even when editing its text in the same batch. Locate any placement in the revised note." };
const materialIssue = obj({ kind: enumOf("missing_statement", "missing_image", "unidentified", "uncertain_math"), detail: str }, ["kind"]);
const part = (name: string, fields: Record<string, Schema>, required: string[]) =>
  obj({ part: { const: name }, ...fields }, ["part", ...required]);
const operation = (name: string, fields: Record<string, Schema>, required = Object.keys(fields)) =>
  obj({ action: { const: name }, ...fields }, ["action", ...required]);
const save = [
  operation("create_course", { input: obj(course, ["name"]), key: local }, ["input"]),
  operation("update_course", { ...target, patch: obj(course) }),
  operation("create_chapter", { input: obj(chapter, ["title"]), key: local, courseKey: local, parentKey: local }, ["input"]),
  operation("update_chapter", { ...target, patch: obj(chapter) }),
  operation("reorder_reading", { courseId: id, input: obj({
    kind: enumOf("chapter", "topic"), chapterId: maybe(id), items: array(obj({ id, rowVersion: version }, ["id", "rowVersion"]), 10_000),
  }, ["kind", "chapterId", "items"]) }),
  operation("create_topic", { input: obj(topic, ["title", "bodyMd"]), key: local, courseKey: local, chapterKey: local }, ["input"]),
  operation("update_topic", { ...target, patch: obj({ ...topic, relatedTopicIds: selection }) }),
  operation("edit_topic_text", { ...target, append: str, replacement: obj(textEdit, ["find", "replace"]) }, ["id", "version"]),
  operation("merge_topics", merge),
  operation("create_question", {
    input: obj(question, ["title"]), courseKey: local, topicKeys: array(local, 20), requiresOriginalImage: flag,
    solution, examples, materialIssue,
  }, ["input"]),
  operation("update_question", { ...target, patch: obj(question), requiresOriginalImage: flag }, ["id", "version", "patch"]),
  operation("edit_solution", { ...target, organize, examples, materialIssue, edits: array({ oneOf: [
    part("text", { field: enumOf("main", "answer", "techniques"), ...textEdit }, ["field", "find", "replace"]),
    part("alternative", { id: str, value: maybe(alternative) }, ["id", "value"]),
    part("supplement", { id: str, value: maybe(supplement) }, ["id", "value"]),
    part("turn", { id: str, anchorId: str, solutionId: str, value: maybe(turn), moveToAnchorId: str }, ["id", "anchorId", "value"]),
  ] }, 32) }, ["id", "version"]),
  operation("merge_questions", { ...merge, keepTargetSolution: { const: true } }, ["id", "version", "sources"]),
  operation("set_question_links", { ...target, links: array(relation, 20) }),
  operation("create_attempt", { questionId: id, input: obj(attempt) }),
  operation("update_attempt", { ...target, patch: obj(attempt) }),
  operation("update_learning", { ...target, patch: obj({ mastery: enumOf("new", "learning", "familiar", "mastered"),
    isMistake: flag, nextReviewOn: maybe({ type: "string", format: "date" }) }) }),
];
const remove = [
  operation("delete_course", { ...target, destinationId: id, deleteExclusiveIds: selection }, ["id", "version"]),
  operation("delete_chapter", { ...target, destinationId: maybe(id), deleteExclusiveIds: selection }, ["id", "version"]),
  operation("delete_topic", target), operation("delete_question", target), operation("delete_attempt", target),
  operation("clear_learning", { ...target, scope: enumOf("attempts", "state", "all") }), operation("delete_asset", { id }),
];
const key = { type: "string", pattern: keyPattern, description: "Reuse this key and arguments for a retry, change it for a new intent." };
const changes = array(obj({
  kind: enumOf("course", "chapter", "topic", "question", "attempt", "learning", "asset"),
  action: enumOf("create", "update", "delete"), id, rowVersion: version, href: maybe({ type: "string", format: "uri" }), title: str,
}, ["kind", "action", "id", "rowVersion", "href"]), 10_000);
export const directResultSchema = obj({ operationId: maybe(id), outcome: enumOf("apply", "undo", "preview", "skipped"),
  changes, canUndo: flag, assetCleanupPending: flag,
  failures: array(obj({ index: int, code: str, message: str }, ["index", "code", "message"]), 20),
}, ["operationId", "outcome", "changes", "canUndo", "assetCleanupPending"]);
const annotations = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false };

export const mcpContentTools = [
  {
    name: "save_knowledge_content", title: "Save or edit knowledge content",
    description: [
      "For a simple note use action:create_topic with input:{title,bodyMd}. Use courseId and chapterId only when known. Omit unused optional keys, including slug, sortOrder and idempotencyKey. Write the core teaching as plain Markdown.",
      "For a local edit, reuse current text and version from this chat, including rowVersion from the last receipt. Read get_knowledge_context with topicId (omit view) only for missing context. Use edit_topic_text.replacement with unique exact text. Remove a fold by replacing its full block, including the marker, with an empty string.",
      "Reuse existing evidence, formulas, code and useful explanations. Save exercises with their own methods and actual follow-ups. Link a new featured exercise to a new note in the same batch via create_topic.key and examples.topicKey. For an exercise edit use edit_solution.organize with the relevant method and a unique passage or formula.",
      "Group changes in one save for undo. An apply receipt with links is final; read again only if the task requires verification.",
      noteFolds,
    ].join(" "),
    inputSchema: { ...obj({ operations: { ...array({ oneOf: save }, 20), minItems: 1 }, idempotencyKey: key, preview: flag, skipInvalid: flag }, ["operations"]),
      examples: [
        { operations: [{ action: "create_topic", input: { title: "常量引用", bodyMd: "常量引用可读取对象。通过它不能修改对象。" } }] },
        { operations: [{ action: "create_question", input: { title: "平方函数求导", statementMd: "求 $x^2$ 的导数。" },
          solution: { main: "由幂函数求导法则，$f'(x)=2x$。" } }] },
        { operations: [
          { action: "create_topic", key: "difference-of-squares", input: { title: "平方差公式",
            bodyMd: "两个平方相减，可以写成两项之差与两项之和的乘积。" } },
          { action: "create_question", input: { title: "平方差", statementMd: "分解 $a^2-b^2$。" },
            examples: [{ topicKey: "difference-of-squares", role: "featured" }],
            solution: { main: "利用平方差公式，$a^2-b^2=(a-b)(a+b)$。",
              followUps: [{ at: "(a-b)(a+b)", question: "交叉项去哪了？", answer: "展开后 $ab-ba=0$。" }] } },
        ] },
      ] },
    output: directResultSchema, annotations,
  },
  {
    name: "delete_knowledge_content", title: "Delete specified knowledge content",
    description: "Delete explicitly requested records using known IDs and current rowVersion (including from a write receipt). Use search to locate unknown targets and summary context if the version is missing. Whole-note deletion needs no body. Group related deletions in one call. Course and chapter deletion retain material by default. For exclusive material, check delete_scope and supply exact IDs. Detach referenced originals before deleting unused assets. Report the receipt.",
    inputSchema: obj({ operations: { ...array({ oneOf: remove }, 20), minItems: 1 }, idempotencyKey: key, preview: flag }, ["operations"]),
    output: directResultSchema, annotations,
  },
  {
    name: "recent_knowledge_operation", title: "Check or undo the latest content operation",
    description: "For requested undo, pass operationId from the latest write receipt. Use {} only to inspect the latest operation or locate an unknown ID. Undo restores the entire batch subject to later changes. A successful undo receipt completes the request.",
    inputSchema: obj({ operationId: id, idempotencyKey: key }),
    output: { oneOf: [directResultSchema, obj({ latest: maybe(obj({
      operationId: id, createdAt: str, changes, canUndo: flag,
    }, ["operationId", "createdAt", "changes", "canUndo"])) }, ["latest"])] }, annotations,
  },
];

export const deletionCommand = (action: string) => action.startsWith("delete_") || action === "clear_learning";
