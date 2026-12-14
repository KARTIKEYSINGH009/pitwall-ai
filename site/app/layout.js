import "./globals.css";
import Shell from "./Shell";
import { Instrument_Serif, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";

const serif = Instrument_Serif({
  subsets: ["latin"], weight: "400", style: ["normal", "italic"],
  variable: "--font-serif", display: "swap",
});
const sans = Plus_Jakarta_Sans({
  subsets: ["latin"], weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans", display: "swap",
});
const mono = JetBrains_Mono({
  subsets: ["latin"], weight: ["400", "500", "700"],
  variable: "--font-mono", display: "swap",
});

export const metadata = {
  title: "Cursira — Personal F1 Race Strategist, powered by PitWall AI",
  description:
    "Cursira is a personal F1 race strategist: 22-car Monte Carlo simulation with a 1D empirical-Bayes Kalman tyre filter, validated causally on the 2026 season. Engine: PitWall AI.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} ${mono.variable}`}>
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
