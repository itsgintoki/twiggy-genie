import React from 'react';

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-[#111111]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded-md border border-[#E5E2DC] bg-[#F2F0EB] px-1.5 py-0.5 font-mono text-[0.82em] text-[#B45309]"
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
          className="my-2 space-y-1.5 border-l-2 border-[#D97706]/35 pl-3.5 text-sm leading-relaxed text-[#262626]"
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
          className="my-2 rounded-2xl border border-[#D97706]/20 bg-[#FFFBEB] px-3.5 py-2 text-xs leading-relaxed text-[#92400E]"
        >
          {renderInline(line.slice(2))}
        </div>
      );
      return;
    }
    blocks.push(
      <p key={`p-${idx}`} className="text-sm leading-relaxed text-[#262626]">
        {renderInline(rawLine)}
      </p>
    );
  });
  flushList(lines.length);

  return <div className="space-y-0.5">{blocks}</div>;
};
