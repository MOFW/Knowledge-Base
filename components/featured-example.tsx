import type { FeaturedExample as Example } from "@/domain/question-topic";
import { exampleAnchor, scopedId } from "@/lib/reading-anchor";
import { ArrowRight, ChevronRight } from "lucide-react";
import { FeaturedExampleLink } from "./featured-example-link";
import { Markdown } from "./markdown";
import { QuestionTitle } from "./question-title";

export function FeaturedExample({ example, ownerId, courseId, topicId, returnAnchor }: {
  example: Example; ownerId: string; courseId: string | null; topicId: string; returnAnchor?: string;
}) {
  const { questionId, title, statementMd, noteMd, techniquesMd, images } = example;
  const local = exampleAnchor(questionId);
  const id = courseId ? scopedId(topicId, local) : local;
  const usesTechniques = techniquesMd !== null;
  const analysis = (usesTechniques ? techniquesMd : noteMd).trim();
  const wide = images.length > 0 || statementMd.trim().length > 200;
  const number = title.match(/^(?:(?:\d{4}\s+)?T\s*\d+|第\s*\d+\s*题|例\s*\d+)\s*[：:·]?\s*/i)?.[0] ?? "";
  const source = { ownerId, courseId, topicId, questionId };
  return <section id={id} data-featured-example data-wide-example={wide || undefined} data-returned-example={returnAnchor === local || undefined} tabIndex={-1}
    className="featured-example" aria-labelledby={id + "-title"}>
    <p className="featured-example-title" id={id + "-title"}>
      <FeaturedExampleLink source={source} className="featured-title-link">
        {number && <span className="featured-example-number">{number}</span>}<QuestionTitle text={title.slice(number.length)} />
      </FeaturedExampleLink>
    </p>
    {statementMd.trim() && <Markdown source={statementMd} />}
    {images.map(({ id, width, height, caption }, index) => {
      const href = `/api/v1/assets/${id}`;
      const label = caption || `原题图 ${index + 1}`;
      return <figure key={id} className="featured-example-figure">
        <a href={href} target="_blank" rel="noreferrer" aria-label={`打开${label}`}
          style={{ aspectRatio: width && height ? `${width} / ${height}` : "4 / 3" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- the protected original uses the browser session */}
          <img src={href} alt={label} loading="lazy" decoding="async" />
        </a>
        {caption && <figcaption>{caption}</figcaption>}
      </figure>;
    })}
    <FeaturedExampleLink source={source} className="featured-solution-link">
      完整解答与追问 <ArrowRight size={15} aria-hidden="true" />
    </FeaturedExampleLink>
    {(analysis || usesTechniques && noteMd.trim()) && <details id={id + "-analysis"} className="featured-example-disclosure" suppressHydrationWarning>
      <summary className="text-link"><ChevronRight size={15} aria-hidden="true" />
        <span className="example-expand-label">展开思路</span><span className="example-collapse-label">收起思路</span>
      </summary>
      <div className="featured-example-analysis">
        {usesTechniques && noteMd.trim() && <Markdown source={noteMd} />}
        {analysis && <Markdown source={analysis} />}
      </div>
    </details>}
  </section>;
}
