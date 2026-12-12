import * as React from "react";
import { softWrapChunks } from "@/lib/shared/soft-wrap";

/**
 * Program text that wraps only after a space or a slash (lib/shared/soft-wrap.ts), so a narrow column never splits
 * "/.well-known/" at its hyphen. Put it inside the element that sets the font and lang="en".
 */
export function ProgramText({ text }: { text: string }) {
  return (
    <>
      {softWrapChunks(text).map((chunk, i) => (
        <React.Fragment key={i}>
          {i > 0 && <wbr />}
          <span className="whitespace-nowrap">{chunk}</span>
        </React.Fragment>
      ))}
    </>
  );
}
