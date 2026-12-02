#!/usr/bin/env node
// 每周情报采集（周日复盘时跑一次，不做每日自动抓取）
// GitHub / Hacker News / 中文 AI 媒体 RSS
// 用法: node collect.mjs [--days 7] [--top 12]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const DIG = path.join(ROOT, 'digest');
fs.mkdirSync(DIG, { recursive: true });

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : d;
};
const DAYS = Number(arg('days', 7));
const TOP = Number(arg('top', 12));
const UA = 'weekplan/1.0 (personal daily digest)';
const since = new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10);

async function get(url, as = 'text') {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: '*/*' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return as === 'json' ? r.json() : r.text();
}
const clean = s => String(s || '')
  .replace(/<!\[CDATA\[|\]\]>/g, '')
  .replace(/<[^>]+>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/\s+/g, ' ').trim();

function parseRss(xml, source, limit = 6) {
  const out = [];
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const it of items.slice(0, limit)) {
    const pick = re => (it.match(re) || [])[1] || '';
    const title = clean(pick(/<title[^>]*>([\s\S]*?)<\/title>/i));
    let link = clean(pick(/<link[^>]*>([\s\S]*?)<\/link>/i));
    if (!link) link = (it.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || '';
    const date = clean((it.match(/<(?:pubDate|updated|published)[^>]*>([\s\S]*?)<\//i) || [])[1] || '');
    if (title) out.push({ source, title, url: link, date, kind: 'article' });
  }
  return out;
}

const KEY = [
  ['agent', 5], ['智能体', 5], ['coding', 4], ['程序', 2], ['开源', 3], ['open source', 3],
  ['视频', 3], ['video', 3], ['短剧', 4], ['模型', 2], ['llm', 3], ['推理', 2], ['数学', 2],
  ['招聘', 4], ['hiring', 4], ['layoff', 4], ['岗位', 3], ['junior', 4], ['实习', 3],
  ['mcp', 4], ['工具', 2], ['tool', 2], ['效率', 1], ['浏览器', 1]
];
function score(item) {
  const s = (item.title + ' ' + (item.desc || '')).toLowerCase();
  let v = 0;
  for (const [k, w] of KEY) if (s.includes(k)) v += w;
  if (item.stars) v += Math.min(8, Math.log10(Math.max(10, item.stars)) * 2.2);
  if (item.points) v += Math.min(8, Math.log10(Math.max(10, item.points)) * 2.4);
  v += { GitHub: 3, 'Hacker News': 2.5, 机器之心: 2, 量子位: 2, 少数派: 1 }[item.source] || 0;
  return Math.round(v * 10) / 10;
}

const jobs = [
  {
    name: 'GitHub', run: async () => {
      const q = encodeURIComponent('created:>' + since);
      const j = await get('https://api.github.com/search/repositories?q=' + q + '&sort=stars&order=desc&per_page=8', 'json');
      return (j.items || []).map(r => ({
        source: 'GitHub', kind: 'repo', title: r.full_name, desc: r.description || '',
        url: r.html_url, stars: r.stargazers_count, lang: r.language || '', date: (r.created_at || '').slice(0, 10)
      }));
    }
  },
  {
    name: 'Hacker News', run: async () => {
      const j = await get('https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=15', 'json');
      const tech = /(ai|coding|code|dev|model|agent|llm|open ?source|program|software|gpu|nvidia|math|job|hiring|startup|api|browser|python|rust|database)/i;
      return (j.hits || []).filter(h => tech.test(h.title || '')).map(h => ({
        source: 'Hacker News', kind: 'post', title: h.title, desc: '',
        url: h.url || ('https://news.ycombinator.com/item?id=' + h.objectID),
        points: h.points, comments: h.num_comments, date: (h.created_at || '').slice(0, 10)
      }));
    }
  },
  {
    name: '机器之心', run: async () => parseRss(await get('https://www.jiqizhixin.com/rss'), '机器之心')
  },
  {
    name: '量子位', run: async () => parseRss(await get('https://www.qbitai.com/feed'), '量子位')
  },
  {
    name: '少数派', run: async () => parseRss(await get('https://sspai.com/feed'), '少数派', 5)
  }
];

const fails = [];
const batches = await Promise.all(jobs.map(async j => {
  try { return await j.run(); }
  catch (e) { fails.push(j.name + ' → ' + (e.cause?.code || e.message)); return []; }
}));

const seenFile = path.join(DIG, 'seen.json');
const seen = fs.existsSync(seenFile) ? JSON.parse(fs.readFileSync(seenFile, 'utf8')) : {};
const hash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);
const fresh = [];
for (const it of batches.flat()) {
  const h = hash(it.title);
  if (seen[h]) continue;
  it.score = score(it);
  fresh.push(it);
  seen[h] = 1;
}
fresh.sort((a, b) => b.score - a.score);
for (const it of fresh) {
  if (it.date) {
    const d = new Date(it.date);
    if (!isNaN(d)) it.date = d.toISOString().slice(0, 10);
  }
  if (it.kind === 'repo' && (!it.desc || it.desc.length < 10)) it.score = Math.min(it.score, 5);
}
fresh.sort((a, b) => b.score - a.score);
const top = fresh.slice(0, TOP);

// 选题多样性：中文媒体/HN/GitHub 各取一条，避免整屏都是仓库名
const order = ['量子位', '机器之心', 'Hacker News', 'GitHub', '少数派'];
const picks = [];
for (const src of order) {
  if (picks.length >= 5) break;
  const hit = fresh.find(x => x.source === src && x.score >= 6 && !picks.includes(x));
  if (hit) picks.push(hit);
}
for (const x of fresh) {
  if (picks.length >= 5) break;
  if (x.score >= 8 && !picks.includes(x)) picks.push(x);
}

const day = new Date().toISOString().slice(0, 10);
const md = [
  '# 每周情报 ' + day,
  '',
  '> 周日复盘时跑一次。GitHub / Hacker News / 机器之心 / 量子位 / 少数派。只信有链接的。',
  '',
  ...(fails.length ? ['**本次失败源**：' + fails.join('；'), ''] : []),
  '## 本周值得看的 5 条',
  '',
  ...picks.map((x, i) => [
    (i + 1) + '. **' + x.title + '**',
    '   - 来源：' + x.source + (x.stars ? ' · ' + x.stars + '★' : '') + (x.points ? ' · ' + x.points + ' 分' : '') + (x.lang ? ' · ' + x.lang : ''),
    '   - 链接：' + x.url,
    '   - 一句话：这条能不能变成我本周的 demo 或内容？（能/不能，为什么）',
    ''
  ].join('\n')),
  '## 全部条目（按相关度）',
  '',
  ...top.map((x, i) => (i + 1) + '. [' + x.score + '] ' + x.title + ' — ' + x.source +
    (x.stars ? ' · ' + x.stars + '★' : '') + (x.points ? ' · ' + x.points + '分' : '') +
    (x.date ? ' · ' + x.date : '') + '\n   ' + x.url)
].join('\n');

fs.writeFileSync(path.join(DIG, day + '.md'), md, 'utf8');
fs.writeFileSync(path.join(DIG, 'latest.json'), JSON.stringify({ day, picks, top, fails }, null, 2), 'utf8');
fs.writeFileSync(seenFile, JSON.stringify(seen), 'utf8');

console.log('本周 ' + day + '：新条目 ' + fresh.length + ' 条，写入 digest/' + day + '.md');
picks.forEach((p, i) => console.log('  ' + (i + 1) + '. [' + p.source + '] ' + p.title.slice(0, 56)));
if (!picks.length) console.log('  本周没有高分条目，digest 里全是原始列表。');
if (fails.length) console.log('失败源: ' + fails.join('；'));
