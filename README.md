# 韵译中国 VerseBridge

以人工智能连接中文诗意与英语韵律，帮助读者阅读英文诗译，并理解其中的语言选择、意象转换与文化语境。

## 本版更新
- 首页与页面尾部采用用户确认的固定文案。
- 首页视觉参照 2026-12-01 版本：深海军蓝、象牙白、哑光香槟金与雾灰蓝。
- 首页不再使用“床前明月光”作为装饰性文案；翻译输入区默认留空，用户可自行输入或从诗歌典藏选择真实作品。
- 保留四种翻译策略、多候选译本、英文诗歌展示、整体翻译思路、逐句中英对照、关键词选择、文化意象与翻译取舍说明。
- 保留浏览器朗读、复制、导出完整分析、收藏与本地翻译历史。
- 目标读者：普通英语读者、文学研究者、英语学习者、外籍诗词爱好者。
- 新增“外籍诗词爱好者”受众说明，提示模型适当解释中国古典诗歌文化语境。
- 韵律分析作为诗歌翻译研究的辅助信息，不将其包装成唯一重点或格律认证。

## 文件结构
```text
versebridge_rebuild/
├── main.py
├── requirements.txt
├── .env.example
├── README.md
└── static/
    ├── index.html
    ├── style.css
    └── app.js
```

## 本地运行（Mac）
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# 编辑 .env，填入你自己的 API Key 和模型 ID
uvicorn main:app --reload
```
浏览器打开 http://127.0.0.1:8000 。

## 环境变量
- `LLM_API_KEY`：模型服务商 API Key
- `LLM_BASE_URL`：例如 `https://api.siliconflow.cn/v1`
- `LLM_MODEL`：硅基流动账户当前可调用的准确模型 ID

不要把真实 `.env` 上传到 GitHub，也不要把 API Key 发到聊天窗口。

## 说明
- 收藏与翻译记录保存在当前浏览器的 localStorage，不会自动同步到其他设备。
- 英语音节、重音与押韵分析依赖 CMU 发音词典；未收录词可能采用拼写启发式估算。
- 词典重音不等于诗歌朗读中的实际韵律重音，检测结果仅供辅助研究。
- 未配置模型 API 时，仅内置演示诗歌可使用演示译本；其他诗歌需要配置 API。
