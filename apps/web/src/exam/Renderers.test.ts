import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ExerciseContent } from "@roadtoc1/shared";
import { ClozeText, Transformations } from "./Renderers.tsx";

const noop = () => {};
const render = (C: typeof Transformations, content: unknown) =>
  renderToStaticMarkup(
    createElement(C, { content: content as ExerciseContent, responses: {}, result: undefined, onAnswer: noop, onFocusItem: noop } as never),
  );

describe("subrayador: bloques marcables", () => {
  it("[regression] Part 4: la frase original y la de completar se pueden subrayar", () => {
    const html = render(Transformations, {
      part: "uoe-4",
      title: "T",
      example: { sentence: "Do you mind?", keyword: "object", before: "Do you", answer: "object to", after: "it?" },
      items: [{ number: 25, sentence: "People say it.", keyword: "said", before: "It", after: "so." }],
    });
    expect(html).toContain('data-hl="q25-s"');
    expect(html).toContain('data-hl="q25-l"');
    expect(html).toContain('data-hl="ex-s"');
    // La respuesta del ejemplo no cuenta para las posiciones de los subrayados.
    expect(html).toMatch(/kwt-example-answer" data-skip/);
  });

  it("[unit] Parts 1–3: cada párrafo del texto se puede subrayar", () => {
    const html = render(ClozeText, { part: "uoe-2", title: "T", text: "One [[1]] two.\n\nThree.", items: [{ number: 1 }] });
    expect(html).toContain('data-hl="p0"');
  });
});
