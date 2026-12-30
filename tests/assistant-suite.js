/* Bebo Cut — assistant parser + action suite. Runs in node, no browser:
     node tests/assistant-suite.js
   Every verb the assistant claims must have a case here, so a change to the
   parser cannot silently take a verb away. */
'use strict';
const path = require('path');

function el() {
  return { style: {}, classList: { add() {}, remove() {}, toggle() {} }, children: [],
    appendChild(c) { this.children.push(c); return c; }, addEventListener() {}, setAttribute() {},
    textContent: '', innerHTML: '', options: [], value: '', focus() {} };
}
global.document = { documentElement: { lang: 'ar' }, readyState: 'loading', addEventListener() {},
  createElement() { return el(); }, getElementById() { return null; },
  head: { appendChild() {} }, body: { appendChild() {} }, querySelector() { return null; }, querySelectorAll() { return []; } };
global.window = global;
global.setTimeout = () => {};
require(path.join(__dirname, '..', 'assistant.js'));
const A = window.BeboAssistant;

let failures = 0;
function eq(label, got, want) {
  if (got !== want) { failures += 1; console.log('FAIL ' + label + ': expected ' + want + ', got ' + got); }
}

/* ---------- 1. parser ---------- */
const PARSE = [
  ['ضيف نص مرحبا بيكو', 'addText'], ['أضف نص جرب بيكو كت', 'addText'], ['اكتب نص جرب بيكو كت', 'addText'],
  ['اكتب', 'addText'], ['ضيف نص', 'addText'], ['add text hello world', 'addText'], ['انشئ نص تجربة', 'addText'],
  ['ضيف عنوان مرحبا', 'addText'], ['أضف عنوان للفيديو', 'addText'], ['اكتب مرحبا', 'addText'],
  ['امسح آخر مقطع', 'delete'], ['احذف اخر كليب', 'delete'], ['delete last clip', 'delete'],
  ['اقصر 4 ثواني', 'trim'], ['اقصر المشروع على 20 ثانية', 'trim'], ['خلي المدة ٣٠ ثانية', 'trim'],
  ['خلي الفيديو 20 ثانية', 'trim'], ['trim to 15 seconds', 'trim'], ['اقصر الفيديو', 'trim'],
  ['سرعة 1.5', 'speed'], ['سرّع الفيديو 2', 'speed'], ['بطئ الفيديو', 'speed'], ['speed 2', 'speed'],
  ['الصوت 70', 'volume'], ['الصوت ٥٠', 'volume'], ['volume 30', 'volume'], ['خلي الصوت نص', 'volume'],
  ['اكتم الصوت', 'mute'], ['mute', 'mute'], ['من غير صوت', 'mute'], ['شيل الصوت', 'mute'],
  ['خليه ريلز', 'aspect'], ['ريلز', 'aspect'], ['ستوري', 'aspect'], ['9:16', 'aspect'], ['16:9', 'aspect'],
  ['1:1', 'aspect'], ['مربع', 'aspect'], ['خليه عمودي', 'aspect'], ['المقاس', 'aspect'], ['خليه 9x16', 'aspect'],
  ['اقطع الصمت', 'cutSilence'], ['شيل الصمت', 'cutSilence'], ['cut silence', 'cutSilence'],
  ['افتح مكتبة الموسيقى', 'library'], ['المكتبة', 'library'], ['open the music library', 'library'],
  ['مكتبة الصور', 'library'], ['مكتبة المؤثرات', 'library'], ['stock music', 'library'],
  ['فلتر سينمائي', 'filter'], ['حط فلتر دافي', 'filter'], ['ابيض واسود', 'filter'], ['شيل الفلتر', 'filter'],
  ['filter warm', 'filter'], ['خليه حيوي', 'filter'],
  ['صدّر بجودة عالية', 'quality'], ['جودة متوسطة', 'quality'], ['export high quality', 'quality'], ['جودة', 'quality'],
  ['صوّت النص', 'voice'], ['صوت من النص', 'voice'], ['voice over', 'voice'],
  ['صدّر', 'export'], ['تصدير الفيديو', 'export'], ['export', 'export'],
  ['تراجع', 'undo'], ['undo', 'undo'], ['إعادة', 'redo'], ['redo', 'redo'],
  ['مساعدة', 'help'], ['help', 'help'], ['الاوامر', 'help'],
  ['اعطني فلوس', null], ['اعمل لي فيديو حلو', null], ['اعملي مونتاج', null], ['', 'empty'],
];
PARSE.forEach(([input, want]) => eq('parse ' + JSON.stringify(input), A.parse(input), want));

