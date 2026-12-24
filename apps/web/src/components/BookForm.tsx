import { useState, type FormEvent } from "react";
import type { Book, BookInput, Language } from "@whatbook/shared";
import { api } from "../api";

interface Props {
  book?: Book;
  onSaved: (book: Book) => void;
  onCancel: () => void;
}

export function BookForm({ book, onSaved, onCancel }: Props) {
  const [title, setTitle] = useState(book?.title ?? "");
  const [author, setAuthor] = useState(book?.author ?? "");
  const [language, setLanguage] = useState<Language>(book?.language ?? "en");
  const [ageMin, setAgeMin] = useState(book?.ageMin?.toString() ?? "");
  const [ageMax, setAgeMax] = useState(book?.ageMax?.toString() ?? "");
  const [notes, setNotes] = useState(book?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const input: BookInput = {
      title,
      author: author || null,
      language,
      ageMin: ageMin === "" ? null : Number(ageMin),
      ageMax: ageMax === "" ? null : Number(ageMax),
      notes: notes || null,
    };
    setSaving(true);
    try {
      const saved = book ? await api.updateBook(book.id, input) : await api.createBook(input);
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the book");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="book-form" onSubmit={submit}>
      <h2>{book ? "Edit book" : "Add a book"}</h2>
      <label>
        Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
      </label>
      <label>
        Author
        <input value={author} onChange={(e) => setAuthor(e.target.value)} maxLength={200} />
      </label>
      <label>
        Language
        <select value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
          <option value="en">English</option>
          <option value="es">Español</option>
        </select>
      </label>
      <div className="row">
        <label>
          Min age
          <input type="number" min={0} max={18} value={ageMin} onChange={(e) => setAgeMin(e.target.value)} />
        </label>
        <label>
          Max age
          <input type="number" min={0} max={18} value={ageMax} onChange={(e) => setAgeMax(e.target.value)} />
        </label>
      </div>
      <label>
        Notes
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={2000} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
        <button type="button" onClick={onCancel} disabled={saving}>Cancel</button>
      </div>
    </form>
  );
}
