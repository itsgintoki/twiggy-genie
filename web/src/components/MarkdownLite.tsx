import React from 'react';

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-[#1C1917]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[0.82em] text-orange-800"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const MarkdownLite: React.FC<{ content: string }> = ({ content }) => {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyBase: number) => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`ul-${keyBase}`} className="my-1.5 space-y-1 pl-4 text-sm leading-relaxed list-disc marker:text-orange-500">
          {listItems.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (line.startsWith('- ') || line.startsWith('* ')) {
      listItems.push(line.slice(2));
      return;
    }
    flushList(idx);
    if (!line) {
      blocks.push(<div key={`sp-${idx}`} className="h-1.5" />);
      return;
    }
    if (line.startsWith('> ')) {
      blocks.push(
        <div
          key={`bq-${idx}`}
          className="my-1.5 rounded-lg border-l-2 border-amber-500 bg-amber-50/80 px-3 py-1.5 text-xs text-amber-900"
        >
          {renderInline(line.slice(2))}
        </div>
      );
      return;
    }
    blocks.push(
      <p key={`p-${idx}`} className="text-sm leading-relaxed">
        {renderInline(rawLine)}
      </p>
    );
  });
  flushList(lines.length);

  return <div className="space-y-0.5">{blocks}</div>;
};
