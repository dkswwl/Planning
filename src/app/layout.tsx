import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "이겨내기 매니저",
  description: "계획 → 실행 기록 → 매니저 피드백 → 계획 수정",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body className="antialiased">{children}</body>
    </html>
  );
}
