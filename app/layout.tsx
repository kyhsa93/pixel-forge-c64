import "@mantine/core/styles.layer.css";
import "./style.css";
import { MantineProvider } from "@mantine/core";
export const metadata = {
  title: "Pixel Forge · Heroic 128 / C64 아트 제작실",
  description:
    "Heroic 128 종족별 잠금 원화와 마스크 기반 외형 옵션을 제작·검수합니다. 기존 C64 아이소메트릭 편집기도 유지합니다.",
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
