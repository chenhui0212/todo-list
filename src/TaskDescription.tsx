import { useId, useLayoutEffect, useRef, useState } from 'react';
import { splitDescription } from './descriptionLines';

export function TaskDescription({ description }: { description: string }) {
  const descriptionId = useId();
  const container = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [firstLineOverflows, setFirstLineOverflows] = useState(false);
  const lines = splitDescription(description);
  const firstLine = lines[0];
  const hasMoreLines = lines.length > 1;

  useLayoutEffect(() => {
    const containerElement = container.current;
    const textElement = text.current;
    if (expanded || hasMoreLines || !containerElement || !textElement) return;

    const measureFirstLine = () => setFirstLineOverflows(textElement.scrollWidth > containerElement.clientWidth);

    measureFirstLine();
    const observer = new ResizeObserver(measureFirstLine);
    observer.observe(containerElement);
    return () => observer.disconnect();
  }, [expanded, firstLine, hasMoreLines]);

  const canToggle = expanded || hasMoreLines || firstLineOverflows;

  return (
    <div className={`task-description${canToggle ? ' task-description-interactive' : ''}`} ref={container}>
      {expanded ? (
        <div className="task-description-text" id={descriptionId}>
          {lines.map((line, index) => <p key={index}>{line || <br />}</p>)}
        </div>
      ) : (
        <p className="task-description-preview" id={descriptionId} ref={text}>
          {firstLine}
          {hasMoreLines && <span aria-hidden="true">…</span>}
        </p>
      )}
      {canToggle && (
        <button
          className="description-toggle"
          type="button"
          aria-expanded={expanded}
          aria-controls={descriptionId}
          aria-label={expanded ? '收起描述' : '展开描述'}
          onClick={() => setExpanded((current) => !current)}
        />
      )}
    </div>
  );
}
