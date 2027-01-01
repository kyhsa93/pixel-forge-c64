import "@mantine/core/styles.layer.css";
import "./style.css";
import { MantineProvider } from "@mantine/core";
export const metadata = {
  title: "Pixel Forge · C64 아트 제작실",
  description:
    "종족마다 다른 신체 비율과 공통 재질, 픽셀 팔레트로 아이소메트릭 게임 원화를 제작하고 검수합니다.",
  manifest: "/pixel-forge-c64/manifest.webmanifest",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" data-mantine-color-scheme="dark">
      <body>
        <MantineProvider forceColorScheme="dark">{children}</MantineProvider>
      </body>
    </html>
  );
}
