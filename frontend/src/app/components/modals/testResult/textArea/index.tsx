import React, { useMemo } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";

interface Snippet {
  text_snippet: string;
  commentary?: string;
  snippet_taken_from?: string;
}

interface HighlightedTextAreaProps {
  content: string;
  snippets: Snippet[];
  isBaseline: boolean;
  hideBorder?: boolean;
  overrideColor?: string;
}

interface TextSegment {
  text: string;
  isBold: boolean;
  isItalic: boolean;
  isHighlighted: boolean;
  commentary?: string;
  isLongWord: boolean;
}

const HighlightedTextArea: React.FC<HighlightedTextAreaProps> = ({
  content,
  snippets,
  isBaseline,
  hideBorder = false,
  overrideColor = ""
}) => {

  const processedContent = useMemo(() => {
    // Step 1: First, find snippet positions in the clean content (without markdown)
    const cleanContent = content.replace(/\*\*/g, '').replace(/\*/g, '');
    const snippetMatches: Array<{ start: number; end: number; commentary?: string }> = [];

    snippets?.forEach(snippet => {
      const index = cleanContent.indexOf(snippet.text_snippet);
      if (index !== -1) {
        snippetMatches.push({
          start: index,
          end: index + snippet.text_snippet.length,
          commentary: snippet.commentary
        });
      }
    });

    // Helper function to further split text by long words
    const splitByLongWords = (text: string, isBold: boolean, isItalic: boolean, isHighlighted: boolean, commentary?: string): TextSegment[] => {
      const segments: TextSegment[] = [];
      const words = text.split(/(\s+)/); // Split by whitespace but keep the whitespace
      let currentText = '';

      for (const word of words) {
        if (word.length > 30 && !/^\s+$/.test(word)) {
          // If we have accumulated text, add it as a segment
          if (currentText.trim()) {
            segments.push({
              text: currentText,
              isBold,
              isItalic,
              isHighlighted,
              commentary,
              isLongWord: false
            });
            currentText = '';
          }

          // Add the long word as its own segment
          segments.push({
            text: word,
            isBold,
            isItalic,
            isHighlighted,
            commentary,
            isLongWord: true
          });
        } else {
          // Accumulate normal words and whitespace
          currentText += word;
        }
      }

      // Add any remaining accumulated text
      if (currentText.trim()) {
        segments.push({
          text: currentText,
          isBold,
          isItalic,
          isHighlighted,
          commentary,
          isLongWord: false
        });
      }

      return segments;
    };

    // Helper function to segment a text part based on snippet overlaps
    const segmentTextPart = (text: string, startPos: number, isBold: boolean, isItalic: boolean): TextSegment[] => {
      const textSegments: TextSegment[] = [];
      let currentIndex = 0;

      // Find all snippet overlaps in this text part
      const overlaps: Array<{ start: number; end: number; commentary?: string }> = [];
      snippetMatches.forEach(snippet => {
        const textStart = startPos;
        const textEnd = startPos + text.length;

        // Check if snippet overlaps with this text
        if (snippet.start < textEnd && snippet.end > textStart) {
          // Calculate the overlap within this text part
          const overlapStart = Math.max(0, snippet.start - textStart);
          const overlapEnd = Math.min(text.length, snippet.end - textStart);

          if (overlapStart < overlapEnd) {
            overlaps.push({
              start: overlapStart,
              end: overlapEnd,
              commentary: snippet.commentary
            });
          }
        }
      });

      // Sort overlaps by start position
      overlaps.sort((a, b) => a.start - b.start);

      // Create segments based on overlaps
      overlaps.forEach(overlap => {
        // Add text before the overlap
        if (currentIndex < overlap.start) {
          const beforeText = text.slice(currentIndex, overlap.start);
          if (beforeText.length > 0) {
            const beforeSegments = splitByLongWords(beforeText, isBold, isItalic, false, undefined);
            textSegments.push(...beforeSegments);
          }
        }

        // Add the highlighted overlap
        const highlightedText = text.slice(overlap.start, overlap.end);
        if (highlightedText.length > 0) {
          const highlightedSegments = splitByLongWords(highlightedText, isBold, isItalic, true, overlap.commentary);
          textSegments.push(...highlightedSegments);
        }

        currentIndex = overlap.end;
      });

      // Add any remaining text
      if (currentIndex < text.length) {
        const remainingText = text.slice(currentIndex);
        if (remainingText.length > 0) {
          const remainingSegments = splitByLongWords(remainingText, isBold, isItalic, false, undefined);
          textSegments.push(...remainingSegments);
        }
      }

      // If no overlaps, split the whole text by long words
      if (textSegments.length === 0) {
        const wholeTextSegments = splitByLongWords(text, isBold, isItalic, false, undefined);
        textSegments.push(...wholeTextSegments);
      }

      return textSegments;
    };

    // Step 2: Parse the content with markdown and create segments
    const segments: TextSegment[] = [];
    let currentPos = 0;

    // Use a regex to find all markdown patterns
    const markdownRegex = /(\*\*.*?\*\*|\*.*?\*)/g;
    let match: RegExpExecArray | null;

    while ((match = markdownRegex.exec(content)) !== null) {
      const matchStart = match.index;
      const matchEnd = match.index + match[0].length;
      const matchText = match[0];

      // Add text before the markdown (if any)
      if (matchStart > currentPos) {
        const beforeText = content.slice(currentPos, matchStart);
        const beforeCleanText = beforeText.replace(/\*\*/g, '').replace(/\*/g, '');

        if (beforeCleanText.length > 0) {
          const textSoFar = content.slice(0, currentPos).replace(/\*\*/g, '').replace(/\*/g, '');
          const cleanPos = textSoFar.length;
          const beforeSegments = segmentTextPart(beforeCleanText, cleanPos, false, false);
          segments.push(...beforeSegments);
        }
      }

      // Process the markdown text
      const isBold = matchText.startsWith('**');
      const isItalic = matchText.startsWith('*') && !matchText.startsWith('**');
      const cleanMatchText = matchText.replace(/\*\*/g, '').replace(/\*/g, '');

      // Find position in clean content for the markdown text
      const textSoFar = content.slice(0, matchStart).replace(/\*\*/g, '').replace(/\*/g, '');
      const cleanPos = textSoFar.length;

      const matchSegments = segmentTextPart(cleanMatchText, cleanPos, isBold, isItalic);
      segments.push(...matchSegments);

      currentPos = matchEnd;
    }

    // Add any remaining text
    if (currentPos < content.length) {
      const remainingText = content.slice(currentPos);
      const remainingCleanText = remainingText.replace(/\*\*/g, '').replace(/\*/g, '');

      if (remainingCleanText.length > 0) {
        const textSoFar = content.slice(0, currentPos).replace(/\*\*/g, '').replace(/\*/g, '');
        const cleanPos = textSoFar.length;
        const remainingSegments = segmentTextPart(remainingCleanText, cleanPos, false, false);
        segments.push(...remainingSegments);
      }
    }

    return segments;
  }, [content, snippets]);

  return (
    <Tooltip.Provider skipDelayDuration={100}>
      <div className={`h-full bg-white w-full ${hideBorder ? "" : "border border-[#d0d0d0] dark:border dark:border-[#4a4c4f] p-4 "} dark:bg-[#212327] rounded-md text-sm font-normal resize-none whitespace-pre-wrap`}>
        {processedContent.map((segment, index) => {
          const segmentElement = (
            <span
              key={index}
              className={`
                ${segment.isHighlighted
                  ? overrideColor && overrideColor !== ""
                    ? `bg-[${overrideColor}]`
                    : isBaseline
                      ? "bg-[#D6E6F7] cursor-pointer"
                      : "bg-danger/40 cursor-pointer"
                  : ""
                }
                ${segment.isBold ? "font-bold" : ""}
                ${segment.isItalic ? "italic" : ""}
                ${segment.isLongWord ? "break-all" : "break-words"}
              `}
              style={{ display: "inline" }}
            >
              {segment.text}
            </span>
          );

          if (segment.isHighlighted && segment.commentary) {
            return (
              <Tooltip.Root key={index} delayDuration={100}>
                <Tooltip.Trigger asChild>
                  {segmentElement}
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Content
                    className="bg-black text-white text-xs rounded-xl py-2 px-4 max-w-xs break-words shadow-lg z-50 text-center"
                    sideOffset={5}
                  >
                    {segment.commentary}
                    <Tooltip.Arrow className="fill-black" width={20} height={5} />
                  </Tooltip.Content>
                </Tooltip.Portal>
              </Tooltip.Root>
            );
          }

          return segmentElement;
        })}
      </div>
    </Tooltip.Provider>
  );
};

export default HighlightedTextArea;
