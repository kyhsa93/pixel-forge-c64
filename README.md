# Frostmarch · 서리변경

[게임 플레이](https://kyhsa93.github.io/frostmarch/)

백엔드 없이 브라우저에서 실행되는 살아 움직이는 북부 판타지 세계 시뮬레이션입니다. v0.5는 기기 현지 시각에 동기화된 세계 시간, 가상 모험가, 경제와 경매장, 장비와 전문 기술, 던전·퀘스트·수집·업적 시스템을 제공합니다.

## 실행

- 로컬: `game/index.html`을 브라우저에서 열면 됩니다.
- 개발: Node.js 22에서 `cd game && node build.cjs && node --test tests/*.test.cjs`로 빌드하고 검증합니다.
- 배포: `main` 브랜치에 변경사항이 반영되면 GitHub Actions가 게임을 검증하고 GitHub Pages에 정적 HTML을 배포합니다.

자세한 기능과 저장 호환성은 [게임 문서](game/README.md)를 참고하세요. 저장은 브라우저 로컬에 보관되며 기기 간 자동 동기화되지 않습니다. 로컬 HTML에서 사용하던 저장 데이터는 JSON 내보내기/불러오기로 옮길 수 있습니다.

## 기존 Pixel Forge 아트 제작 도구

기존 Next.js 아트 제작 도구의 소스와 에셋은 삭제하지 않고 저장소에 보존했습니다. [기존 도구 문서](PIXEL-FORGE.md)를 참고하세요. 현재 Pages 배포 대상은 Frostmarch 게임이며 기존 도구의 배포 경로는 제공하지 않습니다.
