const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
let server, browser, base;
test.before(async () => {
  server = http.createServer(async (req,res) => {
    const url = new URL(req.url,'http://localhost');
    const file = path.join(root, url.pathname === '/' ? 'index.html' : url.pathname);
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    try {
      const data=await fs.readFile(file);
      const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
      res.writeHead(200,{'Content-Type':types[path.extname(file)] || 'application/octet-stream'}).end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {})});
});
test.after(async()=>{ await browser?.close(); if(server) await new Promise(resolve=>server.close(resolve)); });
async function roster(page, name='Ana') {
  await page.locator('#player-name').fill(name); await page.locator('#add-player').click();
  await page.locator('#player-name').fill('Bia'); await page.locator('#add-player').click();
}
test('campeonato completo, reload, empate, ranking e exportação de impressão', async () => {
  const ctx=await browser.newContext({viewport:{width:390,height:844}});
  const page=await ctx.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base); await page.locator('#start-championship').click();
  assert.match(await page.locator('#status-message').innerText(),/inválida/);
  await roster(page); await page.locator('#round-limit').fill('1'); await page.locator('#start-championship').click();
  assert.equal(await page.locator('#round-counter').innerText(),'1');
  await page.locator('#new-round').click();
  assert.equal(await page.locator('#new-round').isDisabled(),true);
  const letter=await page.locator('#letter-display').innerText();
  const a=page.locator('tr[data-player="Ana"] input[data-cat="nome"]');
  const b=page.locator('tr[data-player="Bia"] input[data-cat="nome"]');
  await a.fill(letter+'na'); await b.fill(letter.toLowerCase()+'na');
  await page.reload();
  assert.equal(await a.inputValue(),letter+'na');
  assert.equal(await b.inputValue(),letter.toLowerCase()+'na');
  await page.locator('#stop-round').click();
  assert.equal(await a.isDisabled(),true);
  await page.locator('#finish-round').click();
  assert.match(await page.locator('#champion-content').innerText(),/Empate: Ana, Bia/);
  assert.match(await page.locator('#champion-content').innerText(),/5 pontos/);
  await page.keyboard.press('Escape');
  await page.locator('#open-ranking').click();
  assert.equal(await page.locator('#ranking-content tbody tr').count(),2);
  await page.evaluate(()=>window.print=()=>{window.printCalled=true});
  await page.locator('#export-ranking-btn').click();
  assert.equal(await page.evaluate(()=>window.printCalled),true);
  assert.match(await page.locator('#print-summary').textContent(),/1 rodadas/);
  await page.emulateMedia({media:'print'});
  assert.equal(await page.locator('#print-report').isVisible(),true);
  assert.deepEqual(errors,[]);
  await ctx.close();
});
test('texto seguro, importação em sessão independente e proteção de abas', async () => {
  const ctx=await browser.newContext(); const page=await ctx.newPage();
  await page.goto(base); await roster(page,'<b>Ana</b>');
  assert.equal(await page.locator('#players-list b').count(),0);
  assert.match(await page.locator('#players-list').innerText(),/<b>Ana<\/b>/);
  await page.locator('#create-room').click();
  const link=await page.locator('#room-link').inputValue();
  assert.match(link,/#config=/);
  const independent=await browser.newContext(); const guest=await independent.newPage();
  await guest.goto(link); await guest.locator('#confirm-import').click();
  assert.match(await guest.locator('#players-list').innerText(),/<b>Ana<\/b>/);
  assert.equal(await guest.locator('#setup-card').isVisible(),true);
  await page.locator('#close-room-modal').click();
  const tab=await ctx.newPage(); await tab.goto(base);
  await page.locator('#toggle-theme').click();
  await tab.waitForFunction(()=>document.getElementById('add-player').disabled);
  assert.match(await tab.locator('#status-message').innerText(),/outra aba/);
  await independent.close(); await ctx.close();
});
test('PWA abre offline após instalação e mantém campeonato', async () => {
  const ctx=await browser.newContext();const page=await ctx.newPage();
  await page.goto(base); await roster(page);
  await page.evaluate(()=>navigator.serviceWorker.ready);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await ctx.setOffline(true); await page.reload();
  assert.match(await page.locator('#players-list').innerText(),/Ana/);
  await page.locator('#start-championship').click(); await page.locator('#new-round').click();
  assert.equal(await page.locator('#stop-round').isEnabled(),true);
  await ctx.close();
});