/* ---------- 2. actions against a fake editor ---------- */
let calls = [];
let clips = [];
let sel = null;
const mk = (type, start, dur, extra) => Object.assign({ id: type + start, type, start, dur, speed: 1, volume: 1, muted: false }, extra || {});
const dur = () => clips.reduce((m, c) => Math.max(m, c.start + (c.dur || 0)), 0);
function reset() { calls = []; clips = [mk('video', 0, 10), mk('text', 2, 3)]; sel = null; }

window.BeboAPI = {
  ready: () => true, lang: () => 'ar',
  project: () => ({ clips, tracks: [], assets: [], settings: { width: 1920, height: 1080 } }),
  selection: () => sel, byId: (id) => clips.find((c) => c.id === id) || null,
  duration: dur, clipEnd: (c) => c.start + (c.dur || 0),
  canUndo: () => true, canRedo: () => true,
  undo: () => calls.push('undo'), redo: () => calls.push('redo'),
  addText: (t) => { const c = mk('text', 3, 3); c.text = t; clips.push(c); calls.push('addText:' + t); return c; },
  deleteClip: (id) => { clips = clips.filter((c) => c.id !== id); calls.push('deleteClip:' + id); },
  lastClip: () => clips.slice().sort((a, b) => (b.start + (b.dur || 0)) - (a.start + (a.dur || 0)))[0] || null,
  trimTo: (s) => { clips = clips.filter((c) => c.start < s); clips.forEach((c) => { if (c.start + (c.dur || 0) > s) c.dur = s - c.start; }); calls.push('trimTo:' + s); return { ok: true, removed: 0, short: clips.length, duration: dur(), secs: s }; },
  setSpeed: (v) => { calls.push('setSpeed:' + v); return { count: 1, selected: false }; },
  setVolume: (v) => { calls.push('setVolume:' + v); return { count: 1, selected: false }; },
  setMuted: (v) => { calls.push('setMuted:' + v); return { count: 1, selected: false }; },
  setFilter: (f) => { calls.push('setFilter:' + f); return { count: 1, selected: false }; },
  setQuality: (q) => { calls.push('setQuality:' + q); return q; },
  setAspect: (w, h) => { calls.push('setAspect:' + w + 'x' + h); return { ok: true }; },
  openExport: () => calls.push('openExport'),
  openStock: (tab) => { calls.push('openStock:' + tab); return true; },
  audioTargets: () => ({ clips: clips.filter((c) => c.type === 'video' || c.type === 'audio'), selected: false }),
  cutSilence: async () => { calls.push('cutSilence'); return { ok: true, count: 3, secs: 2.5, duration: 7.5 }; },
};

window.BeboVoice = { open: () => calls.push('voice') };

const ACTIONS = [
  ['ضيف نص مرحبا بيكو', 'addText:مرحبا بيكو'],
  ['اقصر المشروع على 5 ثواني', 'trimTo:5'],
  ['سرعة 1.5', 'setSpeed:1.5'],
  ['الصوت 70', 'setVolume:0.7'],
  ['اكتم الصوت', 'setMuted:true'],
  ['خليه ريلز', 'setAspect:1080x1920'],
  ['فلتر سينمائي', 'setFilter:cinematic'],
  ['ابيض واسود', 'setFilter:mono'],
  ['صدّر بجودة متوسطة', 'setQuality:medium'],
  ['افتح مكتبة الموسيقى', 'openStock:music'],
  ['صوّت النص', 'voice'],
  ['صدّر', 'openExport'],
  ['تراجع', 'undo'],
  ['إعادة', 'redo'],
  ['اقطع الصمت', 'cutSilence'],
  ['امسح آخر مقطع', 'deleteClip:video0'],
];

(async () => {
  for (const [input, want] of ACTIONS) {
    reset();
    const reply = await A.ask(input);
    const got = calls.join(',');
    if (!got.includes(want)) { failures += 1; console.log('FAIL action ' + JSON.stringify(input) + ': expected ' + want + ', calls ' + got + ', reply ' + reply); }
  }
  reset();
  const unknown = await A.ask('اعطني فلوس');
  if (!unknown.includes('مش فاهم الطلب')) { failures += 1; console.log('FAIL: an unrecognised request must answer "مش فاهم الطلب"'); }
  const help = await A.ask('مساعدة');
  if (!help || help.length < 100) { failures += 1; console.log('FAIL: help reply too short'); }

  console.log(failures ? ('FAILED: ' + failures) : ('OK: ' + PARSE.length + ' parse cases + ' + ACTIONS.length + ' actions'));
  process.exit(failures ? 1 : 0);
})();
