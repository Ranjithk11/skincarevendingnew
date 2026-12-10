import "./globals.scss";
import NextAuthSessionProvider from "./api/auth/[...nextauth]/providers/sessionProvider";
import { Metadata } from "next";
import MuiThemeProvider from "@/theme/provider";
import { ReduxStateProviders } from "@/redux/provider";
import { GoogleTagManager } from "@next/third-parties/google";
import CSPostHogProvider from "@/components/PostHog/PostHog";
import HomeLayout from "@/components/layouts/HomeLayout";
import DefaultLayout from "@/components/layouts/DefaultLayout";
import ConditionalVoiceLayout from "@/components/layouts/ConditionalVoiceLayout";
import { SpinWheelProvider } from "@/contexts/SpinWheelContext";
import ClearCartOnLogout from "@/components/ui/ClearCartOnLogout";

export const metadata: Metadata = {
  title: "Skin Care",
  description: "skincare",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@400;500;600;700&family=Roboto:ital,wght@0,300;0,400;0,500;0,700;0,900;1,300;1,400;1,500;1,700;1,900&display=swap"
          rel="stylesheet"
        />
      </head>
      <CSPostHogProvider>
        <body suppressHydrationWarning={true}>
          <ReduxStateProviders>
            <NextAuthSessionProvider>
              <ClearCartOnLogout />
              <SpinWheelProvider>
                <MuiThemeProvider>
                  <ConditionalVoiceLayout>
                    <DefaultLayout>
                      {children}
                    </DefaultLayout>
                  </ConditionalVoiceLayout>
                </MuiThemeProvider>
              </SpinWheelProvider>
            </NextAuthSessionProvider>
          </ReduxStateProviders>
        </body>
        <GoogleTagManager gtmId="G-0CZC9L085R" />
      </CSPostHogProvider>
    </html>
  );
}
