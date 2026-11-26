import { useId, useLayoutEffect, useRef, useState } from 'react';

export function TaskDescription({ description }: { description: string }) {
  const descriptionId = useId();
  const container = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [firstLineOverflows, setFirstLineOverflows] = useState(false);
  const firstLineBreak = description.search(/[\r\n\u2028\u2029]/);
  const hasMoreLines = firstLineBreak !== -1;
  const firstLine = hasMoreLines ? description.slice(0, firstLineBreak) : description;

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
      <p
        className={expanded ? 'task-description-text' : 'task-description-text task-description-preview'}
        id={descriptionId}
        ref={text}
      >
        {expanded ? description : firstLine}
        {!expanded && hasMoreLines && <span aria-hidden="true">…</span>}
      </p>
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
