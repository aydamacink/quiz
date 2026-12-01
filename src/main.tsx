import React, { useEffect, useMemo, useState } from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

import "@rainbow-me/rainbowkit/styles.css";

import { WagmiProvider } from "wagmi";
import { RainbowKitProvider } from "@rainbow-me/rainbowkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { sdk } from "@farcaster/miniapp-sdk";

import { wagmiConfig } from "./wagmiConfig"; // web + RainbowKit config
import { wagmiConfigMiniApp } from "./wagmiConfig.miniapp"; // Farcaster miniapp config
import posthog from "posthog-js";

posthog.init(import.meta.env.VITE_POSTHOG_PROJECT_TOKEN, {
  api_host: import.meta.env.VITE_POSTHOG_HOST,
  ui_host: "https://eu.posthog.com",
  capture_pageview: true,
  autocapture: true,
  disable_session_recording: true,
  person_profiles: "identified_only",
  debug: true,
});


const queryClient = new QueryClient();

function Root() {
  
  const [isMiniApp, setIsMiniApp] = useState<boolean | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const v = await sdk.isInMiniApp();
        setIsMiniApp(v);
      } catch {
        setIsMiniApp(false);
      }
    })();
  }, []);

  const config = useMemo(() => {
    // While detection runs, default to web config
    if (isMiniApp === null) return wagmiConfig;
    return isMiniApp ? wagmiConfigMiniApp : wagmiConfig;
  }, [isMiniApp]);

  // In Mini App mode, we generally don't want RainbowKit UI wrappers.
  const wrapWithRainbowKit = isMiniApp === false || isMiniApp === null;

  const app = <App isMiniApp={isMiniApp === true} />;

  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        {wrapWithRainbowKit ? (
          <RainbowKitProvider>{app}</RainbowKitProvider>
        ) : (
          app
        )}
      </QueryClientProvider>
    </WagmiProvider>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
