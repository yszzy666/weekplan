#!/usr/bin/env node
// 根据上周完成度生成下周计划（规则来自 v3 的七面镜子）
// 用法:
//   node make-week.mjs --in review.json
//   node make-week.mjs --pct 62 --start 2026-12-07 --id 2026-W2
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : d;
};

const pool = JSON.parse(fs.readFileSync(path.join(ROOT, 'pool.json'), 'utf8'));
const revFile = arg('in', '');
const review = revFile && fs.existsSync(revFile) ? JSON.parse(fs.readFileSync(revFile, 'utf8')) : null;
const pct = Number(arg('pct', review ? review.pct : 70));

const pad = n => String(n).padStart(2, '0');
const fmt = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

let start = arg('start', '');
if (!start) {
  const t = new Date();
  const add = (8 - t.getDay()) % 7 || 7;   // 下一个周一
  t.setDate(t.getDate() + add);
  start = fmt(t);
}
const startD = new Date(start + 'T00:00:00');
const isoWeek = d => {
  const t = new Date(d); t.setHours(0, 0, 0, 0);
  t.setDate(t.getDate() + 3 - ((t.getDay() + 6) % 7));
  const w1 = new Date(t.getFullYear(), 0, 4);
  return 1 + Math.round(((t - w1) / 864e5 - 3 + ((w1.getDay() + 6) % 7)) / 7);
};
const id = arg('id', '');
const weekId = id || (startD.getFullYear() + '-W' + isoWeek(startD));

const rotFile = path.join(ROOT, '.rotate.json');
const rot = fs.existsSync(rotFile) ? JSON.parse(fs.readFileSync(rotFile, 'utf8')) : { core: 0, content: 0, intel: 0, review: 0, stretch: 0 };
const take = (k) => {
  const list = pool[k];
  const it = list[rot[k] % list.length];
  rot[k] = (rot[k] + 1) % list.length;
  return it;
};

// 塔勒布：85% 稳健 + 15% 冒险；芒格逆向：做不动时先减摩擦，不是加动力
const tier = pct >= 85 ? 'A' : pct >= 60 ? 'B' : pct >= 40 ? 'C' : 'D';
const why = {
  A: '完成度 ≥85%：加一件扩展任务（15% 冒险区），其余保持。',
  B: '完成度 60–85%：保持上周强度，不加速。',
  C: '完成度 40–60%：砍掉副线时长 30%，保住每天的核心任务。',
  D: '完成度 <40%：重启模式——每天只留 1 个核心，20–30 分钟，先把「开始」找回来。'
}[tier];

const labels = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const days = [];
for (let i = 0; i < 7; i++) {
  const d = new Date(startD); d.setDate(d.getDate() + i);
  const isWork = i < 5;
  const tasks = [];
  const push = (it, scale = 1) => tasks.push({
    id: 'd' + (i + 1) + '-' + (tasks.length + 1),
    t: it.t, min: Math.max(10, Math.round(it.min * scale)), tag: it.tag, dod: it.dod
  });

  if (isWork) {
    push(take('core'));
    if (tier !== 'D') push(take(i % 2 === 0 ? 'content' : 'intel'), tier === 'C' ? 0.7 : 1);
  } else if (i === 5) {
    push(take('content'));
    if (tier === 'A') push(take('stretch'));
    else if (tier !== 'D') push(take('content'), 0.8);
  } else {
    push(take('review'));
    if (tier !== 'D') push(take('intel'));
  }
  push({ t: '补记一句话：今天卡在哪', min: 5, tag: '记录', dod: '页面「补记」有内容' });

  days.push({
    date: fmt(d), label: labels[i],
    focus: isWork ? ['把「对」写下来', '能截图的交付', '发给陌生人', '回复与迭代', '收口'][i] : (i === 5 ? '拿反馈' : '复盘 + 定下周'),
    tasks
  });
}

const week = {
  id: weekId,
  title: '第 ' + weekId.split('-W')[1] + ' 周 · 7 天',
  range: fmt(startD) + ' ~ ' + fmt(new Date(startD.getTime() + 6 * 864e5)),
  reviewDate: fmt(new Date(startD.getTime() + 6 * 864e5)),
  theme: tier === 'D' ? '重启：先开始，再谈效率' : '每周一个能被陌生人看到的交付',
  keystone: days[0].tasks[0].id,
  keystoneText: '如果这周只能完成一件事，就是每天第一个核心任务',
  days,
  rules: [
    '每天只要求完成 1–2 个核心任务，其余是加分项',
    '错过一天不补，直接回到当天',
    '任务改了要在页面「补记」写一句为什么'
  ]
};

fs.writeFileSync(path.join(ROOT, 'week.json'), JSON.stringify(week, null, 2), 'utf8');

const htmlFile = path.join(ROOT, 'index.html');
let html = fs.readFileSync(htmlFile, 'utf8');
html = html.replace(/\/\*WEEK_JSON_START\*\/[\s\S]*?\/\*WEEK_JSON_END\*\//,
  '/*WEEK_JSON_START*/' + JSON.stringify(week) + '/*WEEK_JSON_END*/');
fs.writeFileSync(htmlFile, html, 'utf8');
fs.writeFileSync(rotFile, JSON.stringify(rot), 'utf8');

const mins = days.map(d => d.tasks.reduce((s, t) => s + t.min, 0));
const total = mins.reduce((a, b) => a + b, 0);
console.log('已生成 ' + weekId + '：' + week.range);
console.log('判定：上周完成度 ' + pct + '% → ' + tier + ' 档。' + why);
console.log('每天 ' + mins.join(' / ') + ' 分钟，共 ' + total + ' 分钟（约 ' + (total / 60).toFixed(1) + ' 小时）');
console.log('已写 week.json，并把数据嵌进 index.html（记得 git push 才会上手机）。');
if (review && review.notes) console.log('\n你上周的补记（会进复盘）：\n' + String(review.notes).slice(0, 500));
