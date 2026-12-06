const POEMS = {
  jingyesi: { title: "静夜思", author: "李白", poem: "床前明月光，疑是地上霜。\n举头望明月，低头思故乡。" },
  luzhai: { title: "鹿柴", author: "王维", poem: "空山不见人，但闻人语响。\n返景入深林，复照青苔上。" },
  dengguanquelou: { title: "登鹳雀楼", author: "王之涣", poem: "白日依山尽，黄河入海流。\n欲穷千里目，更上一层楼。" },
  chunwang: { title: "春望", author: "杜甫", poem: "国破山河在，城春草木深。\n感时花溅泪，恨别鸟惊心。\n烽火连三月，家书抵万金。\n白头搔更短，浑欲不胜簪。" }
};

const $ = (id) => document.getElementById(id);
let currentResult = null;
let currentVersionIndex = 0;

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function selectedStrategy() {
  return document.querySelector('input[name="strategy"]:checked')?.value || "balanced";
}

function fillPoem(key) {
  if (!POEMS[key]) return;
  $("poemTitle").value = POEMS[key].title;
  $("poemAuthor").value = POEMS[key].author;
  $("poemInput").value = POEMS[key].poem;
  $("poemSelect").value = key;
}

function setLoading(loading) {
  const button = $("translateBtn");
  button.disabled = loading;
  button.querySelector(".button-text").textContent = loading ? "正在生成与分析…" : "生成英文诗译";
  button.querySelector(".button-arrow").textContent = loading ? "···" : "✦";
  $("resultStatus").textContent = loading ? "处理中" : "等待输入";
}

function showError(message) {
  $("errorBox").textContent = message;
  $("errorBox").classList.remove("hidden");
}

function clearError() {
  $("errorBox").textContent = "";
  $("errorBox").classList.add("hidden");
}

function makeLineList(lines, className) {
  const wrap = make("div", className);
  lines.forEach((line, index) => {
    const p = make("p", "en-line");
    const number = make("span", "line-number", String(index + 1).padStart(2, "0"));
    p.append(number, document.createTextNode(line));
    wrap.append(p);
  });
  return wrap;
}

function renderTabs() {
  const tabs = $("versionTabs");
  tabs.replaceChildren();
  currentResult.versions.forEach((version, index) => {
    const button = make("button", `version-tab${index === currentVersionIndex ? " active" : ""}`, version.name || `版本 ${index + 1}`);
    button.type = "button";
    button.addEventListener("click", () => {
      currentVersionIndex = index;
      renderTabs();
      renderCurrentVersion();
    });
    tabs.append(button);
  });
}

function renderCurrentVersion() {
  const version = currentResult.versions[currentVersionIndex];
  if (!version) return;
  const output = $("translationOutput");
  output.replaceChildren();

  const title = make("h3", "poem-result-title", currentResult.title || "中国古典诗歌");
  const subtitle = make("p", "poem-result-subtitle", `${currentResult.author || "作者未知"} · ${version.style || "AI生成译本"}`);
  output.append(title, subtitle);

  const originalBox = make("div", "original-box");
  originalBox.append(make("div", "mini-label", "ORIGINAL POEM · 中文原诗"));
  const originalText = make("p");
  originalText.textContent = currentResult.original_lines.join(" / ");
  originalBox.append(originalText);
  output.append(originalBox);

  const englishLabel = make("div", "mini-label", "ENGLISH VERSE · 英文译文");
  englishLabel.style.textAlign = "center";
  output.append(englishLabel, makeLineList(version.lines || [], "english-poem"));

  const notes = make("div", "translation-notes");
  notes.append(make("h4", "", "翻译取舍说明"));
  const noteList = make("ul");
  (version.translation_notes || []).forEach((note) => noteList.append(make("li", "", note)));
  if (!noteList.children.length) noteList.append(make("li", "", "暂无翻译说明。"));
  notes.append(noteList);
  output.append(notes);

  const culture = make("div", "culture-notes");
  culture.append(make("h4", "", "文化意象说明"));
  (version.cultural_notes || []).forEach((item) => {
    const row = make("div", "culture-item");
    row.append(make("strong", "", item.term || "文化意象"), make("span", "", item.meaning || ""));
    culture.append(row);
  });
  output.append(culture);
  renderAnalysis(version.analysis || {});
}

