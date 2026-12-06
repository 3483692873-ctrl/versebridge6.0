# 韵译中国 VerseBridge（Vercel 部署版）

这是 FastAPI + 静态网页版本，已增加 Vercel 配置。Vercel 能识别根目录的 `main.py` 中的 `app = FastAPI(...)`，无需 Dockerfile 或 Render Blueprint。

## 本地运行

```bash
python3 -m venv .venv
source .venv/bin/activate  # Windows: .venv\\Scripts\\activate
pip install -r requirements.txt
cp .env.example .env       # Windows 可手动复制并改名
# 编辑 .env，填入硅基流动 API Key
uvicorn main:app --reload
```

浏览器打开 http://127.0.0.1:8000 。

## 部署到 Vercel Hobby

1. 将本目录中的**文件内容**上传到 GitHub 仓库根目录（不是再套一层目录）。
2. 不要上传 `.env`、任何 API Key、`.venv/` 或 `__pycache__/`。
3. 登录 https://vercel.com/ ，使用 GitHub 账号登录。
4. 在 Vercel Dashboard 选择 **Add New → Project**，导入包含本项目的 GitHub 仓库。
5. Framework Preset 选择 **FastAPI**（若自动识别则保持默认）；Root Directory 保持仓库根目录；Build Command 和 Output Directory 使用自动检测值，不需要手动填写。
6. 在项目 **Settings → Environment Variables** 添加以下三项，至少勾选 Production：
   - `LLM_API_KEY`：硅基流动 API Key（敏感值，只填在 Vercel 控制台）
   - `LLM_BASE_URL`：`https://api.siliconflow.cn/v1`
   - `LLM_MODEL`：`deepseek-ai/DeepSeek-V4-Flash`
7. 保存环境变量后，进入 **Deployments**，重新部署最新版本。
8. 部署成功后，Vercel 会分配 `https://项目名.vercel.app` 网址。

## 重要说明

- Vercel Hobby 当前为免费个人方案，限制个人/非商业用途；额度和规则可能调整，请以官方价格与条款页面为准。
- Vercel Python Functions 有请求运行时长限制。本项目通过 `vercel.json` 将函数最长运行时间设为 300 秒（需当前 Hobby Fluid Compute 配额支持）；模型接口自身的请求超时仍由 `main.py` 控制。
- Vercel 托管费用与硅基流动模型调用费用分开计算。即使 Vercel 免费，硅基流动仍可能按其账户计费规则扣除 API 额度。
- 不要把 API Key 写进 `main.py`、`static/app.js` 或 GitHub 文件中。
- 如果将来更改 Vercel 环境变量，必须重新部署，新的 Function 才会读取更新后的值。

## 健康检查

部署完成后访问：

`https://你的项目名.vercel.app/api/health`

正常时应返回 `ok: true`。`llm_configured: true` 表示 API Key 和模型名已从环境变量读取；它不代表模型服务商 API 已经完成真实调用验证。

## 相关官方文档

- Vercel FastAPI： https://vercel.com/docs/frameworks/backend/fastapi
- Vercel Python Runtime： https://vercel.com/docs/functions/runtimes/python
- Vercel Environment Variables： https://vercel.com/docs/environment-variables
- Vercel Hobby Plan： https://vercel.com/docs/plans/hobby
