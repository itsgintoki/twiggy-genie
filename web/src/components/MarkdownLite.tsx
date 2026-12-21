import React from 'react';

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-[#181614]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded-md border border-[#E6DFD4] bg-[#F5F0E7] px-1.5 py-0.5 font-mono text-[0.82em] text-[#A33922]"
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
        <ul
          key={`ul-${keyBase}`}
          className="my-2 space-y-1.5 border-l-2 border-[#C84B31]/35 pl-3.5 text-sm leading-relaxed text-[#2C2824]"
        >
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
          className="my-2 rounded-2xl border border-[#C84B31]/20 bg-[#F9EBE7] px-3.5 py-2 text-xs leading-relaxed text-[#7D2C1A]"
        >
          {renderInline(line.slice(2))}
        </div>
      );
      return;
    }
    blocks.push(
      <p key={`p-${idx}`} className="text-sm leading-relaxed text-[#2C2824]">
        {renderInline(rawLine)}
      </p>
    );
  });
  flushList(lines.length);

  return <div className="space-y-0.5">{blocks}</div>;
};
