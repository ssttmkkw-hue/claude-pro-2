// UI 冒烟测试：离线模式下完整打一晚，截图。node tests/ui_pawnshop.js [outdir]
const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2] || '/tmp';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 820 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('file://' + path.resolve(__dirname, '../games/pawnshop/index.html'));
  await p.screenshot({ path: out + '/pawn-intro.png' });
  await p.click('#start');
  const say = async t => { await p.fill('#msg', t); await p.click('#send'); await p.waitForTimeout(80); };
  let guard = 0;
  while (guard++ < 60) {
    const over = await p.evaluate(() => window.__pawn.s.over);
    if (over) break;
    const st = await p.evaluate(() => { const s = window.__pawn.s, c = window.__pawn.E.cur(s); return { status: c.status, round: c.round, kind: c.t.secret.kind, revealed: c.revealed, counter: c.lastCounter, est: c.estimate, inspected: c.inspected, item: c.t.item.name }; });
    if (st.status !== 'talking') { await p.click('#sugg button'); continue; }
    if (st.round === 0) await say('请坐，先喝杯热茶，慢慢说。您这东西真是难得。');
    else if (st.round === 1) await say('深夜来当东西，可是家里遇到什么难处了？这东西是从哪来的？');
    else if (!st.inspected) await p.click('#bInspect');
    else if (st.revealed && (st.kind === 'stolen' || st.kind === 'fake')) await p.click('#bBye');
    else if (st.counter && st.counter <= (st.est[0] + st.est[1]) / 2 * 0.72) await p.click('#bTake');
    else await say(`我出${Math.round((st.est[0] + st.est[1]) / 2 * (0.35 + 0.08 * st.round) / 5) * 5}块。`);
    await p.waitForTimeout(60);
    if (guard === 4) await p.screenshot({ path: out + '/pawn-mid.png' });
  }
  await p.waitForTimeout(200);
  await p.screenshot({ path: out + '/pawn-end.png' });
  const r = await p.evaluate(() => window.__pawn.s.result);
  console.log(JSON.stringify(r && { profit: r.profit, rep: r.rep, score: r.score, grade: r.grade }));
  const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  m.on('pageerror', e => errs.push(e.message));
  await m.goto('file://' + path.resolve(__dirname, '../games/pawnshop/index.html'));
  await m.click('#start'); await m.fill('#msg', '请坐。这东西哪来的？'); await m.click('#send'); await m.waitForTimeout(100);
  await m.screenshot({ path: out + '/pawn-mobile.png', fullPage: true });
  const sw = await m.evaluate(() => document.documentElement.scrollWidth);
  console.log('mobile scrollWidth', sw, 'errors', errs);
  await b.close();
})();
