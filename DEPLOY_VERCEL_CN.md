# 韵译中国改用 Vercel：逐步部署说明

## 你要做的事情

### A. 更新 GitHub 仓库文件

1. 解压 `versebridge_vercel_deploy.zip`。
2. 打开解压后的 `versebridge_vercel` 文件夹。
3. 把里面的 `main.py`、`requirements.txt`、`.python-version`、`vercel.json`、`.env.example`、`README.md`、`.gitignore` 和 `static` 文件夹上传到你现有 GitHub 仓库的根目录。
4. 如果仓库中已有同名文件，选择替换/更新。
5. 删除旧的 `render.yaml`（不是必须，但建议删除，避免继续按 Render 流程操作）。
6. 确认没有上传 `.env` 文件或 API 密钥。

### B. 在 Vercel 导入仓库

1. 打开 https://vercel.com/ 并使用 GitHub 登录。
2. 点击 Add New → Project。
3. 在 Import Git Repository 列表中选择刚才的仓库，点击 Import。
4. Root Directory 设为仓库根目录（通常默认即可）。
5. 确认 Framework Preset 为 FastAPI（自动识别时不用改）；不要选 Static Site。
6. 点击 Deploy。若首次构建因为缺少环境变量而失败，可以先完成下方环境变量配置，再点 Redeploy。

### C. 设置模型 API Key

进入 Vercel 项目 → Settings → Environment Variables，添加：

| Name | Value |
|---|---|
| `LLM_API_KEY` | 你的硅基流动密钥 |
| `LLM_BASE_URL` | `https://api.siliconflow.cn/v1` |
| `LLM_MODEL` | `deepseek-ai/DeepSeek-V4-Flash` |

勾选 Production。建议 Preview 也勾选，方便预览部署测试。不要将密钥写进代码或 GitHub。

保存后进入 Deployments，对最新部署选择 Redeploy。

### D. 测试

打开 Vercel 分配的网址，再打开 `/api/health`。应看到类似：

```json
{"ok":true,"llm_configured":true,"cmudict_available":true}
```

然后回到首页输入《静夜思》或其他诗歌测试翻译。

## 说明

Vercel Hobby 是免费个人方案，官方条款限定个人/非商业用途；使用额度、可用时长及平台规则可能变化。Vercel 免费不代表硅基流动的模型调用免费。若平台提示付费、要求付款方式或需要升级，请先停止，不要添加银行卡或开启付费方案，再把提示截图发给项目维护者核对。
