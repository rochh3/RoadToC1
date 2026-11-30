import { exampleParts } from "@roadtoc1/shared";

/** Frase de ejemplo con la palabra resaltada (texto plano, nunca HTML). */
export function Example({ text }: { text: string }) {
  const { before, target, after } = exampleParts(text);
  return (
    <>
      {before}
      <strong className="vocab-target">{target}</strong>
      {after}
    </>
  );
}
