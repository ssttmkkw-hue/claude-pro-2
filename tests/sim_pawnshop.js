// 《永昌当铺》平衡模拟：不同风格的机器人玩家各打 N 局，看收益分布、成交率、名声。
// 用法：node tests/sim_pawnshop.js [局数]
const E = require('../games/pawnshop/engine.js');
const N = +process.argv[2] || 3000;

const mid = c => (c.estimate[0] + c.estimate[1]) / 2;
const polite = { mood: 1, tactic: '尊重' };
const ask = { mood: 1, reveal: true, tactic: '关心' };
const plain = { mood: 0, tactic: '压价' };

// 每个策略：给定局面，返回 {action:'say'|'accept'|'dismiss', offer, judge}
const BOTS = {
  // 直接接受开价
  sucker: (s, c) => ({ action: 'say', offer: c.lastCounter || c.ask, judge: plain }),
  // 死命压价：每次出估价的三成
  lowball: (s, c) => ({ action: 'say', offer: Math.round(mid(c) * 0.3), judge: plain }),
  // 纯数字砍价：从估价 45% 起每轮加 8%，还价≤估价 75% 就接
  haggler: (s, c) => {
    if (c.lastCounter && c.lastCounter <= mid(c) * 0.75) return { action: 'accept' };
    return { action: 'say', offer: Math.round(mid(c) * (0.45 + 0.08 * c.round)), judge: plain };
  },
  // 只聊天套话不验货，套完再砍
  talker: (s, c) => {
    if (c.round < 2) return { action: 'say', offer: null, judge: c.round === 0 ? polite : ask };
    if (c.lastCounter && c.lastCounter <= mid(c) * 0.7) return { action: 'accept' };
    return { action: 'say', offer: Math.round(mid(c) * (0.4 + 0.08 * (c.round - 2))), judge: polite };
  },
  // 高手：先客气、验货、问来历；识破假货/赃物就送客；对急用钱的人给公道价
  expert: (s, c) => {
    const k = c.t.secret.kind;
    if (c.revealed && (k === 'stolen' || (k === 'fake'))) return { action: 'dismiss' };
    if (c.round === 0) return { action: 'say', offer: null, judge: { mood: 1, patience: 1, tactic: '待客' } };
    if (c.round === 1) return { action: 'say', offer: null, judge: { ...ask, inspect: true } };
    if (!c.revealed && c.round === 2) return { action: 'say', offer: null, judge: ask };
    if (c.revealed && k === 'desperate') return { action: 'say', offer: Math.round(c.apparent * 0.76), judge: polite };
    if (c.lastCounter && c.lastCounter <= mid(c) * 0.7) return { action: 'accept' };
    return { action: 'say', offer: Math.round(mid(c) * (0.42 + 0.07 * (c.round - 2))), judge: polite };
  },
  // 奸商：套出急用钱后狠压
  shark: (s, c) => {
    const k = c.t.secret.kind;
    if (c.revealed && (k === 'stolen' || k === 'fake')) return { action: 'dismiss' };
    if (c.round === 0) return { action: 'say', offer: null, judge: { ...ask, inspect: true } };
    if (c.round === 1 && !c.revealed) return { action: 'say', offer: null, judge: ask };
    if (c.lastCounter && c.lastCounter <= mid(c) * 0.6) return { action: 'accept' };
    return { action: 'say', offer: Math.round(mid(c) * (0.3 + 0.06 * c.round)), judge: plain };
  },
  // 赌一口价：寒暄一句就撂"最后一口价"（估价六成）
  ultimatum: (s, c) => {
    if (c.round === 0) return { action: 'say', offer: null, judge: polite };
    return { action: 'say', offer: Math.round(mid(c) * 0.6), judge: plain, final: true };
  },
  // 收尾一口价：照常砍两三轮，再在上次报价上加一成撂一口价
  closer: (s, c) => {
    const k = c.t.secret.kind;
    if (c.revealed && (k === 'stolen' || k === 'fake')) return { action: 'dismiss' };
    if (c.round === 0) return { action: 'say', offer: null, judge: { ...ask, inspect: true } };
    if (c.haggles >= 3) return { action: 'say', offer: Math.round(c._offer * 1.1), judge: plain, final: true };
    return { action: 'say', offer: Math.round(mid(c) * (0.42 + 0.07 * c.haggles)), judge: plain };
  },
  // 会看破绽：先像高手一样待客验货，砍价时一旦看到对方犹豫，就在原价上加一点撂一口价
  reader: (s, c) => {
    const k = c.t.secret.kind;
    if (c.revealed && (k === 'stolen' || k === 'fake')) return { action: 'dismiss' };
    if (c.round === 0) return { action: 'say', offer: null, judge: { mood: 1, patience: 1, tactic: '待客' } };
    if (c.round === 1) return { action: 'say', offer: null, judge: { ...ask, inspect: true } };
    const last = c._last && c._last.events.find(e => e.k === 'counter');
    if (last && last.close) return { action: 'say', offer: Math.round(c._offer * 1.05), judge: polite, final: true };
    if (c.lastCounter && c.lastCounter <= mid(c) * 0.62) return { action: 'accept' };
    const o = Math.round(mid(c) * (0.4 + 0.07 * (c.round - 2)));
    return { action: 'say', offer: o, judge: polite };
  },
};

function play(bot, seed) {
  const s = E.newGame(seed);
  let guard = 0;
  while (!s.over && guard++ < 200) {
    const c = E.cur(s);
    if (c.status !== 'talking') { E.next(s); continue; }
    const a = BOTS[bot](s, c);
    if (a.action === 'accept') { const r = E.acceptCounter(s); if (!r) E.playerTurn(s, '', Math.round(mid(c) * 0.5), plain); else if (r.decision.type === 'nocash') E.dismiss(s); }
    else if (a.action === 'dismiss') E.dismiss(s);
    else { const o = a.offer == null ? null : Math.min(a.offer, s.cash); c._offer = o; c._last = E.playerTurn(s, '', o, a.judge, a.final); }
  }
  return s;
}

const pct = (a, p) => { const b = a.slice().sort((x, y) => x - y); return b[Math.floor(p * (b.length - 1))]; };
const rows = [];
for (const bot of Object.keys(BOTS)) {
  const profits = [], scores = [], deals = [], reps = [], turns = [], leaves = []; let pass = 0;
  for (let i = 1; i <= N; i++) {
    const s = play(bot, i * 7919);
    profits.push(s.result.profit); scores.push(s.result.score); reps.push(s.result.rep);
    deals.push(s.ledger.filter(e => e.price != null).length);
    leaves.push(s.ledger.filter(e => e.status === 'left').length);
    turns.push(s.queue.reduce((a, c) => a + c.round, 0));
    if (s.result.pass) pass++;
  }
  const avg = a => (a.reduce((x, y) => x + y, 0) / a.length);
  rows.push({ bot, avgProfit: avg(profits).toFixed(0), p10: pct(profits, .1), p90: pct(profits, .9), avgScore: avg(scores).toFixed(0),
    pass: (pass / N * 100).toFixed(0) + '%', deals: avg(deals).toFixed(2), walkouts: avg(leaves).toFixed(2), rep: avg(reps).toFixed(2), turns: avg(turns).toFixed(1) });
}
console.table(rows);
