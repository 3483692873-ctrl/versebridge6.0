const $=id=>document.getElementById(id);
const samples=[
{title:"静夜思",author:"李白",text:"床前明月光，\n疑是地上霜。\n举头望明月，\n低头思故乡。"},
{title:"念奴娇·赤壁怀古",author:"苏轼",text:"大江东去，浪淘尽，千古风流人物。\n故垒西边，人道是，三国周郎赤壁。\n乱石穿空，惊涛拍岸，卷起千堆雪。\n江山如画，一时多少豪杰。\n遥想公瑾当年，小乔初嫁了，雄姿英发。\n羽扇纶巾，谈笑间，樯橹灰飞烟灭。\n故国神游，多情应笑我，早生华发。\n人生如梦，一尊还酹江月。"},
{title:"登鹳雀楼",author:"王之涣",text:"白日依山尽，\n黄河入海流。\n欲穷千里目，\n更上一层楼。"}
];
const grid=$("poemGrid");
samples.forEach((p,i)=>{const card=document.createElement("button");card.className="poem-card";card.innerHTML='<span>精选诗作 · 0'+(i+1)+'</span><h3>'+p.title+'</h3><p>'+p.text+'</p><span>'+p.author+'　点击载入 ↗</span>';card.addEventListener("click",()=>{$("poemTitle").value=p.title;$("poemAuthor").value=p.author;$("poemText").value=p.text;updateCount();$("studio").scrollIntoView({behavior:"smooth"});});grid.appendChild(card)});
function updateCount(){$("charCount").textContent=$("poemText").value.length+" 字"}
$("poemText").addEventListener("input",updateCount);
$("clearBtn").addEventListener("click",()=>{$("poemTitle").value="";$("poemAuthor").value="";$("poemText").value="";updateCount()});
$("themeToggle").addEventListener("click",()=>document.body.classList.toggle("dark"));
let lastResult=null;
function safe(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function renderParagraphs(container,items){container.innerHTML=Array.isArray(items)?items.map(x=>'<p>'+safe(typeof x==="string"?x:(x.text||x.explanation||JSON.stringify(x)))+'</p>').join(""):'<p>'+safe(items||"暂无说明")+'</p>'}
$("generateBtn").addEventListener("click",async()=>{
 const poem=$("poemText").value.trim();if(!poem){$("errorBox").textContent="请先输入一首中文诗歌。";$("errorBox").classList.remove("hidden");return}
 $("errorBox").classList.add("hidden");$("result").classList.add("hidden");$("loading").classList.remove("hidden");$("generateBtn").disabled=true;
 try{
  const response=await fetch("/api/translate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title:$("poemTitle").value.trim(),author:$("poemAuthor").value.trim(),poem,strategy:$("strategy").value,rhymeScheme:$("rhyme").value,meter:$("meter").value,variants:Number($("versionCount").value)})});
  const data=await response.json();if(!response.ok)throw new Error(data.error||"翻译请求失败");
  lastResult=data;renderResult(data);
 }catch(e){$("errorBox").textContent=e.message+"。请检查 Vercel 环境变量及模型服务配置后重试。";$("errorBox").classList.remove("hidden")}
 finally{$("loading").classList.add("hidden");$("generateBtn").disabled=false}
});
function renderResult(d){
 $("resultTitle").textContent=d.title||$("poemTitle").value||"诗歌译本";$("resultSubtitle").textContent=(d.author||$("poemAuthor").value||"")+(d.strategyLabel?" · "+d.strategyLabel:"");
 const versions=d.translations||[{label:"综合诗译",poem:d.translation||d.english||"",lines:d.lines||[]}];
 $("translationCards").innerHTML=versions.map((v,i)=>'<article class="translation-card"><h4>'+safe(v.label||("译本 "+(i+1)))+'</h4><div class="english-poem">'+safe(v.poem||"")+'</div></article>').join("");
 renderParagraphs($("translationNotes"),d.translationNotes||d.rationale||d.methodNotes||"模型未返回整体翻译说明。");
 renderParagraphs($("culturalNotes"),d.culturalNotes||d.culturalImagery||"模型未返回文化意象说明。");
 const lines=(versions[0]&&versions[0].lines)||d.lines||[];
 $("lineTable").innerHTML=lines.length?'<table class="line-table"><thead><tr><th>原诗</th><th>英文译文</th><th>翻译理由 / 声音处理</th></tr></thead><tbody>'+lines.map(l=>'<tr><td>'+safe(l.source||l.original||"")+'</td><td>'+safe(l.translation||l.english||"")+'</td><td>'+safe(l.rationale||l.reason||l.note||"")+(l.ipa?'<br><small>IPA: '+safe(l.ipa)+'</small>':"")+(l.stress?'<br><small>重音: '+safe(l.stress)+'</small>':"")+'</td></tr>').join("")+'</tbody></table>':'<p class="muted">模型未提供逐行结构化对照，请查看上方完整译文。</p>';
 const report=d.prosodyReport||d.rhymeReport||{};const cells=[["尾韵结构",report.rhymeScheme||$("rhyme").value],["节奏倾向",report.meter||$("meter").value],["韵律判断",report.overall||report.summary||"模型辅助分析"]];
 $("prosodyReport").innerHTML='<div class="report-grid">'+cells.map(c=>'<div class="report-cell"><span>'+safe(c[0])+'</span><strong>'+safe(c[1])+'</strong></div>').join("")+'</div><div>'+((report.findings||report.details||report.pairs||[]).map(x=>'<p>· '+safe(typeof x==="string"?x:JSON.stringify(x))+'</p>').join(""))+'</div>';
 $("result").classList.remove("hidden");$("result").scrollIntoView({behavior:"smooth",block:"start"});
}
$("copyBtn").addEventListener("click",async()=>{if(!lastResult)return;const versions=lastResult.translations||[];const text=versions.map(v=>(v.label||"译文")+"\n"+(v.poem||"")).join("\n\n");await navigator.clipboard.writeText(text||JSON.stringify(lastResult,null,2));$("copyBtn").textContent="已复制 ✓";setTimeout(()=>$("copyBtn").textContent="复制译文",1500)});
$("downloadBtn").addEventListener("click",()=>{if(!lastResult)return;const text=JSON.stringify(lastResult,null,2);const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type:"application/json;charset=utf-8"}));a.download="versebridge-translation.json";a.click();URL.revokeObjectURL(a.href)});
