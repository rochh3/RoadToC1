import type { VocabSource } from "./types.ts";
import { HEALTH } from "./health.ts";
import { AIRPORT } from "./airport.ts";
import { SOCIETY } from "./society.ts";
import { FASHION } from "./fashion.ts";
import { CRIME, CULTURE, EDUCATION, ENVIRONMENT, HOUSING, MEDIA, MONEY, PEOPLE, TECHNOLOGY, WORK } from "./c1-topics.ts";

export type { RawWord, VocabSource } from "./types.ts";

/** Orden de la página: primero los temas destacados. Cambiar un `id` reinicia el progreso de sus palabras. */
export const VOCAB_SOURCES: VocabSource[] = [
  { id: "health", name: "Health & medicine", es: "Salud y medicina", blurb: "Symptoms, diagnosis, hospitals and public health.", featured: true, words: HEALTH },
  { id: "airport", name: "Airports & air travel", es: "Aeropuertos y viajes en avión", blurb: "Check-in, security, boarding, on board and when things go wrong.", featured: true, words: AIRPORT },
  { id: "society", name: "Society", es: "Sociedad", blurb: "Inequality, population, social policy and social change.", featured: true, words: SOCIETY },
  { id: "fashion", name: "Fashion", es: "Moda", blurb: "Style, describing clothes, the industry and shopping.", featured: true, words: FASHION },
  { id: "environment", name: "The environment", es: "Medio ambiente", blurb: "Climate, pollution, wildlife and green solutions.", featured: false, words: ENVIRONMENT },
  { id: "work", name: "Work & careers", es: "Trabajo", blurb: "Getting a job, leaving one and working life.", featured: false, words: WORK },
  { id: "technology", name: "Science & technology", es: "Ciencia y tecnología", blurb: "Innovation, the internet and digital life.", featured: false, words: TECHNOLOGY },
  { id: "education", name: "Education", es: "Educación", blurb: "School, university and ways of learning.", featured: false, words: EDUCATION },
  { id: "media", name: "Media & advertising", es: "Medios y publicidad", blurb: "News, journalism, TV and ads.", featured: false, words: MEDIA },
  { id: "crime", name: "Crime & the law", es: "Delito y justicia", blurb: "Crimes, courts and punishment.", featured: false, words: CRIME },
  { id: "money", name: "Money & consumerism", es: "Dinero y consumo", blurb: "Spending, saving and the economy.", featured: false, words: MONEY },
  { id: "culture", name: "Arts & entertainment", es: "Cultura y ocio", blurb: "Films, books, exhibitions and reviews.", featured: false, words: CULTURE },
  { id: "people", name: "Personality & relationships", es: "Personalidad y relaciones", blurb: "Describing people and how they get on.", featured: false, words: PEOPLE },
  { id: "housing", name: "Cities & housing", es: "Ciudad y vivienda", blurb: "Renting, buying, neighbourhoods and urban life.", featured: false, words: HOUSING },
];
