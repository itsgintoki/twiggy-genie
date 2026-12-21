import React from 'react';

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold text-[#111111] bg-[#FFE14D]/60 px-0.5">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="border-2 border-[#111111] bg-[#5CE1FF]/35 px-1.5 py-0.5 font-mono text-[0.8em] font-bold text-[#111111]"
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
          className="my-2 space-y-1.5 border-l-4 border-[#FF5C1A] pl-3 text-sm font-medium leading-relaxed"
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
          className="my-2 border-2 border-[#111111] bg-[#FFE14D] px-3 py-2 text-xs font-bold text-[#111111] shadow-[2px_2px_0_#111111]"
        >
          {renderInline(line.slice(2))}
        </div>
      );
      return;
    }
    blocks.push(
      <p key={`p-${idx}`} className="text-sm font-medium leading-relaxed text-[#111111]">
        {renderInline(rawLine)}
      </p>
    );
  });
  flushList(lines.length);

  return <div className="space-y-0.5">{blocks}</div>;
};
