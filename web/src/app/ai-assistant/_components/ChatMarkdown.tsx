"use client";

import React from "react";
import { parseMarkdownBlocks, tokenizeInline } from "./chat-markdown";

function renderInline(text: string): React.ReactNode {
  const lines = text.split("\n");
  return lines.map((line, lineIdx) => (
    <React.Fragment key={lineIdx}>
      {lineIdx > 0 && <br />}
      {tokenizeInline(line).map((tok, idx) => {
        if (tok.type === "bold") {
          return (
            <strong key={idx} className="font-semibold text-slate-900">
              {tok.value}
            </strong>
          );
        }
        if (tok.type === "italic") {
          return (
            <em key={idx} className="italic">
              {tok.value}
            </em>
          );
        }
        if (tok.type === "code") {
          return (
            <code
              key={idx}
              className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] text-slate-800"
            >
              {tok.value}
            </code>
          );
        }
        if (tok.type === "link") {
          return (
            <a
              key={idx}
              href={tok.href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-sky-700 underline decoration-sky-400 underline-offset-2 hover:text-sky-900"
            >
              {tok.label}
            </a>
          );
        }
        return <React.Fragment key={idx}>{tok.value}</React.Fragment>;
      })}
    </React.Fragment>
  ));
}

export function ChatMarkdown({ content }: { content: string }) {
  const blocks = parseMarkdownBlocks(content);

  if (blocks.length === 0) {
    return <span>{content}</span>;
  }

  return (
    <div className="space-y-2.5 text-[13.5px] leading-relaxed text-slate-800">
      {blocks.map((block, idx) => {
        if (block.type === "hr") {
          return <hr key={idx} className="border-slate-200 my-2" />;
        }

        if (block.type === "heading") {
          const cls =
            block.level <= 2
              ? "text-sm font-bold text-slate-900 pt-1"
              : "text-[13.5px] font-bold text-slate-900 pt-0.5";
          return (
            <div key={idx} className={cls}>
              {renderInline(block.text)}
            </div>
          );
        }

        if (block.type === "ul") {
          return (
            <ul key={idx} className="list-disc space-y-1.5 pl-5 text-slate-700">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }

        if (block.type === "ol") {
          return (
            <ol key={idx} className="list-decimal space-y-1.5 pl-5 text-slate-700">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{renderInline(item)}</li>
              ))}
            </ol>
          );
        }

        if (block.type === "table") {
          return (
            <div key={idx} className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50/40">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-100/80 text-slate-900">
                    {block.headers.map((h, hIdx) => (
                      <th key={hIdx} className="px-3 py-2 font-semibold whitespace-nowrap">
                        {renderInline(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="align-top hover:bg-slate-50/60">
                      {block.headers.map((_, cIdx) => (
                        <td key={cIdx} className="px-3 py-2 text-slate-700 leading-relaxed min-w-[120px]">
                          {renderInline(row[cIdx] || "")}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        return (
          <p key={idx} className="leading-relaxed">
            {renderInline(block.text)}
          </p>
        );
      })}
    </div>
  );
}
