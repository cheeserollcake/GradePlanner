/* 학교 특별실 앱(빛가온 특별실 사용 공유 앱) 연동
 *  - 관리자 › 공간 개방 설정 맨 아래: 우리 공간 ↔ 학교 앱 공간, 우리 교시 ↔ 학교 앱 교시 짝짓기 (app_config/school_sync 에 저장)
 *  - [매크로 파일 내려받기]: 크롬 Tampermonkey 에 넣는 사용자 스크립트(.user.js)
 *    학교 앱을 열면 오른쪽 아래에 [GradePlanner와 맞추기] 버튼이 생기고, 누르면
 *    우리 특별실 시간표(체육 공간·특별실) → 학교 앱 칸에 '학년-반'(예: 6-2)으로 넣기·고치기·지우기를 한꺼번에 합니다.
 *  - 학교 앱 안의 기능(getWeeks · saveBooking · saveBookings · removeBooking)을 그대로 불러 씁니다(화면을 대신 누르지 않음).
 *  - 매크로가 넣은 칸만 기억해 두었다가(app_config/school_sync_log) 그 칸만 고치거나 지웁니다. 다른 반·다른 학년 칸은 건드리지 않습니다.
 */
(function () {
  const SCHOOL_URL = 'https://script.google.com/macros/s/AKfycbzlP1__X7diY6se0ImQ0PyUvcU_kQbOf71coicNG1KYQoOyGEwmVG86A1LoVU4vhIG8/exec';
  // 학교 앱의 공간 (앱 안의 ROOMS 목록과 같은 코드)
  const ROOMS = [['gym1', '체육관1'], ['gym2', '체육관2'], ['yard1', '운동장1'], ['yard2', '운동장2'], ['narae', '나래마당'], ['sun', '햇빛마루'], ['music1', '음악실'], ['av', '시청각실'],
    ['com1', '컴퓨터1실'], ['com2', '컴퓨터2실'], ['silgwa', '실과실'], ['multi1', '다목적실1(2층)'], ['multi2', '다목적실2(3층)'], ['multi3', '다목적실3(3층 스마트실)'], ['multi4', '다목적실4(4층 VR실)']];
  // 학교 앱의 교시 코드 (5교시가 두 가지: 12:10 시작 = 5, 13:00 시작 = 7)
  const PERIODS = [[1, '1교시'], [2, '2교시'], [3, '3교시'], [4, '4교시'], [5, '5교시 (12:10~)'], [7, '5교시 (13:00~)'], [6, '6교시']];

  // ---- 처음 짝짓기 추천: 이름이 같거나 비슷하면 연결, 강당은 체육관1+2
  function guessRooms(name) {
    const n = String(name || '').replace(/\s/g, '');
    if (/강당|체육관/.test(n)) return /1/.test(n) ? ['gym1'] : /2/.test(n) ? ['gym2'] : ['gym1', 'gym2'];
    if (/운동장/.test(n)) return /1/.test(n) ? ['yard1'] : /2/.test(n) ? ['yard2'] : ['yard1', 'yard2'];
    const hit = ROOMS.filter((r) => { const s = r[1].replace(/\s/g, ''); return s === n || s.replace(/\(.*\)/, '') === n || (n.length >= 3 && s.indexOf(n) >= 0); });
    if (hit.length === 1) return [hit[0][0]];
    const m = n.match(/다목적(?:실)?(\d)/); if (m) return ['multi' + m[1]];
    const f = n.match(/(\d)층/); if (/다목/.test(n) && f) { const h2 = ROOMS.filter((r) => /^multi/.test(r[0]) && r[1].indexOf(f[1] + '층') >= 0); if (h2.length === 1) return [h2[0][0]]; }
    const c = n.match(/컴(?:퓨터)?(?:실)?(\d)/); if (c) return ['com' + c[1]];
    return [];
  }
  function guessPeriod(name) { const m = String(name || '').match(/^(\d)\s*교시$/); if (!m) return 0; const n = +m[1]; return n >= 1 && n <= 6 ? n : 0; }

  // ================================================================ 관리자 화면
  async function render(el, h) {
    const { toast, esc, BTN, BTN_P, BTN_G, CARD } = h;
    const gen = await APP.getGeneral();
    const gym = (await GP.readList('list_gym')).map((i) => i.value), room = (await GP.readList('list_room')).map((i) => i.value);
    let times = (await GP.readList('list_time')).map((i) => i.value); if (!times.length) times = ['1교시', '2교시', '3교시', '4교시', '점심', '5교시', '6교시'];
    const spaces = gym.concat(room.filter((r) => gym.indexOf(r) < 0));
    let cfg = (await GP.getCfg('school_sync', null)) || {};
    const rooms = Object.assign({}, cfg.rooms || {}), periods = Object.assign({}, cfg.periods || {});
    spaces.forEach((s) => { if (!(s in rooms)) rooms[s] = guessRooms(s); });
    times.forEach((t) => { if (!(t in periods)) periods[t] = guessPeriod(t); });
    let saveT = 0;
    const save = () => { clearTimeout(saveT); saveT = setTimeout(async () => {
      const yr = APP.yearRange(Number(gen.year));
      cfg = { rooms, periods, grade: Number(gen.grade), year: Number(gen.year), yearEnd: GP.ymd(yr.end), classNames: gen.classNames.slice(), url: SCHOOL_URL, updatedAt: new Date().toISOString() };
      try { await GP.setCfg('school_sync', cfg); toast('연동 설정을 저장했습니다.'); } catch (e) { toast('저장 실패: ' + e.message, true); }
    }, 400); };
    const draw = () => {
      const sp = spaces.map((s, i) => '<tr class="border-t border-slate-100"><td class="py-2 pr-3 font-semibold whitespace-nowrap align-top">' + esc(s) + '</td><td class="py-1.5"><div class="flex flex-wrap gap-1">' +
        ROOMS.map((r) => { const on = (rooms[s] || []).indexOf(r[0]) >= 0; return '<label class="ss-chip' + (on ? ' on' : '') + '"><input type="checkbox" data-sr="' + i + '" value="' + r[0] + '"' + (on ? ' checked' : '') + '>' + esc(r[1]) + '</label>'; }).join('') + '</div></td></tr>').join('');
      const tp = times.map((t, i) => '<label class="flex items-center gap-2 text-sm"><span class="font-semibold w-16 shrink-0">' + esc(t) + '</span><select data-sp="' + i + '" class="border border-slate-300 rounded-lg px-2 py-1 text-sm"><option value="0">보내지 않음</option>' +
        PERIODS.map((p) => '<option value="' + p[0] + '"' + (Number(periods[t]) === p[0] ? ' selected' : '') + '>' + esc(p[1]) + '</option>').join('') + '</select></label>').join('');
      el.innerHTML = '<style>.ss-chip{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;border:1px solid #cbd5e1;background:#fff;font-size:.8125rem;cursor:pointer;color:#475569;user-select:none}.ss-chip input{display:none}.ss-chip.on{background:#4f78f2;border-color:#4f78f2;color:#fff;font-weight:600}</style>' +
        '<div class="' + CARD + '"><div class="flex flex-wrap items-center justify-between gap-2"><h2 class="font-bold text-lg">학교 특별실 앱 연동 <span class="text-xs font-normal text-slate-400">빛가온 특별실 사용 공유 앱 · 바로 저장</span></h2>' +
        '<a href="' + SCHOOL_URL + '" target="_blank" rel="noopener" class="text-sm font-semibold text-emerald-700 underline">학교 앱 열기 ↗</a></div>' +
        '<p class="text-sm text-slate-500">특별실 시간표에 넣은 칸을 학교 앱의 같은 날·교시·공간에 <b>' + esc(gen.grade) + '-반</b>(예: ' + esc(gen.grade) + '-2) 으로 넣습니다. 우리 공간 하나에 학교 앱 공간을 여러 개 고르면 모두에 함께 넣습니다(예: 강당 → 체육관1 + 체육관2).</p>' +
        '<div class="rounded-xl border border-slate-200 p-3"><h3 class="font-bold mb-1">공간 짝짓기</h3><div class="overflow-x-auto"><table class="w-full text-sm"><tbody>' + (sp || '<tr><td class="text-slate-400 py-2">위에서 체육 공간·특별실을 먼저 등록하세요.</td></tr>') + '</tbody></table></div></div>' +
        '<div class="rounded-xl border border-slate-200 p-3"><h3 class="font-bold mb-2">교시 짝짓기 <span class="text-xs font-normal text-slate-400">학교 앱은 5교시가 두 가지(12:10 시작 · 13:00 시작)입니다. 우리 학년에 맞는 것을 고르세요.</span></h3><div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">' + tp + '</div></div>' +
        '<div class="rounded-xl border border-emerald-200 bg-emerald-50 p-3 space-y-2"><div class="flex flex-wrap items-center gap-2"><h3 class="font-bold">연동 매크로</h3><button type="button" id="ssDl" class="' + BTN + ' bg-emerald-600 text-white">매크로 파일 내려받기</button></div>' +
        '<ol class="text-sm text-slate-600 space-y-0.5" style="list-style:decimal;padding-left:1.25rem"><li>컴퓨터 크롬에 <b>Tampermonkey</b> 확장 프로그램을 설치합니다(크롬 웹 스토어). 크롬 확장 프로그램 관리에서 Tampermonkey의 <b>세부정보 › 사용자 스크립트 허용</b>을 켭니다.</li>' +
        '<li>내려받은 <b>gradeplanner-school-sync.user.js</b> 파일을 크롬 창에 끌어다 놓고 [설치]를 누릅니다. (또는 Tampermonkey 대시보드 › 유틸리티 › 파일에서 가져오기)</li>' +
        '<li>학교 앱을 열면 오른쪽 아래에 <b>[GradePlanner와 맞추기]</b> 버튼이 생깁니다. 누르면 넣을·고칠·지울 칸을 먼저 보여 주고, [반영하기]를 눌러야 바뀝니다.</li></ol>' +
        '<p class="text-xs text-slate-500">이번 주부터 학년도 끝까지의 칸만 맞춥니다. 매크로가 넣은 칸만 기억해서 고치거나 지우고, 다른 반·다른 학년이 이미 쓰는 칸은 건드리지 않고 건너뜁니다. 짝짓기를 바꿔도 매크로 파일을 다시 받을 필요는 없습니다(매크로가 이 설정을 읽어 갑니다). 학년을 바꾸거나 학교 앱이 크게 바뀌면 다시 받으세요.</p></div></div>';
      el.querySelectorAll('input[data-sr]').forEach((c) => c.onchange = () => { const s = spaces[+c.dataset.sr]; const set = new Set(rooms[s] || []); if (c.checked) set.add(c.value); else set.delete(c.value); rooms[s] = ROOMS.map((r) => r[0]).filter((k) => set.has(k)); c.parentElement.classList.toggle('on', c.checked); save(); });
      el.querySelectorAll('select[data-sp]').forEach((sl) => sl.onchange = () => { periods[times[+sl.dataset.sp]] = Number(sl.value); save(); });
      el.querySelector('#ssDl').onclick = async () => {
        if (!cfg.updatedAt) { await GP.setCfg('school_sync', { rooms, periods, grade: Number(gen.grade), year: Number(gen.year), yearEnd: GP.ymd(APP.yearRange(Number(gen.year)).end), classNames: gen.classNames.slice(), url: SCHOOL_URL, updatedAt: new Date().toISOString() }); }
        const fc = window.FIREBASE_CONFIG || {};
        const txt = userScript({ projectId: fc.projectId, apiKey: fc.apiKey || '', prefix: GP.gradePrefix || '', grade: Number(gen.grade) });
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/javascript' })); a.download = 'gradeplanner-school-sync.user.js'; document.body.appendChild(a); a.click(); a.remove();
        toast('매크로 파일을 내려받았습니다. 크롬 창에 끌어다 놓아 설치하세요.');
      };
    };
    draw();
    if (!cfg.updatedAt) save();   // 처음 연 때 추천 짝짓기를 저장해 둠
  }

  // ================================================================ 매크로(사용자 스크립트) 본문
  //  학교 앱 화면(…googleusercontent.com/userCodeAppPanel) 안에서 돕니다.
  function macro(GPC) {
    const FS = 'https://firestore.googleapis.com/v1/projects/' + GPC.projectId + '/databases/(default)/documents/';
    const col = (n) => GPC.prefix + n;
    const keyQ = GPC.apiKey ? '&key=' + encodeURIComponent(GPC.apiKey) : '';
    // Tampermonkey 의 GM_xmlhttpRequest 가 있으면 그것으로(학교 앱 화면의 보안 설정에 막히지 않음), 없으면 fetch
    const W0 = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    const http = (method, url, body) => (typeof GM_xmlhttpRequest === 'function'
      ? new Promise((res, rej) => GM_xmlhttpRequest({ method, url, data: body, headers: body ? { 'Content-Type': 'application/json' } : {}, onload: (r) => res({ ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => JSON.parse(r.responseText) }), onerror: () => rej(new Error('인터넷 연결을 확인하세요.')) }))
      : fetch(url, body ? { method, headers: { 'Content-Type': 'application/json' }, body } : { method }));
    const pad = (n) => String(n).padStart(2, '0');
    const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const mondayOf = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const g = x.getDay(); x.setDate(x.getDate() - (g === 0 ? 6 : g - 1)); return x; };
    const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    // ---- 파이어베이스 읽기·쓰기 (REST)
    const val = (v) => { if (!v) return null; if ('stringValue' in v) return v.stringValue; if ('integerValue' in v) return Number(v.integerValue); if ('doubleValue' in v) return v.doubleValue; if ('booleanValue' in v) return v.booleanValue; if ('timestampValue' in v) return v.timestampValue; if ('nullValue' in v) return null;
      if ('arrayValue' in v) return (v.arrayValue.values || []).map(val); if ('mapValue' in v) { const o = {}; Object.entries(v.mapValue.fields || {}).forEach(([k, x]) => { o[k] = val(x); }); return o; } return null; };
    const errText = async (r) => { try { const j = await r.json(); return j && j.error && j.error.message ? ' — ' + j.error.message : ''; } catch (e) { return ''; } };
    const docObj = (d) => { const o = {}; Object.entries(d.fields || {}).forEach(([k, x]) => { o[k] = val(x); }); return o; };
    async function listCol(name) {
      let out = [], tok = '';
      do { const r = await http('GET', FS + col(name) + '?pageSize=1000' + keyQ + (tok ? '&pageToken=' + encodeURIComponent(tok) : '')); if (!r.ok) throw new Error(name + ' 읽기 실패 (' + r.status + ')' + (await errText(r))); const j = await r.json(); (j.documents || []).forEach((d) => out.push(docObj(d))); tok = j.nextPageToken || ''; } while (tok);
      return out;
    }
    async function getCfg(id) { const r = await http('GET', FS + col('app_config') + '/' + id + (GPC.apiKey ? '?key=' + encodeURIComponent(GPC.apiKey) : '')); if (r.status === 404) return null; if (!r.ok) throw new Error('설정 읽기 실패 (' + r.status + ')' + (await errText(r))); const o = docObj(await r.json()); try { return o.json ? JSON.parse(o.json) : null; } catch (e) { return null; } }
    async function setCfg(id, obj) {
      const body = { fields: { json: { stringValue: JSON.stringify(obj) }, updatedAt: { stringValue: new Date().toISOString() } } };
      const r = await http('PATCH', FS + col('app_config') + '/' + id + '?updateMask.fieldPaths=json&updateMask.fieldPaths=updatedAt' + keyQ, JSON.stringify(body));
      if (!r.ok) throw new Error('기록 저장 실패 (' + r.status + ')' + (await errText(r)));
    }
    // ---- 날짜 글자 해석: "2026년 12월 01일 (화)" · "2026-12-01" · 타임스탬프
    function toDate(s) {
      if (!s) return null; s = String(s);
      let m = s.match(/(\d{4})\s*[년.\-\/]\s*(\d{1,2})\s*[월.\-\/]\s*(\d{1,2})/); if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
      const d = new Date(s); return isNaN(d) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
    }
    // ---- 학교 앱 기능 부르기 (학교 앱 화면 안의 google.script.run)
    function appWin() {
      const cands = [W0]; try { for (let i = 0; i < W0.frames.length; i++) cands.push(W0.frames[i]); } catch (e) { /* 무시 */ }
      for (const w of cands) { try { if (w.google && w.google.script && w.google.script.run && w.document.getElementById('bulkBtn') && w.document.getElementById('legend')) return w; } catch (e) { /* 다른 출처 */ } }   // 빛가온 특별실 앱 화면인지(일괄 입력 버튼·범례) 확인
      return null;
    }
    const call = (fn, ...args) => new Promise((res, rej) => { const w = appWin(); if (!w) return rej(new Error('학교 앱 기능을 찾지 못했습니다.')); w.google.script.run.withSuccessHandler(res).withFailureHandler(rej)[fn](...args); });

    // ---- 우리 시간표 → 학교 앱 칸 계산
    async function plan(say) {
      say('GradePlanner 설정을 읽는 중…');
      const cfg = await getCfg('school_sync'); if (!cfg) throw new Error('GradePlanner 관리자 › 공간 개방 설정에서 [학교 특별실 앱 연동]을 먼저 저장하세요.');
      const grade = Number(cfg.grade || GPC.grade), cn = cfg.classNames || [];
      const start = mondayOf(new Date()), end = toDate(cfg.yearEnd) || addDays(start, 7 * 20);
      if (end < start) throw new Error('지금 학년도가 끝났습니다. GradePlanner에서 새 학년도로 바꾼 뒤 다시 하세요.');
      say('특별실 시간표를 읽는 중…');
      const [gym, room] = await Promise.all([listCol('data_gym_timetable'), listCol('data_room_timetable')]);
      const rows = gym.map((r) => [r.gym_date, r.gym_class, r.gym_time, r.gym_place]).concat(room.map((r) => [r.room_date, r.room_class, r.room_time, r.room_place]));
      const want = {};   // 'week|d|p|room' → Set(cls)
      const clsOf = (t) => { t = String(t).trim(); if (!t) return ''; let i = cn.indexOf(t) + 1; if (!i) { const m = t.match(/\d+/); i = m ? +m[0] : 0; } return i ? grade + '-' + i : ''; };
      rows.forEach(([dt, cls, time, place]) => {
        const d = toDate(dt); if (!d || d < start || d > end) return; const wd = d.getDay(); if (wd < 1 || wd > 5) return;
        const p = Number((cfg.periods || {})[String(time || '').trim()] || 0); if (!p) return;
        const rms = (cfg.rooms || {})[String(place || '').trim()] || []; if (!rms.length) return;
        const cs = String(cls || '').split(/[,，、]/).map(clsOf).filter(Boolean); if (!cs.length) return;
        const wk = ymd(mondayOf(d));
        rms.forEach((rm) => { const k = wk + '|' + (wd - 1) + '|' + p + '|' + rm; (want[k] = want[k] || new Set()); cs.forEach((c) => want[k].add(c)); });
      });
      const W = {}; Object.keys(want).forEach((k) => { W[k] = [...want[k]].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true })).join(','); });
      say('학교 앱의 지금 칸을 읽는 중…');
      const nWeeks = Math.ceil((end - start) / (7 * 86400000)) + 1, have = {};
      for (let i = 0; i < nWeeks; i += 6) { const rs = await call('getWeeks', ymd(addDays(start, 7 * i)), Math.min(6, nWeeks - i)); (rs || []).forEach((b) => { have[b.week + '|' + b.d + '|' + b.p + '|' + b.room] = String(b.cls || ''); }); }
      const log = (await getCfg('school_sync_log')) || {}; const mine = log.cells || {};
      const add = [], upd = [], del = [], skip = [], keep = {};
      Object.keys(W).forEach((k) => {
        const cur = have[k];
        if (cur === undefined || cur === '') add.push(k);
        else if (cur === W[k]) keep[k] = W[k];
        else if (mine[k] === cur) upd.push(k);   // 예전에 매크로가 넣은 칸 → 고침
        else skip.push(k);                     // 다른 반·다른 학년이 쓰는 칸 → 건너뜀
      });
      Object.keys(mine).forEach((k) => { const wk = k.slice(0, 10); if (wk < ymd(start)) { keep[k] = mine[k]; return; } if (!(k in W) && have[k] === mine[k]) del.push(k); });
      return { W, have, mine, add, upd, del, skip, keep, grade };
    }
    const ROOMNAME = { gym1: '체육관1', gym2: '체육관2', yard1: '운동장1', yard2: '운동장2', narae: '나래마당', sun: '햇빛마루', music1: '음악실', av: '시청각실', com1: '컴퓨터1실', com2: '컴퓨터2실', silgwa: '실과실', multi1: '다목적실1', multi2: '다목적실2', multi3: '다목적실3', multi4: '다목적실4' };
    const PNAME = { 1: '1교시', 2: '2교시', 3: '3교시', 4: '4교시', 5: '5교시', 6: '6교시', 7: '5교시' };
    const WD = ['월', '화', '수', '목', '금'];
    const label = (k) => { const [w, d, p, r] = k.split('|'); const dt = addDays(new Date(+w.slice(0, 4), +w.slice(5, 7) - 1, +w.slice(8, 10)), +d); return (dt.getMonth() + 1) + '/' + dt.getDate() + '(' + WD[+d] + ') ' + PNAME[p] + ' ' + (ROOMNAME[r] || r); };
    async function apply(P, say) {
      say('기록 저장 권한을 확인하는 중…'); await setCfg('school_sync_log', { cells: P.mine, at: new Date().toISOString() });   // 학교 앱을 바꾸기 전에 기록을 저장할 수 있는지 먼저 확인
      const done = Object.assign({}, P.keep); let n = 0; const total = P.add.length + P.upd.length + P.del.length;
      const items = P.add.map((k) => { const [w, d, p, r] = k.split('|'); return { week: w, d: +d, p: +p, room: r, cls: P.W[k] }; });
      for (let i = 0; i < items.length; i += 50) { const part = items.slice(i, i + 50); say('넣는 중… ' + (n + part.length) + ' / ' + total); await call('saveBookings', part); part.forEach((it) => { done[it.week + '|' + it.d + '|' + it.p + '|' + it.room] = it.cls; }); n += part.length; }
      for (const k of P.upd) { const [w, d, p, r] = k.split('|'); say('고치는 중… ' + (++n) + ' / ' + total); await call('saveBooking', w, +d, +p, r, P.W[k]); done[k] = P.W[k]; }
      for (const k of P.del) { const [w, d, p, r] = k.split('|'); say('지우는 중… ' + (++n) + ' / ' + total); await call('removeBooking', w, +d, +p, r); }
      await setCfg('school_sync_log', { cells: done, at: new Date().toISOString() });
      try { const w = appWin(); if (w && typeof w.load === 'function') w.load(); } catch (e) { /* 무시 */ }
    }
    // ---- 화면: 오른쪽 아래 버튼 + 확인 창
    function ui() {
      if (W0.__gpssOpen) return;
      const st = document.createElement('style');
      st.textContent = '#gpss-btn{position:fixed;right:16px;bottom:16px;z-index:99999;padding:10px 16px;border-radius:999px;border:0;background:#4f78f2;color:#fff;font:700 14px sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.35);cursor:pointer}#gpss-box{position:fixed;right:16px;bottom:64px;z-index:99999;width:min(420px,calc(100vw - 32px));max-height:70vh;overflow:auto;background:#fff;color:#0f172a;border-radius:14px;padding:16px;font:14px/1.5 sans-serif;box-shadow:0 12px 36px rgba(0,0,0,.45)}#gpss-box h3{margin:0 0 8px;font-size:16px}#gpss-box .r{display:flex;justify-content:space-between;padding:3px 0;border-bottom:1px solid #eef2f7}#gpss-box details{margin-top:6px;font-size:12px;color:#475569}#gpss-box .b{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}#gpss-box button{padding:8px 14px;border-radius:9px;border:0;font-weight:700;cursor:pointer}#gpss-box .go{background:#4f78f2;color:#fff}#gpss-box .no{background:#f1f5f9}#gpss-box .msg{color:#475569;margin-top:8px}';
      document.head.appendChild(st);
      const b = { set onclick(f) { W0.__gpssOpen = f; } };   // 버튼은 바깥 화면(script.google.com)에 있고, 누르면 메시지로 이 창을 엶
      b.onclick = async () => {
        let box = document.getElementById('gpss-box'); if (box) { box.remove(); return; }
        box = document.createElement('div'); box.id = 'gpss-box'; document.body.appendChild(box);
        const say = (t) => { box.innerHTML = '<h3>GradePlanner와 맞추기</h3><div class="msg">' + t + '</div>'; };
        try {
          const P = await plan(say);
          const list = (a, t) => a.length ? '<details><summary>' + t + ' 목록</summary>' + a.slice(0, 200).map((k) => label(k) + ' · ' + (P.W[k] || P.have[k] || '')).join('<br>') + (a.length > 200 ? '<br>…' : '') + '</details>' : '';
          box.innerHTML = '<h3>GradePlanner와 맞추기 (' + P.grade + '학년)</h3>' +
            '<div class="r"><span>새로 넣을 칸</span><b>' + P.add.length + '</b></div><div class="r"><span>고칠 칸</span><b>' + P.upd.length + '</b></div><div class="r"><span>지울 칸</span><b>' + P.del.length + '</b></div>' +
            '<div class="r"><span>이미 같은 칸</span><b>' + Object.keys(P.keep).length + '</b></div><div class="r" style="color:#b45309"><span>다른 반이 쓰고 있어 건너뛸 칸</span><b>' + P.skip.length + '</b></div>' +
            list(P.add, '새로 넣을 칸') + list(P.upd, '고칠 칸') + list(P.del, '지울 칸') + list(P.skip, '건너뛸 칸') +
            '<div class="b"><button class="no">닫기</button>' + (P.add.length + P.upd.length + P.del.length ? '<button class="go">반영하기</button>' : '') + '</div>';
          box.querySelector('.no').onclick = () => box.remove();
          const go = box.querySelector('.go'); if (go) go.onclick = async () => { try { await apply(P, say); say('✔ 반영했습니다. (넣기 ' + P.add.length + ' · 고치기 ' + P.upd.length + ' · 지우기 ' + P.del.length + (P.skip.length ? ' · 건너뜀 ' + P.skip.length : '') + ')'); } catch (e) { say('<span style="color:#dc2626">반영하지 못했습니다: ' + (e && e.message ? e.message : e) + '</span><br>다시 누르면 남은 칸만 이어서 맞춥니다.'); } };
        } catch (e) { say('<span style="color:#dc2626">' + (e && e.message ? e.message : e) + '</span>'); }
      };
    }
    // ---- 바깥 화면(script.google.com): 오른쪽 아래 버튼. 안쪽(학교 앱 화면)에서 매크로가 준비되면 파란 버튼, 아니면 확인할 점을 알려 줌
    if (/(^|\.)script\.google\.com$/.test(location.hostname)) {
      if (window.top !== window) return;
      const st = document.createElement('style');
      st.textContent = '#gpss-top{position:fixed;right:16px;bottom:16px;z-index:2147483647;padding:10px 16px;border-radius:999px;border:0;color:#fff;font:700 14px sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.35);cursor:pointer;background:#64748b}#gpss-top.ok{background:#4f78f2}#gpss-top.bad{background:#dc2626}#gpss-help{position:fixed;right:16px;bottom:64px;z-index:2147483647;width:min(420px,calc(100vw - 32px));background:#fff;color:#0f172a;border-radius:14px;padding:16px;font:14px/1.6 sans-serif;box-shadow:0 12px 36px rgba(0,0,0,.45)}#gpss-help ol{margin:6px 0 0;padding-left:20px}';
      (document.head || document.documentElement).appendChild(st);
      const b = document.createElement('button'); b.id = 'gpss-top'; b.textContent = 'GradePlanner 연결 중…'; document.body.appendChild(b);
      let ready = false, src = null;
      window.addEventListener('message', (e) => { if (e.data && e.data.gpss === 'ready') { ready = true; src = e.source; b.className = 'ok'; b.textContent = 'GradePlanner와 맞추기'; const h = document.getElementById('gpss-help'); if (h) h.remove(); } });
      setTimeout(() => { if (!ready) { b.className = 'bad'; b.textContent = '매크로 확인 필요 (눌러 보세요)'; } }, 15000);
      b.onclick = () => {
        if (ready && src) { src.postMessage({ gpss: 'open' }, '*'); return; }
        let h = document.getElementById('gpss-help'); if (h) { h.remove(); return; }
        h = document.createElement('div'); h.id = 'gpss-help';
        h.innerHTML = '<b>매크로가 학교 앱 화면 안쪽에서 실행되지 않았습니다.</b><ol><li>크롬 주소창에 <b>chrome://extensions</b> 입력 → Tampermonkey [세부정보] → <b>사용자 스크립트 허용</b>을 켭니다. (그 메뉴가 없으면 오른쪽 위 <b>개발자 모드</b>를 켭니다)</li><li>Tampermonkey 아이콘 → 대시보드에서 <b>GradePlanner → 빛가온 특별실 앱 연동</b>이 켜져 있는지 확인합니다.</li><li>이 페이지를 새로고침(F5)합니다.</li></ol><div style="margin-top:6px;color:#64748b;font-size:12px">' + (ready ? '' : '연결을 기다리는 중입니다. 위를 확인한 뒤 새로고침하세요.') + '</div>';
        document.body.appendChild(h);
      };
      return;
    }
    // ---- 안쪽(학교 앱 화면): 학교 앱 기능을 찾으면 바깥 화면에 '준비됨'을 알리고, 버튼을 누르면 확인 창을 엶
    window.addEventListener('message', (e) => { if (e.data && e.data.gpss === 'open' && W0.__gpssOpen) W0.__gpssOpen(); });
    let tries = 0; (function wait() { if (appWin() && document.body) { ui(); try { window.top.postMessage({ gpss: 'ready' }, '*'); } catch (e) { /* 무시 */ } setInterval(() => { try { window.top.postMessage({ gpss: 'ready' }, '*'); } catch (e) { /* 무시 */ } }, 3000); return; } if (++tries < 120) setTimeout(wait, 500); })();
    W0.__gpssTest = { plan, apply, label };   // 시험용
  }

  function userScript(GPC) {
    return '// ==UserScript==\n// @name         GradePlanner → 빛가온 특별실 앱 연동\n// @namespace    gradeplanner\n// @version      ' + new Date().toISOString().slice(0, 16).replace(/[-:]/g, '.').replace('T', '.') + '\n' +
      '// @description  GradePlanner 특별실 시간표를 학교 특별실 사용 공유 앱에 학년-반으로 넣기·고치기·지우기\n// @match        ' + SCHOOL_URL.replace(/\/exec$/, '/*') + '\n// @match        https://*.googleusercontent.com/userCodeAppPanel*\n// @grant        GM_xmlhttpRequest\n// @grant        unsafeWindow\n// @connect      firestore.googleapis.com\n// @run-at       document-idle\n// ==/UserScript==\n' +
      '(' + macro.toString() + ')(' + JSON.stringify(GPC) + ');\n';
  }

  window.GPSchoolSync = { render, userScript, macro, ROOMS, PERIODS, SCHOOL_URL };
})();
