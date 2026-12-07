# 韵译中国 V6.0｜Vercel 恢复部署版

本分支 `vercel-v6-recovery` 以第一次部署的 Python FastAPI 架构为基础，保留 V6.0 的完整前端设计与功能。没有改动首页视觉、翻译表单、结果展示、收藏记录、朗读、导出、逐句说明、文化意象或音韵报告。

## 项目结构

```text
.
├── main.py                 # FastAPI 后端与 /api/translate、/api/health
├── requirements.txt        # FastAPI、httpx、Pydantic、CMUdict 等依赖
├── .python-version         # Python 3.12
├── vercel.json             # Vercel Function 时长配置
└── static/
    ├── index.html          # V6.0 页面
    ├── style.css           # V6.0 样式
    └── app.js              # V6.0 前端交互
```

Vercel 可直接识别仓库根目录的 FastAPI `main.py` 应用；FastAPI 负责 `/`、`/static/*`、`/api/health` 和 `/api/translate`。不需要 Netlify 配置，也不需要单独的 Node 前端构建。

## Vercel 项目设置

- Repository：`3483692873-ctrl/versebridge6.0`
- Production Branch：`vercel-v6-recovery`
- Root Directory：仓库根目录 `./`
- Framework Preset：FastAPI（若自动识别则保持自动）
- Build Command：留空 / 使用默认
- Output Directory：留空
- Install Command：留空 / 使用默认

## 环境变量

在 Vercel 项目 Settings → Environment Variables 中设置：

- `LLM_API_KEY`：硅基流动 API Key（仅放在 Vercel 服务端环境变量）
- `LLM_BASE_URL`：`https://api.siliconflow.cn/v1`
- `LLM_MODEL`：硅基流动账户当前可调用的准确模型 ID

为 Production 添加后保存，并重新部署。不要把真实 API Key 写入 GitHub 文件或前端代码。

## 部署后检查

1. 打开 `/api/health`，确认返回 `ok: true`、`llm_configured: true`、`cmudict_available: true`。
2. 打开首页，确认 V6.0 页面样式完整。
3. 用自定义诗歌测试 `/api/translate`，检查译文、逐句说明、文化意象和音韵报告。
4. 在中国大陆目标网络关闭 VPN 实测。Vercel 显示 Ready 只代表部署完成，不代表某个地区网络一定可达。

访客不需要注册或登录；但 AI 翻译接口会消耗站点所有者配置的模型 API 额度。若公开给所有人使用，建议后续增加合理的调用频率限制，避免额度被滥用。