function renderAnalysis(analysis) {
  const root = $("analysisSummary");
  root.replaceChildren();
  const heading = make("div", "analysis-heading");
  heading.append(make("h4", "", "音韵检测报告"), make("span", "", "PRONUNCIATION-BASED ANALYSIS"));
  root.append(heading);

  const metrics = make("div", "metric-row");
  const knownRhyme = (analysis.rhyme_checks || []).length;
  const passedRhyme = (analysis.rhyme_checks || []).filter((x) => x.matched).length;
  const rhymeValue = analysis.rhyme_pass === null || analysis.rhyme_pass === undefined ? "—" : `${passedRhyme}/${knownRhyme}`;
  const items = [
    [analysis.scheme || "—", "目标尾韵结构"],
    [rhymeValue, "韵脚组匹配"],
    [analysis.meter_label || "—", "目标节奏形式"],
  ];
  items.forEach(([value, label]) => {
    const card = make("div", "metric");
    card.append(make("strong", "", value), make("small", "", label));
    metrics.append(card);
  });
  root.append(metrics);

  const rhymeList = make("div", "rhyme-list");
  const rhymeTitle = make("div", "mini-label", "END RHYME · 尾韵检测");
  rhymeList.append(rhymeTitle);
  if (knownRhyme) {
    analysis.rhyme_checks.forEach((check) => {
      const row = make("div", "rhyme-item");
      row.append(make("span", "rhyme-letter", check.label));
      row.append(make("span", "", `${(check.words || []).join(" / ")} · ${(check.ipa || []).join(" / ")}`));
      row.append(make("span", `rhyme-status${check.matched ? " good" : ""}`, check.status));
      rhymeList.append(row);
    });
  } else {
    rhymeList.append(make("div", "rhyme-item", "当前诗行数量或韵脚信息不足，暂无法形成押韵组。"));
  }
  root.append(rhymeList);

  const meterTitle = make("div", "mini-label", "SYLLABLE & STRESS · 音节与重音辅助扫描");
  meterTitle.style.marginTop = "17px";
  root.append(meterTitle);
  const table = make("table", "meter-table");
  const thead = make("thead");
  const header = make("tr");
  ["诗行", "音节", "词典重音序列", "辅助判断"].forEach((t) => header.append(make("th", "", t)));
  thead.append(header);
  table.append(thead);
  const tbody = make("tbody");
  (analysis.meter_checks || []).forEach((row) => {
    const tr = make("tr");
    tr.append(make("td", "", row.line));
    tr.append(make("td", "", row.syllables));
    tr.append(make("td", "stress-pattern", row.stress_pattern || "—"));
    tr.append(make("td", "", row.status));
    tbody.append(tr);
  });
  table.append(tbody);
  root.append(table);

  const lines = analysis.line_analyses || [];
  if (lines.length) {
    const detailTitle = make("div", "mini-label", "LINE ENDINGS · 行末词发音依据");
    detailTitle.style.marginTop = "17px";
    root.append(detailTitle);
    lines.forEach((line, index) => {
      const detail = make("div", "rhyme-item");
      detail.append(make("span", "rhyme-letter", String(index + 1)));
      detail.append(make("span", "", `${line.ending_word || "—"} · ${line.ending_ipa || "暂无音标"}`));
      detail.append(make("span", "rhyme-status", `${line.syllable_count} 音节`));
      root.append(detail);
    });
  }

  const limitations = make("ul", "analysis-limitations");
  (analysis.limitations || []).forEach((text) => limitations.append(make("li", "", text)));
  root.append(limitations);
}

function renderResult(data) {
  currentResult = data;
  currentVersionIndex = 0;
  $("emptyState").classList.add("hidden");
  $("results").classList.remove("hidden");
  $("demoNotice").classList.toggle("hidden", data.source !== "demo");
  $("resultStatus").textContent = data.source === "demo" ? "演示模式" : "分析完成";
  renderTabs();
  renderCurrentVersion();
}

async function translate() {
  clearError();
  const poem = $("poemInput").value.trim();
  if (!poem) {
    showError("请先输入一首中文诗歌。");
    return;
  }
  const payload = {
    poem,
    title: $("poemTitle").value.trim() || "未命名诗歌",
    author: $("poemAuthor").value.trim() || "未知",
    strategy: selectedStrategy(),
    rhyme_scheme: $("rhymeScheme").value,
    meter: $("meter").value,
    target_syllables: Number($("syllables").value),
    versions: Number($("versionCount").value),
  };
  setLoading(true);
  try {
    const response = await fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || `请求失败（${response.status}）`);
    renderResult(data);
  } catch (error) {
    showError(error.message || "发生未知错误，请检查服务是否启动。");
    $("resultStatus").textContent = "生成失败";
  } finally {
    setLoading(false);
  }
}

function currentTranslationText() {
  if (!currentResult) return "";
  const version = currentResult.versions[currentVersionIndex];
  return [
    `${currentResult.title || "诗歌"} · ${currentResult.author || "作者未知"}`,
    version.name || "英文译本",
    "",
    ...version.lines,
    "",
    "Translation notes:",
    ...(version.translation_notes || []),
  ].join("\n");
}

function downloadText() {
  const text = currentTranslationText();
  if (!text) return;
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = make("a");
  a.href = url;
  a.download = `${currentResult.title || "verse"}-translation.txt`;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

$("translateBtn").addEventListener("click", translate);
$("poemSelect").addEventListener("change", (event) => {
  if (event.target.value === "custom") {
    $("poemTitle").value = "";
    $("poemAuthor").value = "";
    $("poemInput").value = "";
    $("poemInput").focus();
  } else {
    fillPoem(event.target.value);
  }
});
document.querySelectorAll(".choice-card input").forEach((input) => {
  input.addEventListener("change", () => {
    document.querySelectorAll(".choice-card").forEach((card) => card.classList.remove("selected"));
    input.closest(".choice-card").classList.add("selected");
  });
});
document.querySelectorAll(".poetry-card").forEach((button) => {
  button.addEventListener("click", () => {
    fillPoem(button.dataset.poem);
    $("translator").scrollIntoView({ behavior: "smooth" });
  });
});
$("copyBtn").addEventListener("click", async () => {
  const text = currentTranslationText();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    $("copyBtn").textContent = "已复制";
    setTimeout(() => { $("copyBtn").textContent = "复制当前译本"; }, 1400);
  } catch {
    showError("浏览器未授予剪贴板权限，请手动选择并复制译文。");
  }
});
$("downloadBtn").addEventListener("click", downloadText);
