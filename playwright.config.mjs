import {defineConfig} from "@playwright/test";
export default defineConfig({
  testDir:"tests/e2e",workers:1,timeout:90000,expect:{timeout:15000},
  webServer:{command:"node tests/e2e/server.mjs",port:3210,timeout:90000},
  use:{actionTimeout:30000,baseURL:"http://127.0.0.1:3210",channel:process.platform==="win32"?"chrome":"chromium",reducedMotion:"reduce"},
  projects:[{name:"desktop",use:{viewport:{width:1366,height:850}}},{name:"mobile",use:{viewport:{width:390,height:844}}}],
});
