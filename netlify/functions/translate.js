const cors = { "content-type": "application/json; charset=utf-8" };

function json(statusCode, body) {
  return { statusCode, headers: cors, body: JSON.stringify(body) };
}
function splitLines(poem) {
  return poem.replace(/\r/g, "\n").split("\n").flatMap(line => line.split(/(?<=[，。！？；、])/))
    .map(x => x.replace(/^[\s，。！？；、]+|[\s，。！？；、]+$/g, "").trim()).filter(Boolean);
}
function syllables(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  let n = (w.match(/[aeiouy]+/g) || []).length;
  if (w.endsWith("e") && !w.endsWith("le") && n > 1) n--;
  return Math.max(1, n);
}
function analyze(lines, scheme, meter, target) {
  const labels = scheme === "FREE" ? lines.map((_,i)=>String.fromCharCode(65+i)) : lines.map((_,i)=>scheme[i % scheme.length]);
  const rows = lines.map((line,i) => {
    const words = line.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g) || [];
    const ending = words.at(-1) || "";
    const count = words.reduce((s,w)=>s+syllables(w),0);
    const stress = words.map(w => {
      const n=syllables(w);
      if (n===1) return /^(a|an|the|and|or|but|as|at|by|for|from|in|of|on|to|with|is|are|was|were|be|i|you|we|they|he|she|it)$/i.test(w)?"0":"1";
      return "1"+"0".repeat(n-1);
    }).join("");
    return {text:line,words:words.map(w=>({word:w,syllables:syllables(w),stress:"?".repeat(syllables(w)),ipa:"未接入发音词典"})),syllable_count:count,stress_pattern:stress,ending_word:ending,ending_ipa:"未接入发音词典",rhyme_part:ending.toLowerCase().replace(/[^a-z]/g,"").slice(-3),rhyme_label:labels[i],pronunciation_source:"拼写启发式估算"};
  });
  const groups = {};
  rows.forEach(r=>(groups[r.rhyme_label] ||= []).push(r));
  const rhyme_checks = Object.entries(groups).filter(([,g])=>g.length>1).map(([label,g])=>{
    const keys=g.map(x=>x.rhyme_part);
    const matched=keys.every(Boolean)&&new Set(keys).size===1;
    return {label,words:g.map(x=>x.ending_word),ipa:g.map(x=>x.ending_ipa),matched,status:matched?"拼写近似韵脚（非发音词典确认）":"拼写韵脚不一致或不足以确认"};
  });
  const meterLabel={iambic:"抑扬格",trochaic:"扬抑格",dactylic:"扬抑抑格",free:"自由诗节奏"};
  const targetPattern=meter==="free"?"不设固定格律":meter==="trochaic"?"10".repeat(Math.floor(target/2)):meter==="dactylic"?"100".repeat(Math.floor(target/3)):"01".repeat(Math.floor(target/2));
  const meter_checks=rows.map(r=>({line:r.text,syllables:r.syllable_count,stress_pattern:r.stress_pattern,target_pattern:targetPattern,match_ratio:null,status:meter==="free"?"自由节奏，不进行固定格律评分":"当前 Netlify 版未接入 CMU 发音词典，无法可靠判定格律"}));
  return {scheme,rhyme_checks,rhyme_pass:rhyme_checks.length?rhyme_checks.every(x=>x.matched):null,meter,meter_label:meterLabel[meter],target_syllables:target,line_analyses:rows,meter_checks,limitations:["Netlify 版本当前使用拼写启发式估算音节与韵脚，不等同于 CMU 发音词典结果。","英文同韵应依据实际发音判断；拼写相似不代表严格押韵。","词典重音不等于诗歌语境中的实际韵律重音，报告仅供辅助研究。"]};
}
function extractJSON(raw) {
  const clean=raw.trim().replace(/^\`\`\`(?:json)?\s*/i,"").replace(/\s*\`\`\`$/,"");
  try{return JSON.parse(clean)}catch{}
  const a=clean.indexOf("{"),b=clean.lastIndexOf("}");
  if(a>=0&&b>a)return JSON.parse(clean.slice(a,b+1));
  throw new Error("模型返回内容不是完整 JSON");
}
exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405,{detail:"Method Not Allowed"});
  let req;
  try { req=JSON.parse(event.body || "{}"); } catch { return json(400,{detail:"请求内容不是有效 JSON"}); }
  const poem=String(req.poem||"").trim();
  if (poem.length<2 || poem.length>5000) return json(400,{detail:"诗歌长度需为 2–5000 个字符"});
  const versions=Math.max(1,Math.min(5,Number(req.versions)||1));
  const strategyNames={faithful:"语义忠实优先，尽量保留原诗信息，不为押韵强行改写",rhyme:"音韵形式优先，在尽量保持核心意象的前提下优先满足英语音韵要求",balanced:"综合平衡语义忠实、英语自然度、韵律与文化意境，并明确说明取舍",creative:"文学性创造性转译，可以适度重构，但必须标注与原诗的语义偏移"};
  const meterNames={iambic:"抑扬格（iambic）",trochaic:"扬抑格（trochaic）",dactylic:"扬抑抑格（dactylic）",free:"自由诗节奏（free verse）"};
  const systemPrompt=`你是一名中国古典诗歌研究者、英诗译者和英语诗歌韵律研究者。首要任务是提供可读的英文诗译，并解释为什么这样译。只输出合法 JSON，不要 Markdown。格式：{"versions":[{"name":"版本名称","style":"策略说明","lines":["英文诗行"],"overall_rationale":"整体翻译思路","line_by_line":[{"original":"中文原句","translation":"英文译句","reason":"具体说明","key_choices":[{"source":"中文词语","target":"英文表达","reason":"选择理由"}]}],"cultural_notes":[{"term":"文化意象","meaning":"文化含义及本诗语境","translation_handling":"译文如何处理"}],"tradeoffs":["翻译取舍"]}]}。每个版本英文行数尽量对应原诗句数；逐句对应；解释关键词、句法、意象、语气与节奏；若押韵改变原意须明确指出；不得编造典故或作者意图；不同版本须体现真实策略差异；避免为凑韵而生硬倒装。`;
  const userPrompt={title:req.title||"未命名诗歌",author:req.author||"未知",original_poem:poem,original_lines:splitLines(poem),translation_strategy:strategyNames[req.strategy]||strategyNames.balanced,english_rhyme_scheme:req.rhyme_scheme||"AABB",english_meter:meterNames[req.meter]||meterNames.iambic,target_syllables_per_line:Number(req.target_syllables)||"不设固定音节数",number_of_versions:versions,audience:({general:"普通英语读者",literary:"文学研究者",learner:"英语学习者",international:"外籍诗词爱好者，需适当解释中国诗歌文化语境"})[req.audience]||"普通英语读者"};
  const key=process.env.LLM_API_KEY,base=(process.env.LLM_BASE_URL||"https://api.siliconflow.cn/v1").replace(/\/$/,""),model=process.env.LLM_MODEL;
  if(!key||!model)return json(503,{detail:"未配置 LLM_API_KEY 或 LLM_MODEL，请在 Netlify 环境变量中设置。"});
  try {
    const response=await fetch(base+"/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({model,messages:[{role:"system",content:systemPrompt},{role:"user",content:JSON.stringify(userPrompt)}],temperature:0.7})});
    const raw=await response.text();
    if(!response.ok)return json(502,{detail:"模型服务请求失败："+raw.slice(0,600)});
    const data=JSON.parse(raw),content=data.choices?.[0]?.message?.content;
    if(!content)throw new Error("模型未返回文本内容");
    const result=extractJSON(content);
    if(!Array.isArray(result.versions)||!result.versions.length)throw new Error("模型返回内容缺少 versions 数组");
    const normalized=result.versions.slice(0,versions).map((v,i)=>{
      const lines=Array.isArray(v.lines)?v.lines.map(x=>String(x).trim()).filter(Boolean):[];
      if(!lines.length)return null;
      return {name:String(v.name||("版本 "+(i+1))),style:String(v.style||"AI生成"),lines,overall_rationale:String(v.overall_rationale||"模型未提供整体翻译说明。"),line_by_line:Array.isArray(v.line_by_line)?v.line_by_line:[],translation_notes:Array.isArray(v.translation_notes)?v.translation_notes:[],cultural_notes:Array.isArray(v.cultural_notes)?v.cultural_notes:[],tradeoffs:Array.isArray(v.tradeoffs)?v.tradeoffs:[],analysis:analyze(lines,req.rhyme_scheme||"AABB",req.meter||"iambic",Number(req.target_syllables)||8)};
    }).filter(Boolean);
    if(!normalized.length)throw new Error("模型没有返回可用的英文诗行");
    return json(200,{title:req.title||"未命名诗歌",author:req.author||"未知",original_poem:poem,original_lines:splitLines(poem),versions:normalized,source:"llm",settings:{strategy:req.strategy||"balanced",rhyme_scheme:req.rhyme_scheme||"AABB",meter:req.meter||"iambic",target_syllables:Number(req.target_syllables)||8}});
  } catch(e) { return json(502,{detail:"AI 生成或解析失败："+String(e.message||e)}); }
};
