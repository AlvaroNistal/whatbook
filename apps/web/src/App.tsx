import type { Book } from "@whatbook/shared";

export function App() {
  const books: Book[] = [];
  return (
    <main>
      <h1>WhatBook</h1>
      <p>Your children's book library. {books.length} books so far.</p>
    </main>
  );
}
