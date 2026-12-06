from __future__ import annotations

import json
import os
import re
from typing import Any, Literal

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

try:
    import cmudict  # type: ignore
    CMU_DICT = cmudict.dict()
except ImportError:  # The demo page can still run without this optional analyzer.
    CMU_DICT = {}

load_dotenv()

APP_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(APP_DIR, "static")

app = FastAPI(title="VerseBridge 韵译中国", version="0.1.0")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


class TranslationRequest(BaseModel):
    poem: str = Field(min_length=2, max_length=5000)
    title: str = "未命名诗歌"
    author: str = "未知"
    strategy: Literal["faithful", "rhyme", "balanced", "creative"] = "balanced"
    rhyme_scheme: Literal["AABB", "ABAB", "ABCB", "FREE"] = "AABB"
    meter: Literal["iambic", "trochaic", "dactylic", "free"] = "iambic"
    target_syllables: int = Field(default=8, ge=0, le=20)
    versions: int = Field(default=3, ge=1, le=5)


IPA_MAP = {
    "AA": "ɑ", "AE": "æ", "AH": "ʌ", "AO": "ɔ", "AW": "aʊ", "AY": "aɪ",
    "B": "b", "CH": "tʃ", "D": "d", "DH": "ð", "EH": "ɛ", "ER": "ɝ",
    "EY": "eɪ", "F": "f", "G": "ɡ", "HH": "h", "IH": "ɪ", "IY": "i",
    "JH": "dʒ", "K": "k", "L": "l", "M": "m", "N": "n", "NG": "ŋ",
    "OW": "oʊ", "OY": "ɔɪ", "P": "p", "R": "r", "S": "s", "SH": "ʃ",
    "T": "t", "TH": "θ", "UH": "ʊ", "UW": "u", "V": "v", "W": "w",
    "Y": "j", "Z": "z", "ZH": "ʒ",
}
VOWELS = {"AA", "AE", "AH", "AO", "AW", "AY", "EH", "ER", "EY", "IH", "IY", "OW", "OY", "UH", "UW"}
WORD_RE = re.compile(r"[A-Za-z]+(?:'[A-Za-z]+)?")
WEAK_MONOSYLLABLES = {
    "a", "an", "the", "and", "or", "but", "as", "at", "by", "for", "from",
    "in", "into", "of", "on", "to", "with", "my", "your", "his", "her", "our",
    "their", "i", "you", "we", "they", "he", "she", "it", "that", "this", "is",
    "are", "was", "were", "be", "been", "do", "does", "did", "have", "has", "had",
}


def split_poem_lines(poem: str) -> list[str]:
    """Split a poem into lines, treating Chinese sentence punctuation as line breaks."""
    raw_lines = []
    for line in poem.replace("\r", "\n").split("\n"):
        pieces = re.split(r"(?<=[，。！？；、])", line)
        raw_lines.extend(pieces)
    cleaned = [re.sub(r"^[\s，。！？；、]+|[\s，。！？；、]+$", "", x).strip() for x in raw_lines]
    return [x for x in cleaned if x]


def _phones_for_word(word: str) -> list[str]:
    try:
        return [" ".join(item) for item in CMU_DICT.get(word.lower(), [])]
    except Exception:
        return []


def _rhyming_part(phones_string: str) -> str:
    """Return the phonemes from the last stressed vowel to the end."""
    phones = phones_string.split()
    stressed_vowels = [i for i, phone in enumerate(phones)
                       if re.sub(r"\d", "", phone) in VOWELS and phone[-1:] in {"1", "2"}]
    vowel_index = stressed_vowels[-1] if stressed_vowels else next(
        (i for i in range(len(phones) - 1, -1, -1) if re.sub(r"\d", "", phones[i]) in VOWELS),
        None,
    )
    return " ".join(phones[vowel_index:]) if vowel_index is not None else ""


def _fallback_syllables(word: str) -> int:
    cleaned = re.sub(r"[^a-z]", "", word.lower())
    if not cleaned:
        return 0
    groups = re.findall(r"[aeiouy]+", cleaned)
    count = len(groups)
    if cleaned.endswith("e") and not cleaned.endswith(("le", "ye")) and count > 1:
        count -= 1
    return max(1, count)


def _phones_to_ipa(phones: list[str]) -> str:
    out = []
    for p in phones:
        base = re.sub(r"\d", "", p)
        stress = re.search(r"([012])$", p)
        if base in VOWELS and stress and stress.group(1) == "1":
            out.append("ˈ")
        elif base in VOWELS and stress and stress.group(1) == "2":
            out.append("ˌ")
        out.append(IPA_MAP.get(base, base.lower()))
    return "/" + "".join(out) + "/" if out else "暂不可用"


