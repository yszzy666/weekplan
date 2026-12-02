#!/usr/bin/env node
// 把"今天做什么"推到手机（ntfy.sh，免费、无需注册）
// 用法: node push.mjs --slot morning            # 或 evening
// 需要环境变量 NTFY_TOPIC（随便起一串，别用中文），例如 weekplan-yszzy-9f3a
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : d;
};
const slot = arg('slot', 'morning');
const topic = arg('topic', process.env.NTFY_TOPIC || '');
const dry = process.argv.includes('--dry');
const week = JSON.parse(fs.readFileSync(path.join(ROOT, 'week.json'), 'utf8'));

const today = new Date();
const pad = n => String(n).padStart(2, '0');
const iso = today.getFullYear() + '-' + pad(today.getMonth() + 1) + '-' + pad(today.getDate());
const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][today.getDay()];

let day = week.days.find(d => d.date === iso);
const isPlanDay = Boolean(day);
if (!day) day = week.days[0];

const core = day.tasks.filter(t => t.tag !== '记录').slice(0, 2);
const total = day.tasks.reduce((s, t) => s + t.min, 0);

let title, body;
const when = isPlanDay ? wd : '明天启动';
if (slot === 'evening') {
  title = '今天收尾 · ' + wd;
  body = [
    '今天这三件事，做成几件了？',
    ...day.tasks.map((t, i) => (i + 1) + '. ' + t.t.slice(0, 40)),
    '',
    '没做完不补，明天继续。勾完记得点页面上的「复制复盘数据」。'
  ].join('\n');
} else {
  title = when + ' · ' + (isPlanDay ? day.focus : '按计划走');
  body = [
    '今天 ' + total + ' 分钟，先做这两件：',
    ...core.map((t, i) => (i + 1) + '. ' + t.t + '（' + t.min + '′）'),
    '',
    '关键：' + (week.keystoneText || ''),
    '',
    '做完去页面勾掉，进度条会动。'
  ].join('\n');
}

if (dry || !topic) {
  console.log('--- ' + title + ' ---\n' + body);
  if (!topic) console.log('\n(未设置 NTFY_TOPIC，仅打印。设置后才会真发。)');
  process.exit(0);
}

const r = await fetch('https://ntfy.sh/' + encodeURIComponent(topic), {
  method: 'POST',
  headers: {
    'Title': encodeURIComponent(title).replace(/%20/g, ' '),
    'Priority': slot === 'evening' ? 'default' : 'high',
    'Tags': slot === 'evening' ? 'memo' : 'sunny'
  },
  body
});
console.log(r.status, await r.text());
