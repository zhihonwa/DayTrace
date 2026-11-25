# DayTrace · 每日运动轨迹

密码保护的个人运动计划与打卡应用，部署在 **Cloudflare Pages**（Pages Functions + KV），Serverless 全托管、免费额度即可长期使用。

## 功能

- **计划定制**：周计划按星期编辑，动作可增删改（名称 / 组数 / 次数或时长 / 备注 / 计量方式），支持拖拽排序、恢复初始草案
- **每日打卡**：早餐后 / 午餐后 / 晚餐后三个时段记录有氧方式与实际时长；力量动作逐组记录实际完成量；支持改、删、撤销、一键完成、照抄昨天
- **中老年运动建议**：打卡页与计划页内置面向 50 岁左右人群的运动建议，依据 WHO 及国内权威指南，含适用场景、每周目标、强度自测、注意事项与安全提示，以及动作分步图解与官方视频入口
- **月历与统计**：月历按日标注完成状态，月度统计含打卡天数、有氧总时长、力量组数、各动作累计、计划完成率、连续天数（当前 / 最长）、里程碑成就
- **数据安全**：整站密码门禁（会话 30 天）、登录限流、JSON 备份导出 / 导入、月度 CSV 导出
- **体验**：响应式移动端适配（手机端底部标签导航，适配横竖屏与安全区）、深浅主题、离线缓存（PWA）、键盘快捷键（`1-4` 视图 / `T` 回今天 / `M` 静音 / `D` 主题）

## 技术栈

| 层 | 方案 | 理由 |
|---|---|---|
| 前端 | 原生 ES Module + 手写 SVG 图表，无框架无构建 | 零依赖零维护，冷加载快，与"个人长期使用、不再维护"的定位匹配 |
| 后端 | Cloudflare Pages Functions | 前后端同仓库同部署，免服务器运维 |
| 存储 | Cloudflare KV（单键 JSON 文档 + rev 乐观锁） | 个人单用户数据量小（< 2MB 上限），KV 读快免费额度充足；整文档读写换来实现极简与备份一致性 |
| 鉴权 | 密码 → HMAC-SHA256 签名会话（Cookie + Bearer 双通道），改密后 PBKDF2 哈希存 KV | 单用户场景无需账号体系；密码哈希不在环境变量中明文扩散 |

## 本地开发

```bash
npm install            # 或 npm ci
npm run dev            # http://localhost:8787，默认密码 daytrace，含示例历史
DAYTRACE_PASSWORD=xxx DAYTRACE_DEMO=0 npm run dev   # 自定义密码、关闭示例数据
npm test               # 冒烟测试：真实启动 dev server，覆盖认证/读写/冲突/改密
```

环境变量（复制 `.dev.vars.example` 为 `.dev.vars` 供 wrangler 使用）：

| 变量 | 必填 | 说明 |
|---|---|---|
| `DAYTRACE_PASSWORD` | 是 | 初始访问密码 |
| `SESSION_SECRET` | 否 | 会话签名密钥；不设则由密码派生 |
| `DAYTRACE_HINT` | 否 | 登录页提示语（生产建议留空） |
| `DAYTRACE_DATA_DIR` | 否 | 本地 dev 数据目录（默认 `.data/`） |
| `DAYTRACE_DEMO` | 否 | `0` 关闭本地示例历史 |

## 部署到 Cloudflare Pages

### 1. 环境准备

- 注册 [Cloudflare](https://dash.cloudflare.com/) 账号
- 本机 Node.js 20+，然后登录：

```bash
npx wrangler login
```

### 2. 创建 KV 命名空间并绑定

```bash
npx wrangler kv namespace create DAYTRACE_KV
npx wrangler kv namespace create DAYTRACE_KV --preview   # 可选，本地预览用
```

把两条命令返回的 `id` / `preview_id` 填入 `wrangler.toml`：

```toml
[[kv_namespaces]]
binding = "DAYTRACE_KV"
id = "粘贴这里"
preview_id = "粘贴这里"
```

### 3. 配置访问密码（Secret，不入仓库）

```bash
npx wrangler pages secret put DAYTRACE_PASSWORD --project-name daytrace
```

按提示输入你的密码即可。首次 `secret put` 会自动创建 Pages 项目。

### 4. 部署

```bash
npm run deploy          # 即 wrangler pages deploy public --project-name daytrace
```

也可改为 Git 集成：推送仓库后在 Dashboard → Workers & Pages → 创建 Pages 项目 → 连接 Git，构建命令留空、输出目录填 `public`，并在项目 Settings → Environment Variables 添加 `DAYTRACE_PASSWORD`。

### 5. 验证上线

1. 打开 `https://daytrace.pages.dev`（以实际分配域名为准），应看到密码门
2. 输入密码进入；右上角同步指示为"已同步"即表示 KV 读写正常
3. 打卡一次 → 刷新页面记录仍在 → 换一台设备登录数据一致
4. 设置抽屉内可"修改访问密码"（新密码 PBKDF2 哈希写入 KV，立即生效且旧会话随改密失效）

### 数据说明

- 全部数据存于 KV 单键 `state:v1`；删除命名空间即彻底删数据
- 设置抽屉支持 JSON 全量备份导出 / 导入，建议定期导出
- 应用外壳（HTML/JS）不含任何计划与记录数据，未登录只能看到密码门

## 目录结构

```
functions/          # Pages Functions API（登录/会话/状态/密码/模板）+ 鉴权中间件
shared/             # 前后端共用：种子计划、认证、KV 存取与校验
public/             # 静态外壳与前端应用（views/ 今日·计划·月历·统计·设置；suggestions.js 中老年运动建议）
server/dev.mjs      # 本地预览服务器（复用 Functions 真实代码）
scripts/gen_icons.py# 重新生成 PWA PNG 图标
tests/smoke.mjs     # 冒烟测试
```