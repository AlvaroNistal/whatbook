import { Linking, View } from "react-native";
import { useRouter } from "expo-router";
import { AMAZON_APP_TAG } from "@whatbook/shared/src/phrases";
import { Page } from "../components/Page";
import { Button, Text } from "../components/ui";
import { useApp } from "../session";

export default function Privacy() {
  const { t, session } = useApp();
  const router = useRouter();
  const contact = session?.contact;
  return (
    <Page bare>
      <Text kind="title" style={{ marginTop: 12 }}>{t.privacy.title}</Text>
      <Text kind="heading">{t.privacy.who}</Text>
      <Text>{contact ? contact.name : t.privacy.noContact}</Text>
      {contact && <Button label={contact.email} onPress={() => void Linking.openURL(`mailto:${contact.email}`).catch(() => {})} />}
      {[...t.privacy.sections, ...(AMAZON_APP_TAG ? [t.amazon.privacy] : [])].map(([heading, text]) => <View key={heading} style={{ gap: 4 }}><Text kind="heading">{heading}</Text><Text>{text}</Text></View>)}
      <Button primary label={t.phone.close} onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
    </Page>
  );
}
