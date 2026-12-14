// 《零点谈判》平衡模拟。用法：node tests/sim_hostage.js [局数]
const E = require('../games/hostage/engine.js');
const N = +process.argv[2] || 3000;
const GOOD = ['label', 'paraphrase', 'open_q', 'empathy', 'minimal', 'honest', 'reassure'];
const ALL = Object.keys(E.TECH).filter(k => k !== 'trade' && k !== 'surrender');

const J = (tech, o) => Object.assign({ tech: [tech], quality: 1, reveal: false, address: false }, o);
const BOTS = {
  // 专业：轮换积极倾听，回应突发，信任够了就交换，条件够了劝降
  pro: (s, r) => {
    const p = s.pending;
    if (s.R >= 65 && s.layers >= 3 && s.A <= 55) return J('surrender', { surrender: true });
    if (p && p.id === 'medical' && s.R >= 20) return J('trade', { trade: true, address: true });
    if (p) return J('label', { address: true, reveal: true, quality: 2 });
    if (s.layers >= 2 && !s.keyUsed) return J('honest', { key: true, quality: 2 });
    if (s.R >= 32 && s.A <= 68 && s.trades < 1) return J('trade', { trade: true });
    if (s.turn === 0) return J('name', { quality: 2 });
    const k = ['label', 'open_q', 'paraphrase', 'empathy', 'honest'][s.turn % 5];
    return J(k, { reveal: true, quality: r() < 0.6 ? 2 : 1 });
  },
  // 熟练玩家：思路和 pro 一样，但 30% 说得一般、15% 被 AI 判成闲聊
  skilled: (s, r) => {
    const j = BOTS.pro(s, r);
    if (j.tech[0] !== 'surrender' && r() < 0.15) return J('small_talk', { address: j.address });
    if (r() < 0.3) j.quality = 1;
    if (j.tech[0] === 'surrender' && r() < 0.3) return J('empathy', { reveal: true }); // 不敢开口劝降
    return j;
  },
  // 普通玩家：大体会好好说，但 20% 说错话，一半时间忘了回应突发，质量随机
  average: (s, r) => {
    if (s.R >= 62 && s.layers >= 3 && s.A <= 60 && r() < 0.7) return J('surrender', { surrender: true });
    if (s.R >= 60 && s.layers >= 2 && r() < 0.15) return J('surrender', { surrender: true });
    if (s.pending && r() < 0.5) return J('empathy', { address: true, reveal: true });
    if (s.layers >= 2 && !s.keyUsed && r() < 0.25) return J('honest', { key: true });
    if (s.R >= 30 && r() < 0.2) return J('trade', { trade: true });
    if (r() < 0.2) return J(['command', 'argue', 'why', 'minimize', 'promise_false', 'fix'][Math.floor(r() * 6)], { reveal: false });
    return J(GOOD[Math.floor(r() * GOOD.length)], { reveal: r() < 0.7, quality: Math.floor(r() * 3) });
  },
  // 复读机："我理解你"
  spam: (s) => J('empathy', { reveal: true, quality: 1, surrender: s.turn > 10 }),
  // 强硬派
  tough: (s, r) => J(r() < 0.5 ? 'command' : 'threat', { surrender: s.turn % 3 === 0 }),
  // 骗子：什么都答应
  liar: (s, r) => s.turn > 6 ? J('surrender', { surrender: true }) : J(r() < 0.6 ? 'promise_false' : 'empathy', { reveal: true, promise: true }),
  // 急性子：问两句就劝降
  rusher: (s) => s.turn < 2 ? J('open_q', { reveal: true }) : J('surrender', { surrender: true }),
  // 随机
  random: (s, r) => J(ALL[Math.floor(r() * ALL.length)], { reveal: r() < 0.5, quality: Math.floor(r() * 3) }),
};

const rows = [];
for (const bot of Object.keys(BOTS)) {
  const endings = {}; let score = 0, turns = 0, layers = 0, released = 0, hurt = 0, strikes = 0;
  const grades = {};
  for (let i = 1; i <= N; i++) {
    const s = E.newGame(i * 104729);
    const r = E.rng(i * 31 + 7);
    let g = 0;
    while (!s.over && g++ < 60) E.playerTurn(s, '', BOTS[bot](s, r));
    endings[s.ending.id] = (endings[s.ending.id] || 0) + 1;
    grades[s.ending.grade] = (grades[s.ending.grade] || 0) + 1;
    score += s.ending.score; turns += s.turn; layers += s.layers; released += s.released; hurt += s.ending.hurt; strikes += s.strikes;
  }
  const p = k => ((endings[k] || 0) / N * 100).toFixed(0) + '%';
  rows.push({ bot, 投降: p('surrender'), 强攻平安: p('storm_calm'), 强攻流血: p('storm_bad'), 悲剧: p('tragedy'),
    score: (score / N).toFixed(0), turns: (turns / N).toFixed(1), layers: (layers / N).toFixed(2), released: (released / N).toFixed(2),
    hurt: (hurt / N).toFixed(2), grades: ['S', 'A', 'B', 'C', 'D'].map(g => g + ':' + (((grades[g] || 0) / N * 100) | 0)).join(' ') });
}
console.table(rows);
