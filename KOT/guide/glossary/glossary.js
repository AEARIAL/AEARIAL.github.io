"use strict";
const el = id => document.getElementById(id);
const make = (tag, text, css) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (css) node.className = css;
  return node;
};
const filters = el("filters"), query = el("query"), category = el("category"), tag = el("tag");
const listing = el("listing"), detail = el("detail"), statusLine = el("status");
let data, byId, searchIndex;
const state = () => new URLSearchParams(location.hash.slice(1));
const hash = params => "#" + params.toString();
function setParam(params, key, value) {
  if (value) params.set(key, value); else params.delete(key);
}
function link(text, params, css) {
  const anchor = make("a", text, css);
  anchor.href = hash(params);
  return anchor;
}
function image(src, css) {
  const img = make("img", "", css);
  img.src = src;
  img.alt = "";
  img.loading = "lazy";
  return img;
}
function openEntry(id) {
  const params = state();
  params.set("entry", id);
  return params;
}
function badges(entry) {
  const row = make("div", "", "badges");
  for (const id of entry.tags) {
    const def = data.tags[id];
    const chip = link("", new URLSearchParams({tag:id}), "chip");
    chip.style.setProperty("--accent", data.groups[def.group]);
    chip.title = def.description;
    chip.setAttribute("aria-label", def.label+"のタグで絞り込む");
    chip.append(image(def.icon), document.createTextNode(def.label));
    row.append(chip);
  }
  return row;
}
function heading(entry, expanded) {
  const title = expanded ? make("h2","","title") : link("",openEntry(entry.id),"title");
  if (entry.icon) title.append(image(entry.icon,"symbol"+(entry.id.startsWith("tile:") ? " tile" : "")));
  title.append(document.createTextNode(entry.name));
  return title;
}
function related(title, ids) {
  const section = make("section"), row = make("div","","related");
  for (const id of new Set(ids)) {
    if (byId.has(id)) row.append(link(byId.get(id).name, openEntry(id)));
  }
  if (row.childElementCount) section.append(make("h3",title),row);
  return section;
}
function renderDetail(entry, params) {
  const back = new URLSearchParams(params);
  back.delete("entry");
  detail.replaceChildren(link("← 用語一覧に戻る",back,"back"),make("p",entry.category,"type"),
    heading(entry,true),make("p",entry.summary,"summary"),badges(entry));
  const sections = make("dl");
  for (const paragraph of entry.sections) {
    const sep = paragraph.indexOf("：");
    const labeled = sep > 0 && sep < 14;
    sections.append(make("dt",labeled ? paragraph.slice(0,sep) : "説明"),
      make("dd",labeled ? paragraph.slice(sep+1) : paragraph));
  }
  detail.append(sections,related("関連する用語",entry.related),related("似た効果を比べる",entry.compare));
}
const normalize = text => text.normalize("NFKC").toLowerCase().trim();
function render() {
  const params = state();
  query.value = params.get("q") || "";
  category.value = params.get("category") || "";
  tag.value = params.get("tag") || "";
  const entry = byId.get(params.get("entry"));
  filters.hidden = listing.hidden = Boolean(entry);
  detail.hidden = !entry;
  statusLine.hidden = Boolean(entry);
  document.title = (entry ? entry.name : "用語・アイテム説明") + " | Key Or Trap";
  if (entry) {
    renderDetail(entry, params);
    detail.focus({preventScroll:true});
    return;
  }
  const words = normalize(query.value).split(/\s+/).filter(Boolean);
  const common = !category.value && !tag.value && !words.length && !params.has("all");
  const matches = data.entries.filter(item => {
    if (common) return data.common.includes(item.id);
    if (item.tileAlias && !category.value) return false;
    if (category.value === "状態効果" ? !item.status : category.value && item.category !== category.value) return false;
    if (tag.value && !item.tags.includes(tag.value)) return false;
    return words.every(word => searchIndex.get(item.id).includes(word));
  });
  if (common) matches.sort((a,b) => data.common.indexOf(a.id)-data.common.indexOf(b.id));
  const tagDef = data.tags[tag.value];
  statusLine.replaceChildren(document.createTextNode((common ? "よく使う用語" : tagDef ? tagDef.label+"　"+tagDef.description : "検索結果")+"　"+matches.length+"件 "));
  if (common) statusLine.append(link("すべての用語を見る", new URLSearchParams({all:"1"})));
  const cards = document.createDocumentFragment();
  for (const item of matches) {
    const card = make("div","","card");
    card.append(make("p",item.category,"type"),heading(item,false),make("p",item.summary,"summary"),badges(item));
    cards.append(card);
  }
  if (!matches.length) cards.append(make("p","該当する用語がありません。キーワードやタグを変えてください。"));
  listing.replaceChildren(cards);
  el("reset").disabled = !category.value && !query.value && !tag.value && !params.has("all");
}
function filterChanged(replace) {
  const params = new URLSearchParams();
  setParam(params,"q",query.value);
  setParam(params,"category",category.value);
  setParam(params,"tag",tag.value);
  if (replace) history.replaceState(null,"",hash(params));
  else history.pushState(null,"",hash(params));
  render();
}
async function init() {
  const response = await fetch("catalog.json");
  if (!response.ok) throw Error(response.status);
  data = await response.json();
  byId = new Map(data.entries.map(e => [e.id,e]));
  searchIndex = new Map(data.entries.map(e => [e.id,normalize([e.name,e.category,e.summary,...e.sections,...e.aliases,...e.tags.map(t=>data.tags[t].label)].join(" "))]));
  for (const name of new Set([...data.entries.map(e=>e.category),"状態効果"])) category.add(new Option(name,name));
  const usedTags = new Set(data.entries.flatMap(entry => entry.tags));
  for (const name of Object.keys(data.groups)) {
    const group = document.createElement("optgroup");
    group.label = name;
    for (const [id,def] of Object.entries(data.tags)) if (def.group===name && usedTags.has(id)) group.append(new Option(def.label,id));
    if (group.childElementCount) tag.append(group);
  }
  filters.addEventListener("submit",event=>event.preventDefault());
  query.addEventListener("input",event=>{if (!event.isComposing) filterChanged(true);});
  query.addEventListener("compositionend",()=>filterChanged(true));
  for (const select of [category,tag]) select.addEventListener("change",()=>filterChanged(false));
  el("reset").addEventListener("click",()=>{
    history.pushState(null,"",location.pathname+location.search);
    render();
    query.focus();
  });
  window.addEventListener("hashchange",render);
  render();
}
init().catch(()=>{statusLine.textContent="用語を読み込めませんでした。ページを再読み込みしてください。";});
