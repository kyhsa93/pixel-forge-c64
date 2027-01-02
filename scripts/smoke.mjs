import { chromium } from "playwright-core";
import { unzipSync } from "fflate";
import fs from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  const tab = (t) => p.getByTestId(t).click();
  await p.goto(process.argv[2] || "http://127.0.0.1:4184/pixel-forge-c64/");
  const heroic = p.frameLocator('iframe[title="Heroic 128 아트 제작실"]');
  await heroic.locator("#workspace").waitFor({ state: "visible" });
  await heroic.locator('button[data-model="orc-female"]').click();
  await heroic.locator("#allSamples").click();
  await heroic.locator("#checks").getByText("자동 규격 검사 통과").waitFor();
  const heroicDownload = p.waitForEvent("download");
  await heroic.locator("#exportPack").click();
  const heroicFiles = unzipSync(fs.readFileSync(await (await heroicDownload).path()));
  const heroicAtlas = JSON.parse(Buffer.from(heroicFiles["atlas.json"]).toString());
  assert.equal(heroicAtlas.standard, "HEROIC-128.1");
  assert.equal(heroicAtlas.frames.length, 10);
  assert.equal(heroicAtlas.status, "draft");
  await heroic.locator("#newSlot").selectOption("skin");
  await heroic.locator("#newOption").click();
  await heroic.locator("#draftName").fill("스모크 피부");
  await heroic.locator('#toneSliders input[data-channel="R"]').evaluate((e) => { e.value = "80"; e.dispatchEvent(new Event("input", { bubbles: true })); });
  await heroic.locator("#applyTone").click();
  await heroic.locator("#saveVariant").click();
  await heroic.locator("#variantList").getByText("피부색 · 스모크 피부").waitFor();
  await tab("world");
  await p.waitForSelector(".map canvas");
  await tab("editor");
  await tab("review");
  await p.waitForSelector(".sheet canvas");
  const promise = p.waitForEvent("download");
  await p.getByText("검토용 ZIP").click();
  const dl = await promise;
  if (process.argv[3]) await dl.saveAs(process.argv[3]);
  const files = unzipSync(fs.readFileSync(await dl.path()));
  const atlas = JSON.parse(Buffer.from(files["atlas.json"]).toString());
  assert.equal(atlas.frames.length, 40);
  assert.equal(atlas.status, "draft");
  console.log("ZIP", Object.keys(files).length);
  await tab("reference");
  await p.locator(".variant").click();
  await p.getByText("새 프로필과 원화 추가").click();
  await p
    .getByText(/체형 초안 생성 완료/)
    .first()
    .waitFor();
  await tab("archive");
  await p
    .locator("input[type=file]")
    .setInputFiles({
      name: "project.json",
      mimeType: "application/json",
      buffer: Buffer.from(files["project.json"]),
    });
  await p.waitForSelector(".map canvas");
  console.log("import OK");
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await p.context().setOffline(true);
  await p.reload();
  await heroic.locator("#workspace").waitFor({ state: "visible" });
  await heroic.locator("#variantList").getByText("피부색 · 스모크 피부").waitFor();
  await tab("world");
  await p.waitForSelector(".map canvas");
  await tab("review");
  await p.waitForSelector(".sheet canvas");
  assert.deepEqual(errors, []);
  console.log("offline OK");
} finally {
  await browser.close();
}