def _word_pronunciation(word: str) -> dict[str, Any]:
    phones_options = _phones_for_word(word)
    if phones_options:
        phones = phones_options[0].split()
        syllables = sum(1 for p in phones if re.sub(r"\d", "", p) in VOWELS)
        stress = "".join(re.search(r"([012])$", p).group(1) for p in phones if re.sub(r"\d", "", p) in VOWELS and re.search(r"([012])$", p))
        rhyme = _rhyming_part(phones_options[0])
        return {
            "syllables": syllables,
            "stress": stress,
            "ipa": _phones_to_ipa(phones),
            "rhyme_part": rhyme,
            "source": "CMU Pronouncing Dictionary",
        }
    syllables = _fallback_syllables(word)
    return {"syllables": syllables, "stress": "?" * syllables, "ipa": "词典未收录", "rhyme_part": "", "source": "拼写启发式估算"}


def _line_analysis(line: str) -> dict[str, Any]:
    words = WORD_RE.findall(line)
    total_syllables = 0
    stress_pattern = ""
    word_details = []
    ending = words[-1] if words else ""
    ending_pron = _word_pronunciation(ending) if ending else {"ipa": "", "rhyme_part": "", "syllables": 0}

    for word in words:
        pron = _word_pronunciation(word)
        total_syllables += pron["syllables"]
        pattern = pron["stress"]
        # A small contextual heuristic: common monosyllabic function words are often weak.
        if len(pattern) == 1 and word.lower() in WEAK_MONOSYLLABLES:
            pattern = "0"
        stress_pattern += pattern
        word_details.append({"word": word, "syllables": pron["syllables"], "stress": pattern, "ipa": pron["ipa"]})

    return {
        "text": line,
        "words": word_details,
        "syllable_count": total_syllables,
        "stress_pattern": stress_pattern,
        "ending_word": ending,
        "ending_ipa": ending_pron.get("ipa", ""),
        "rhyme_part": ending_pron.get("rhyme_part", ""),
        "pronunciation_source": ending_pron.get("source", ""),
    }


def _scheme_groups(scheme: str, line_count: int) -> list[str]:
    if scheme == "FREE":
        return [chr(65 + i) for i in range(line_count)]
    base = list(scheme)
    return [base[i % len(base)] for i in range(line_count)]


