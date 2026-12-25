import { useRef, useState } from "react";
import { Keyboard, Linking, Pressable, TextInput, View } from "react-native";
import type { BookMatch } from "@whatbook/shared";
import { toApiError, type ApiError } from "@whatbook/shared/src/client";
import { adding, api } from "../api";
import { useApp } from "../session";
import { color } from "../theme";
import { Cover } from "./Cover";
import { Button, Card, ErrorNote, field, Text } from "./ui";

const SOURCES = {
  openLibrary: ["Open Library", "https://openlibrary.org"],
  googleBooks: ["Google Books", "https://books.google.com"],
} as const;

/** For when there is no book at hand. Asks for a title and author only if no catalogue has it. */
export function TitleSearch() {
  const { t } = useApp();
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<BookMatch[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [searching, setSearching] = useState(false);
  const [typing, setTyping] = useState(false);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const busy = useRef(false);

  const reset = () => {
    Keyboard.dismiss();
    setQuery("");
    setMatches(null);
    setError(null);
    setTyping(false);
    setTitle("");
    setAuthor("");
  };
  const search = async () => {
    const wanted = query.trim();
    if (!wanted || busy.current) return;
    busy.current = true;
    Keyboard.dismiss();
    setError(null);
    setMatches(null);
    setTyping(false);
    setTitle(wanted);
    setSearching(true);
    try {
      setMatches(await api.lookup(wanted));
    } catch (err) {
      setError(toApiError(err));
    } finally {
      busy.current = false;
      setSearching(false);
    }
  };

  return (
    <View style={{ gap: 12, marginTop: 14 }}>
      <Text kind="heading">{t.lookup.label}</Text>
      <TextInput accessibilityLabel={t.lookup.label} value={query} onChangeText={setQuery} onSubmitEditing={search} returnKeyType="search" autoCorrect={false} maxLength={200} style={field} />
      <Button label={searching ? t.lookup.searching : t.lookup.search} busy={searching} disabled={!query.trim()} onPress={search} />
      <ErrorNote error={error} />
      {matches?.length === 0 && <Text accessibilityLiveRegion="polite">{t.lookup.none}</Text>}
      {!!matches?.length && (
        <>
          {matches.map((m, i) => (
            <Pressable key={i} accessibilityRole="button" onPress={() => {
              void adding.addMatch(m);
              reset();
            }}>
              <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Cover edition={m} author={m.author} width={52} />
                <View style={{ flex: 1 }}>
                  <Text kind="strong">{m.title}</Text>
                  <Text kind="muted">{[m.author, m.publisher, m.language && t.bookLanguage[m.language]].filter(Boolean).join(" · ")}</Text>
                </View>
              </Card>
            </Pressable>
          ))}
          <Text kind="muted">{t.lookup.source} <Text kind="muted" accessibilityRole="link" style={{ textDecorationLine: "underline" }} onPress={() => void Linking.openURL(SOURCES[matches[0].source][1]).catch(() => {})}>{SOURCES[matches[0].source][0]}</Text></Text>
          {!typing && <Button label={t.lookup.noneOfThese} onPress={() => setTyping(true)} />}
        </>
      )}
      {(typing || matches?.length === 0 || error) && (
        <>
          <Text kind="muted">{t.form.title}</Text>
          <TextInput accessibilityLabel={t.form.title} value={title} onChangeText={setTitle} maxLength={200} style={field} />
          <Text kind="muted">{t.lookup.authorOptional}</Text>
          <TextInput accessibilityLabel={t.lookup.authorOptional} placeholderTextColor={color.muted} value={author} onChangeText={setAuthor} autoCapitalize="words" maxLength={200} style={field} />
          <Button primary label={t.lookup.useTitle} disabled={!title.trim()} onPress={() => {
            void adding.addTitle(title.trim(), author.trim() || null);
            reset();
          }} />
        </>
      )}
    </View>
  );
}
