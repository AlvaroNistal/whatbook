import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { LANGUAGES, type Language } from "@whatbook/shared";

const es = {
  nav: { discover: "Descubrir", explore: "Explorar", library: "Mi biblioteca", family: "Familia", main: "Principal" },
  uiLanguage: "Idioma de la aplicación",
  bookLanguage: { es: "Español", en: "Inglés" },
  soon: {
    discover: ["Aquí encontraréis el próximo libro favorito", "Estamos preparando las recomendaciones personalizadas. Mientras tanto, podéis ir completando vuestra biblioteca."],
    explore: ["Explorar, muy pronto", "Aquí podréis buscar libros por temas, autores, edad y tipo de historia."],
    family: ["Perfiles de la familia, muy pronto", "Aquí crearéis un perfil para cada niño, con sus gustos e idiomas."],
  },
  goToLibrary: "Ir a mi biblioteca",
  library: {
    title: "Mi biblioteca",
    add: "Añadir libro",
    search: "Buscar por título, autor o ISBN",
    all: "Todos",
    filter: "Filtrar por idioma",
    empty: "Vuestra biblioteca está vacía. Añadid el primer libro.",
    noMatches: "Ningún libro coincide con la búsqueda.",
    notFound: "No hemos encontrado este libro.",
    back: "Volver a mi biblioteca",
  },
  book: {
    editions: "Ediciones",
    addEdition: "Añadir edición o traducción",
    edit: "Editar datos del libro",
    editEdition: "Editar",
    removeEdition: "Quitar",
    remove: "Eliminar libro",
    confirmRemove: (title: string) => `¿Eliminar «${title}» y todas sus ediciones?`,
    confirmRemoveEdition: (title: string) => `¿Quitar la edición «${title}»?`,
    owned: "En casa",
    notOwned: "No la tenemos",
    ages: (min: number | null, max: number | null) =>
      min !== null && max !== null ? `De ${min} a ${max} años` : min !== null ? `A partir de ${min} años` : `Hasta ${max} años`,
    translator: "Traducción",
    illustrator: "Ilustración",
    originalLanguage: "Idioma original",
  },
  form: {
    newBook: "Añadir un libro",
    title: "Título",
    author: "Autor o autora",
    illustrator: "Ilustrador o ilustradora",
    language: "Idioma de esta edición",
    originalLanguage: "Idioma original",
    unknown: "No lo sé",
    publisher: "Editorial",
    translator: "Traductor o traductora",
    isbn: "ISBN",
    owned: "Tenemos esta edición en casa",
    ageMin: "Edad mínima",
    ageMax: "Edad máxima",
    notes: "Notas",
    save: "Guardar",
    saving: "Guardando…",
    cancel: "Cancelar",
  },
  loading: "Cargando…",
  errors: {
    required: "Este campo es obligatorio",
    invalid: "El valor no es válido",
    tooLong: "El texto es demasiado largo",
    age: "La edad debe ser un número entre 0 y 18",
    ageOrder: "La edad mínima no puede ser mayor que la máxima",
    isbn: "El ISBN no es correcto. Revisad los números.",
    notFound: "No lo hemos encontrado",
    lastEdition: "Un libro necesita al menos una edición",
    server: "Algo ha fallado. Volved a intentarlo.",
    network: "No hay conexión con el servidor",
  },
};

const en: typeof es = {
  nav: { discover: "Discover", explore: "Explore", library: "My Library", family: "Family", main: "Main" },
  uiLanguage: "App language",
  bookLanguage: { es: "Spanish", en: "English" },
  soon: {
    discover: ["Your next favourite book will be here", "We’re working on personalised recommendations. Meanwhile, you can fill in your library."],
    explore: ["Explore is coming soon", "You’ll be able to browse books by topic, author, age and kind of story."],
    family: ["Family profiles are coming soon", "You’ll create a profile for each child, with their tastes and languages."],
  },
  goToLibrary: "Go to my library",
  library: {
    title: "My Library",
    add: "Add book",
    search: "Search by title, author or ISBN",
    all: "All",
    filter: "Filter by language",
    empty: "Your library is empty. Add your first book.",
    noMatches: "No books match your search.",
    notFound: "We couldn’t find this book.",
    back: "Back to my library",
  },
  book: {
    editions: "Editions",
    addEdition: "Add an edition or translation",
    edit: "Edit book details",
    editEdition: "Edit",
    removeEdition: "Remove",
    remove: "Delete book",
    confirmRemove: (title) => `Delete “${title}” and all its editions?`,
    confirmRemoveEdition: (title) => `Remove the edition “${title}”?`,
    owned: "At home",
    notOwned: "We don’t have it",
    ages: (min, max) =>
      min !== null && max !== null ? `Ages ${min} to ${max}` : min !== null ? `Ages ${min} and up` : `Up to age ${max}`,
    translator: "Translation",
    illustrator: "Illustration",
    originalLanguage: "Original language",
  },
  form: {
    newBook: "Add a book",
    title: "Title",
    author: "Author",
    illustrator: "Illustrator",
    language: "Language of this edition",
    originalLanguage: "Original language",
    unknown: "I don’t know",
    publisher: "Publisher",
    translator: "Translator",
    isbn: "ISBN",
    owned: "We have this edition at home",
    ageMin: "Youngest age",
    ageMax: "Oldest age",
    notes: "Notes",
    save: "Save",
    saving: "Saving…",
    cancel: "Cancel",
  },
  loading: "Loading…",
  errors: {
    required: "This field is required",
    invalid: "That value isn’t valid",
    tooLong: "That text is too long",
    age: "Age must be a number from 0 to 18",
    ageOrder: "The youngest age can’t be higher than the oldest",
    isbn: "That ISBN isn’t right. Check the digits.",
    notFound: "We couldn’t find it",
    lastEdition: "A book needs at least one edition",
    server: "Something went wrong. Please try again.",
    network: "Can’t reach the server",
  },
};

const DICTIONARIES = { es, en };
export type Messages = typeof es;

const Context = createContext<{ t: Messages; locale: Language; setLocale: (l: Language) => void }>(null!);
export const useI18n = () => useContext(Context);

const STORAGE_KEY = "whatbook.locale";

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Language>(() => {
    const saved = localStorage.getItem(STORAGE_KEY) as Language | null;
    return saved && LANGUAGES.includes(saved) ? saved : "es";
  });
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, locale);
    document.documentElement.lang = locale;
  }, [locale]);
  return <Context.Provider value={{ t: DICTIONARIES[locale], locale, setLocale }}>{children}</Context.Provider>;
}