def analyze_translation(lines: list[str], scheme: str, meter: str, target_syllables: int) -> dict[str, Any]:
    analyses = [_line_analysis(line) for line in lines]
    groups = _scheme_groups(scheme, len(analyses))
    for i, row in enumerate(analyses):
        row["rhyme_label"] = groups[i]

    rhyme_groups: dict[str, list[dict[str, Any]]] = {}
    for row in analyses:
        rhyme_groups.setdefault(row["rhyme_label"], []).append(row)

    rhyme_checks = []
    for label, rows in rhyme_groups.items():
        if len(rows) < 2:
            continue
        parts = [r["rhyme_part"] for r in rows]
        known = [p for p in parts if p]
        matched = len(known) == len(parts) and len(set(known)) == 1
        rhyme_checks.append({
            "label": label,
            "words": [r["ending_word"] for r in rows],
            "ipa": [r["ending_ipa"] for r in rows],
            "matched": matched,
            "status": "词典韵脚匹配" if matched else ("部分词未收录，无法确认" if len(known) != len(parts) else "韵脚不匹配"),
        })

    meter_patterns = {
        "iambic": "01" * (target_syllables // 2) if target_syllables else "01…",
        "trochaic": "10" * (target_syllables // 2) if target_syllables else "10…",
        "dactylic": "100" * (target_syllables // 3) if target_syllables else "100…",
        "free": "不设固定格律",
    }
    meter_rows = []
    for row in analyses:
        actual = row["stress_pattern"]
        if meter == "free":
            match_ratio = None
            status = "自由节奏，不进行固定格律评分"
        else:
            target = meter_patterns[meter]
            if target_syllables and len(actual) == len(target):
                matches = sum(1 for a, b in zip(actual, target) if a == b)
                match_ratio = round(matches / max(1, len(target)), 2)
                status = "词典重音与目标模式近似匹配" if match_ratio >= 0.75 else "与目标模式存在偏差"
            else:
                match_ratio = None
                status = "音节数与目标长度不同，暂不计算格律匹配度"
        meter_rows.append({
            "line": row["text"],
            "syllables": row["syllable_count"],
            "stress_pattern": actual,
            "target_pattern": meter_patterns[meter],
            "match_ratio": match_ratio,
            "status": status,
        })

    return {
        "scheme": scheme,
        "rhyme_checks": rhyme_checks,
        "rhyme_pass": all(x["matched"] for x in rhyme_checks) if rhyme_checks else None,
        "meter": meter,
        "meter_label": {"iambic": "抑扬格", "trochaic": "扬抑格", "dactylic": "扬抑抑格", "free": "自由诗节奏"}[meter],
        "target_syllables": target_syllables,
        "line_analyses": analyses,
        "meter_checks": meter_rows,
        "limitations": [
            "音节和韵脚优先依据CMU美式英语发音词典；未收录词会使用拼写启发式估算。",
            "词典重音不等于诗歌语境中的实际韵律重音；本报告是辅助扫描，不构成严格格律认证。",
            "不同口音、朗读速度和语义重音可能改变实际节奏，重要译本应由英语诗歌读者复核。",
        ],
    }


DEMO_POEM = "床前明月光，疑是地上霜。\n举头望明月，低头思故乡。"
DEMO_VERSIONS = [
    {
        "name": "A · 忠实译本",
        "style": "语义忠实优先",
        "lines": [
            "Moonlight shines before my bed;",
            "I wonder if frost lies ahead.",
            "I raise my head to watch the moon,",
            "I lower it, homesick and soon."
        ],
        "translation_notes": [
            "尽量保留月光、地霜、仰望与低头等基本意象；为形成诗行结构，个别表达有所调整。",
            "此版本用于展示语义优先策略，不代表定稿译本。"
        ],
        "cultural_notes": [
            {"term": "明月", "meaning": "月亮在中国古典诗歌中常与思乡、离别和团圆等情感相关，具体意义仍需结合语境判断。"},
            {"term": "故乡", "meaning": "既指地理上的家园，也可以承载亲情、记忆与归属感。"}
        ]
    },
    {
        "name": "B · 韵律译本",
        "style": "音韵形式优先",
        "lines": [
            "Before my bed, the moonlight gleams,",
            "Like frost that coats the earth, it seems.",
            "I lift my eyes; the moon rides high,",
            "I bow my head; for home I sigh."
        ],
        "translation_notes": [
            "采用AABB尾韵设计，gleams/seems与high/sigh构成两组韵脚。",
            "sigh将原诗的心理活动“思”转为可感知的情绪表达，具有一定的语义增补。"
        ],
        "cultural_notes": [
            {"term": "月光", "meaning": "以清冷的月夜景象开启全诗，景物同时成为思乡情感的触发因素。"},
            {"term": "低头思故乡", "meaning": "由视觉动作转向内在情感，形成由景入情的结构。"}
        ]
    },
    {
        "name": "C · 综合诗译",
        "style": "语义、韵律与意境平衡",
        "lines": [
            "Beside my bed, pale moonlight gleams,",
            "Like frost afloat in silver dreams.",
            "I raise my gaze to meet the moon,",
            "Then think of home beneath its rune."
        ],
        "translation_notes": [
            "尝试保留月光与霜的视觉联系，同时追求英语诗行的声音连贯。",
            "silver dreams与beneath its rune加入了原诗没有直接表达的修辞，文化语义偏移较明显，建议人工修改。"
        ],
        "cultural_notes": [
            {"term": "霜", "meaning": "“疑是地上霜”通过视觉错觉表现月光的洁白与清冷。"},
            {"term": "举头／低头", "meaning": "两个相反方向的动作构成形式对照，也推动了情感转折。"}
        ]
    }
]


def _extract_json(content: str) -> dict[str, Any]:
    text = content.strip()
    text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.I)
    text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start, end = text.find("{"), text.rfind("}")
        if start >= 0 and end > start:
            return json.loads(text[start:end + 1])
        raise


async def generate_with_llm(req: TranslationRequest) -> dict[str, Any]:
    api_key = os.getenv("LLM_API_KEY", "").strip()
    base_url = os.getenv("LLM_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    model = os.getenv("LLM_MODEL", "").strip()
    if not api_key or not model:
        raise RuntimeError("未配置 LLM_API_KEY 或 LLM_MODEL")

    strategy_names = {
        "faithful": "语义忠实优先，尽量保留原诗信息，不为押韵强行改写",
        "rhyme": "音韵形式优先，在尽量保持核心意象的前提下优先满足英语音韵要求",
        "balanced": "综合平衡语义忠实、英语自然度、韵律与文化意境，并明确说明取舍",
        "creative": "文学性创造性转译，可以适度重构，但必须标注与原诗的语义偏移",
    }
    meter_names = {"iambic": "抑扬格（iambic）", "trochaic": "扬抑格（trochaic）", "dactylic": "扬抑抑格（dactylic）", "free": "自由诗节奏（free verse）"}

    system_prompt = """你是一名兼具中国古典诗歌研究、英诗韵律学和诗歌翻译经验的译者。请根据用户设定生成英文诗歌候选译本。\n必须只输出合法JSON，不要Markdown代码围栏。\nJSON结构：{\"versions\":[{\"name\":\"版本名称\",\"style\":\"策略\",\"lines\":[\"英文诗行1\",\"英文诗行2\"],\"translation_notes\":[\"翻译取舍说明\"],\"cultural_notes\":[{\"term\":\"原诗意象\",\"meaning\":\"面向英语读者的文化解释\"}]}]}\n要求：1. 每个版本的英文诗行数应与原诗行数尽量对应；2. 不得把音节数量等同于严格格律；3. 不得声称尚未实际检测的押韵或格律“已通过”；4. 为满足押韵而改变原意时，必须在translation_notes中明确指出；5. 避免生硬、倒装过度或为凑韵编造原诗没有的文化信息；6. 不同版本应体现不同翻译策略。"""

    user_prompt = {
        "title": req.title,
        "author": req.author,
        "original_poem": req.poem,
        "original_lines": split_poem_lines(req.poem),
        "translation_strategy": strategy_names[req.strategy],
        "english_rhyme_scheme": req.rhyme_scheme,
        "english_meter": meter_names[req.meter],
        "target_syllables_per_line": req.target_syllables or "不设固定音节数",
        "number_of_versions": req.versions,
        "audience": "希望理解中国诗歌的英语读者，同时兼顾文学研究者",
    }
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": json.dumps(user_prompt, ensure_ascii=False)},
        ],
        "temperature": 0.7,
    }
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=100) as client:
        response = await client.post(f"{base_url}/chat/completions", headers=headers, json=payload)
        response.raise_for_status()
        data = response.json()
    content = data["choices"][0]["message"]["content"]
    result = _extract_json(content)
    versions = result.get("versions")
    if not isinstance(versions, list) or not versions:
        raise ValueError("模型返回内容缺少 versions 数组")
    normalized = []
    for idx, item in enumerate(versions[:req.versions]):
        lines = item.get("lines", [])
        if not isinstance(lines, list):
            lines = []
        lines = [str(x).strip() for x in lines if str(x).strip()]
        if not lines:
            continue
        normalized.append({
            "name": str(item.get("name", f"版本 {idx + 1}")),
            "style": str(item.get("style", "AI生成")),
            "lines": lines,
            "translation_notes": item.get("translation_notes", []) if isinstance(item.get("translation_notes", []), list) else [],
            "cultural_notes": item.get("cultural_notes", []) if isinstance(item.get("cultural_notes", []), list) else [],
        })
    if not normalized:
        raise ValueError("模型没有返回可用的英文诗行")
    return {"versions": normalized, "source": "llm"}


