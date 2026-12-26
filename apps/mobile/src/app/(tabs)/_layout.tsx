import { NativeTabs } from "expo-router/native-tabs";
import { useApp } from "../../session";
import { color } from "../../theme";

/** The system's own tab bar: glass on iOS 26, Material on Android. Both take five at most. */
export default function Tabs() {
  const { t } = useApp();
  return (
    <NativeTabs tintColor={color.accent} minimizeBehavior="onScrollDown">
      <NativeTabs.Trigger name="(discover)">
        <NativeTabs.Trigger.Icon sf={{ default: "sparkles", selected: "sparkles" }} md="auto_awesome" />
        <NativeTabs.Trigger.Label>{t.nav.discover}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="explore">
        <NativeTabs.Trigger.Icon sf={{ default: "safari", selected: "safari.fill" }} md="explore" />
        <NativeTabs.Trigger.Label>{t.nav.explore}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="library">
        <NativeTabs.Trigger.Icon sf={{ default: "books.vertical", selected: "books.vertical.fill" }} md="local_library" />
        <NativeTabs.Trigger.Label>{t.nav.library}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="add">
        <NativeTabs.Trigger.Icon sf={{ default: "barcode.viewfinder", selected: "barcode.viewfinder" }} md="add_a_photo" />
        <NativeTabs.Trigger.Label>{t.phone.add}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="family">
        <NativeTabs.Trigger.Icon sf={{ default: "person.2", selected: "person.2.fill" }} md="group" />
        <NativeTabs.Trigger.Label>{t.nav.family}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
