import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.zhijing.ai",
  appName: "知径",
  webDir: "dist",
  backgroundColor: "#fbfbfc",
  server: {
    androidScheme: "https",
  },
  android: {
    allowMixedContent: true,
    backgroundColor: "#fbfbfc",
    adjustMarginsForEdgeToEdge: "disable",
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
      style: "LIGHT",
    },
  },
};

export default config;
