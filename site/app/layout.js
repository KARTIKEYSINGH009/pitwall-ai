import "./globals.css";

export const metadata = {
  title: "Cursira — Personal F1 Race Strategist, powered by PitWall AI",
  description:
    "Cursira is a personal F1 race strategist: 22-car Monte Carlo simulation with a 1D empirical-Bayes Kalman tyre filter, validated causally on the 2026 season. Engine: PitWall AI.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