@app.get("/")
async def index() -> FileResponse:
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))


@app.get("/api/health")
async def health() -> dict[str, Any]:
    configured = bool(os.getenv("LLM_API_KEY", "").strip() and os.getenv("LLM_MODEL", "").strip())
    return {"ok": True, "llm_configured": configured, "cmudict_available": bool(CMU_DICT)}


@app.post("/api/translate")
async def translate(req: TranslationRequest) -> dict[str, Any]:
    original_lines = split_poem_lines(req.poem)
    is_demo_poem = "".join(req.poem.split()) == "".join(DEMO_POEM.split())

    try:
        generated = await generate_with_llm(req)
    except RuntimeError as exc:
        if is_demo_poem:
            generated = {"versions": DEMO_VERSIONS[:req.versions], "source": "demo"}
        else:
            raise HTTPException(status_code=503, detail=f"{exc}。请复制 .env.example 为 .env，并填写模型服务商提供的 API Key 和模型名称；当前仅内置《静夜思》演示数据。")
    except httpx.HTTPStatusError as exc:
        detail = exc.response.text[:600] if exc.response is not None else str(exc)
        raise HTTPException(status_code=502, detail=f"模型服务请求失败：{detail}")
    except (httpx.HTTPError, KeyError, ValueError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=502, detail=f"AI生成或解析失败：{str(exc)}")

    enriched = []
    for version in generated["versions"]:
        analysis = analyze_translation(version["lines"], req.rhyme_scheme, req.meter, req.target_syllables)
        enriched.append({**version, "analysis": analysis})

    return {
        "title": req.title,
        "author": req.author,
        "original_poem": req.poem,
        "original_lines": original_lines,
        "versions": enriched,
        "source": generated["source"],
        "settings": {
            "strategy": req.strategy,
            "rhyme_scheme": req.rhyme_scheme,
            "meter": req.meter,
            "target_syllables": req.target_syllables,
        },
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
