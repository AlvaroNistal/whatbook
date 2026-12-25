import { TabStack } from "../../../components/TabStack";
import { useApp } from "../../../session";

export default function Layout() {
  return <TabStack title={useApp().t.nav.discover} large={false} />;
}
