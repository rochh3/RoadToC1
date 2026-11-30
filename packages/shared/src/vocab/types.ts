/** Una palabra tal como se escribe en los ficheros de temas: [palabra, categoría, definición, español, ejemplo con {palabra}]. */
export type RawWord = readonly [term: string, pos: string, def: string, es: string, example: string];

export interface VocabSource {
  id: string;
  name: string;
  es: string;
  blurb: string;
  featured: boolean;
  words: readonly RawWord[];
}
