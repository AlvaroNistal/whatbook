import { Platform } from "react-native";

export const color = {
  paper: "#f5f4f2", card: "#ffffff", ink: "#1c1b1a", muted: "#625e59", line: "rgba(60,50,40,0.13)",
  accent: "#bd4327", wash: "rgba(189,67,39,0.1)", danger: "#b3261e", green: "#2c6b46",
};
/** Soft colour behind the page, so that the glass has something to show. */
export const glow = "linear-gradient(160deg, #fbe3d6 0%, #f5f4f2 32%, #eceaf6 65%, #e6efeb 100%)";
export const serif = Platform.select({ ios: "Georgia", android: "serif", default: "Georgia, serif" });
export const shadow = { boxShadow: "0 8px 28px rgba(40, 25, 30, 0.1)" } as const;
