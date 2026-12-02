#!/usr/bin/env node
// 把 week.json 同步进 index.html（改了 week.json 后跑一次）
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const week = JSON.parse(fs.readFileSync(path.join(ROOT, 'week.json'), 'utf8'));
const file = path.join(ROOT, 'index.html');
let html = fs.readFileSync(file, 'utf8');
const before = html;
html = html.replace(/\/\*WEEK_JSON_START\*\/[\s\S]*?\/\*WEEK_JSON_END\*\//,
  '/*WEEK_JSON_START*/' + JSON.stringify(week) + '/*WEEK_JSON_END*/');
if (html === before) { console.error('没找到 WEEK_JSON 标记，未改动'); process.exit(1); }
fs.writeFileSync(file, html, 'utf8');
const n = week.days.reduce((s, d) => s + d.tasks.length, 0);
const m = week.days.reduce((s, d) => s + d.tasks.reduce((a, t) => a + t.min, 0), 0);
console.log('已同步 ' + week.id + '：' + week.days.length + ' 天 / ' + n + ' 项 / ' + m + ' 分钟');
