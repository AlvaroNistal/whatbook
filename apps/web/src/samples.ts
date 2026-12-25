import type { Language } from "@whatbook/shared";

/** A few books of the starting list, for whoever visits without an account: the server gives books only to families. */
export const SAMPLES: ({ author: string; ages: [number, number]; /** In the order of TRAITS. */ traits: string }
  & Record<Language, [title: string, cover: number, plot: string]>)[] = [
  { author: "Julia Donaldson", ages: [3, 7], traits: "323321221",
    es: ["El grúfalo", 7283455, "Un ratón pasea por el bosque y, para que no se lo coman, se inventa un monstruo terrible. Todo va bien hasta que se lo encuentra de verdad."],
    en: ["The Gruffalo", 10549185, "A mouse walks through the wood and invents a terrible monster to scare off everyone who wants to eat him. It works, until he meets the real thing."] },
  { author: "David McKee", ages: [2, 6], traits: "210112130",
    es: ["Elmer", 3350855, "Elmer es un elefante de cuadros de colores. Cansado de ser distinto, un día decide parecerse a los demás."],
    en: ["Elmer", 15124921, "Elmer is a patchwork elephant of many colours. Tired of being different, one day he decides to look like everyone else."] },
  { author: "Oliver Jeffers", ages: [3, 7], traits: "130112231",
    es: ["Perdido y encontrado", 12643240, "Un niño se encuentra un pingüino en la puerta, cree que se ha perdido y decide llevarlo en barca de remos hasta el Polo Sur."],
    en: ["Lost and Found", 260278, "A boy finds a penguin at his door, decides it must be lost and rows it all the way to the South Pole."] },
  { author: "Anna Llenas", ages: [2, 6], traits: "100212131",
    es: ["El monstruo de colores", 7322567, "El monstruo de colores se ha hecho un lío con sus emociones. Una niña le ayuda a separarlas, cada una en su bote y con su color."],
    en: ["The Color Monster", 15154365, "The colour monster has got his feelings all mixed up. A girl helps him sort them out, each with its own jar and colour."] },
  { author: "Benji Davies", ages: [3, 7], traits: "010011131",
    es: ["La ballena", 7415620, "Noé vive junto al mar con su padre, que trabaja mucho. Tras una tormenta encuentra una ballenita en la playa y la esconde en la bañera."],
    en: ["The Storm Whale", 11007243, "Noi lives by the sea with his dad, who works long hours. After a storm he finds a little whale on the beach and hides it in the bath."] },
  { author: "Hervé Tullet", ages: [2, 6], traits: "200200030",
    es: ["Un libro", 7281230, "Solo hay puntos de colores, pero si los pulsas, agitas el libro o soplas, al pasar la página ha ocurrido algo."],
    en: ["Press Here", 13295255, "There are only coloured dots, but press them, shake the book or blow, and something has happened when you turn the page."] },
];
