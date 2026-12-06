const DEFAULT_BASE = "https://api.siliconflow.cn/v1";
function send(res,status,payload){res.status(status).setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","no-store");return res.json(payload)}
function parseModelJson(content){
 const cleaned=String(content||"").trim().replace(/^\uFEFF/,"").replace(/^\x60{3}(?:json)?\s*/i,"").replace(/\s*\x60{3}$/,"");
 try{return JSON.parse(cleaned)}catch{}
 const start=cleaned.indexOf("{"),end=cleaned.lastIndexOf("}");
 if(start>=0&&end>start){try{return JSON.parse(cleaned.slice(start,end+1))}catch{}}
 throw new Error("模型返回内容无法解析为完整 JSON。请减少译本数量或缩短诗歌后重试。");
}
module.exports = async (req,res)=>{
 if(req.method!=="POST")return send(res,405,{error:"仅支持 POST 请求"});
 const apiKey=process.env.SILICONFLOW_API_KEY||process.env.API_KEY||process.env.LLM_API_KEY;
 const base=(process.env.LLM_BASE_URL||process.env.SILICONFLOW_BASE_URL||DEFAULT_BASE).replace(/\/+$/,"");
 const model=process.env.LLM_MODEL||process.env.SILICONFLOW_MODEL;
 if(!apiKey)return send(res,500,{error:"尚未配置 SILICONFLOW_API_KEY。请在 Vercel 项目环境变量中添加 API Key。"});
 if(!model)return send(res,500,{error:"尚未配置 LLM_MODEL。请填写硅基流动控制台中已开通的模型 ID。"});
 const body=req.body||{};const poem=String(body.poem||"").trim();
 if(!poem)return send(res,400,{error:"诗歌内容不能为空"});
 if(poem.length>12000)return send(res,413,{error:"输入内容过长，请控制在 12000 字符以内，或分段翻译。"});
 const variants=Math.min(2,Math.max(1,Number(body.variants)||1));
 const strategyMap={semantic:"语义忠实，优先保留原诗意义与意象",rhythmic:"音韵优先，优先英语节奏、音节与尾韵",hybrid:"综合诗译，平衡意义、意境、英语可读性与音韵",creative:"创造性转译，允许在不背离核心精神的前提下诗性重构"};
 const strategy=strategyMap[body.strategy]||strategyMap.hybrid;
 const system=`你是一位精通中国古典诗词、英语诗歌创作、比较诗学和翻译理论的双语诗人兼学者。任务是把用户任意输入的中文诗歌翻译为自然、有文学性的英文诗歌，而非解释诗歌或套用固定译文。必须针对本次输入逐首分析，不得把《静夜思》等其他诗歌的译文套用进来。严格按要求输出 JSON 对象，不要 Markdown 代码围栏，不要在 JSON 外写任何文字。\nJSON结构：{ "title":"诗题", "author":"作者", "strategyLabel":"策略名称", "translationNotes":["整体翻译思路1","思路2"], "culturalNotes":["文化意象说明1","说明2"], "translations":[{"label":"译本名称","poem":"完整英文诗，按诗行换行","lines":[{"source":"对应中文诗行","translation":"对应英文诗行","rationale":"本行的词语、意象、句法和声音选择理由","ipa":"可选 IPA 或关键音标说明","stress":"可选音节/重音说明"}]}], "prosodyReport":{"rhymeScheme":"所要求的结构及实际实现情况","meter":"节奏形式及实际实现情况","overall":"对声音效果的审慎总结","findings":["逐联/逐行押韵与节奏分析，指出不完全押韵之处"]}}。\n规则：1. 原诗每一行都应在 lines 中有对应项，不能漏行或把长诗压缩成摘要；如果原诗某一行包含多个分句，可在英文中合理拆分但仍需对应。2. translations 数组必须恰好提供 ${variants} 个译本。3. 策略：${strategy}。4. 目标尾韵：${body.rhymeScheme||"AABB"}。5. 节奏倾向：${body.meter||"自然口语节奏"}。6. 翻译理由要具体说明为何这样处理，不要空泛套话。7. 文化说明需解释具体中国文化意象，不得编造典故。8. 不确定的 IPA、音节、格律或押韵须标注近似/建议人工复核，不能伪称已通过权威词典验证。9. 长诗必须完整翻译，不要因为追求解释而删减诗句。10. 英语要自然，避免为押韵制造生硬倒装和错误语义。`;
 const user=`诗题：${body.title||"未提供"}\n作者：${body.author||"未提供"}\n\n原诗：\n${poem}\n\n请完成全文翻译，并输出约定 JSON。`;
 try{
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),110000);
  let upstream;
  try{upstream=await fetch(base+"/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json"},body:JSON.stringify({model,messages:[{role:"system",content:system},{role:"user",content:user}],temperature:0.65,max_tokens:Math.min(8000,Math.max(3000,poem.length*5)),stream:false}),signal:controller.signal})}finally{clearTimeout(timer)}
  const raw=await upstream.text();let payload;try{payload=JSON.parse(raw)}catch{throw new Error("模型服务返回了非 JSON 响应（HTTP "+upstream.status+"）")}
  if(!upstream.ok)throw new Error(payload.error?.message||payload.message||("模型服务请求失败，HTTP "+upstream.status));
  const content=payload.choices?.[0]?.message?.content;
  if(!content)throw new Error("模型没有返回有效内容");
  let parsed;try{parsed=parseModelJson(content)}catch(e){return send(res,502,{error:e.message,detail:"模型可能触发输出长度限制。请将译本数量设为 1，或分段输入长诗。"})}
  if(!Array.isArray(parsed.translations)||!parsed.translations.length)return send(res,502,{error:"模型输出缺少 translations 字段，请重试。"});
  return send(res,200,parsed);
 }catch(e){const message=e.name==="AbortError"?"模型响应超时，请稍后重试，或分段输入长诗。":e.message||"服务器发生未知错误";return send(res,502,{error:message})}
};