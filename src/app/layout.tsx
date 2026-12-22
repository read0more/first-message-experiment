import type { Metadata, Viewport } from "next";
import { Gowun_Batang, IBM_Plex_Mono, IBM_Plex_Sans_KR } from "next/font/google";
import "./globals.css";

const plexKr = IBM_Plex_Sans_KR({
  weight: ["400", "500", "700"],
  subsets: ["latin"],
  variable: "--font-plex-kr",
});
const plexMono = IBM_Plex_Mono({
  weight: ["400", "500"],
  subsets: ["latin"],
  variable: "--font-plex-mono",
  preload: false,
});
const batang = Gowun_Batang({
  weight: "700",
  subsets: ["latin"],
  variable: "--font-batang",
  preload: false,
});

export const metadata: Metadata = {
  title: "첫 문장 실험실 | A/B 테스트와 피처 플래그 데모",
  description:
    "추천 메시지가 첫 대화를 시작하는 데 도움이 되는지 확인하는 가상 실험입니다. 그룹 배정, 노출 계측, 피처 플래그, 결과 분석을 직접 조작해 볼 수 있는 개인 프로젝트입니다.",
};

export const viewport: Viewport = { themeColor: "#1b2a27" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${plexKr.variable} ${plexMono.variable} ${batang.variable}`}>
      <body>{children}</body>
    </html>
  );
}
