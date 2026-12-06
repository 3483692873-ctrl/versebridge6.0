# 韵译中国 Netlify 独立部署版

本版本位于 `netlify-v1` 分支，不修改 `main` 分支及现有 Vercel 部署。

## 部署
1. 在 Netlify 中导入 GitHub 仓库 `3483692873-ctrl/versebridge6.0`。
2. 选择分支 `netlify-v1`。
3. Build command 留空；Publish directory 使用 `public`（netlify.toml 已配置）。
4. 在 Site configuration → Environment variables 添加：
   - `LLM_API_KEY`：硅基流动 API Key
   - `LLM_BASE_URL`：`https://api.siliconflow.cn/v1`
   - `LLM_MODEL`：账户可用的模型 ID
5. 触发 Deploy。

## 注意
- API Key 只放在 Netlify 环境变量，不写入仓库或前端。
- 浏览器收藏与历史继续保存在本地 localStorage。
- 当前 Netlify 版的音节、重音和韵脚检测为轻量拼写启发式版本；不等同于原 Python 版 CMU 发音词典检测。后续可单独接入词典数据。
- 部署 Ready 不代表中国大陆网络可达；必须在关闭 VPN 的大陆网络下实测。
