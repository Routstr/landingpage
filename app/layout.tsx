import type { Metadata, Viewport } from "next";
import "./globals.css";
import localFont from "next/font/local";
import { ReviewSession } from "@/context/ReviewSession";
import { PricingProvider } from "./contexts/PricingContext";
import { ThemeProvider } from "./contexts/ThemeContext";

const mono = localFont({
  src: "./fonts/GeistMonoLatin.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  preload: false,
  adjustFontFallback: false,
});

const latin = localFont({
  src: "./fonts/GeistLatin.woff2",
  variable: "--geist-latin",
  weight: "100 900",
  adjustFontFallback: false,
});

// Load the full face on demand for names outside the Latin subset.
const extended = localFont({
  src: "../node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2",
  variable: "--geist-extended",
  weight: "100 900",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-1FFF, U+2070-FFFF" }],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://routstr.com"),
  title: {
    default: "Routstr",
    template: "%s | Routstr",
  },
  description:
    "Ask any AI model and pay per request in bitcoin. Independent nodes sell the models and your app picks the best price. No account, no card, no subscription.",
  keywords: [
    "AI",
    "Decentralized AI",
    "LLM",
    "Bitcoin",
    "Lightning Network",
    "Inference",
    "API",
    "Cashu",
    "Nostr",
  ],
  authors: [{ name: "Routstr Team" }],
  creator: "Routstr",
  publisher: "Routstr",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://routstr.com",
    title: "Routstr: AI is now permissionless, decentralized, private",
    description:
      "Ask any AI model and pay per request in bitcoin. No account, no card, no subscription.",
    siteName: "Routstr",
  },
  twitter: {
    card: "summary_large_image",
    title: "Routstr: AI is now permissionless, decentralized, private",
    description:
      "Ask any AI model and pay per request in bitcoin. No account, no card, no subscription.",
    creator: "@routstr",
  },
  icons: {
    icon: "/icon.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

// Match ThemeProvider before the first paint, including in private browsing.
const themeScript = `(()=>{let theme;try{theme=localStorage.getItem("routstr-theme")}catch{}
document.documentElement.classList.toggle("dark",theme==="dark"||(theme!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))})()`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${latin.variable} ${extended.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body
        suppressHydrationWarning
        className="antialiased min-h-screen bg-background text-muted-foreground selection:bg-foreground/20 selection:text-foreground"
      >
        <ThemeProvider>
          <PricingProvider>
            <ReviewSession>{children}</ReviewSession>
          </PricingProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
