# WeekPlan · 一个能放进口袋的四年计划执行器

**每天的活**：手机上看清单、勾选、进度环往前走。
**每周的活**：周日复盘 → 把数据发 lead → lead 集中查一次情报 → 给你下周计划。

不每日抓情报，不每日推送新闻。

```
weekplan/
├── index.html          手机页面（进度环 + 勾选 + 补记 + 复制复盘数据）
├── week.json           本周计划（唯一事实来源）
├── pool.json           任务池（下周从这里抽）
├── make-week.mjs       按上周完成度生成下周（lead 用它，或你自己跑）
├── sync.mjs            改了 week.json 后同步进 index.html
├── collect.mjs         每周日跑一次的情报采集（GitHub/HN/机器之心/量子位/少数派）
├── push.mjs            每天两次任务提醒（可选）
├── digest/             每周情报 md
└── .github/workflows/reminders.yml   每天 07:30 / 21:30 只推任务
```

---

## 一、15 分钟部署（只做一次）

### 1. 建仓库并推上去

在 GitHub 新建 **public** 仓库 `weekplan`（不要勾 README），然后：

```powershell
cd D:\work\weekplan
git init
git add .
git commit -m "weekplan v1"
git branch -M main
git remote add origin https://github.com/yszzy666/weekplan.git
git push -u origin main
```

> 本机没有 git 仓库、没有 gh、也没有你的凭据，所以这一步只能你来。
> push 要密码时用 Personal Access Token（Settings → Developer settings → Tokens → classic，勾 `repo`）。

### 2. 开 Pages

仓库 → Settings → Pages → Source `Deploy from a branch` → `main` / `/ (root)` → Save。
一分钟后访问：

```
https://yszzy666.github.io/weekplan/
```

### 3. 装到手机桌面

手机浏览器打开上面的地址 → 分享 → **添加到主屏幕**。
点图标全屏打开，勾选状态存在手机本地，关掉再开还在。

> ⚠️ 换仓库名/路径 = 换存储空间，之前的勾选会"消失"。定下来别改。

### 4. 任务提醒（可选，但建议开）

1. 手机装 **ntfy**，App 里 `+` 订阅一个 topic，比如 `wp-yszzy-8341`（别用中文、别太好猜）。
2. 仓库 → Settings → Secrets and variables → Actions → New repository secret：
   - Name: `NTFY_TOPIC`，Value: `wp-yszzy-8341`
3. 仓库 → Actions → 选 `reminders` → Run workflow，跑一次。
4. 手机上应该立刻收到「明天启动 · …」。

它只推**你自己的任务**，不推任何新闻。

---

## 二、每天怎么用（10 秒）

- 07:30 收到：今天 2 个核心任务。
- 做完一项，点桌面图标 → 勾掉 → 进度环动。
- 卡住/改任务，在「补记」写一句（自动保存）。
- 21:30 收到：今天这几件，做成几件了。

## 三、周日怎么复盘（这是整套东西的关键）

1. 页面点 **复制复盘数据** → 得到一段 JSON。
2. 写复盘 5 行：做了什么 / 没做什么 / 为什么 / 下周改什么 / 一句话。
3. **把 JSON + 5 行一起发给 lead**。lead 会：
   - 看你的完成度（不是看你说得怎么样）；
   - **集中查一次**这周的情报（GitHub / HN / 中文 AI 媒体 / B 站二手报道）；
   - 结合七面镜子，给你下周的 `week.json` + 一段"哪条判断错了"。

你也可以自己跑：

```powershell
cd D:\work\weekplan
node make-week.mjs --in review.json     # 机械调档
node sync.mjs                            # 同步进页面
git add -A; git commit -m "week 2026-W2"; git push
```

调档规则（`make-week.mjs` 里写死）：

| 上周完成度 | 下周怎么调 | 依据 |
|---|---|---|
| ≥85% | 保持 + 加 1 件扩展任务 | 塔勒布：85% 稳健 + 15% 冒险 |
| 60–85% | 保持，不加速 | 德鲁克：只加注"预期与现实一致"的 |
| 40–60% | 副线砍 30%，保核心 | 芒格逆向：先减摩擦，不是加动力 |
| <40% | 每天只留 1 件 20–30 分钟 | 重启模式：先找回"开始" |

## 四、本机调试

```powershell
cd D:\work\weekplan
node collect.mjs --days 7        # 手动看一次这周有什么（不会自动跑）
node push.mjs --slot morning --dry
node sync.mjs                    # week.json → index.html
```

页面是单文件自带数据的，直接双击 `index.html` 也能用（file:// 下不 fetch，数据内嵌在 HTML 里）。

## 五、边界

- 它不替你判断哪条信息重要——`collect.mjs` 只排序，判断是人做的。
- 它不知道你有没有真做完——勾选靠自觉。想让机器验，任务就得可验证（链接/截图/`node --test`）。
- ntfy topic 是"知道名字就能收/发"，别外泄；它只推任务，不放隐私。
- 手机清缓存会丢勾选，**周日一定点一次「复制复盘数据」**。
