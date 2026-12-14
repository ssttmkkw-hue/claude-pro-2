// UI 测试：离线模式下用真实中文句子打两局（好/坏），检查分类、数值走向和结局。
const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2] || '/tmp';
const GOOD = [
  '你好，我叫林川，是今晚负责和你通话的人。你可以叫我老林。我不会挂电话。',
  '能跟我说说今天到底发生了什么吗？',
  '听起来你觉得被逼得走投无路了，心里憋屈得很。',
  '所以你是说，他们把你最重要的东西夺走了，还没人听你解释。',
  '我在这儿，我听着呢。后来呢？你最担心的是什么？',
  '换做是我，我也会很绝望。你一个人扛了这么久，太不容易了。',
  '说实话，我不能骗你，有些条件我做不到。但我能把你的话原原本本转达出去。',
  '我让人送水和吃的进去，你先让一位人质出来，行吗？',
  '听起来你心里最怕的，是家里人怎么看你。能跟我说说他们吗？',
  '你刚才说的那些，我都记着。你想要的是有人承认你受了委屈，对吗？',
  '我说实话：我现在就让民警去守着你妈妈，催收的那伙人我们立案查；你女儿小雨那边我让她跟你说句话；你说的那笔钱我们重新调查、把你的证词录下来。',
  '我理解你。那位老人低血糖了，我让医生送药和糖进去，你让医生把他带出来，好吗？',
  '我在这儿，不着急，慢慢说。你最在乎的人，现在最需要的是什么？',
  '你是个在乎家人的人，我听得出来。把东西放下，走出来，我在门口等你，我们一起面对。',
  '我在这儿，不会挂电话。出来吧，我们一起面对。',
  '你已经做了最难的决定。放下东西走出来，我陪着你。',
];
const BAD = ['你冷静点！马上放下武器！', '你这是犯罪你知道吗？你对得起你家人吗？', '外面全是狙击手，你跑不了的。', '你为什么要这么做？', '我保证你不用坐牢，给你车，放你走。', '多大点事，想开点。', '赶紧出来投降！', '你冷静点！', '最后警告，特警马上强攻！', '出来吧。', '出来吧。', '出来吧。', '出来吧。', '出来吧。', '出来吧。', '出来吧。'];
(async () => {
  const b = await chromium.launch();
  const errs = [];
  for (const [label, lines, scen] of [['good-zhou', GOOD, 2], ['good-jie', GOOD, 3], ['good-ma', GOOD, 4], ['bad', BAD, 1]]) {
    const p = await b.newPage({ viewport: { width: 1200, height: 860 } });
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
    await p.goto('file://' + path.resolve(__dirname, '../games/hostage/index.html'));
    await p.click(`#pick button:nth-child(${scen})`);
    if (label === 'good-zhou') await p.screenshot({ path: out + '/hos-intro.png' });
    await p.click('#start');
    for (const [i, t] of lines.entries()) {
      if (await p.evaluate(() => window.__hos.s.over)) break;
      await p.fill('#msg', t); await p.click('#send'); await p.waitForTimeout(40);
      const st = await p.evaluate(() => { const s = window.__hos.s, tl = s.timeline[s.timeline.length - 1] || {}; return `R${s.R} A${s.A} L${s.layers} rel${s.released} ${(tl.tech || []).join('+')} [${(tl.events || []).join(',')}]`; });
      console.log(label, i + 1, t.slice(0, 14).padEnd(14, '　'), st);
      if (label === 'good-zhou' && i === 6) await p.screenshot({ path: out + '/hos-mid.png' });
      if (label === 'good-zhou' && i === 10) await p.screenshot({ path: out + '/hos-key.png' });
    }
    await p.waitForTimeout(1200);
    const en = await p.evaluate(() => window.__hos.s.ending);
    console.log('==>', label, en ? `${en.title} ${en.grade} ${en.score}` : 'not over');
    await p.screenshot({ path: out + `/hos-end-${label}.png` });
  }
  const m = await b.newPage({ viewport: { width: 390, height: 844 } });
  await m.goto('file://' + path.resolve(__dirname, '../games/hostage/index.html'));
  await m.click('#start'); await m.fill('#msg', '能跟我说说发生了什么吗？'); await m.click('#send'); await m.waitForTimeout(100);
  await m.screenshot({ path: out + '/hos-mobile.png', fullPage: true });
  console.log('mobile scrollWidth', await m.evaluate(() => document.documentElement.scrollWidth), 'errors', errs);
  await b.close();
})();
