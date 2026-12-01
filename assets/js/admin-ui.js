/* admin-ui.js : 학년 관리자 페이지 화면 (입력하면 바로 저장됩니다) */
(function () {
  'use strict';
  try { GP.getCol('app_config').catch(() => {}); GP.getCol('data_basic').catch(() => {}); } catch (e) {}   // 화면을 그리기 전에 필요한 자료를 미리 요청(모바일 로딩 단축)
  const { str, num, ymd, appDate, toDate, natural } = GP;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const BTN = 'px-4 py-2 rounded-lg text-sm font-semibold';
  const BTN_P = BTN + ' bg-indigo-600 text-white hover:bg-indigo-700';
  const BTN_G = BTN + ' bg-slate-100 text-slate-700 hover:bg-slate-200';
  const INP = 'border rounded-lg px-3 py-1.5 text-sm bg-white';
  const CARD = 'bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-3';
  const SUBBOX = 'rounded-xl border border-slate-200 p-3 space-y-3';   // 흰 상자 안의 작은 구역
  const DAYS5 = [['Mon', '월'], ['Tue', '화'], ['Wed', '수'], ['Thu', '목'], ['Fri', '금']];
  const PALETTE = ['#CFE2F3', '#FCE5CD', '#D9EAD3', '#FFFEB5', '#E4D7F5'];
  const view = $('view');

  function toast(msg, bad) {
    const t = $('toast'); t.textContent = msg; t.className = 'fixed bottom-5 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg text-sm text-white shadow-lg z-50 ' + (bad ? 'bg-red-600' : 'bg-slate-800');
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = 'hidden'; }, 1800);
  }
  async function guard(fn, okMsg) { try { await fn(); if (okMsg) toast(okMsg); } catch (e) { console.error(e); toast('실패: ' + e.message, true); } }
  // 입력하면 바로 저장: 저장 요청을 한 줄로 세워 순서대로 처리합니다.
  let queue = Promise.resolve();
  function autosave(fn, msg) { queue = queue.then(fn).then(() => toast(msg || '저장되었습니다.')).catch((e) => { console.error(e); toast('저장 실패: ' + e.message, true); }); return queue; }
  // 화면을 다시 그리는 도중 blur/change 이벤트가 겹쳐 다시 그리기가 중첩되는 것을 막습니다.
  const guardDraw = (fn) => { let busy = false; return () => { if (busy) return; busy = true; try { fn(); } finally { busy = false; } }; };
  const notifyMeta = () => { try { parent.postMessage('gp-meta-changed', '*'); } catch (e) { /* 단독 실행 */ } };
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  // 공간에 입력된 시간표 목록을 보여 주고, 고른 것만 삭제합니다. (삭제한 건수를 돌려줍니다. 취소하면 0)
  function spaceDataDialog(place, rows, title) {
    return new Promise((resolve) => {
      const kindName = (c) => (c === 'data_gym_timetable' ? '체육 공간' : '특별실');
      const wrap = document.createElement('div'); wrap.className = 'fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50';
      wrap.innerHTML = '<div class="bg-white rounded-2xl p-5 w-full max-w-lg space-y-3 max-h-[90vh] flex flex-col"><h3 class="font-bold text-lg">' + esc(title || ('‘' + place + '’ 공간에 입력된 시간표')) + '</h3>' +
        '<p class="text-sm text-slate-500">삭제하지 않고 남긴 데이터는 월간·반별 시간표에 계속 표시됩니다. 지울 항목을 선택하세요.</p>' +
        '<label class="text-sm font-semibold flex items-center gap-2"><input type="checkbox" id="sdAll" checked> 전체 선택 <span class="font-normal text-slate-400" id="sdCnt"></span></label>' +
        '<div class="border rounded-lg overflow-auto flex-1 divide-y text-sm">' + rows.map((r, i) => '<label class="flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50"><input type="checkbox" class="sdi" data-i="' + i + '" checked><span class="w-28 whitespace-nowrap">' + esc(r.date) + '</span><span class="w-16">' + esc(r.period) + '</span><span class="flex-1">' + esc(r.cls) + (/^\d+$/.test(r.cls) ? '반' : '') + '</span><span class="text-xs text-slate-400">' + kindName(r.col) + '</span></label>').join('') + '</div>' +
        '<div class="flex justify-end gap-2"><button id="sdKeep" class="px-4 py-2 rounded-lg bg-slate-100 text-sm font-semibold">남겨 두기</button><button id="sdDel" class="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold">선택 삭제</button></div></div>';
      document.body.appendChild(wrap);
      const boxes = () => [...wrap.querySelectorAll('.sdi')];
      const upd = () => { const n = boxes().filter((b) => b.checked).length; wrap.querySelector('#sdCnt').textContent = '(' + n + '/' + rows.length + '건)'; wrap.querySelector('#sdDel').disabled = !n; wrap.querySelector('#sdDel').style.opacity = n ? 1 : .4; };
      wrap.querySelector('#sdAll').onchange = (e) => { boxes().forEach((b) => { b.checked = e.target.checked; }); upd(); };
      boxes().forEach((b) => { b.onchange = upd; }); upd();
      const done = (n) => { wrap.remove(); resolve(n); };
      wrap.querySelector('#sdKeep').onclick = () => done(0);
      wrap.querySelector('#sdDel').onclick = async () => {
        const sel = boxes().filter((b) => b.checked).map((b) => rows[+b.dataset.i]);
        try { await GP.deleteSpaceRows(sel); toast(sel.length + '건을 삭제했습니다.'); done(sel.length); } catch (e) { toast('삭제 실패: ' + e.message, true); }
      };
    });
  }

  // ================================================================ 로그인 (페이지에 들어올 때마다 비밀번호를 묻습니다)
  let tries = 0, lockUntil = 0;
  async function tryLogin() {
    const err = $('pwErr');
    if (Date.now() < lockUntil) { err.textContent = '여러 번 틀려 ' + Math.ceil((lockUntil - Date.now()) / 1000) + '초 뒤에 다시 입력할 수 있습니다.'; err.classList.remove('hidden'); return; }
    const r = await GP.login('admin', $('pw').value); $('pw').value = '';
    if (r.success) { tries = 0; start(); return; }
    if (++tries >= 5) { tries = 0; lockUntil = Date.now() + 30000; }
    err.textContent = r.message || '비밀번호가 일치하지 않습니다.'; err.classList.remove('hidden');
  }
  $('login').onclick = tryLogin; $('pw').onkeydown = (e) => { if (e.key === 'Enter') tryLogin(); };
  $('lock').onclick = () => { GP.logout().then(() => location.reload()); };

  { const st = document.createElement('style'); st.textContent = 'input.no-spin::-webkit-outer-spin-button,input.no-spin::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}input.no-spin{-moz-appearance:textfield}'; document.head.appendChild(st); }
  const TABS = [['year', '학년도 설정'], ['time', '시간표 설정'], ['basic', '학년 기초 설정'], ['space', '공간 개방 설정'], ['assign', '시간표 배정'], ['budget', '예산 설정'], ['data', '비밀번호/데이터 관리'], ['banjung', '반배정']];
  let tab = 'year';
  const TABS_KEYS = TABS.map((t) => t[0]);
  // 예산 페이지에서 비밀번호를 확인하고 넘어온 경우에는 다시 묻지 않습니다.
  try { const jump = sessionStorage.getItem('gp_admin_open'); if (jump) { sessionStorage.removeItem('gp_admin_open'); if (TABS_KEYS.indexOf(jump) >= 0) tab = jump; if (GP.hasLevel('admin')) setTimeout(() => start(), 0); } } catch (e) { /* 무시 */ }
  // 다른 페이지에서 특정 부분으로 바로 가기 (예: 전담 시간표 페이지의 톱니 → 전담 시간표 일괄 업로드)
  try { const to = sessionStorage.getItem('gp_admin_scroll'); if (to) { sessionStorage.removeItem('gp_admin_scroll'); let n = 0; const t = setInterval(() => { const el = document.getElementById(to); if (el || ++n > 50) { clearInterval(t); if (el) { const box = el.closest('.border.rounded-xl') || el; box.scrollIntoView({ behavior: 'smooth', block: 'center' }); box.style.transition = 'box-shadow .3s'; box.style.boxShadow = '0 0 0 3px #5f88f3'; setTimeout(() => { box.style.boxShadow = ''; }, 2500); } } }, 100); } } catch (e) { /* 무시 */ }
  async function start() {
    // 학년을 바꾸고 다시 연 경우: 그 학년의 학년도를 지금 학년도에 맞춤(이전 학년도 자료는 보관)
    try { const ny = sessionStorage.getItem('gp_need_year'); if (ny) { sessionStorage.removeItem('gp_need_year'); busy(true, '학년도를 맞추는 중...'); try { await APP.setYear(parseInt(ny, 10)); notifyMeta(); } finally { busy(false); } } } catch (e) { console.error(e); }
    startTab();
  }
  function startTab() {
    if (!window.__migTried) { window.__migTried = true; APP.migrateYearTags().then((ch) => { if (ch) toast('이전 학년도 데이터를 정리했습니다. 다른 페이지는 새로고침하면 반영됩니다.'); }).catch((e) => console.warn('학년도 표시 정리 보류', e)); }
    $('gate').classList.add('hidden'); $('app').classList.remove('hidden');
    $('tabs').innerHTML = TABS.map(([k, l]) => '<button data-t="' + k + '" class="px-4 py-2 text-sm font-semibold rounded-t-lg border-b-2 ' + (k === tab ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800') + '">' + l + '</button>').join('');
    $('tabs').querySelectorAll('button').forEach((b) => b.onclick = () => { tab = b.dataset.t; start(); });
    const go = ({ year: () => renderBasic('year'), time: renderTime, basic: () => renderBasic('basic'), assign: () => window.GPAssign.render(view, { toast, esc, BTN, BTN_P, BTN_G, INP, CARD }), space: renderSpace, budget: renderBudget, data: renderData, banjung: () => window.BJ.renderAdmin(view, { toast, esc, BTN, BTN_P, BTN_G, INP, CARD }) })[tab];
    const fail = (e) => { console.error(e); view.innerHTML = '<div class="' + CARD + ' border-red-200"><p class="text-red-700 font-semibold">불러오지 못했습니다.</p><p class="text-sm text-slate-500 break-all">' + esc(String((e && e.message) || e).slice(0, 300)) + '</p><button id="retry" class="' + BTN_P + '">다시 시도</button></div>'; $('retry').onclick = () => { GP.fresh(); start(); }; };
    let done = false; Promise.resolve().then(go).then(() => { done = true; }, (e) => { done = true; fail(e); });
    setTimeout(() => { if (!done && /불러오는 중/.test(view.textContent)) { const m = document.createElement('p'); m.className = 'text-xs text-amber-600 mt-2'; m.innerHTML = '오래 걸리고 있습니다. 인터넷 연결을 확인하거나 <button class="underline" id="slowRetry">다시 시도</button>를 눌러 주세요.'; view.appendChild(m); $('slowRetry').onclick = () => { GP.fresh(); start(); }; } }, 8000);
  }

  // ================================================================ 1) 시간표 설정
  async function renderTime() {
    view.innerHTML = '<p class="text-slate-400">불러오는 중...</p>';
    let subs = (await GP.getSubjectConfig()).map((s) => ({ name: s.name, hours: s.hours, h1: s.hoursSem1, h2: s.hoursSem2, special: s.special, stored: s.stored }));
    const blank = (v) => (v === '' || v === null || v === undefined ? '' : num(v));
    const saveSubs = () => autosave(async () => {
      const list = subs.map((s) => ({ ...s, name: s.name.trim() })).filter((s) => s.name);
      if (new Set(list.map((s) => s.name)).size !== list.length) throw new Error('중복된 과목명이 있습니다.');
      await GP.writeList('list_sub', list.map((s) => ({ value: s.name, extra: { list_sub_hours: blank(s.hours), list_sub_hours_sem1: blank(s.h1), list_sub_hours_sem2: blank(s.h2), list_sub_special: !!s.special } })));
    });
    const sum = () => subs.reduce((a, s) => a + num(s.hours), 0);
    const draw = guardDraw(() => {
      const numIn = (i, k, v, ph) => '<input data-i="' + i + '" data-k="' + k + '" type="number" min="0" value="' + esc(v) + '" placeholder="' + ph + '" class="' + INP + ' w-full text-center">';
      // 넓은 화면: 왼쪽 과목/시수/전담 설정, 오른쪽 시간표 일괄 업로드 (좁은 화면은 위아래)
      view.innerHTML = '<style>.gp-time2{display:grid;gap:1.5rem;grid-template-columns:minmax(0,1fr);align-items:start}.gp-time2>.gp-bulkcard{margin-top:0}@media (min-width:1024px){.gp-time2{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr)}.gp-time2 .gp-bulk3{grid-template-columns:minmax(0,1fr) !important;gap:.75rem}}</style><div class="gp-time2"><div class="' + CARD + '"><h2 class="font-bold text-lg">과목 / 시수 / 전담 설정 <span class="text-xs font-normal text-slate-400">입력하면 바로 저장됩니다</span></h2>' +
        '<div class="overflow-x-auto"><table class="w-full text-sm" style="min-width:540px"><thead><tr class="text-slate-500"><th class="w-6"></th><th class="text-left p-1">과목</th><th class="p-1 w-24">주당 시수</th><th class="p-1 w-28">1학기 총시수</th><th class="p-1 w-28">2학기 총시수</th><th class="p-1 w-14">전담</th><th class="w-8"></th></tr></thead><tbody id="subBody">' +
        subs.map((s, i) => '<tr class="subrow" data-si="' + i + '"><td class="p-1 text-center"><span class="sgrip dnd-handle text-slate-400 text-lg leading-none" title="끌어서 순서 바꾸기">⠿</span></td><td class="p-1"><input data-i="' + i + '" data-k="name" value="' + esc(s.name) + '" class="' + INP + ' w-full" style="min-width:104px"></td>' +
          '<td class="p-1">' + numIn(i, 'hours', s.hours, '') + '</td><td class="p-1">' + numIn(i, 'h1', s.h1, '') + '</td><td class="p-1">' + numIn(i, 'h2', s.h2, '') + '</td>' +
          '<td class="p-1 text-center"><input data-i="' + i + '" data-k="special" type="checkbox" ' + (s.special ? 'checked' : '') + ' class="w-4 h-4"></td>' +
          '<td class="p-1"><button data-del="' + i + '" class="text-slate-400 hover:text-red-600">✕</button></td></tr>').join('') +
        '</tbody></table></div><div class="flex items-center justify-between"><button id="addSub" class="' + BTN_G + '">+ 과목 추가</button>' +
        '<span class="text-sm text-slate-500">주당 시수 합계 <b id="hsum">' + sum() + '</b></span></div></div>' +
        bulkHtml() + '</div>';
      view.querySelectorAll('[data-k]').forEach((el) => el.onchange = () => {
        const s = subs[+el.dataset.i], k = el.dataset.k; s[k] = el.type === 'checkbox' ? el.checked : el.value; if (k === 'hours') $('hsum').textContent = sum(); saveSubs();
      });
      view.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => { subs.splice(+b.dataset.del, 1); draw(); saveSubs(); });
      $('addSub').onclick = () => { subs.push({ name: '', hours: '', h1: '', h2: '', special: false }); draw(); view.querySelectorAll('[data-k="name"]')[subs.length - 1].focus(); };
      // 과목 순서: 왼쪽 ⠿ 를 잡고 끌어서 바꿉니다(마우스·터치). 이 순서가 전담 시간표 탭 순서 등에 쓰입니다.
      DnD.bind($('subBody'), { handle: '.sgrip', item: '.subrow', drop: '.subrow', axis: 'y', onDrop: (el, tgt, after) => {
        if (!tgt) return; const from = +el.dataset.si; let dest = +tgt.dataset.si + (after ? 1 : 0); const [m] = subs.splice(from, 1); if (from < dest) dest--; subs.splice(dest, 0, m); draw(); saveSubs();
      } });
      bindBulk();
    });
    draw();
    if (subs.some((s) => !s.stored && s.hours !== '')) saveSubs();   // 기본 시수를 처음 한 번 저장해 둡니다.
  }


  // ---------------- 시간표 일괄 업로드: 전담 시간표 · 체육 공간(admin-bulktt.js) · 강좌 일정(admin-bulktt.js) ----------------
  const bulkHtml = () => '<div class="' + CARD + ' gp-bulkcard"><h2 class="font-bold text-lg">시간표 일괄 업로드 <span class="text-xs font-normal text-slate-400">양식을 내려받아 고친 뒤 올리면 한꺼번에 등록됩니다</span></h2>' +
    '<style>.gp-bulk3{display:grid;gap:1.25rem;grid-template-columns:minmax(0,1fr)}.gp-bulk3>div{display:flex;flex-direction:column}.gp-bulk3>div>.flex-wrap{margin-top:auto;padding-top:.25rem}@media (min-width:1024px){.gp-bulk3{grid-template-columns:repeat(3,minmax(0,1fr))}}@media (min-width:640px) and (max-width:1023px){.gp-bulk3{grid-template-columns:repeat(2,minmax(0,1fr))}}</style><div class="gp-bulk3">' +
    '<div class="space-y-2 border rounded-xl p-4"><h3 class="font-semibold">전담 시간표</h3>' +
    '<p class="text-sm text-slate-500">전담 시간표 페이지와 같은 모양의 엑셀(.xlsx)입니다. 전담(과목·담당학급)·학기마다 시트가 하나씩 있고, 양식은 비어 있습니다. 칸에 학급 번호(예: 3 · 3반 · 과(6-3))를 적으면 등록되고, 비워 둔 칸은 지금 등록된 내용을 그대로 둡니다. 시트 이름과 표 모양은 바꾸지 마세요.</p>' +
    '<div class="flex flex-wrap gap-1"><button type="button" data-gpi="upload" data-tip="데이터 업로드" onclick="this.nextElementSibling.click()"></button><input id="spUp" type="file" accept=".xlsx" class="hidden"><button id="spTpl" type="button" data-gpi="template" data-tip="업로드 양식 다운"></button></div></div>' +
    '<div id="bulkGym" class="space-y-2 border rounded-xl p-4"></div><div id="bulkAdd" class="space-y-2 border rounded-xl p-4"></div>' +
    '</div></div>';
  const saveXlsx = (sheets, fileName) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(XlsxLite.toBlob(sheets)); a.download = fileName; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  // 시트 이름: 과목(담당학급들)_학기  예) 과학(1,2반)_1학기  — 교사 이름은 바뀔 수 있으므로 쓰지 않습니다. (엑셀 시트 이름은 31자까지)
  const clean = (t) => String(t).replace(/[\[\]:*?\/\\]/g, ' ').trim();
  const sheetPlan = (data) => {
    const used = new Set(), plan = [];
    Object.keys(data).forEach((label) => [1, 2].forEach((n) => {
      const d = data[label]['sem' + n]; if (!d || !(d.options || []).length) return;   // 그 학기에 담당 학급이 없으면 시트도 없음
      const ops = d.options.filter(Boolean).slice().sort((a, b) => (parseInt(a, 10) || 999) - (parseInt(b, 10) || 999)), cls = ops.join(','), tail = '(' + cls + (/^\d+$/.test(ops[ops.length - 1] || '') ? '반' : '') + ')_' + n + '학기';
      let subj = clean(data[label].subject || label.replace(/\(.*$/, '')); const room = 31 - tail.length; if (room < subj.length) subj = subj.slice(0, Math.max(1, room));
      let name = subj + tail, k = 2; while (used.has(name)) { const suf = '-' + k++; name = (subj + tail).slice(0, 31 - suf.length) + suf; }
      used.add(name); plan.push({ name, label, n, d });
    }));
    return plan;
  };
  const cellOf = (sh, r, c) => { const x = sh.cells[r + ',' + c]; return x ? String(x.v).trim() : ''; };
  const specialData = async () => { const r = JSON.parse(await GP.SERVER.getAllTimetableData()); if (!r.success) throw new Error(r.error || '전담 시간표를 불러오지 못했습니다.'); return r.data || {}; };
  function bindBulk() {
    if (!$('spTpl')) return;
    $('spTpl').onclick = () => guard(async () => { saveXlsx(await spSheets(false), '전담시간표_양식.xlsx'); toast('양식을 내려받았습니다.'); });
    bindBulkRest();
  }
  // 전담 시간표 업로드 양식(전담·학기마다 페이지 모양 시트). filled 이면 지금 입력된 학급을 칸에 채움(데이터 다운로드용, 예시·사용법 시트 없음)
  async function spSheets(filled) {
      const data = await specialData(); const labels = Object.keys(data); if (!labels.length) throw new Error('등록된 전담교사가 없습니다. 학년 기초 설정에서 전담교사를 먼저 등록하세요.');
      const sheets = []; const days = ['월', '화', '수', '목', '금'];
      sheetPlan(data).forEach((pl) => {
        const d = pl.d, n = pl.n, label = pl.label; const np = d.np || 6; const merges = [];
        const head1 = [{ v: d.title, s: 'title' }]; const head2 = [{ v: '', s: 'header' }, { v: '', s: 'header' }]; const head3 = [{ v: '주', s: 'header' }, { v: '기간', s: 'header' }];
        days.forEach((dn, i) => { for (let p = 0; p < np; p++) { head2.push({ v: p === 0 ? dn + '요일' : '', s: 'header' }); head3.push({ v: (d.names && d.names[p]) || p + 1, s: 'header' }); } merges.push(XlsxLite.colName(2 + i * np) + '2:' + XlsxLite.colName(2 + i * np + np - 1) + '2'); });
        const body = d.bottom.map((row) => row.map((v, ci) => ({ v: ci < 2 || filled ? v : '', s: 'center' })));   // 양식에는 주·기간만 채우고 입력 칸은 비워 둡니다
        sheets.push({ name: pl.name, widths: [6, 14].concat(Array(5 * np).fill(5)), freezeRow: 3, merges, rows: [head1, head2, head3].concat(body) });
        if (!filled && !sheets.some((x) => x.name === '작성 예시')) {   // 첫 시트 모양 그대로 몇 칸을 채운 예시 (올릴 때 이 시트는 읽지 않음)
          const o = d.options.filter(Boolean), c1 = o[0] || '1', c2 = o[1] || c1, num = (x) => (/^\d+$/.test(x) ? x : '');
          const ex = body.slice(0, Math.min(4, body.length)).map((row, w) => row.map((cell, ci) => {
            if (ci < 2) return cell; const p = (ci - 2) % np, day = Math.floor((ci - 2) / np);
            const v = day === 0 && p === 1 ? c1 : day === 0 && p === 2 ? c1 + (num(c1) ? '반' : '') : day === 1 && p === 0 && num(c2) ? (pl.d.title.match(/\d학기 (\S)/) || [])[1] + '(6-' + c2 + ')' : day === 1 && p === 0 ? c2 : '';
            return { v: w === 0 ? '' : v, s: 'center' };
          }));
          sheets.push({ name: '작성 예시', widths: [6, 14].concat(Array(5 * np).fill(5)), freezeRow: 3, merges, rows: [[{ v: '작성 예시 — 이 시트는 올릴 때 읽지 않습니다. 칸에 학급 번호(' + c1 + '), ' + c1 + (num(c1) ? '반' : '') + ', 과(6-' + (num(c2) || '1') + ') 처럼 적으면 됩니다. 빈 칸은 기존 내용을 그대로 둡니다.', s: 'title' }], head2, head3].concat(ex) });
        }
      });
      { const i = sheets.findIndex((x) => x.name === '작성 예시'); if (i > 0) sheets.push(sheets.splice(i, 1)[0]); }   // 예시 시트는 맨 뒤로
      if (!filled) sheets.push({ name: '사용법', widths: [90], rows: [[{ v: '사용법', s: 'title' }], ['전담(과목·담당학급)·학기마다 시트가 하나씩 있고 시트 이름은 과목(담당학급반)_학기 형식입니다(예: 과학(1,2반)_1학기). 시트 이름과 위 3줄(제목·요일·교시 번호), 주·기간 열은 바꾸지 마세요.'], ['칸에 학급 번호(예: 3, 3반, 과(6-3))를 적으면 그 교시에 등록됩니다. 비워 둔 칸은 지금 등록된 내용을 그대로 둡니다(지우려면 전담 시간표 페이지에서 지우세요).'], ['시수가 비어 있어도 상관없습니다. 학급이 담당 학급이 아니거나 잘못된 값이면 올릴 때 알려 드립니다.'], ['저장한 뒤 학년 관리자 > 시간표 설정 > 전담 시간표 > 엑셀 업로드로 올리세요.']].map((r) => r.map((c) => (typeof c === 'string' ? { v: c, s: 'text' } : c))) });
      return sheets;
  }
  function bindBulkRest() {
    // 칸에 '과(6-1)' · '(6-1)' · '6-1' · '1반' 처럼 적어도 학급 번호('1')로 바꿔 읽습니다.
    const classFromCell = (raw) => { let v = String(raw === undefined || raw === null ? '' : raw).trim(), m;
      if ((m = /\(\s*\d+\s*[-－–]\s*(\d+)\s*\)\s*$/.exec(v)) || (m = /^\d+\s*[-－–]\s*(\d+)$/.exec(v))) return m[1];
      return v.replace(/반$/, '').trim(); };
    $('spUp').onchange = (ev) => guard(async () => {
      const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
      const parsed = await ExtViewer.parseXlsx(new Uint8Array(await f.arrayBuffer())); const data = await specialData();
      const byName = {}; sheetPlan(data).forEach((pl) => { byName[pl.name] = pl; });
      const list = [], bad = [], summary = [], skipped = [];
      parsed.forEach((sh) => {
        const t = byName[sh.name]; if (!t) { if (sh.name !== '사용법' && sh.name !== '작성 예시') skipped.push(sh.name); return; } const np = t.d.np || 6; let hr = -1;
        for (let r = 0; r < Math.min(sh.rows, 8); r++) if (cellOf(sh, r, 0) === '주' && cellOf(sh, r, 1) === '기간') { hr = r; break; }
        if (hr < 0) { bad.push(sh.name + ': 표 머리글(주·기간)을 찾지 못했습니다.'); return; }
        const ncols = sh.cols - 2; if (ncols !== 5 * np) { bad.push(sh.name + ': 교시 수가 맞지 않습니다. (현재 설정 ' + np + '교시 — 양식을 다시 내려받으세요)'); return; }
        let changed = 0;
        t.d.bottom.forEach((row, w) => {
          const r = hr + 1 + w; if (r >= sh.rows) return;
          for (let c = 2; c < 2 + 5 * np; c++) {
            let v = classFromCell(cellOf(sh, r, c)); const cur = String(row[c] === undefined || row[c] === null ? '' : row[c]);
            if (!v || v === cur) continue;   // 빈 칸은 기존 내용을 그대로 둠
            if (v && t.d.options.indexOf(v) < 0) { bad.push(sh.name + ' ' + (r + 1) + '행 ' + XlsxLite.colName(c) + '열: "' + v + '" 은(는) 담당 학급(' + t.d.options.join(',') + ')이 아닙니다.'); continue; }
            list.push({ sheetName: t.label, semester: t.n, r: w, c, value: v }); changed++;
          }
        });
        summary.push(t.label + ' ' + t.n + '학기 ' + changed + '칸');
      });
      if (!summary.length && !bad.length) throw new Error('올린 파일에서 전담 시간표 시트를 찾지 못했습니다. 시트 이름이 양식(예: 과학(1,2반)_1학기)과 같아야 합니다.' + (skipped.length ? ' (인식 못한 시트: ' + skipped.join(', ') + ')' : ''));
      if (bad.length) { alert('올릴 수 없는 칸이 있습니다. 고친 뒤 다시 올려 주세요.\n\n' + bad.slice(0, 15).join('\n') + (bad.length > 15 ? '\n… 외 ' + (bad.length - 15) + '건' : '')); return; }
      if (!list.length) { toast('바뀐 내용이 없습니다.'); return; }
      if (!confirm('다음 내용으로 전담 시간표를 바꿉니다.\n\n' + summary.join('\n') + (skipped.length ? '\n\n(시트 이름이 맞지 않아 건너뜀: ' + skipped.join(', ') + ')' : '') + '\n\n계속할까요?')) return;
      for (let i = 0; i < list.length; i += 300) { const r = JSON.parse(await GP.SERVER.updateBatchSpecialTimetable(list.slice(i, i + 300))); if (!r.success) throw new Error(r.error || '저장 실패'); }
      toast('전담 시간표 ' + list.length + '칸을 반영했습니다.');
    });

    // ---- 체육 공간 · 강좌 일정 (양식·업로드는 admin-bulktt.js)
    if (window.GPBulkTT) { const hh = { toast, esc, BTN, BTN_P, BTN_G, INP, CARD }; window.GPBulkTT.renderBox($('bulkGym'), 'gym', hh); window.GPBulkTT.renderBox($('bulkAdd'), 'add', hh); }
  }

  // ================================================================ 2) 학년 기초 설정
  function parseCSV(text) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c;
    }
    row.push(cell); rows.push(row); return rows.filter((r) => r.some((x) => x.trim()));
  }
  async function readCsvFile(file) {
    const buf = await file.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^\uFEFF/, ''); } catch (e) { return new TextDecoder('euc-kr').decode(buf); }
  }
  const isHolidayWord = (v) => /^(휴일|y|yes|o|1|true|예|공휴일)$/i.test(str(v).trim());

  // part: 'year' = 학년도 설정 탭(학년도·학기, 교시, 주간시수, 학교 기초 일정), 'basic' = 학년 기초 설정 탭(학급 및 교사)
  // 오래 걸리는 작업 중: 화면 가운데 빙글빙글 + 다른 곳을 누르지 못하게 막음
  function busy(on, msg) {
    if (window.GPI && GPI.busy) return GPI.busy(on, msg || '처리 중...');   // 모든 페이지 같은 모양
    let el = document.getElementById('gp-busy');
    if (!el) {
      el = document.createElement('div'); el.id = 'gp-busy';
      el.style.cssText = 'position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;background:rgba(15,23,42,.28);backdrop-filter:blur(1px)';
      el.innerHTML = '<div style="background:#fff;border-radius:16px;padding:22px 28px;box-shadow:0 10px 30px rgba(0,0,0,.18);display:flex;flex-direction:column;align-items:center;gap:12px;min-width:200px">' +
        '<div style="width:42px;height:42px;border:4px solid #dfe8fd;border-top-color:#4f78f2;border-radius:50%;animation:gpspin .8s linear infinite"></div><div id="gp-busy-msg" style="font-size:0.875rem;font-weight:600;color:#334155"></div></div>';
      const st = document.createElement('style'); st.textContent = '@keyframes gpspin{to{transform:rotate(360deg)}}'; document.head.appendChild(st);
      el.addEventListener('keydown', (e) => e.preventDefault(), true); document.body.appendChild(el);
    }
    el.querySelector('#gp-busy-msg').textContent = msg || '처리 중...'; el.style.display = on ? 'flex' : 'none';
    if (on && document.activeElement) document.activeElement.blur();
  }
  async function renderBasic(part) {
    const $ = (id) => document.getElementById(id) || document.createElement('i');   // 이 탭에 없는 요소는 무시
    view.innerHTML = '<p class="text-slate-400">불러오는 중...</p>';
    let g = await APP.getGeneral();
    const subs = (await GP.getSubjectConfig()).filter((s) => s.special).map((s) => s.name);
    let items = [], sems = {}, editItem = null;
    let times = [], off = new Set(); const SLOT_DAYS = ['월', '화', '수', '목', '금'];
    let saveSlots = () => {}, saveTimes = () => {}, extraOff = [];
    if (part === 'year') {
      times = (await GP.readList('list_time')).map((i) => i.value); if (!times.length) times = [1, 2, 3, 4, 5, 6].map((n) => n + '교시');
      const slotCfg = await GP.getYearCfg('basic_slots', {}); const rawOff = Array.isArray(slotCfg.off) ? slotCfg.off : []; extraOff = []; off = new Set();
      rawOff.forEach((k) => { let m = /^(\d)\|(.+)$/.exec(k), d, nm; if (m) { d = m[1]; nm = m[2]; } else if ((m = /^(\d)_(\d+)$/.exec(k))) { d = m[1]; nm = m[2] + '교시'; } else return; const i = times.indexOf(nm); if (i >= 0) off.add(d + '_' + (i + 1)); else extraOff.push(d + '|' + nm); });   // 꺼 둔 칸: '<요일1~5>_<교시1~>'
      saveSlots = () => autosave(() => GP.setYearCfg('basic_slots', { off: [...off].map((k) => { const [d, r] = k.split('_'); return times[r - 1] ? d + '|' + times[r - 1].trim() : null; }).filter(Boolean).concat(extraOff) }));   // 교시 이름 기준으로 저장
      saveTimes = () => autosave(async () => {
        const list = times.map((t) => t.trim()).filter(Boolean); if (new Set(list).size !== list.length) throw new Error('중복된 교시가 있습니다.');
        await GP.writeList('list_time', list.map((v) => ({ value: v })));
      });
    }
    const slotCard = () => '<div class="' + CARD + '" style="height:100%;box-sizing:border-box"><h2 class="font-bold text-lg">주간시수배정 <span class="text-xs font-normal text-slate-400">체크한 칸에만 기초시간표 과목을 넣을 수 있습니다</span></h2>' +
      '<div class="overflow-x-auto"><table class="w-full text-center border-collapse text-sm" style="table-layout:fixed;min-width:' + (60 + SLOT_DAYS.length * 34) + 'px"><colgroup><col style="width:4.5em"></colgroup><thead><tr><th class="border bg-slate-100 p-1"></th>' +
      SLOT_DAYS.map((d, c) => '<th class="border bg-slate-100 p-1"><button data-sday="' + (c + 1) + '" title="요일 전체 선택/해제" class="font-bold w-full">' + d + '</button></th>').join('') + '</tr></thead><tbody>' +
      times.map((t, r) => '<tr><th class="border bg-slate-50 p-1 text-xs" style="overflow-wrap:anywhere"><button data-sper="' + (r + 1) + '" title="교시 전체 선택/해제" class="font-semibold w-full">' + esc(t) + '</button></th>' +
        SLOT_DAYS.map((d, c) => '<td class="border p-1"><input type="checkbox" class="w-4 h-4" data-slot="' + (c + 1) + '_' + (r + 1) + '" ' + (off.has((c + 1) + '_' + (r + 1)) ? '' : 'checked') + '></td>').join('') + '</tr>').join('') +
      '</tbody></table></div></div>';
    const range = () => APP.yearRange(g.year);
    const rr = () => { const r = range(); return { min: ymd(r.start), max: ymd(r.end) }; };
    const blankHr = (c) => ({ className: c, teacher: '', terms: ['1학기', '2학기'], period: null });
    // 전담교사: 한 장의 카드(과목+담당학급)에 기간별 교사를 여러 명 둘 수 있습니다. 같은 카드의 줄은 같은 gid 를 가집니다.
    const ensureSp = () => {
      const byKey = {}; let n = 0; g.specials.forEach((e) => { if (e.gid) n = Math.max(n, parseInt(String(e.gid).replace(/\D/g, ''), 10) || 0); });
      g.specials.forEach((e) => { if (e.gid) return; const k = str(e.subject) + '|' + (e.classes || []).slice().sort().join(','); if (!byKey[k]) byKey[k] = 'g' + (++n); e.gid = byKey[k]; });
    };
    const spGroups = () => { const ids = []; g.specials.forEach((e) => { if (ids.indexOf(e.gid) < 0) ids.push(e.gid); }); return ids; };
    const ensureHr = () => { ensureSp(); g.homerooms = g.homerooms.filter((e) => g.classNames.indexOf(e.className) >= 0); g.classNames.forEach((c) => { if (!g.homerooms.some((e) => e.className === c)) g.homerooms.push(blankHr(c)); }); };
    const loadYearData = async () => { sems = await APP.getSemesterRows(g.year); items = await APP.listBaseItems(g.year); };

    // ---- 학급·교사 자동 저장
    const rangesOf = (e) => {
      if (e.period && toDate(e.period.start) && toDate(e.period.end)) return [[toDate(e.period.start), toDate(e.period.end)]];
      return (e.terms || []).map((n) => (sems[n] ? [sems[n].start, sems[n].end] : n === '1학기' ? [new Date(g.year, 2, 1), new Date(g.year, 6, 31)] : [new Date(g.year, 7, 1), new Date(g.year + 1, 1, 28)]));
    };
    const overlap = (a, b) => rangesOf(a).some(([s1, e1]) => rangesOf(b).some(([s2, e2]) => s1 <= e2 && s2 <= e1));
    const cleanCopy = () => {   // 저장용 사본: 입력이 덜 끝난 기간은 제외
      const gs = JSON.parse(JSON.stringify(g)); const fix = (e) => { delete e.showPeriod; if (e.period && !(toDate(e.period.start) && toDate(e.period.end))) e.period = null; e.teacher = str(e.teacher).trim(); return e; };
      gs.homerooms = gs.homerooms.map(fix); gs.specials = gs.specials.map(fix); return gs;
    };
    const validate = (gs) => {
      const r = range(); const all = gs.homerooms.concat(gs.specials);
      all.forEach((e) => { if (e.period) { const a = toDate(e.period.start), b = toDate(e.period.end); if (a > b) throw new Error('기간의 종료 날짜가 시작 날짜보다 빠릅니다.'); if (a < r.start || b > r.end) throw new Error('기간이 학년도 범위를 벗어났습니다.'); } });
      const hr = gs.homerooms.filter((e) => e.teacher);
      hr.forEach((e) => { if (!e.period && !(e.terms || []).length) throw new Error(e.teacher + ': 기간(학기)을 선택하세요.'); });
      const sp = gs.specials.filter((e) => e.teacher);
      sp.forEach((e) => { if (!e.period && !(e.terms || []).length) throw new Error(e.teacher + ': 기간(학기)을 선택하세요.'); });
      for (let i = 0; i < sp.length; i++) for (let j = i + 1; j < sp.length; j++) {
        const a = sp[i], b = sp[j]; if (a.gid === b.gid && a.teacher !== b.teacher && overlap(a, b)) throw new Error((a.subject || '전담') + ': 같은 기간에 전담교사가 둘 이상입니다. (' + a.teacher + ', ' + b.teacher + ')');
      }
      for (let i = 0; i < hr.length; i++) for (let j = i + 1; j < hr.length; j++) {
        const a = hr[i], b = hr[j]; if (!overlap(a, b)) continue;
        if (a.teacher === b.teacher && a.className !== b.className) throw new Error(a.teacher + ': 같은 기간에 두 학급(' + a.className + ', ' + b.className + ')의 담임으로 입력되어 있습니다.');
        if (a.className === b.className && a.teacher !== b.teacher) throw new Error(a.className + ': 같은 기간에 담임이 둘 이상입니다.');
      }
    };
    const saveGeneral = () => autosave(async () => {
      const gs = cleanCopy(); validate(gs); const old = await APP.getGeneral();
      gs.specials.forEach((e) => { if (!e.space) { const m = old.specials.find((o) => o.subject === e.subject && o.teacher === e.teacher); if (m && m.space) e.space = m.space; } });   // 전담 시간표에서 입력한 공간 이름 보존
      await APP.syncTeachers(old, gs); await APP.saveGeneral(gs);
    });
    let pendingTimer = null;
    const saveGeneralSoon = () => { clearTimeout(pendingTimer); pendingTimer = setTimeout(() => { pendingTimer = null; saveGeneral(); }, 350); };
    const listOf = (kind) => (kind === 'hr' ? g.homerooms : g.specials);

    const termUI = (kind, i, e) => {
      const { min, max } = rr();
      return '<div class="flex flex-wrap items-center gap-2 text-sm">기간 ' + ['1학기', '2학기'].map((t) => '<label class="flex gap-1"><input type="checkbox" data-t="' + kind + '" data-i="' + i + '" value="' + t + '" ' + ((e.terms || []).indexOf(t) >= 0 ? 'checked' : '') + '>' + t + '</label>').join('') +
        '<button data-per="' + kind + '" data-i="' + i + '" class="' + BTN_G + ' !py-1">기간입력</button>' +
        (e.period || e.showPeriod ? '<input type="date" data-d="' + kind + '" data-i="' + i + '" data-k="start" min="' + min + '" max="' + max + '" value="' + esc((e.period || {}).start || '') + '" class="' + INP + '">~<input type="date" data-d="' + kind + '" data-i="' + i + '" data-k="end" min="' + min + '" max="' + max + '" value="' + esc((e.period || {}).end || '') + '" class="' + INP + '">' : '') + '</div>';
    };

    const draw = guardDraw(() => {
      const { min, max } = rr();
      // 제목과 날짜 칸: 넓은 화면에서는 한 줄, 좁은 화면에서는 제목 아래에 두 날짜 칸을 나란히
      const y0 = g.year;
      const DEF = { '1학기': [[y0, 3, 1], [y0, 7, 20]], '여름방학': [[y0, 7, 21], [y0, 8, 20]], '2학기': [[y0, 8, 21], [y0, 12, 31]], '겨울방학': [[y0 + 1, 1, 1], [y0 + 1, 3, 0]] };   // 기본 날짜 (월 0일 = 앞 달 마지막 날)
      const defDate = (n, p) => { const [yy, mm, dd] = DEF[n][p === 'start' ? 0 : 1]; return ymd(new Date(yy, mm - 1, dd)); };
      const dflt = (n, p) => (sems[n] ? ymd(sems[n][p]) : defDate(n, p));
      const semInp = (n, p) => '<input type="date" data-sem="' + n + '" data-p="' + p + '" min="' + min + '" max="' + max + '" value="' + dflt(n, p) + '" class="' + INP + ' flex-1 min-w-0">';
      const semHtml = APP.SEM_NAMES.map((n) => '<div class="grid gap-1 sm:grid-cols-[6rem_1fr] sm:items-center"><span class="font-semibold text-sm text-slate-700">' + n + '</span>' +
        '<div class="flex items-center gap-2 max-w-md">' + semInp(n, 'start') + '<span class="text-slate-400">~</span>' + semInp(n, 'end') + '</div></div>').join('');
      const evCount = items.length;
      const evHtml = items.map((e, i) => '<tr class="border-t"><td class="p-1.5 whitespace-nowrap">' + ymd(e.start) + (e.end && ymd(e.end) !== ymd(e.start) ? ' ~ ' + ymd(e.end) : '') + '</td>' +
        '<td class="p-1.5 whitespace-pre-wrap">' + (e.kind === 'holiday' ? '<span class="text-xs px-1.5 py-0.5 rounded bg-pink-100 text-red-600 mr-1">휴일</span>' : '') + esc(e.name) + '</td>' +
        '<td class="p-1.5 whitespace-nowrap text-right"><button data-eedit="' + i + '" type="button" class="gpi-btn gpi-sm" data-tip="수정" aria-label="수정">' + GPI.svg('edit') + '</button><button data-edel="' + i + '" type="button" class="gpi-btn gpi-sm" data-tip="삭제" aria-label="삭제">' + GPI.svg('trash') + '</button></td></tr>').join('');
      const ed = editItem;
      const classHtml = g.classNames.map((n, i) => '<span class="inline-flex items-center gap-1 bg-slate-100 rounded-lg px-2 py-1 text-sm"><span data-cn="' + i + '">' + esc(n) + '</span><button data-cedit="' + i + '" title="이름 수정">✏️</button></span>').join(' ');
      const homeHtml = g.classNames.map((n) => {
        const idx = g.homerooms.map((e, i) => (e.className === n ? i : -1)).filter((i) => i >= 0);
        return '<div class="border rounded-lg p-2 bg-slate-50 space-y-2"><div class="font-semibold text-sm">' + esc(n) + '</div>' + idx.map((i) => '<div class="space-y-1"><div class="flex gap-2"><input data-f="hr" data-i="' + i + '" data-k="teacher" value="' + esc(g.homerooms[i].teacher) + '" placeholder="담임교사 이름" class="' + INP + ' flex-1">' +
          (idx.length > 1 ? '<button data-hrdel="' + i + '" class="text-slate-400 hover:text-red-600">✕</button>' : '') + '</div>' + termUI('hr', i, g.homerooms[i]) + '</div>').join('') +
          '<button data-hradd="' + esc(n) + '" class="text-xs text-indigo-600 hover:underline">+ 담임 추가 (기간별)</button></div>';
      }).join('');
      const spHtml = spGroups().map((gid) => {
        const idx = g.specials.map((e, i) => (e.gid === gid ? i : -1)).filter((i) => i >= 0); const s = g.specials[idx[0]];
        return '<div class="border rounded-lg p-2 space-y-2 bg-slate-50"><div class="flex flex-wrap gap-2 items-center">' +
          '<select data-spsub="' + esc(gid) + '" class="' + INP + '"><option value="">과목</option>' + subs.concat(s.subject && subs.indexOf(s.subject) < 0 ? [s.subject] : []).map((x) => '<option ' + (s.subject === x ? 'selected' : '') + '>' + esc(x) + '</option>').join('') + '</select>' +
          '<details class="relative"><summary class="' + INP + ' cursor-pointer list-none">담당학급 (' + (s.classes || []).length + ')</summary><div class="absolute z-20 bg-white border rounded-lg shadow p-2 mt-1 w-40 max-h-52 overflow-auto">' +
          g.classNames.map((c) => '<label class="flex gap-2 text-sm py-0.5"><input type="checkbox" data-spc="' + esc(gid) + '" value="' + esc(c) + '" ' + ((s.classes || []).indexOf(c) >= 0 ? 'checked' : '') + '>' + esc(c) + '</label>').join('') + '</div></details>' +
          '<button data-spdel="' + esc(gid) + '" title="이 전담 카드 삭제" class="text-slate-400 hover:text-red-600 ml-auto">✕</button></div>' +
          idx.map((i) => '<div class="space-y-1 pl-2 border-l-2 border-slate-200"><div class="flex gap-2"><input data-f="sp" data-i="' + i + '" data-k="teacher" value="' + esc(g.specials[i].teacher || '') + '" placeholder="전담교사 이름" class="' + INP + ' flex-1">' +
            (idx.length > 1 ? '<button data-spent="' + i + '" title="이 교사 삭제" class="text-slate-400 hover:text-red-600">✕</button>' : '') + '</div>' + termUI('sp', i, g.specials[i]) + '</div>').join('') +
          '<button data-spadd="' + esc(gid) + '" class="text-xs text-indigo-600 hover:underline">+ 전담 추가 (기간별)</button></div>';
      }).join('');

      const yearCard =
        '<div class="' + CARD + '"><h2 class="font-bold text-lg">학년도 설정</h2><div class="flex flex-wrap items-end gap-3">' +
        '<label class="text-xs font-semibold text-slate-500">학년도<span class="flex items-center gap-1.5 mt-1 text-sm font-normal text-slate-700"><span class="inline-flex items-stretch"><input id="year" type="number" value="' + g.year + '" class="' + INP + ' w-20 no-spin !rounded-r-none"><span class="flex flex-col border border-l-0 border-slate-300 rounded-r-lg overflow-hidden"><button type="button" data-ystep="1" title="1 증가" class="flex-1 px-2 text-[10px] leading-none bg-slate-50 hover:bg-slate-200">▲</button><button type="button" data-ystep="-1" title="1 감소" class="flex-1 px-2 text-[10px] leading-none bg-slate-50 hover:bg-slate-200 border-t border-slate-300">▼</button></span></span>학년도</span></label>' +
        '<label class="text-xs font-semibold text-slate-500">학년<select id="grade" class="' + INP + ' block mt-1">' + [1, 2, 3, 4, 5, 6].map((n) => '<option value="' + n + '" ' + (n === (g.grade || 6) ? 'selected' : '') + '>' + n + '학년</option>').join('') + '</select></label>' +
        '<button id="saveYear" class="' + BTN_P + '">이 학년도로 설정하기</button></div>' +
        '<p class="text-sm text-slate-500">' + appDate(range().start) + ' ~ ' + appDate(range().end) + '</p>' +
        '<div class="space-y-2 pt-2 border-t"><p class="text-xs text-slate-400">날짜를 입력하면 바로 저장됩니다. (시작·종료를 모두 지우면 삭제됩니다. 이어지지 않는 날짜는 분홍색으로 표시됩니다)</p>' + semHtml + '</div></div>';
      const evCard =
        '<div class="' + CARD + '"><h2 class="font-bold text-lg">학교 기초 일정</h2><div class="flex flex-wrap gap-2 items-center">' +
        '<input id="evName" placeholder="학교 행사" value="' + esc(ed ? ed.name : '') + '" class="' + INP + ' flex-1 min-w-[10rem]"><input id="evStart" type="date" min="' + min + '" max="' + max + '" value="' + (ed ? ymd(ed.start) : '') + '" class="' + INP + '">' +
        '<span>~</span><input id="evEnd" type="date" min="' + min + '" max="' + max + '" value="' + (ed && ed.end ? ymd(ed.end) : '') + '" class="' + INP + '" title="종료일(선택)">' +
        '<label class="flex items-center gap-1 text-sm"><input id="evHol" type="checkbox" ' + (ed && ed.kind === 'holiday' ? 'checked' : '') + '> 휴일</label>' +
        '<button id="evSave" class="' + BTN_P + '">' + (ed ? '수정 저장' : '추가') + '</button>' + (ed ? '<button id="evCancel" class="' + BTN_G + '">취소</button>' : '') + '</div>' +
        '<p class="text-xs text-slate-400">종료일을 비워 두면 하루짜리 일정입니다. 휴일(선거일, 임시공휴일 등)로 체크하면 data_basic 의 holiday 필드에 저장됩니다.</p>' +
        '<div class="flex flex-wrap gap-2 items-center"><button type="button" data-gpi="upload" data-tip="데이터 업로드" onclick="this.nextElementSibling.click()"></button><input id="csv" type="file" accept=".xlsx,.csv,text/csv" class="hidden"><button id="tpl" type="button" data-gpi="template" data-tip="업로드 양식 다운"></button></div>' +
        '<div class="flex items-center justify-between"><span class="text-xs text-slate-400">' + evCount + '개 일정</span><button id="evExpand" class="' + BTN_G + '">' + (window.__evOpen ? '접기' : '펼침 보기') + '</button></div>' +
        '<div id="evBox" class="border rounded-lg" style="' + (window.__evOpen ? '' : 'max-height:615px;overflow-y:auto;') + '"><table class="w-full text-sm"><tbody>' + (evHtml || '<tr><td class="p-4 text-center text-slate-400">이 학년도에 등록된 일정이 없습니다.</td></tr>') + '</tbody></table></div></div>';
      const classCard =
        '<div class="' + CARD + '"><h2 class="font-bold text-lg">학급 및 교사 설정 <span class="text-xs font-normal text-slate-400">입력하면 바로 저장됩니다</span></h2>' +
        '<div class="space-y-2"><h3 class="font-semibold text-sm text-slate-600">학급 설정</h3><div class="flex flex-wrap items-center gap-2"><span class="text-sm">학급 수</span><input id="cc" type="number" min="1" max="30" value="' + g.classCount + '" class="' + INP + ' w-20"></div><div class="flex flex-wrap gap-2">' + classHtml + '</div><div id="orphanBox"></div></div>' +
        '<div class="grid lg:grid-cols-2 gap-5 pt-3 border-t"><div class="space-y-2"><h3 class="font-semibold text-sm text-slate-600">담임교사</h3><div class="grid sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2">' + homeHtml + '</div></div>' +
        '<div class="space-y-2"><h3 class="font-semibold text-sm text-slate-600">전담교사</h3>' + (spHtml || '<p class="text-sm text-slate-400">등록된 전담교사가 없습니다. (과목은 시간표 설정에서 \'전담\'으로 체크한 과목만 선택됩니다.)</p>') +
        '<button id="addSp" class="' + BTN_G + '">+ 전담교사 추가</button></div></div></div>';
      const periodCard = '<div class="' + CARD + '" style="height:100%;box-sizing:border-box"><h2 class="font-bold text-lg">교시 설정</h2><div class="space-y-2">' +
        times.map((t, i) => '<div class="flex items-center gap-1.5 min-w-0"><input data-ti="' + i + '" value="' + esc(t) + '" size="6" class="' + INP + ' flex-1 min-w-0 w-0" style="min-width:4.5em"><button data-tins="' + i + '" title="이 교시 아래에 새 교시 끼워넣기" class="shrink-0 text-slate-400 hover:text-blue-600 text-xs whitespace-nowrap px-1">↳끼워넣기</button><button data-tdel="' + i + '" title="이 교시 삭제" class="shrink-0 text-slate-400 hover:text-red-600 px-1">✕</button></div>').join('') +
        '</div><button id="addTime" class="' + BTN_G + '">+ 교시 추가</button></div>';
      view.innerHTML = '<div class="space-y-5">' + (part === 'year' ? yearCard + '<style>.gp-prow{display:flex;flex-direction:column;gap:1.25rem}.gp-pcol{min-width:0}.gp-scol{min-width:0;flex:1 1 0}@media (min-width:768px){.gp-prow{flex-direction:row;align-items:stretch}.gp-pcol{flex:0 0 15.5rem;width:15.5rem}}</style><div class="gp-prow"><div class="gp-pcol">' + periodCard + '</div><div class="gp-scol">' + slotCard() + '</div></div>' + evCard : classCard) + '</div>';
      bind();
    });

    const bind = () => {
      view.querySelectorAll('[data-slot]').forEach((el) => el.onchange = () => { if (el.checked) off.delete(el.dataset.slot); else off.add(el.dataset.slot); saveSlots(); });
      const toggleGroup = (keys) => { const allOn = keys.every((k) => !off.has(k)); keys.forEach((k) => (allOn ? off.add(k) : off.delete(k))); draw(); saveSlots(); };
      view.querySelectorAll('[data-sday]').forEach((b) => b.onclick = () => toggleGroup(times.map((_, r) => b.dataset.sday + '_' + (r + 1))));
      view.querySelectorAll('[data-sper]').forEach((b) => b.onclick = () => toggleGroup(SLOT_DAYS.map((_, c) => (c + 1) + '_' + b.dataset.sper)));
      // 교시 이름 기준 저장: 지운 교시의 데이터는 숨겨 두었다가, 같은 이름의 교시가 같은 앞 교시 뒤에 다시 생기면 복원합니다.
      const trim = (t) => String(t || '').trim();
      const restoreAt = async (i) => {   // times[i] 자리에 (이름, 앞 교시)가 맞는 숨김 데이터가 있으면 되돌림
        const nm = trim(times[i]); if (!nm) return; const prev = i > 0 ? trim(times[i - 1]) : '';
        await GP.restorePeriod(nm, prev);
        const tomb = GP.periodTomb(nm, prev), back = extraOff.filter((k) => k.split('|')[1] === tomb);
        if (back.length) { extraOff = extraOff.filter((k) => back.indexOf(k) < 0); back.forEach((k) => off.add(k.split('|')[0] + '_' + (i + 1))); saveSlots(); draw(); }
      };
      view.querySelectorAll('[data-ti]').forEach((el) => el.onchange = async () => { const i = +el.dataset.ti; times[i] = el.value; await saveTimes(); saveSlots(); draw(); await restoreAt(i); });
      view.querySelectorAll('[data-tdel]').forEach((b) => b.onclick = async () => {
        const i = +b.dataset.tdel, nm = trim(times[i]), prev = i > 0 ? trim(times[i - 1]) : '';
        if (nm && !confirm('"' + nm + '" 교시를 삭제할까요?\n이 교시에 입력된 시간표·일정은 지워지지 않고 숨겨지며, 같은 자리(' + (prev || '맨 앞') + ' 바로 뒤)에 같은 이름의 교시를 다시 만들면 복원됩니다.')) return;
        const dayOff = [...off].filter((k) => +k.split('_')[1] === i + 1).map((k) => k.split('_')[0]);   // 꺼 둔 칸도 함께 보관
        times.splice(i, 1); off = new Set([...off].map((k) => { const [d, r] = k.split('_').map(Number); return r === i + 1 ? null : d + '_' + (r > i + 1 ? r - 1 : r); }).filter(Boolean));
        if (nm) dayOff.forEach((d) => extraOff.push(d + '|' + GP.periodTomb(nm, prev)));
        draw(); await saveTimes(); await saveSlots(); if (nm) await autosave(() => GP.parkPeriod(nm, prev), '숨겼습니다.');
      });
      view.querySelectorAll('[data-tins]').forEach((b) => b.onclick = async () => {
        const i = +b.dataset.tins + 1; const name = prompt('끼워넣을 교시 이름 (예: 점심)', ''); if (!name || !name.trim()) return;
        if (times.map(trim).includes(name.trim())) { alert('이미 있는 교시 이름입니다.'); return; }
        times.splice(i, 0, name.trim()); off = new Set([...off].map((k) => { const [d, r] = k.split('_').map(Number); return d + '_' + (r >= i + 1 ? r + 1 : r); }));
        draw(); await saveTimes(); await saveSlots(); await restoreAt(i);
      });
      $('addTime').onclick = async () => { times.push((times.length + 1) + '교시'); draw(); await saveTimes(); await restoreAt(times.length - 1); };
      $('evExpand').onclick = () => { window.__evOpen = !window.__evOpen; const b = $('evBox'); b.style.maxHeight = window.__evOpen ? '' : '615px'; b.style.overflowY = window.__evOpen ? '' : 'auto'; $('evExpand').textContent = window.__evOpen ? '접기' : '펼침 보기'; };
      // 학년 바꾸기: 학년마다 자료(설정·명렬표·시간표·예산·일정)를 따로 씀. 처음 여는 학년은 빈 상태(기본값)에서 시작
      $('grade').onchange = async () => {
        const n = parseInt($('grade').value, 10) || 6;
        if (!confirm(n + '학년으로 바꿀까요?\n학년마다 설정·명렬표·시간표·예산·일정을 따로 저장합니다. ' + n + '학년을 처음 연다면 빈 상태에서 시작합니다.\n(지금 학년의 자료는 그대로 남아 있고, 다시 이 학년을 고르면 돌아옵니다.)')) { $('grade').value = g.grade; return; }
        try {
          busy(true, n + '학년으로 바꾸는 중...');
          if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = null; await saveGeneral(); }
          const r = await GP.switchGrade(n);
          try { sessionStorage.setItem('gp_admin_open', part === 'year' ? 'year' : 'basic'); if (r.needYear) sessionStorage.setItem('gp_need_year', String(r.needYear)); } catch (e) { /* 무시 */ }
          notifyMeta(); location.reload();   // 새 학년 자료로 처음부터 다시 엶(로그인은 유지)
        } catch (e) { busy(false); console.error(e); toast('실패: ' + e.message, true); $('grade').value = g.grade; }
      };
      $('saveYear').onclick = async () => {
        try {
          const y = parseInt($('year').value, 10); if (!(y >= 2000 && y <= 2100)) throw new Error('올바른 연도를 입력하세요.');
          if (y !== g.year) {
            busy(true, y + '학년도로 바꾸는 중...');
            if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = null; await saveGeneral(); }   // 아직 저장 안 된 입력이 있을 때만 먼저 저장
            await APP.setYear(y);                                         // 새 학년도: 그 학년도에 저장한 설정(없으면 이전 학년도 설정)
            await renderBasic(part); busy(false);
            notifyMeta(); toast(y + '학년도로 설정되었습니다.'); return;                              // 교시·주간시수 등 화면에 들고 있던 이전 학년도 값을 버리고 새 학년도 값으로 다시 그림
          }
          notifyMeta(); toast(y + '학년도로 설정되었습니다.');
        } catch (e) { busy(false); console.error(e); toast('실패: ' + e.message, true); }
      };

      if (part === 'year') {   // 학기·방학 칸은 '학년도 설정' 탭에만 있습니다
      // 학기·방학: 날짜를 고르면 바로 저장. 앞 기간의 종료일 다음 날이 다음 기간의 시작일로 자동 입력됩니다.
      document.querySelectorAll('[data-ystep]').forEach((b) => b.onclick = () => { const i = $('year'); i.value = (parseInt(i.value, 10) || g.year) + (+b.dataset.ystep); });
      const semIn = (n, p) => view.querySelector('[data-sem="' + n + '"][data-p="' + p + '"]') || document.createElement('input');
      const NEXT = { '1학기': '여름방학', '여름방학': '2학기', '2학기': '겨울방학' };
      const collect = (names) => {
        const { start, end } = range(); const upd = {}, clr = [];
        for (const n of names) {
          const a = toDate(semIn(n, 'start').value), b = toDate(semIn(n, 'end').value);
          if (!a && !b) { if (sems[n]) clr.push(n); continue; }
          if (!a || !b) continue;
          if (a > b) { toast(n + ': 종료 날짜가 시작 날짜보다 빠릅니다.', true); continue; }
          if (a < start || b > end) { toast(n + ': 학년도 기간을 벗어났습니다.', true); continue; }
          upd[n] = { start: a, end: b };
        }
        return { upd, clr };
      };
      const onSem = (n, p) => {
        const names = [n];
        if (p === 'end' && NEXT[n]) {
          const e = toDate(semIn(n, 'end').value);
          if (e) { const nx = new Date(e.getFullYear(), e.getMonth(), e.getDate() + 1); semIn(NEXT[n], 'start').value = ymd(nx); names.push(NEXT[n]); }
        }
        const { upd, clr } = collect(names);
        autosave(async () => {
          for (const x of clr) await APP.clearSemester(g.year, x);
          if (Object.keys(upd).length) await APP.saveSemesters(g.year, upd);
          sems = await APP.getSemesterRows(g.year);
        }, clr.length && !Object.keys(upd).length ? n + ' 기간이 삭제되었습니다.' : n + ' 기간이 저장되었습니다.');
      };
      // 기간이 겹치거나 앞 종료일과 뒤 시작일이 하루보다 많이 떨어져 있으면 두 칸을 분홍색으로
      const paintSem = () => {
        const names = APP.SEM_NAMES; view.querySelectorAll('input[data-sem]').forEach((i) => i.classList.remove('!bg-pink-100', '!border-pink-400'));
        for (let i = 0; i + 1 < names.length; i++) {
          const e = toDate(semIn(names[i], 'end').value), st = toDate(semIn(names[i + 1], 'start').value); if (!e || !st) continue;
          const gap = Math.round((st - e) / 86400000); if (gap !== 1) [semIn(names[i], 'end'), semIn(names[i + 1], 'start')].forEach((x) => x.classList.add('!bg-pink-100', '!border-pink-400'));
        }
        names.forEach((n) => { const a = toDate(semIn(n, 'start').value), b = toDate(semIn(n, 'end').value); if (a && b && a > b) [semIn(n, 'start'), semIn(n, 'end')].forEach((x) => x.classList.add('!bg-pink-100', '!border-pink-400')); });
      };
      view.querySelectorAll('input[data-sem]').forEach((inp) => { inp.oninput = paintSem; inp.onchange = () => { onSem(inp.dataset.sem, inp.dataset.p); paintSem(); }; });
      paintSem();
      if (!APP.SEM_NAMES.some((n) => sems[n]) && window.__semDefSaved !== g.year) { window.__semDefSaved = g.year; const { upd } = collect(APP.SEM_NAMES); if (Object.keys(upd).length) autosave(async () => { await APP.saveSemesters(g.year, upd); sems = await APP.getSemesterRows(g.year); }, '기본 학기·방학 기간이 저장되었습니다.'); }
      }

      // 기초 일정 (학교 행사 / 휴일)
      const readEv = () => {
        const name = $('evName').value.trim(), a = toDate($('evStart').value), b = toDate($('evEnd').value), r = range();
        if (!name) throw new Error('학교 행사를 입력하세요.'); if (!a) throw new Error('시작 날짜를 입력하세요.');
        if (a < r.start || a > r.end || (b && (b < r.start || b > r.end))) throw new Error('학년도 기간을 벗어난 날짜입니다.');
        if (b && b < a) throw new Error('종료 날짜가 시작 날짜보다 빠릅니다.'); return { name, start: a, end: b, holiday: $('evHol').checked };
      };
      $('evSave').onclick = () => guard(async () => {
        const e = readEv(); if (editItem) await APP.updateBaseItem(editItem, e); else await APP.addBaseItems([e]);
        editItem = null; await loadYearData(); draw();
      }, '저장되었습니다.');
      if ($('evCancel')) $('evCancel').onclick = () => { editItem = null; draw(); };
      view.querySelectorAll('[data-eedit]').forEach((b) => b.onclick = () => { editItem = items[+b.dataset.eedit]; draw(); });
      view.querySelectorAll('[data-edel]').forEach((b) => b.onclick = () => { if (confirm('이 일정을 삭제할까요?')) guard(async () => { await APP.deleteBaseItem(items[+b.dataset.edel]); await loadYearData(); draw(); }, '삭제되었습니다.'); });
      $('tpl').onclick = () => {   // 입력할 시트 + 작성 예시 시트
        const H = ['시작일', '종료일', '일정', '휴일 여부'].map((v) => ({ v, s: 'header' })), W = [14, 14, 26, 10];
        saveXlsx([
          { name: '기초 일정', widths: W, freezeRow: 1, rows: [H] },
          { name: '작성 예시', widths: W, rows: [H, [g.year + '-03-02', '', '개학식', ''], [g.year + '-04-20', g.year + '-04-24', '중간고사', ''], [(g.year + 1) + '-06-03', '', '전국동시지방선거', '휴일'],
            ['※ 이 시트는 읽지 않습니다. [기초 일정] 시트에 같은 형식으로 적어 주세요. 하루짜리 일정은 종료 날짜를 비우고, 쉬는 날은 휴일 여부에 "휴일"이라고 적습니다. 이미 등록된 일정(이름·날짜가 같은 것)은 건너뜁니다.']] }
        ], '기초일정_양식.xlsx'); toast('양식을 내려받았습니다.');
      };
      $('csv').onchange = (ev) => guard(async () => {
        const f = ev.target.files[0]; ev.target.value = ''; if (!f) return; const r = range(); let rows;
        if (/\.xlsx$/i.test(f.name)) {   // 엑셀: [기초 일정] 시트(없으면 '작성 예시'가 아닌 첫 시트)
          const sh = await ExtViewer.parseXlsx(new Uint8Array(await f.arrayBuffer())); const s0 = sh.find((x) => x.name === '기초 일정') || sh.find((x) => x.name !== '작성 예시') || sh[0];
          const serial = (v) => (/^\d{5}$/.test(v) ? (() => { const d = new Date(Math.round((Number(v) - 25569) * 86400000)); return GP.ymd(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); })() : v);
          rows = []; for (let i = 0; i < s0.rows; i++) rows.push([0, 1, 2, 3].map((c) => serial(cellOf(s0, i, c))));   // 날짜 칸 위치는 머리글로 찾으므로 엑셀 날짜 숫자는 어느 칸이든 바꿈 rows = rows.filter((x) => x.some((v) => v));
        } else rows = parseCSV(await readCsvFile(f));
        // 머리글로 열을 찾음: 새 양식(시작일·종료일·일정·휴일 여부)과 예전 양식(학교 행사·시작 날짜·종료 날짜·휴일 여부) 모두
        const hd = (rows[0] || []).map((v) => str(v).replace(/\s+/g, ''));
        const fi = (re) => hd.findIndex((v) => re.test(v));
        let body = rows, map = [0, 1, 2, 3];
        if (hd.some((v) => /시작|종료|행사|일정|휴일/.test(v))) { body = rows.slice(1); const iS = fi(/시작/), iE = fi(/종료/), iN = fi(/행사|일정|이름/), iH = fi(/휴일/); map = [iN < 0 ? 0 : iN, iS < 0 ? 1 : iS, iE < 0 ? 2 : iE, iH < 0 ? 3 : iH]; }
        body = body.map((c) => map.map((i) => c[i])); const ok = [], bad = [];
        const have = new Set(items.map((x) => [str(x.name).trim(), x.start ? GP.ymd(x.start) : '', GP.ymd(x.end || x.start)].join('|'))); let dup = 0;   // 이미 있는 일정은 건너뜀(기존 일정은 지우지 않음)
        body.forEach((c, i) => {
          const name = str(c[0]).trim(), a = toDate(c[1]), b = toDate(c[2]);
          if (!name || !a || a < r.start || a > r.end || (b && (b < a || b > r.end))) bad.push((i + 1) + '행');
          else { const k = [name, GP.ymd(a), GP.ymd(b || a)].join('|'); if (have.has(k)) dup++; else { have.add(k); ok.push({ name, start: a, end: b, holiday: isHolidayWord(c[3]) }); } }
        });
        if (ok.length) await APP.addBaseItems(ok); await loadYearData(); draw();
        toast(ok.length + '건 추가' + (dup ? ', 이미 있는 일정 ' + dup + '건 건너뜀' : '') + (bad.length ? ', 건너뜀: ' + bad.slice(0, 5).join(', ') + (bad.length > 5 ? ' 외' : '') : ''), bad.length > 0);
      });

      // 학급 설정
      $('cc').onchange = async () => {
        const n = parseInt($('cc').value, 10); if (!(n >= 1 && n <= 30)) return toast('학급 수는 1~30 사이로 입력하세요.', true);
        if (n < g.classCount) {   // 학급을 줄이면: 없어지는 학급의 명렬표·기초시간표를 함께 지움(경고 후)
          const gone = []; for (let c = n + 1; c <= g.classCount; c++) gone.push(c);
          const goneNames = gone.map((c) => g.classNames[c - 1] || c + '반');
          let stu = [], btt = [];
          try { stu = (await GP.getCol('data_student')).filter((r) => gone.indexOf(num(r.student_class)) >= 0); btt = (await GP.getCol('data_basic_timetable')).filter((r) => gone.some((c) => r._id === 'class_' + c)); } catch (e) { console.warn(e); }
          if (!confirm('학급 수를 ' + g.classCount + '개에서 ' + n + '개로 줄이면 [' + goneNames.join(', ') + '] 학급이 삭제됩니다.\n\n함께 지워지는 자료(' + g.year + '학년도):\n· 학년 전체 명렬표의 학생 ' + stu.length + '명 (반배정 기초 설정 포함)\n· 기초 시간표 ' + btt.length + '개\n· 담임·전담교사 설정 중 이 학급 부분\n\n지운 자료는 되돌릴 수 없습니다. 계속할까요?')) { $('cc').value = g.classCount; return; }
          try { const ops = stu.map((r) => ({ type: 'delete', col: 'data_student', id: r._id })).concat(btt.map((r) => ({ type: 'delete', col: 'data_basic_timetable', id: r._id }))); if (ops.length) await GP.commit(ops); }
          catch (e) { toast('학급 자료 삭제 실패: ' + e.message, true); $('cc').value = g.classCount; return; }
          toast('[' + goneNames.join(', ') + '] 학급과 자료(학생 ' + stu.length + '명)를 지웠습니다.');
        }
        g.classCount = n; g.classNames = Array.from({ length: n }, (_, i) => g.classNames[i] || (i + 1) + '반'); ensureHr(); g.specials.forEach((s) => { s.classes = (s.classes || []).filter((c) => g.classNames.indexOf(c) >= 0); });
        draw(); saveGeneral();
      };
      // 예전에 지운 학급의 명렬표가 남아 있으면 알려 주고 정리할 수 있게
      (async () => {
        const box = document.getElementById('orphanBox'); if (!box) return;
        let left = []; try { left = (await GP.getCol('data_student')).filter((r) => num(r.student_class) > g.classCount); } catch (e) { return; }
        if (!left.length) return;
        const cls = [...new Set(left.map((r) => num(r.student_class)))].sort((x, y) => x - y);
        box.innerHTML = '<div class="mt-2 p-3 rounded-lg text-sm" style="background:#fffbeb;color:#92400e">지금 학급 수(' + g.classCount + '개)보다 큰 학급 번호(' + cls.map((c) => c + '반').join(', ') + ')의 명렬표 학생 ' + left.length + '명이 남아 있습니다. 예전에 지운 학급의 자료입니다. <button type="button" id="orphanDel" class="' + BTN + ' bg-red-600 text-white !py-1 ml-1">이 자료 지우기</button></div>';
        document.getElementById('orphanDel').onclick = async () => {
          if (!confirm(cls.map((c) => c + '반').join(', ') + ' 학생 ' + left.length + '명의 명렬표 자료(반배정 기초 설정 포함)와 그 학급의 기초 시간표를 지웁니다. 되돌릴 수 없습니다. 계속할까요?')) return;
          try {
            const btt = (await GP.getCol('data_basic_timetable')).filter((r) => cls.some((c) => r._id === 'class_' + c));
            await GP.commit(left.map((r) => ({ type: 'delete', col: 'data_student', id: r._id })).concat(btt.map((r) => ({ type: 'delete', col: 'data_basic_timetable', id: r._id }))));
            box.innerHTML = ''; toast('남아 있던 자료를 지웠습니다.');
          } catch (e) { toast('삭제 실패: ' + e.message, true); }
        };
      })();
      view.querySelectorAll('[data-cedit]').forEach((b) => b.onclick = () => {
        const i = +b.dataset.cedit; const span = view.querySelector('[data-cn="' + i + '"]');
        span.innerHTML = '<input class="border rounded px-1 w-20 text-sm" value="' + esc(g.classNames[i]) + '">'; const inp = span.firstChild; inp.focus();
        inp.onblur = () => {
          const v = inp.value.trim(); const old = g.classNames[i];
          if (v && v !== old && g.classNames.indexOf(v) < 0) {
            g.classNames[i] = v; g.homerooms.forEach((e) => { if (e.className === old) e.className = v; }); g.specials.forEach((s) => { s.classes = (s.classes || []).map((c) => (c === old ? v : c)); }); saveGeneral();
          }
          draw();
        };
        inp.onkeydown = (e) => { if (e.key === 'Enter') inp.blur(); };
      });

      // 담임/전담 공통 입력 (입력하면 바로 저장)
      view.querySelectorAll('[data-f]').forEach((el) => el.onchange = () => { listOf(el.dataset.f)[+el.dataset.i][el.dataset.k] = el.value; saveGeneralSoon(); });
      view.querySelectorAll('[data-t]').forEach((cb) => cb.onchange = () => {
        const e = listOf(cb.dataset.t)[+cb.dataset.i]; e.terms = [...view.querySelectorAll('[data-t="' + cb.dataset.t + '"][data-i="' + cb.dataset.i + '"]:checked')].map((x) => x.value); saveGeneralSoon();
      });
      view.querySelectorAll('[data-per]').forEach((b) => b.onclick = () => { listOf(b.dataset.per)[+b.dataset.i].showPeriod = true; draw(); });
      view.querySelectorAll('[data-d]').forEach((el) => el.onchange = () => {
        const e = listOf(el.dataset.d)[+el.dataset.i]; e.period = e.period || { start: '', end: '' }; e.period[el.dataset.k] = el.value; saveGeneralSoon();
      });
      view.querySelectorAll('[data-hradd]').forEach((b) => b.onclick = () => { g.homerooms.push({ className: b.dataset.hradd, teacher: '', terms: [], period: null }); draw(); });
      view.querySelectorAll('[data-hrdel]').forEach((b) => b.onclick = () => { g.homerooms.splice(+b.dataset.hrdel, 1); ensureHr(); draw(); saveGeneral(); });
      view.querySelectorAll('[data-spsub]').forEach((el) => el.onchange = () => { g.specials.forEach((e) => { if (e.gid === el.dataset.spsub) e.subject = el.value; }); saveGeneralSoon(); });
      view.querySelectorAll('[data-spc]').forEach((cb) => cb.onchange = () => {
        const cls = [...view.querySelectorAll('[data-spc="' + cb.dataset.spc + '"]:checked')].map((x) => x.value); g.specials.forEach((e) => { if (e.gid === cb.dataset.spc) e.classes = cls.slice(); }); saveGeneralSoon();
      });
      const newGid = () => 'g' + (Math.max(0, ...g.specials.map((e) => parseInt(String(e.gid).replace(/\D/g, ''), 10) || 0)) + 1);
      $('addSp').onclick = () => { g.specials.push({ gid: newGid(), subject: '', classes: [], teacher: '', terms: ['1학기', '2학기'], period: null }); draw(); };
      view.querySelectorAll('[data-spadd]').forEach((b) => b.onclick = () => { const f = g.specials.find((e) => e.gid === b.dataset.spadd); g.specials.push({ gid: f.gid, subject: f.subject, classes: (f.classes || []).slice(), teacher: '', terms: [], period: null }); draw(); });
      view.querySelectorAll('[data-spent]').forEach((b) => b.onclick = () => { g.specials.splice(+b.dataset.spent, 1); draw(); saveGeneral(); });
      view.querySelectorAll('[data-spdel]').forEach((b) => b.onclick = () => { if (!confirm('이 전담 카드(기간별 교사 포함)를 삭제할까요?')) return; g.specials = g.specials.filter((e) => e.gid !== b.dataset.spdel); draw(); saveGeneral(); });
    };

    ensureHr(); await loadYearData(); draw();
  }

  // ================================================================ 3) 공간 개방 설정
  let openQueue = Promise.resolve(), openYear = null;
  function mutateOpen(fn) {   // 공간 개방 설정은 학년도별로 저장됩니다.
    openQueue = openQueue.then(async () => { const c = await GP.loadOpen(openYear); fn(c); await GP.saveOpen(openYear, c); }).catch((e) => toast('저장 실패: ' + e.message, true));
    return openQueue;
  }
  async function renderSpace() {
    view.innerHTML = '<p class="text-slate-400">불러오는 중...</p>';
    let gym = (await GP.readList('list_gym')).map((i) => ({ orig: i.value, value: i.value }));
    let room = (await GP.readList('list_room')).map((i) => ({ orig: i.value, value: i.value }));
    let times = (await GP.readList('list_time')).map((i) => i.value); if (!times.length) times = [1, 2, 3, 4, 5, 6].map((n) => n + '교시');
    const gen = await APP.getGeneral(); openYear = gen.year; let cfg = await GP.loadOpen(openYear); const sems = await APP.getSemesterRows(gen.year);
    const today = new Date(); const inS = (n) => sems[n] && today >= sems[n].start && today <= sems[n].end;
    let sub = 'gym', lastDate = ymd(today); const open = { sem1: !inS('2학기'), sem2: !!inS('2학기') };
    const colorOf = (idx, name) => cfg.colors[name] || PALETTE[idx % PALETTE.length];
    const arr = (k) => (k === 'gym' ? gym : room);
    const removedNames = [];   // 방금 지운 공간 이름 (개방 설정 정리용)

    const listEditor = (title, a, key) => '<div class="' + CARD + '"><h2 class="font-bold text-lg">' + title + ' <span class="text-xs font-normal text-slate-400">바로 저장</span></h2><div class="space-y-2">' +
      a.map((x, i) => '<div class="flex gap-2"><input data-l="' + key + '" data-i="' + i + '" value="' + esc(x.value) + '" class="' + INP + ' flex-1"><button data-ldel="' + key + '" data-i="' + i + '" class="text-slate-400 hover:text-red-600">✕</button></div>').join('') +
      '</div><button data-ladd="' + key + '" class="' + BTN_G + '">+ 추가</button></div>';

    const table = (semKey, semName, spaces) => {
      const n = spaces.length;
      const sepL = 'border-left:2px solid #94a3b8;';
      const hdr = DAYS5.map(([, d]) => '<th colspan="' + n + '" class="border p-1 bg-slate-100" style="' + sepL + '">' + d + '</th>').join('');
      const sub2 = DAYS5.map(() => spaces.map((s, i) => '<th class="border p-0.5 leading-tight" style="font-size:0.625rem;overflow-wrap:anywhere;word-break:break-all;background:' + colorOf(i, s) + ';' + (i === 0 ? sepL : '') + '"><div>' + esc(s) + '</div><input type="color" data-color="' + esc(s) + '" value="' + colorOf(i, s) + '" style="width:14px;height:12px;padding:0;border:0;background:transparent;cursor:pointer"></th>').join('')).join('');
      const body = times.map((t, p) => '<tr><td class="border bg-slate-50 font-semibold text-xs text-center" style="white-space:nowrap">' + esc(t) + '</td>' + DAYS5.map(([dk]) => spaces.map((s, i) => {
        const k = dk + '|' + t + '|' + s, on = !!cfg[semKey][k];
        return '<td class="border text-center p-0" style="' + (on ? 'background:' + colorOf(i, s) + ';' : '') + (i === 0 ? sepL : '') + '"><input type="checkbox" style="width:14px;height:14px" data-sem="' + semKey + '" data-k="' + esc(k) + '" data-sp="' + esc(s) + '" ' + (on ? 'checked' : '') + '></td>';
      }).join('')).join('') + '</tr>').join('');
      return '<div class="' + SUBBOX + '"><div class="flex items-center justify-between"><h3 class="font-bold">' + semName + '</h3><button data-fold="' + semKey + '" class="' + BTN_G + ' !py-1">' + (open[semKey] ? '접기' : '펼치기') + '</button></div>' +
        (open[semKey] ? (n ? '<div class="overflow-x-auto"><table class="text-center border-collapse text-xs" style="table-layout:fixed;width:100%;min-width:' + (56 + n * 5 * 26) + 'px"><colgroup><col style="width:3.6rem"></colgroup><thead><tr><th rowspan="2" class="border bg-slate-100 text-xs" style="white-space:nowrap">교시</th>' + hdr + '</tr><tr>' + sub2 + '</tr></thead><tbody>' + body + '</tbody></table></div>' : '<p class="text-sm text-slate-400">공간을 먼저 추가하세요.</p>') : '') + '</div>';
    };

    const exPanel = (key, title, blue) => {
      const c = blue ? { btn: 'bg-blue-600 hover:bg-blue-700', item: 'bg-sky-100' } : { btn: 'bg-red-600 hover:bg-red-700', item: 'bg-pink-100' };
      const all = gym.map((x) => x.value).concat(room.map((x) => x.value)).filter(Boolean);
      return '<div class="' + SUBBOX + '"><h3 class="font-bold">' + title + '</h3><div class="flex flex-wrap gap-2 sticky top-0 bg-white">' +
        '<input type="date" data-exd="' + key + '" value="' + lastDate + '" class="' + INP + '"><select data-exp="' + key + '" class="' + INP + '">' + times.map((t) => '<option>' + esc(t) + '</option>').join('') + '</select>' +
        '<select data-exs="' + key + '" class="' + INP + '">' + all.map((s) => '<option>' + esc(s) + '</option>').join('') + '</select><button data-exadd="' + key + '" class="' + BTN + ' text-white ' + c.btn + '">' + (blue ? '열기' : '닫기') + '</button></div>' +
        '<div class="space-y-1 max-h-64 overflow-auto">' + (cfg[key] || []).map((e, i) => '<div class="flex items-center justify-between rounded-lg px-3 py-1.5 text-sm ' + c.item + '"><span>' + esc(e.date) + ' · ' + esc(e.period) + ' · ' + esc(e.space) + '</span><button data-exdel="' + key + '" data-i="' + i + '" class="text-slate-500 hover:text-red-700 px-2 py-1 -my-1 -mr-2 text-base leading-none" aria-label="삭제">✕</button></div>').join('') + '</div></div>';
    };

    const drawLists = () => {
      $('lists').innerHTML = listEditor('체육 공간', gym, 'gym') + listEditor('특별실', room, 'room');
      $('lists').querySelectorAll('[data-l]').forEach((el) => {
        el.onchange = () => { arr(el.dataset.l)[+el.dataset.i].value = el.value; saveList(el.dataset.l); };
        // Enter: 지금 칸을 저장하고 다음 칸으로 (마지막 칸이면 새 칸을 하나 만들어 줌)
        el.onkeydown = (e) => {
          if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault();
          const key = el.dataset.l, i = +el.dataset.i, a = arr(key); if (!el.value.trim()) return;
          const all = [...$('lists').querySelectorAll('[data-l="' + key + '"]')];
          if (i < all.length - 1) { all[i + 1].focus(); return; }   // 다음 칸이 있으면 그리로 (벗어날 때 저장됨)
          const changed = a[i].value !== el.value; a[i].value = el.value; el.onchange = null;
          a.push({ orig: '', value: '' }); drawLists(); if (changed) saveList(key);
          [...$('lists').querySelectorAll('[data-l="' + key + '"]')].pop().focus();
        };
      });
      $('lists').querySelectorAll('[data-ldel]').forEach((b) => b.onclick = async () => {
        const key = b.dataset.ldel, item = arr(key)[+b.dataset.i]; if (!item) return;
        arr(key).splice(+b.dataset.i, 1); if (item.orig) removedNames.push(item.orig); drawLists();
        await saveList(key);
        if (item.orig) {   // 이 공간에 입력해 둔 시간표가 있으면 목록을 보여 주고 고른 것만 삭제
          let rows = []; try { rows = await GP.listSpaceData(item.orig); } catch (e) { /* 목록을 못 읽어도 공간 삭제는 끝난 상태 */ }
          if (rows.length) await spaceDataDialog(item.orig, rows);
        }
        drawOrphans();
      });
      $('lists').querySelectorAll('[data-ladd]').forEach((b) => b.onclick = () => { const a = arr(b.dataset.ladd); a.push({ orig: '', value: '' }); drawLists(); [...$('lists').querySelectorAll('[data-l="' + b.dataset.ladd + '"]')].pop().focus(); });
    };
    // 공간 목록: 추가·수정·삭제를 바로 data_basic(list_gym / list_room)에 저장하고, 이름이 바뀐 공간의 개방 설정도 함께 옮깁니다.
    const saveList = (key) => autosave(async () => {
      const items = arr(key).map((x) => ({ orig: x.orig, value: x.value.trim() })).filter((x) => x.value);
      if (new Set(items.map((x) => x.value)).size !== items.length) throw new Error('중복된 이름이 있습니다.');
      await GP.writeList(key === 'gym' ? 'list_gym' : 'list_room', items.map((x) => ({ value: x.value })));
      const renamed = {}; items.forEach((x) => { if (x.orig && x.orig !== x.value) renamed[x.orig] = x.value; });
      const removed = removedNames.filter((o) => !items.some((x) => x.value === o)); removedNames.length = 0;
      for (const o of Object.keys(renamed)) await GP.renameSpaceData(o, renamed[o]);
      await mutateOpen((c) => {
        const fix = (obj) => Object.keys(obj).forEach((k) => { const m = k.match(/^((?:[A-Za-z]+|\d)\|[^|]*\|)(.+)$/); if (!m) return; if (renamed[m[2]]) { obj[m[1] + renamed[m[2]]] = obj[k]; delete obj[k]; } else if (removed.indexOf(m[2]) >= 0) delete obj[k]; });
        fix(c.sem1); fix(c.sem2);
        ['exceptions', 'closeExceptions'].forEach((n) => { c[n] = (c[n] || []).map((e) => (renamed[e.space] ? Object.assign({}, e, { space: renamed[e.space] }) : e)).filter((e) => removed.indexOf(e.space) < 0); });
        Object.keys(renamed).forEach((o) => { if (c.colors[o]) { c.colors[renamed[o]] = c.colors[o]; delete c.colors[o]; } });
      });
      cfg = await GP.loadOpen(openYear);
      arr(key).forEach((x) => { if (x.value.trim()) x.orig = x.value.trim(); });
      drawTables(); drawAuto();
    });

    const drawTables = () => {
      const spaces = (sub === 'gym' ? gym : room).map((x) => x.value).filter(Boolean);
      $('tables').innerHTML = '<div class="' + CARD + '"><div class="flex gap-2"><button data-sub="gym" class="' + BTN + ' ' + (sub === 'gym' ? 'bg-indigo-600 text-white' : 'bg-white border') + '">체육 공간 개방 설정</button><button data-sub="room" class="' + BTN + ' ' + (sub === 'room' ? 'bg-indigo-600 text-white' : 'bg-white border') + '">특별실 개방 설정</button></div>' +
        table('sem1', '1학기', spaces) + table('sem2', '2학기', spaces) +
        '<h3 class="font-bold pt-1">예외 설정</h3><div class="grid md:grid-cols-2 gap-3">' + exPanel('exceptions', '닫힌 곳 열기', true) + exPanel('closeExceptions', '열린 곳 닫기', false) + '</div></div>';   // 체육/특별실 개방 설정·1학기·2학기·예외 설정을 하나의 흰 상자 안에
      bindTables(spaces);
    };
    const bindTables = () => {
      const root = $('tables');
      root.querySelectorAll('[data-sub]').forEach((b) => b.onclick = () => { sub = b.dataset.sub; drawTables(); });
      root.querySelectorAll('[data-fold]').forEach((b) => b.onclick = () => { open[b.dataset.fold] = !open[b.dataset.fold]; drawTables(); });
      root.querySelectorAll('input[data-sem]').forEach((cb) => cb.onchange = () => {
        const { sem, k, sp } = cb.dataset; const idx = (sub === 'gym' ? gym : room).filter((x) => x.value).findIndex((x) => x.value === sp);
        cb.parentElement.style.background = cb.checked ? colorOf(idx, sp) : ''; if (cb.checked) cfg[sem][k] = true; else delete cfg[sem][k];
        mutateOpen((c) => { if (cb.checked) c[sem][k] = true; else delete c[sem][k]; });
      });
      root.querySelectorAll('input[data-color]').forEach((inp) => inp.onchange = () => { cfg.colors[inp.dataset.color] = inp.value; mutateOpen((c) => { c.colors[inp.dataset.color] = inp.value; }).then(drawTables); });
      root.querySelectorAll('[data-exadd]').forEach((b) => b.onclick = () => {
        const k = b.dataset.exadd; const date = root.querySelector('[data-exd="' + k + '"]').value; if (!date) return toast('날짜를 입력하세요.', true);
        const e = { date, period: root.querySelector('[data-exp="' + k + '"]').value, space: root.querySelector('[data-exs="' + k + '"]').value };
        if ((cfg[k] || []).some((x) => x.date === e.date && String(x.period) === String(e.period) && x.space === e.space)) return toast('이미 같은 날짜·교시·공간이 ' + (k === 'exceptions' ? '[닫힌 곳 열기]' : '[열린 곳 닫기]') + '에 들어 있습니다.', true);   // 같은 내용 중복 입력 막기
        lastDate = date; cfg[k] = (cfg[k] || []).concat([e]); drawTables();   // 화면은 바로 고치고 저장은 뒤에서 진행(모바일에서 반응이 없어 보이던 문제)
        mutateOpen((c) => { if (!(c[k] || []).some((x) => x.date === e.date && String(x.period) === String(e.period) && x.space === e.space)) c[k] = (c[k] || []).concat([e]); }).then(() => toast('저장되었습니다.'));
      });
      root.querySelectorAll('[data-exdel]').forEach((b) => b.onclick = () => { const k = b.dataset.exdel, i = +b.dataset.i; const e = cfg[k][i]; if (!e) return; cfg[k].splice(i, 1); drawTables();
        mutateOpen((c) => { c[k] = (c[k] || []).filter((x) => !(x.date === e.date && x.period === e.period && x.space === e.space)); }).then(() => toast('삭제되었습니다.')); });
    };
    const drawOrphans = async () => {
      let list = []; try { list = await GP.spaceOrphans(); } catch (e) { /* 무시 */ }
      const box = $('orphans'); if (!box) return;
      box.innerHTML = list.length ? '<div class="' + CARD + ' border-amber-300 bg-amber-50"><h2 class="font-bold text-lg">삭제된 공간의 남은 데이터 <span class="text-xs font-normal text-slate-500">삭제하기 전까지 월간·반별 시간표에 계속 표시됩니다</span></h2>' +
        '<p class="text-sm text-slate-600">공간 목록에서 지운 공간 이름으로 입력된 시간표가 남아 있습니다. 필요 없으면 삭제하세요.</p>' +
        list.map((o, i) => '<div class="flex items-center justify-between bg-white border rounded-lg px-3 py-1.5 text-sm"><span><b>' + esc(o.place || '(이름 없음)') + '</b> · ' + (o.col === 'data_gym_timetable' ? '체육 공간' : '특별실') + ' · ' + o.count + '건</span><button data-orph="' + i + '" class="text-red-600 font-semibold">내용 보기·삭제</button></div>').join('') +
        '<div class="text-right"><button id="orphAll" class="' + BTN + ' text-white bg-red-600 hover:bg-red-700">모두 삭제</button></div></div>' : '';
      box.querySelectorAll('[data-orph]').forEach((b) => b.onclick = async () => { const o = list[+b.dataset.orph]; const rows = await GP.listSpaceData(o.place); if (rows.length) await spaceDataDialog(o.place, rows); drawOrphans(); });
      const all = $('orphAll'); if (all) all.onclick = () => { if (!confirm('남은 데이터 ' + list.reduce((a, o) => a + o.count, 0) + '건을 모두 삭제할까요?')) return; autosave(() => GP.purgeSpaceData(null), '삭제했습니다.').then(drawOrphans); };
    };
    // 공간 자동 배정 (개방 설정 아래)
    let autoUi = null;
    const drawAuto = () => { if (autoUi) autoUi.redraw(); };
    view.innerHTML = '<div class="space-y-5"><div id="orphans"></div><div id="lists" class="grid md:grid-cols-2 gap-5"></div><div id="tables" class="space-y-5"></div><div id="autoSpace"></div><div id="schoolSync"></div></div>';
    drawLists(); drawTables(); drawOrphans();
    if (window.GPAutoSpace) autoUi = await window.GPAutoSpace.render({ el: $('autoSpace'), toast, esc, BTN, BTN_P, BTN_G, INP, CARD, times,
      getSpaces: () => ({ gym: gym.map((x) => (x.orig || '').trim()).filter(Boolean), room: room.map((x) => (x.orig || '').trim()).filter(Boolean) }), getCfg: () => cfg });
    if (window.GPSchoolSync) { try { await window.GPSchoolSync.render($('schoolSync'), { toast, esc, BTN, BTN_P, BTN_G, INP, CARD }); } catch (e) { console.error(e); } }   // 학교 특별실 앱 연동
  }

  // ================================================================ 4) 비밀번호 / 데이터 관리
  // ================================================================ 예산 설정
  let bdSel = 'all';   // 예산 설정에서 보고 있는 예산 페이지 ('all' = 전체)
  async function renderBudget() {
    view.innerHTML = '<p class="text-slate-400">불러오는 중...</p>';
    try { const j = sessionStorage.getItem('gp_admin_budget_page'); if (j) { sessionStorage.removeItem('gp_admin_budget_page'); bdSel = j; } } catch (e) { /* 무시 */ }
    const rowsB = await GP.getCol('data_budget'); const lines = await GP.budgetLines();
    const sheetCfg = await GP.getCfg('budget_sheets', { sheets: [] });
    const curY = Number((await APP.getGeneral()).year);
    const PAGES = [['budget', '학년 예산'], ['fee', '학년회비']].concat((Array.isArray(sheetCfg.sheets) ? sheetCfg.sheets : []).filter((x) => x.id === 'classfee' || !Number(x.year) || Number(x.year) === curY).map((x) => ['sheet:' + x.id, x.name]));   // 추가한 예산 페이지는 만든 학년도에만
    if (bdSel !== 'all' && !PAGES.some((x) => x[0] === bdSel)) bdSel = 'all';
    const pageName = (id) => (PAGES.find((x) => x[0] === id) || [id, id])[1];
    let layout = await GP.getCfg('budget_layout', {}); if (!layout || typeof layout !== 'object') layout = {};
    if (layout.supply && !layout.supply1) { layout.supply1 = layout.supply; delete layout.supply; }
    let items = (await GP.readList('list_budget')).map((i) => ({ name: i.value, amount: num(i.row.list_budget_amount), color: str(i.row.list_budget_color).trim(), pages: str(i.row.list_budget_pages).trim() ? str(i.row.list_budget_pages).split(',').filter(Boolean).map((p) => (p === 'supply' ? 'supply1' : p)) : ['budget'],
      kind: str(i.row.list_budget_kind).trim(), classes: str(i.row.list_budget_classes).split(',').map((x) => x.trim()).filter(Boolean), common: (i.row.list_budget_common === undefined || i.row.list_budget_common === null) ? '' : i.row.list_budget_common, bar: str(i.row.list_budget_bar).trim() !== '0', ov: str(i.row.list_budget_ov).trim() }));
    const allClasses = (await APP.getGeneral()).classNames.slice();   // 반별사용액 통계의 기본 학급 = 관리자 > 학년 기초 설정의 학급
    items.forEach((it) => { if (/학년회비|친목회비/.test(it.name) && it.pages.indexOf('budget') >= 0 && it.pages.indexOf('fee') < 0) it.pages = it.pages.map((x) => (x === 'budget' ? 'fee' : x)); });   // 학년회비류는 '학년회비' 페이지로
    // 학년 개요 표시(켬/끔): 따로 정하지 않은 카드는 학년 예산 페이지에 있으면 켬, 다른 예산 페이지만이면 끔
    items.forEach((it) => { it.ov = it.ov === '1' ? true : it.ov === '0' ? false : (it.pages.indexOf('overview') >= 0 || it.pages.indexOf('budget') >= 0); it.pages = it.pages.filter((x) => x !== 'overview'); });
    const used = (name) => lines.filter((r) => r.name === name && !r.fee).reduce((a, r) => a + r.amount, 0);
    const added = (name) => lines.filter((r) => r.name === name && r.fee).reduce((a, r) => a + r.amount, 0);   // 학년회비 등 학급을 체크한 줄 = 배정액에 추가
    const colorOf = (it) => it.color || PALETTE[items.indexOf(it) % PALETTE.length];   // 색을 정하지 않은 카드는 전체 순서 기준의 기본 색
    const fmt = (n) => Number(n).toLocaleString();
    const save = () => autosave(() => GP.writeList('list_budget', items.map((i) => ({ value: i.name, extra: { list_budget_amount: i.amount, list_budget_color: i.color || '', list_budget_pages: i.pages.join(','), list_budget_kind: i.kind || '', list_budget_classes: (i.classes || []).join(','), list_budget_common: i.common === undefined ? '' : i.common, list_budget_bar: i.bar === false ? '0' : '', list_budget_ov: i.ov ? '1' : '0' } }))));
    const saveLayout = () => autosave(() => GP.setCfg('budget_layout', layout));
    const shown = () => {   // 지금 화면에 보이는 카드(그 페이지에서 정한 순서)
      if (bdSel === 'all') return items.slice();
      const lay = Array.isArray(layout[bdSel]) ? layout[bdSel] : []; const pos = (n) => { const i = lay.indexOf(n); return i < 0 ? 1e6 : i; };
      return items.filter((i) => i.pages.indexOf(bdSel) >= 0).map((it, k) => ({ it, k })).sort((x, y) => pos(x.it.name) - pos(y.it.name) || x.k - y.k).map((x) => x.it);
    };
    // 이름·배정액·표시할 페이지 입력창 (수정/추가 공통)
    function editDialog(it, statsNew) {
      return new Promise((resolve) => {
        const stats = statsNew || (it && it.kind === 'classStats');   // 반별사용액 통계 카드
        const pages = it ? it.pages : [bdSel === 'all' ? 'budget' : bdSel];
        const selCls = it && it.classes && it.classes.length ? it.classes : allClasses;
        const wrap = document.createElement('div'); wrap.className = 'fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50';
        wrap.innerHTML = '<div class="bg-white rounded-2xl p-5 w-full max-w-sm space-y-3"><h3 class="font-bold text-lg">' + (stats ? '반별 사용액 통계 ' + (it ? '수정' : '추가') : (it ? '예산 수정' : '예산 추가')) + '</h3>' +
          (stats ? '<p class="text-xs text-slate-500">총액만 넣으면 반별배부액 = (총액 − 학년공통사용액) ÷ 학급 수, 학급별 사용액과 잔액은 예산 표(학급별수량 칸)에서 자동으로 계산합니다. 반별배부액보다 많이 쓴 반은 빨간 굵은 글씨로 보입니다.</p>' : '') +
          '<label class="text-sm font-semibold block">예산 이름<input id="bdN" class="' + INP + ' w-full mt-1" value="' + esc(it ? it.name : '') + '" placeholder="예: 체험학습비"></label>' +
          '<label class="text-sm font-semibold block">' + (stats ? '총액 <span class="text-red-500">*</span>' : '배정액') + '<input id="bdA" inputmode="numeric" class="' + INP + ' w-full mt-1 text-right" value="' + (it ? fmt(it.amount) : '') + '" placeholder="0"></label>' +
          (stats ? '<label class="text-sm font-semibold block">학년공통사용액 <span class="font-normal text-slate-400">(선택 · 비우면 표에서 학급이 정해지지 않은 금액으로 자동)</span><input id="bdC" inputmode="numeric" class="' + INP + ' w-full mt-1 text-right" value="' + (it && it.common !== '' && it.common !== undefined ? fmt(num(it.common)) : '') + '" placeholder="자동"></label>' +
            '<div class="text-sm font-semibold">학급 <span class="font-normal text-slate-400">(기본: 학년 기초 설정의 학급)</span><div class="flex flex-wrap gap-x-3 gap-y-1 mt-1 font-normal">' + allClasses.map((c) => '<label class="flex items-center gap-1"><input type="checkbox" class="bdK" value="' + esc(c) + '" ' + (selCls.indexOf(c) >= 0 ? 'checked' : '') + '>' + esc(c) + '</label>').join('') + '</div></div>' : '') +
          (stats ? '' : '<label class="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" id="bdBar" class="w-4 h-4"' + (it && it.bar === false ? '' : ' checked') + '>예산 이름 옆에 사용 비율 막대 표시</label>') +
          '<div class="text-sm font-semibold">표시할 예산 페이지<div class="flex flex-wrap gap-x-4 gap-y-1 mt-1 font-normal">' + PAGES.map((x) => '<label class="flex items-center gap-1.5"><input type="checkbox" class="bdP" value="' + esc(x[0]) + '" ' + (pages.indexOf(x[0]) >= 0 ? 'checked' : '') + '>' + esc(x[1]) + '</label>').join('') + '</div></div>' +
          '<p id="bdE" class="text-sm font-semibold text-red-600 hidden"></p>' +
          '<div class="flex justify-between gap-2 pt-1"><div>' + (it ? '<button id="bdDel" class="px-4 py-2 rounded-lg bg-white border border-red-200 text-red-600 text-sm font-semibold">삭제</button>' : '') + '</div>' +
          '<div class="flex gap-2"><button id="bdNo" class="' + BTN_G + '">취소</button><button id="bdOk" class="' + BTN_P + '">' + (it ? '저장' : '추가') + '</button></div></div></div>';
        document.body.appendChild(wrap);
        const done = (v) => { wrap.remove(); resolve(v); };
        const A = wrap.querySelector('#bdA'); A.onblur = () => { const n = num(A.value.replace(/,/g, '')); A.value = A.value.trim() ? fmt(n) : ''; };
        const C = wrap.querySelector('#bdC'); if (C) C.onblur = () => { const n = num(C.value.replace(/,/g, '')); C.value = C.value.trim() ? fmt(n) : ''; };
        wrap.querySelector('#bdNo').onclick = () => done(null);
        if (it) wrap.querySelector('#bdDel').onclick = () => { if (confirm('[' + it.name + '] 예산을 삭제할까요?\n예산 표에 입력된 내역은 그대로 남습니다.')) done({ del: true }); };
        const ok = () => {
          const name = wrap.querySelector('#bdN').value.trim(), amount = num(A.value.replace(/,/g, '')), err = wrap.querySelector('#bdE');
          const pg = [...wrap.querySelectorAll('.bdP')].filter((c) => c.checked).map((c) => c.value);
          const bad = !name ? '예산 이름을 입력하세요.' : items.some((x) => x !== it && x.name === name) ? '같은 이름의 예산이 이미 있습니다.' : /[\/,]/.test(name) ? '예산 이름에는 / 와 , 를 쓸 수 없습니다.' : '';
          const cls = stats ? [...wrap.querySelectorAll('.bdK')].filter((c) => c.checked).map((c) => c.value) : [];
          const bad2 = bad || (stats && !(amount > 0) ? '총액을 입력하세요.' : stats && !cls.length ? '학급을 하나 이상 고르세요.' : '');
          if (bad2) { err.textContent = bad2; err.classList.remove('hidden'); return; }
          done(stats ? { name, amount, pages: pg, kind: 'classStats', classes: cls.length === allClasses.length ? [] : cls, common: C && C.value.trim() ? num(C.value.replace(/,/g, '')) : '' } : { name, amount, pages: pg, bar: wrap.querySelector('#bdBar') ? wrap.querySelector('#bdBar').checked : true });
        };
        wrap.querySelector('#bdOk').onclick = ok; wrap.onkeydown = (e) => { if (e.key === 'Enter') ok(); else if (e.key === 'Escape') done(null); };
        wrap.querySelector('#bdN').focus();
      });
    }
    const draw = guardDraw(() => {
      const list = shown();
      const tabBtn = (id, name) => '<button data-bp="' + esc(id) + '" class="px-3 py-1.5 rounded-full text-sm font-bold ' + (bdSel === id ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200') + '">' + esc(name) + '</button>';
      view.innerHTML = '<div class="' + CARD + '"><h2 class="font-bold text-lg">예산 카드 <span class="text-xs font-normal text-slate-400">카드를 끌어서 순서를 바꾸고, 🎨 로 배경색을, ✏️ 로 이름·배정액·표시할 예산 페이지를 바꿉니다. 바꾼 내용은 예산 페이지에 바로 반영됩니다.</span></h2>' +
        '<div class="flex flex-wrap items-center gap-2"><span class="text-sm font-semibold text-slate-500 mr-1">보기</span>' + tabBtn('all', '전체') + PAGES.map((x) => tabBtn(x[0], x[1])).join('') + '</div>' +
        (bdSel === 'all' ? '<p class="text-xs text-slate-400">전체 보기에서는 모든 예산 카드가 보이고, 끌어서 바꾼 순서가 기본 순서가 됩니다. 예산 페이지별로 순서를 따로 정하려면 위에서 그 페이지를 고르세요.</p>' : '<p class="text-xs text-slate-400">[' + esc(pageName(bdSel)) + '] 페이지에 표시되는 카드입니다. 여기서 끌어서 바꾼 순서는 이 페이지에만 적용됩니다.</p>') +
        '<div id="bdCards" class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">' + list.map((it, i) => {
          const u = used(it.name), asg = it.amount + added(it.name), bal = asg - u;
          const where = it.pages.length ? it.pages.map(pageName).join(' · ') : '표시 안 함';
          return '<div class="bdc relative border border-slate-300 rounded-xl p-3 shadow-sm" data-i="' + i + '" style="background:' + colorOf(it) + '">' +
            '<div class="flex items-center justify-between gap-1 border-b border-black/10 pb-1 mb-1"><span class="bdgrip dnd-handle select-none text-slate-500 px-1" title="끌어서 순서 변경">⠿</span><span class="font-bold text-sm break-all flex-1">' + esc(it.name) + '</span>' +
            '<span class="flex shrink-0 gap-1"><label class="cursor-pointer relative" title="배경색">🎨<input type="color" data-color="' + i + '" value="' + colorOf(it) + '" class="absolute inset-0 opacity-0 cursor-pointer w-full h-full"></label><button data-edit="' + i + '" title="수정">✏️</button></span></div>' +
            '<div class="flex justify-between text-xs"><span>배정액</span><b>' + fmt(asg) + '</b></div><div class="flex justify-between text-xs"><span>사용액</span><b>' + fmt(u) + '</b></div>' +
            '<div class="flex justify-between text-sm mt-1 pt-1 border-t border-black/10"><span>잔액</span><b class="' + (bal < 0 ? 'text-red-600' : 'text-blue-700') + '">' + fmt(bal) + '</b></div>' +
            '<label class="bd-ov flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 mt-1 pt-1 border-t border-black/10 cursor-pointer" title="학년 개요 페이지의 학년 예산에 이 카드를 보일지 정합니다">학년 개요에 표시<input type="checkbox" class="gp-sw" data-ovt="' + i + '"' + (it.ov ? ' checked' : '') + '></label>' +
            '<div class="text-[11px] text-slate-500 mt-1 pt-1 border-t border-black/10 leading-tight">' + (it.kind === 'classStats' ? '<b class="text-indigo-600">반별 사용액 통계</b> · ' : '') + '표시: ' + esc(where) + (it.kind !== 'classStats' && it.bar === false ? ' · 막대 숨김' : '') + '</div></div>';
        }).join('') + '<button id="bdAdd" class="border-2 border-dashed border-slate-300 rounded-xl text-3xl font-bold text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 min-h-[110px]" title="예산 추가">+</button><button id="bdAddStats" class="border-2 border-dashed border-indigo-200 rounded-xl text-sm font-bold text-indigo-400 hover:bg-indigo-50 hover:text-indigo-600 min-h-[110px] px-2" title="반별 사용액 통계 추가">+ 반별 사용액<br>통계</button></div>' +
        (list.length ? '' : '<p class="text-sm text-slate-400">이 페이지에 표시되는 예산 카드가 없습니다. + 로 추가하거나, 전체 보기에서 카드의 ✏️ 로 표시할 페이지를 고르세요.</p>') + '</div>';
      view.querySelectorAll('[data-bp]').forEach((b) => b.onclick = () => { bdSel = b.dataset.bp; draw(); });
      const box = $('bdCards');
      box.querySelectorAll('[data-edit]').forEach((b) => b.onclick = async () => {
        const it = list[+b.dataset.edit], r = await editDialog(it); if (!r) return;
        if (r.del) { items.splice(items.indexOf(it), 1); Object.keys(layout).forEach((k) => { if (Array.isArray(layout[k])) layout[k] = layout[k].filter((n) => n !== it.name); }); await save(); await saveLayout(); return draw(); }
        const old = it.name; it.name = r.name; it.amount = r.amount; it.pages = r.pages; if (r.bar !== undefined) it.bar = r.bar; if (r.kind) { it.kind = r.kind; it.classes = r.classes; it.common = r.common; }
        if (old !== r.name) Object.keys(layout).forEach((k) => { if (Array.isArray(layout[k])) layout[k] = layout[k].map((n) => (n === old ? r.name : n)); });
        await save(); if (old !== r.name) await saveLayout();
        if (old !== r.name) {   // 예산 표에 이미 입력한 내역도 새 이름으로 맞춤
          const hit = rowsB.filter((x) => str(x.budget_name).trim() === old);
          if (hit.length) { await GP.commit(hit.map((x) => ({ type: 'update', col: 'data_budget', id: x._id, data: { budget_name: r.name } }))); GP.invalidate('data_budget'); hit.forEach((x) => { x.budget_name = r.name; }); }
        }
        draw();
      });
      box.querySelectorAll('input[data-ovt]').forEach((c) => { c.onchange = () => { list[+c.dataset.ovt].ov = c.checked; save(); }; });
      box.querySelectorAll('input[data-color]').forEach((inp) => { inp.onchange = () => { list[+inp.dataset.color].color = inp.value; save(); draw(); }; });
      $('bdAdd').onclick = async () => { const r = await editDialog(null); if (!r || r.del) return; const it = { name: r.name, amount: r.amount, color: '', pages: r.pages, bar: r.bar, ov: r.pages.indexOf('budget') >= 0 }; items.push(it); await save(); draw(); };
      $('bdAddStats').onclick = async () => { const r = await editDialog(null, true); if (!r || r.del) return; items.push({ name: r.name, amount: r.amount, color: '', pages: r.pages, kind: 'classStats', classes: r.classes, common: r.common, ov: r.pages.indexOf('budget') >= 0 }); await save(); draw(); };
      // 끌어서 순서 바꾸기 (마우스·터치 모두: 카드 왼쪽 위 ⠿ 를 잡고 끕니다)
      if (!box._dnd) { box._dnd = true; DnD.bind(box, { handle: '.bdgrip', item: '.bdc', drop: '.bdc', axis: 'x', onDrop: (el, tgt, after) => {
        const from = +el.dataset.i, to = +tgt.dataset.i; let dest = to + (after ? 1 : 0); const cur = shown(); const order = cur.slice(); const [m] = order.splice(from, 1); if (from < dest) dest--; order.splice(dest, 0, m);
        if (bdSel === 'all') { items = order; save(); } else { layout[bdSel] = order.map((x) => x.name); saveLayout(); }
        draw();
      } }); }
    });
    draw();
  }

  // 보안 규칙: 설정 파일(firebase-config.js)의 authDomain 으로 로그인 계정 주소를 채움(다른 프로젝트에서도 그대로 사용)
  const RULES_TEXT = "rules_version = '2';\n// GradePlanner 보안 규칙 (학년별 자료: 처음 쓰던 학년은 원래 이름, 다른 학년은 컬렉션 이름 앞에 g<학년>__)\n//  - 학생 명렬표·쇼핑몰 ID·내선번호 파일·특별실 비밀번호: 비밀번호로 로그인한 사람만 읽고 쓸 수 있음\n//  - 비밀번호 사본(gp_secret)·학년 선택(gp_global 쓰기): 관리자만\n//  - 그 밖의 시간표·일정 등: 지금처럼 누구나 보고 고칠 수 있음\nservice cloud.firestore {\n  match /databases/{database}/documents {\n    function isAdmin() { return request.auth != null && request.auth.token.email == 'gp-admin@{{DOMAIN}}'; }\n    function isMember() { return isAdmin() || (request.auth != null && request.auth.token.email == 'gp-access@{{DOMAIN}}'); }\n    function isPriv(col) { return col.matches('(g[1-6]__)?(data_student|data_mall|gp_private)'); }\n    function isFiles(col) { return col.matches('(g[1-6]__)?data_files'); }\n    function isCfg(col) { return col.matches('(g[1-6]__)?app_config'); }\n\n    match /gp_secret/{doc} { allow read, write: if isAdmin(); }\n    match /gp_global/{doc} { allow read: if true; allow write: if isAdmin(); }\n    match /{col}/{doc} {\n      allow read: if col != 'gp_secret' && col != 'gp_global' && (isPriv(col) ? isMember() : (isFiles(col) ? (isMember() || !doc.matches('ext_.*')) : true));\n      allow write: if col != 'gp_secret' && col != 'gp_global' && (isPriv(col) ? isMember() : (isFiles(col) ? (isMember() || !doc.matches('ext_.*')) : (isCfg(col) ? (isAdmin() || !(doc in ['security', 'passwords', 'room_passwords'])) : true)));\n    }\n  }\n}\n".split('{{DOMAIN}}').join((window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.authDomain) || ((window.FIREBASE_CONFIG || {}).projectId + '.firebaseapp.com'));
  async function renderSecCard() {
    const box = $('secCard'); if (!box) return;
    let st; try { st = await GP.securityStatus(); } catch (e) { st = { on: false, rules: null, err: String(e) }; }
    const ok = (t) => '<span class="font-semibold" style="color:#047857">✔ ' + t + '</span>', bad = (t) => '<span class="font-semibold" style="color:#dc2626">✘ ' + t + '</span>';
    const step1 = st.on ? ok('비밀번호 확인을 Firebase 로그인으로 처리 중 (비밀번호가 공개 설정에 없음)') :
      bad('예전 방식(비밀번호가 공개 설정에 저장됨)') + '<div class="text-xs text-slate-500 mt-1">Firebase 콘솔 › Authentication › 로그인 방법에서 <b>이메일/비밀번호</b>를 사용 설정한 뒤, 이 관리자 페이지에 다시 로그인하면 자동으로 전환됩니다.' + (st.err ? '<br><span style="color:#dc2626">전환 실패 이유: ' + esc(st.err) + '</span>' : '') + '</div>';
    const step2 = st.rules === true ? ok('보안 규칙 적용됨 — 로그인하지 않은 사람은 명렬표·쇼핑몰 ID·내선번호·특별실 비밀번호를 읽을 수 없음') :
      (st.rules === 'old' ? bad('보안 규칙을 새 규칙으로 바꿔야 합니다 — 지금 규칙은 다른 학년 자료(명렬표 등)를 막지 못합니다') : st.rules === false ? bad('보안 규칙이 아직 적용되지 않음 — 지금은 누구나 데이터를 읽을 수 있습니다') : '<span class="font-semibold" style="color:#b45309">? 보안 규칙 확인 실패(인터넷 연결 확인)</span>') +
      (st.rules === true ? '' : '<div class="text-xs text-slate-500 mt-1">' + (st.on ? '' : '<b>1번을 먼저 마친 뒤</b> ') + 'Firebase 콘솔 › Firestore Database › <b>규칙</b> 탭의 내용을 아래 규칙으로 모두 바꾸고 <b>게시</b>를 누르세요.</div>' +
        '<div class="mt-2 flex gap-2"><button id="copyRules" type="button" class="' + BTN_G + ' !py-1 text-xs">보안 규칙 복사</button><button id="showRules" type="button" class="' + BTN_G + ' !py-1 text-xs">규칙 보기</button></div><pre id="rulesPre" class="hidden mt-2 text-[11px] bg-slate-50 border rounded-lg p-2 overflow-x-auto whitespace-pre">' + esc(RULES_TEXT) + '</pre>');
    box.innerHTML = '<h2 class="font-bold text-lg">보안 상태</h2><ol class="text-sm space-y-3 list-decimal pl-5"><li>' + step1 + '</li><li>' + step2 + '</li>' +
      '<li class="text-slate-600">권장: 1·2번을 마친 뒤 Firebase 콘솔 › Authentication › 설정 › 사용자 작업에서 <b>“생성(가입) 사용”</b>을 꺼 두면 다른 사람이 로그인 계정을 새로 만들 수 없습니다.</li></ol>' +
      '<p class="text-xs text-slate-400 mt-2">비밀번호 페이지의 로그인은 다른 메뉴로 옮기거나, 새로고침하거나, 20분 동안 조작이 없으면 자동으로 풀립니다.</p>';
    const cp = $('copyRules'); if (cp) cp.onclick = async () => { try { await navigator.clipboard.writeText(RULES_TEXT); toast('보안 규칙을 복사했습니다. 콘솔 규칙 탭에 붙여 넣으세요.'); } catch (e) { $('rulesPre').classList.remove('hidden'); toast('복사가 막혀 있어 규칙을 펼쳤습니다. 직접 선택해 복사하세요.', true); } };
    const sh = $('showRules'); if (sh) sh.onclick = () => $('rulesPre').classList.toggle('hidden');
  }
  async function renderData() {
    const years = await APP.detectYears(); const g = await APP.getGeneral();
    if (g.year && years.indexOf(g.year) < 0) years.push(g.year); years.sort((a, b) => a - b);
    view.innerHTML = '<div class="space-y-5"><div id="secCard" class="' + CARD + '"><h2 class="font-bold text-lg">보안 상태</h2><p class="text-sm text-slate-400">확인 중...</p></div>' +
      '<div class="' + CARD + '"><h2 class="font-bold text-lg">비밀번호 변경</h2><p class="text-sm text-slate-500">보안을 위해 지금 비밀번호는 화면에 보여 주지 않습니다. 바꿀 칸만 새로 입력하세요(빈 칸은 그대로). 새 비밀번호는 <b>6자 이상</b>, 숫자와 영문을 섞으면 더 안전합니다.</p><div class="grid sm:grid-cols-3 gap-3">' +
      '<label class="text-sm font-semibold">지금 관리자 비밀번호<span class="block text-xs font-normal text-slate-400">본인 확인용</span><input id="pwCur" type="password" autocomplete="current-password" class="' + INP + ' w-full mt-1"></label>' +
      '<label class="text-sm font-semibold">새 페이지 접근 비밀번호<span class="block text-xs font-normal text-slate-400">명렬표·내선번호·쇼핑몰 ID·특별실 비밀번호</span><input id="pwAccess" type="password" autocomplete="new-password" class="' + INP + ' w-full mt-1"></label>' +
      '<label class="text-sm font-semibold">새 관리자 비밀번호<span class="block text-xs font-normal text-slate-400">이 관리자 페이지 접근용</span><input id="pwAdmin" type="password" autocomplete="new-password" class="' + INP + ' w-full mt-1"></label></div>' +
      '<div class="text-right"><button id="savePw" class="' + BTN_P + '">비밀번호 변경</button></div></div>' +
      '<div id="iconCard"></div>' +
      '<div class="' + CARD + '" style="border-color:#fecaca;border-left:4px solid #ef4444"><h2 class="font-bold text-lg flex items-center gap-2" style="color:#dc2626"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>데이터 삭제 및 다운로드</h2><p class="text-sm text-slate-500">선택한 학년도(2월 1일~다음 해 2월 말일)의 데이터 중 항목을 팝업에서 골라 <b>내려받거나</b>(엑셀, 이미지·파일이 있으면 zip) <b style="color:#dc2626">지웁니다</b>. <span style="color:#dc2626">지운 데이터는 되돌릴 수 없으니, 지우기 전에 먼저 내려받아 보관해 두세요.</span><br>학년도를 바꾸면 명렬표·기초시간표·예산·강좌·이미지·교실배치도·내선번호는 새 학년도에서 빈 화면으로 보이고, 이전 데이터는 여기서 삭제하기 전까지 남아 있습니다.<br>쇼핑몰 ID, 바로가기, 특별실 비밀번호, 학급·과목·교시·공간 목록은 팝업 맨 위에 따로 있으며 <b>직접 체크했을 때만</b> 지워집니다. 페이지 접근·관리자 비밀번호는 지우지 않고 위의 [비밀번호 변경]으로 바꿉니다.</p>' +
      '<div class="flex gap-2 items-center"><select id="delYear" class="' + INP + '">' + years.map((y) => '<option value="' + y + '">' + y + '학년도</option>').join('') + '</select><button id="delBtn" class="' + BTN + ' text-white" style="background:#dc2626">삭제·다운로드할 항목 고르기</button></div></div>' +
      '<div class="' + CARD + '"><h2 class="font-bold text-lg">임시 저장 데이터 새로고침</h2><p class="text-sm text-slate-500">속도와 사용량을 줄이려고 기기에 저장해 둔 데이터는 앱에서 저장할 때마다 자동으로 갱신됩니다. 파이어베이스 콘솔에서 데이터를 직접 고쳤다면 이 버튼으로 모든 기기가 새로 받게 하세요.</p><button id="resetCache" class="' + BTN_G + '">모든 기기 데이터 새로고침</button></div></div>' +
      '<style>@keyframes gpSpin{to{transform:rotate(360deg)}}.gp-spin{width:44px;height:44px;border-radius:50%;border:4px solid #fee2e2;border-top-color:#dc2626;animation:gpSpin .8s linear infinite}.gp-bar{height:8px;border-radius:999px;background:#fee2e2;overflow:hidden}.gp-bar>i{display:block;height:100%;width:0;background:#dc2626;border-radius:999px;transition:width .3s}</style>' +
      '<div id="dm" class="fixed inset-0 bg-black/40 hidden items-center justify-center p-4 z-50"><div class="bg-white rounded-2xl p-5 w-full max-w-md space-y-3 max-h-[92vh] overflow-y-auto" style="position:relative">' +
      '<div id="dmBusy" role="status" aria-live="polite" style="display:none;position:absolute;inset:0;z-index:5;background:rgba(255,255,255,.94);border-radius:1rem;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center">' +
      '<div class="gp-spin"></div><div id="dmBusyT" class="font-semibold text-slate-700">삭제하는 중...</div><div class="gp-bar" style="width:80%"><i id="dmBusyBar"></i></div><div class="text-xs text-slate-400">끝날 때까지 창을 닫거나 페이지를 나가지 마세요.</div></div><h3 class="font-bold text-lg">삭제·다운로드할 항목 선택</h3>' +
      '<p class="text-sm text-slate-600"><b id="dmY"></b> 데이터 중 내려받거나 지울 항목을 체크하세요.</p>' +
      '<div class="flex gap-2 text-xs"><button id="dmAll" type="button" class="' + BTN_G + ' !py-1">전체 선택</button><button id="dmNone" type="button" class="' + BTN_G + ' !py-1">전체 해제</button></div>' +
      '<div id="dmList" class="space-y-1 border rounded-lg p-2 max-h-72 overflow-y-auto text-sm"><p class="text-slate-400 p-2">확인 중...</p></div>' +
      '<div class="flex flex-wrap items-center justify-between gap-2"><span class="text-xs text-slate-500">업로드 양식이 있는 항목은 그 양식 모양으로 받습니다. 학습준비물은 원본·제출용·수령확인용 시트가 모두 들어갑니다. 이미지·파일은 엑셀과 함께 zip 으로 받습니다(구글 스프레드시트에는 표만).</span>' +
      '<div class="flex flex-wrap gap-2"><button id="dmGs" type="button" disabled class="gpi-btn gpi-lg" data-gpi="sheets" data-tip="구글 스프레드시트로 내보내기" data-tip-pos="up"></button><button id="dmDl" type="button" disabled class="gpi-btn gpi-lg" data-gpi="excel" data-tip="엑셀로 내보내기" data-tip-pos="up"></button></div></div>' +
      '<div class="border-t pt-3 space-y-2"><p class="text-sm text-slate-600"><b class="text-red-700">지우기:</b> 계속하려면 아래에 <b>과거 데이터 삭제</b> 를 입력하세요. <b>삭제하면 복구할 수 없습니다.</b></p><input id="dmIn" class="' + INP + ' w-full" placeholder="과거 데이터 삭제"></div>' +
      '<div class="flex justify-end gap-2"><button id="dmNo" class="' + BTN_G + '">닫기</button><button id="dmYes" disabled class="' + BTN + ' bg-red-600 text-white disabled:opacity-40">선택한 항목 삭제</button></div></div></div>';
    $('savePw').onclick = () => guard(async () => {
      const c = $('pwCur').value, a = $('pwAccess').value.trim(), b = $('pwAdmin').value.trim(); if (!a && !b) throw new Error('새 비밀번호를 입력하세요.');
      if (!c) throw new Error('지금 관리자 비밀번호를 입력하세요.');
      const r = await GP.changePw(c, a, b); if (!r.success) throw new Error(r.message);
      $('pwCur').value = ''; $('pwAccess').value = ''; $('pwAdmin').value = '';
    }, '비밀번호가 변경되었습니다.');
    renderSecCard();
    if (window.GPIcon) window.GPIcon.render($('iconCard'), { toast, esc, BTN, BTN_P, BTN_G, INP, CARD });   // 웹앱 아이콘
    $('resetCache').onclick = () => guard(() => GP.resetCaches(), '모든 기기가 다음에 열 때 데이터를 새로 받습니다.');
    const modal = $('dm'); const show = (v) => { modal.classList.toggle('hidden', !v); modal.classList.toggle('flex', v); };
    const picked = () => [...modal.querySelectorAll('[data-dk]:checked')].map((c) => c.dataset.dk);
    const NO_DL = ['cfg', 'groups'];   // 담임·전담교사, 공간 개방 설정 · 강좌별 시간표 범주는 내려받지 않음
    const refresh = () => { const p = picked(); $('dmYes').disabled = $('dmIn').value.trim() !== '과거 데이터 삭제' || !p.length; $('dmDl').disabled = $('dmGs').disabled = !p.some((k) => NO_DL.indexOf(k) < 0); };
    $('delBtn').onclick = async () => {
      const y = parseInt($('delYear').value, 10); $('dmY').textContent = y + '학년도'; $('dmIn').value = ''; $('dmYes').disabled = true; $('dmDl').disabled = true; $('dmGs').disabled = true; $('dmList').innerHTML = '<p class="text-slate-400 p-2">확인 중...</p>'; show(true);
      const slow = setTimeout(() => { const l = $('dmList'); if (l && /확인 중/.test(l.textContent)) l.innerHTML = '<p class="text-slate-400 p-2">확인 중... 데이터가 많으면 조금 걸립니다(최대 20초쯤).</p>'; }, 4000);
      try {
        const items = await APP.previewDelete(y); clearTimeout(slow);
        if ($('dmY').textContent !== y + '학년도') return;   // 그 사이 다른 학년도를 다시 연 경우
        const row = (it) => { const unk = it.count < 0;
          return '<label class="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-50 ' + (it.count > 0 ? '' : 'text-slate-400') + '"' + (unk ? ' title="시간 안에 개수를 확인하지 못해 이번에는 지울 수 없습니다. 잠시 뒤 다시 열어 보세요."' : '') + '><input type="checkbox" data-dk="' + it.key + '"' + (it.persist ? ' data-persist="1"' : '') + ' ' + (it.count > 0 ? (it.persist ? '' : 'checked') : 'disabled') + ' class="w-4 h-4"><span class="flex-1">' + esc(it.label) + (it.key === 'cfg' || it.key === 'groups' ? ' <span class="text-xs text-slate-400">(삭제만, 다운로드 안 함)</span>' : '') + '</span><span class="text-xs">' + (unk ? '확인 못 함' : it.count + '건') + '</span></label>'; };
        const per = items.filter((it) => it.persist), yr = items.filter((it) => !it.persist);
        $('dmList').innerHTML = (per.length ? '<div class="rounded-lg mb-2 p-1" style="background:#fef2f2;border:1px solid #fecaca"><div class="text-xs font-bold px-2 pt-1 pb-0.5" style="color:#b91c1c">학년도와 상관없이 계속 쓰는 자료 · 필요할 때만 체크</div>' + per.map(row).join('') + '</div>' : '') +
          '<div class="text-xs font-bold text-slate-500 px-2 pt-1">' + esc(y + '학년도') + ' 데이터</div>' + yr.map(row).join('');
        modal.querySelectorAll('[data-dk]').forEach((c) => c.onchange = refresh); refresh();
      } catch (e) { clearTimeout(slow); console.error(e); $('dmList').innerHTML = '<p class="text-red-600 p-2">확인하지 못했습니다: ' + esc(String(e.message || e)) + '</p>'; }
    };
    $('dmAll').onclick = () => { modal.querySelectorAll('[data-dk]:not(:disabled):not([data-persist])').forEach((c) => { c.checked = true; }); refresh(); };
    $('dmNone').onclick = () => { modal.querySelectorAll('[data-dk]').forEach((c) => { c.checked = false; }); refresh(); };
    $('dmNo').onclick = () => { if (!deleting) show(false); }; $('dmIn').oninput = refresh;
    const busy = (on, t, f, mode) => { const b = $('dmBusy'); if (!b) return; const pn = b.parentElement; if (on && pn.style.overflow !== 'hidden') { pn.scrollTop = 0; pn.style.overflow = 'hidden'; } else if (!on) pn.style.overflow = ''; b.style.display = on ? 'flex' : 'none'; const dl = mode === 'dl'; b.querySelector('.gp-spin').style.borderColor = dl ? '#dfe8fd' : ''; b.querySelector('.gp-spin').style.borderTopColor = dl ? '#4f78f2' : ''; $('dmBusyBar').style.background = dl ? '#4f78f2' : ''; b.querySelector('.gp-bar').style.background = dl ? '#dfe8fd' : ''; if (t) $('dmBusyT').textContent = t; if (f !== undefined) $('dmBusyBar').style.width = Math.round(f * 100) + '%'; };
    let deleting = false;
    $('dmYes').onclick = () => guard(async () => {
      const keys = picked(); if (!keys.length || deleting) return;
      deleting = true; $('dmYes').disabled = true; $('dmNo').disabled = true; busy(true, '삭제를 시작합니다...', 0);
      try {
        const s = await APP.deleteYear(parseInt($('delYear').value, 10), keys, (t, f) => busy(true, t, f));
        busy(true, '삭제를 마쳤습니다.', 1); await new Promise((r) => setTimeout(r, 400)); show(false);
        toast('삭제 완료 (' + Object.keys(s).map((k) => k + ' ' + s[k]).join(', ') + ')'); renderData();
      } finally { deleting = false; busy(false); $('dmNo').disabled = false; refresh(); }
    });
    $('dmDl').onclick = () => guard(async () => {
      const keys = picked(); if (!keys.length || deleting) return;
      deleting = true; $('dmYes').disabled = true; $('dmDl').disabled = true; $('dmNo').disabled = true; busy(true, '내려받을 데이터를 모으는 중...', 0, 'dl');
      try {
        const r = await APP.exportYear(parseInt($('delYear').value, 10), keys, (t, f) => busy(true, t, f, 'dl'), { subSheets: () => spSheets(true) });
        const a = document.createElement('a'); a.href = URL.createObjectURL(r.blob); a.download = r.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
        busy(true, '다운로드를 마쳤습니다.', 1, 'dl'); await new Promise((res) => setTimeout(res, 400));
        toast(r.name + ' 파일을 내려받았습니다.' + (r.missed && r.missed.length ? ' (받지 못한 파일: ' + r.missed.join(', ') + ')' : ''), !!(r.missed && r.missed.length));
      } finally { deleting = false; busy(false); $('dmNo').disabled = false; refresh(); }
    });
    $('dmGs').onclick = () => guard(async () => {
      const keys = picked(); if (!keys.length || deleting) return;
      if (!window.GSheet) throw new Error('구글 스프레드시트 도구를 불러오지 못했습니다.');
      deleting = true; $('dmYes').disabled = true; $('dmDl').disabled = true; $('dmGs').disabled = true; $('dmNo').disabled = true; busy(true, '보낼 표를 모으는 중...', 0, 'dl');
      try {
        const y = parseInt($('delYear').value, 10);
        const r = await APP.exportYear(y, keys, (t, f) => busy(true, t, f * 0.6, 'dl'), { subSheets: () => spSheets(true), sheetsOnly: true });
        const out = await GSheet.create(y + '학년도 데이터', r.sheets, (t) => busy(true, t, 0.8, 'dl'));
        busy(true, '스프레드시트를 만들었습니다.', 1, 'dl'); await new Promise((res) => setTimeout(res, 400));
        try { window.open(out.url, '_blank', 'noopener'); } catch (e) { /* 팝업 막힘 */ }
        toast('구글 스프레드시트를 만들었습니다(내 구글 드라이브).' + (r.fileItems ? ' 이미지·파일 ' + r.fileItems + '개는 엑셀 다운로드로 받아 주세요.' : ''));
        const l = document.getElementById('dmGsLink'); if (l) l.remove();
        $('dmGs').insertAdjacentHTML('afterend', '<a id="dmGsLink" href="' + esc(out.url) + '" target="_blank" rel="noopener" class="text-sm font-semibold text-indigo-600 underline self-center">스프레드시트 열기</a>');
      } finally { deleting = false; busy(false); $('dmNo').disabled = false; refresh(); }
    });
    window.addEventListener('beforeunload', (e) => { if (deleting) { e.preventDefault(); e.returnValue = ''; } });
  }
})();
