(function(){
  const Q = window.QUIZ, $ = id => document.getElementById(id);
  const LS_W = 's3wrong_v1', LS_R = 's3right_v1', LS_N = 's3npick_v1', LS_H = 's3hide_v1';
  const NOANS = '（原卷无答案）';
  const ALL = {};
  Q.order.forEach(k => Q.subjects[k].items.forEach(x => { ALL[x.id] = x; }));
  (Q.xh || []).forEach(x => { ALL[x.id] = x; });
  (Q.ncm || []).forEach(x => { ALL[x.id] = x; });
  (Q.cg || []).forEach(x => { ALL[x.id] = x; });
  (Q.xrkh || []).forEach(x => { ALL[x.id] = x; });
  (Q.xxt || []).forEach(x => { ALL[x.id] = x; });
  const cgOf = k => (Q.cg || []).filter(x => (x.s || 'crop') === k);
  const subOf = id => id.split('-')[0];
  const subNameOf = id => { const k = subOf(id); return k === 'ncm' ? '焦雅' : k === 'cg' ? '超纲' : k === 'xrkh' ? 'xrkh押题' : k === 'xxt' ? '学习通原题' : ((Q.subjects[k] || {}).name || (k === 'xh' ? '徐航' : k)); };
  // 原卷无官方答案：用 na 标记分类；现已补参考答案，可正常刷
  const isNoans = it => !!(it && (it.na || it.a === NOANS));
  const isAi = it => !!(it && it.ai);
  const NOANS_TOTAL = Q.order.reduce((n, k) => n + Q.subjects[k].items.filter(isNoans).length, 0);
  const ANS_TOTAL = Q.order.reduce((n, k) => n + Q.subjects[k].items.length, 0) + (Q.xh || []).length + (Q.ncm || []).length + (Q.xrkh || []).length + (Q.xxt || []).length + (Q.cg || []).length;
  const refLabel = it => isAi(it) ? '参考答案（AI）' : (isNoans(it) ? '参考答案' : '答案');

  const loadSet = key => {
    const s = new Set();
    try { const raw = JSON.parse(localStorage.getItem(key) || '[]'); if (Array.isArray(raw)) raw.forEach(id => { if (ALL[id]) s.add(id); }); } catch(e){}
    return s;
  };
  const saveSet = (key, s) => { try { localStorage.setItem(key, JSON.stringify([...s])); } catch(e){} };

  let wrong = loadSet(LS_W);
  let right = loadSet(LS_R);
  const saveWrong = () => saveSet(LS_W, wrong);
  const saveRight = () => saveSet(LS_R, right);

  // 原卷无答案的题：记录用户的选择（id -> 选项下标）；可改选
  let npick = {};
  try { const raw = JSON.parse(localStorage.getItem(LS_N) || '{}'); if (raw && typeof raw === 'object' && !Array.isArray(raw)) npick = raw; } catch(e){}
  const saveNpick = () => { try { localStorage.setItem(LS_N, JSON.stringify(npick)); } catch(e){} };

  // 隐藏开关（刷题时过滤）
  let hide = {noans:true, right:true, ai:false};
  try { const raw = JSON.parse(localStorage.getItem(LS_H) || '{}'); if (raw && typeof raw === 'object') hide = Object.assign(hide, raw); } catch(e){}
  const saveHide = () => { try { localStorage.setItem(LS_H, JSON.stringify(hide)); } catch(e){} };

  const S = {sub:'ent', filter:'all', order:'shuf', idx:0, pool:[], answered:0, correct:0, streak:0, lock:false, sel:[], wsub:'all', one:null, asub:'all', scope:'all'};
  const OBJ_K = new Set(['单选','多选','判断']);

  const KORD = ['单选','多选','判断','填空','定义','名词解释','简答','计算','论述','问答'];
  const KOF = it => it.k || ({s:'单选', m:'多选', tf:'判断', card:'背题卡'}[it.t] || '其他');
  // 渲染模式以题型 k 为准（避免历史数据 t/k 错位导致「标着单选却按背题卡画」）
  const modeOf = it => {
    const k = KOF(it);
    if (k === '单选') return 's';
    if (k === '多选') return 'm';
    if (k === '判断') return 'tf';
    return 'card';
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
  const mdH = s => esc(s).replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^#{1,6}\s*(.+)$/gm, '<b>$1</b>').replace(/\n/g, '<br>');
  // 填空可见横线：把 （　　）/（ ）/____ 画成下划线槽（避免套娃括号）
  const qH = s => esc(String(s == null ? '' : s).replace(/\u00a0/g, ' '))
    .replace(/（{1,2}\s*　*\s*）{1,2}|\(\s*\)|_{2,}|＿{2,}|—{3,}|－{3,}/g, '<span class="blank" aria-hidden="true">　　</span>');
  // 表格题：item.tbl = {cols:[...], rows:[[...]]} → 渲染为真表格
  function tblHtml(t){
    if (!t || !t.cols || !t.rows) return '';
    let h = '<div class="tblwrap"><table class="qtable"><thead><tr>' + t.cols.map(c => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>';
    for (const r of t.rows) h += '<tr>' + r.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>';
    return h + '</tbody></table></div>';
  }
  // 名词解释/定义短题干：界面加题型前缀，数据题干保持词条本身
  const displayQ = it => {
    const k = KOF(it);
    const q = it.q || '';
    if ((k === '名词解释' || k === '定义') && q.length <= 16 && !q.includes(k)) {
      return k + '：' + q;
    }
    return q;
  };

  function shuffle(a){ for (let i = a.length-1; i > 0; i--) { const j = Math.floor(Math.random()*(i+1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function initTabs(){
    const t = $('subtabs');
    Q.order.forEach(k => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tab'; b.textContent = Q.subjects[k].name; b.dataset.k = k;
      b.onclick = () => switchSub(k);
      t.appendChild(b);
    });
    const an = document.createElement('button');
    an.type = 'button'; an.className = 'tab'; an.id = 'tabAns'; an.onclick = () => switchSub('__ans');
    t.appendChild(an);
    const na = document.createElement('button');
    na.type = 'button'; na.className = 'tab'; na.id = 'tabNoans'; na.onclick = () => switchSub('__noans');
    t.appendChild(na);
    const w = document.createElement('button');
    w.type = 'button'; w.className = 'tab'; w.id = 'tabWrong'; w.onclick = () => showBook('__wrong');
    t.appendChild(w);
    const r = document.createElement('button');
    r.type = 'button'; r.className = 'tab'; r.id = 'tabRight'; r.onclick = () => showBook('__right');
    t.appendChild(r);
    updateTabs();
  }
  function updateTabs(){
    document.querySelectorAll('#subtabs .tab').forEach(b => {
      if (b.id === 'tabWrong') { b.classList.toggle('on', S.sub === '__wrong'); b.textContent = '错题本 ' + wrong.size; }
      else if (b.id === 'tabAns') { b.classList.toggle('on', S.sub === '__ans'); b.textContent = '有答案 ' + ANS_TOTAL; }
      else if (b.id === 'tabNoans') { b.classList.toggle('on', S.sub === '__noans'); b.textContent = '原卷无答案 ' + NOANS_TOTAL; }
      else if (b.id === 'tabRight') { b.classList.toggle('on', S.sub === '__right'); b.textContent = '对题本 ' + right.size; }
      else b.classList.toggle('on', b.dataset.k === S.sub);
    });
    $('hideNoans').classList.toggle('on', !!hide.noans);
    $('hideNoans').style.display = (S.sub === '__noans' || S.sub === '__ans') ? 'none' : '';
    $('hideRight').classList.toggle('on', !!hide.right);
    const hai = $('hideAi');
    if (hai) {
      hai.classList.toggle('on', !!hide.ai);
      hai.style.display = (S.sub === '__ans') ? 'none' : '';
      hai.textContent = hide.ai ? '已隐藏AI答' : '隐藏AI答';
    }
    $('asubrow').style.display = (S.sub === '__ans' || S.sub === '__noans') ? '' : 'none';
    const sc = $('scoperow');
    if (sc) sc.style.display = (S.sub === '__wrong' || S.sub === '__right') ? 'none' : '';
    const fsb = $('fsbtn');
    if (fsb) fsb.style.display = (S.sub === '__wrong' || S.sub === '__right') ? 'none' : '';
    const skb = $('skelbar');
    if (skb) {
      const skMap = {
        crop: ['skeleton.html', '作物栽培学 · 骨架背诵'],
        ent: ['skeleton_ent.html', '农业昆虫学 · 骨架背诵']
      };
      const hit = skMap[S.sub];
      skb.hidden = !hit;
      if (hit && $('skelLink')) {
        $('skelLink').href = hit[0];
        $('skelLink').textContent = '📖 ' + hit[1];
        $('skelLink').title = hit[1] + '（本科目专属背诵页）';
      }
    }
  }

  function switchSub(k){
    S.sub = k; S.idx = 0; S.filter = 'all'; S.one = null; S.scope = 'all';
    if (k === '__noans' || k === '__ans') { S.order = 'shuf'; S.asub = 'all'; }
    $('wrongarea').style.display = 'none'; $('quizarea').style.display = '';
    buildAsub(); buildScope(); buildFilters(); build(); updateTabs();
    window.scrollTo(0,0);
  }

  function applyScope(arr){
    if (S.scope === 'obj') return arr.filter(x => OBJ_K.has(KOF(x)));
    if (S.scope === 'card') return arr.filter(x => !OBJ_K.has(KOF(x)));
    if (S.scope === 'ai') return arr.filter(isAi);
    if (S.scope === 'xh') return arr.filter(x => subOf(x.id) === 'xh');
    if (S.scope === 'ncm') return arr.filter(x => subOf(x.id) === 'ncm');
    if (S.scope === 'xrkh') return arr.filter(x => subOf(x.id) === 'xrkh');
    if (S.scope === 'xxt') return arr.filter(x => subOf(x.id) === 'xxt');
    return arr;
  }

  function baseItems(){
    if (S.sub === '__ans') {
      let arr = Q.order.flatMap(k => Q.subjects[k].items).concat(Q.xh || [], Q.ncm || [], Q.xrkh || [], Q.xxt || [], Q.cg || []);
      if (S.asub !== 'all') arr = arr.filter(x => subOf(x.id) === S.asub);
      if (hide.right) arr = arr.filter(x => !right.has(x.id));
      if (hide.ai) arr = arr.filter(x => !isAi(x));
      return applyScope(arr);
    }
    if (S.sub === '__noans') {
      let arr = Q.order.flatMap(k => Q.subjects[k].items).filter(isNoans);
      if (S.asub !== 'all') arr = arr.filter(x => subOf(x.id) === S.asub);
      if (hide.right) arr = arr.filter(x => !right.has(x.id));
      if (hide.ai) arr = arr.filter(x => !isAi(x));
      return applyScope(arr);
    }
    if (S.sub === '__wrong' || S.sub === '__right') {
      const set = S.sub === '__wrong' ? wrong : right;
      if (S.one) return S.one.map(id => ALL[id]).filter(Boolean);
      return Q.order.flatMap(k => Q.subjects[k].items).concat(Q.xh || [], Q.ncm || [], Q.xrkh || [], Q.xxt || [], Q.cg || []).filter(x => set.has(x.id));
    }
    let arr = Q.subjects[S.sub].items;
    if (S.scope === 'xh') arr = Q.xh || [];
    else if (S.scope === 'ncm') arr = Q.ncm || [];
    else if (S.scope === 'xrkh') arr = Q.xrkh || [];
    else if (S.scope === 'xxt') arr = Q.xxt || [];
    else if (S.scope === 'cg') arr = cgOf(S.sub);
    if (hide.noans) arr = arr.filter(x => !isNoans(x));
    if (hide.right) arr = arr.filter(x => !right.has(x.id));
    if (hide.ai) arr = arr.filter(x => !isAi(x));
    return applyScope(arr);
  }

  function buildScope(){
    const box = $('scopes'); if (!box) return;
    box.textContent = '';
    if (S.sub === '__wrong' || S.sub === '__right') return;
    const base = (() => {
      // 未套 scope 的池，用于计数
      const prev = S.scope; S.scope = 'all';
      let arr;
      if (S.sub === '__ans') {
        arr = Q.order.flatMap(k => Q.subjects[k].items).concat(Q.xh || [], Q.ncm || [], Q.xrkh || [], Q.xxt || [], Q.cg || []);
        if (S.asub !== 'all') arr = arr.filter(x => subOf(x.id) === S.asub);
      } else if (S.sub === '__noans') {
        arr = Q.order.flatMap(k => Q.subjects[k].items).filter(isNoans);
        if (S.asub !== 'all') arr = arr.filter(x => subOf(x.id) === S.asub);
      } else if (prev === 'xh') arr = (Q.xh || []).slice();
      else if (prev === 'ncm') arr = (Q.ncm || []).slice();
      else if (prev === 'xrkh') arr = (Q.xrkh || []).slice();
      else if (prev === 'xxt') arr = (Q.xxt || []).slice();
      else if (prev === 'cg') arr = cgOf(S.sub);
      else arr = (Q.subjects[S.sub] && Q.subjects[S.sub].items) || [];
      if (S.sub !== '__ans' && S.sub !== '__noans' && hide.noans) arr = arr.filter(x => !isNoans(x));
      if (hide.right) arr = arr.filter(x => !right.has(x.id));
      if (hide.ai) arr = arr.filter(x => !isAi(x));
      S.scope = prev;
      return arr;
    })();
    const nObj = base.filter(x => OBJ_K.has(KOF(x))).length;
    const nCard = base.length - nObj;
    const nAi = base.filter(isAi).length;
    const add = (key, label) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn sm' + (S.scope === key ? ' on' : '');
      b.textContent = label;
      b.onclick = () => { S.scope = key; S.idx = 0; buildScope(); buildFilters(); build(); };
      box.appendChild(b);
    };
    add('all', '全部题 ' + base.length);
    add('obj', '客观题 ' + nObj);
    add('card', '主观/填空 ' + nCard);
    if (nAi) add('ai', 'AI待核 ' + nAi);
    if (S.sub === 'phys' && Q.xh && Q.xh.length) add('xh', '徐航');
    if (S.sub === 'ent' && Q.ncm && Q.ncm.length) add('ncm', '焦雅');
    if (S.sub === 'ent' && Q.xxt && Q.xxt.length) add('xxt', '学习通原题');
    if (S.sub === 'ent' && Q.xrkh && Q.xrkh.length) add('xrkh', 'xrkh押题');
    if ((S.sub === 'crop' || S.sub === 'ent') && cgOf(S.sub).length) add('cg', '超纲');
  }

  function buildAsub(){
    const box = $('asubs'); box.textContent = '';
    if (S.sub !== '__ans' && S.sub !== '__noans') return;
    const main = Q.order.flatMap(k => Q.subjects[k].items);
    const all = S.sub === '__ans' ? main.concat(Q.xh || [], Q.ncm || [], Q.xrkh || [], Q.xxt || [], Q.cg || []) : main;
    const pool = S.sub === '__ans' ? all : all.filter(isNoans);
    const by = {phys:0, crop:0, ent:0};
    pool.forEach(x => { const k = subOf(x.id); by[k] = (by[k] || 0) + 1; });
    const add = (key, label) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn sm' + (S.asub === key ? ' on' : '');
      b.textContent = label;
      b.onclick = () => { S.asub = key; S.idx = 0; buildAsub(); buildScope(); buildFilters(); build(); };
      box.appendChild(b);
    };
    add('all', '全部 ' + pool.length);
    Q.order.forEach(k => add(k, Q.subjects[k].name + ' ' + (by[k] || 0)));
    if (S.sub === '__ans') {
      if (Q.xh && Q.xh.length) add('xh', '徐航 ' + (by['xh'] || 0));
      if (Q.ncm && Q.ncm.length) add('ncm', '焦雅 ' + (by['ncm'] || 0));
      if (Q.xxt && Q.xxt.length) add('xxt', '学习通原题 ' + (by['xxt'] || 0));
      if (Q.xrkh && Q.xrkh.length) add('xrkh', 'xrkh押题 ' + (by['xrkh'] || 0));
      if (Q.cg && Q.cg.length) add('cg', '超纲 ' + (by['cg'] || 0));
    }
  }

  function buildFilters(){
    const box = $('filters'); box.textContent = '';
    const base = baseItems();
    const counts = {};
    base.forEach(x => { const k = KOF(x); counts[k] = (counts[k] || 0) + 1; });
    if (S.filter !== 'all' && !Object.prototype.hasOwnProperty.call(counts, S.filter)) S.filter = 'all';
    const add = (key, label) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn sm' + (S.filter === key ? ' on' : '');
      b.textContent = label;
      b.onclick = () => { S.filter = key; S.idx = 0; buildFilters(); build(); };
      box.appendChild(b);
    };
    add('all', '全部 ' + base.length);
    Object.keys(counts).sort((a,b) => KORD.indexOf(a) - KORD.indexOf(b)).forEach(k => add(k, k + ' ' + counts[k]));
  }

  function build(){
    let arr = baseItems();
    if (S.filter !== 'all') arr = arr.filter(x => KOF(x) === S.filter);
    if (S.order === 'shuf') arr = shuffle(arr.slice());
    S.pool = arr;
    if (S.idx >= arr.length) S.idx = Math.max(0, arr.length - 1);
    render();
  }

  function updateScore(){
    const pct = S.answered ? Math.round(S.correct / S.answered * 100) : 0;
    $('score').textContent = '已答 ' + S.answered + ' · 正确 ' + S.correct + ' · ' + pct + '%';
  }

  function render(){
    const n = S.pool.length;
    const sl = $('qslider'), jn = $('jnum'), jw = $('qjump');
    if (sl) {
      sl.max = Math.max(0, n - 1);
      sl.value = Math.min(S.idx, Math.max(0, n - 1));
      sl.disabled = n <= 1;
    }
    if (jn) jn.textContent = n ? ((S.idx + 1) + ' / ' + n) : '';
    if (jw) jw.style.display = n ? '' : 'none';
    if (fsOn) fsUpdate();
    updateScore();
    $('ordSeq').classList.toggle('on', S.order === 'seq');
    $('ordShuf').classList.toggle('on', S.order === 'shuf');
    $('streak').textContent = S.streak ? ('连对 ' + S.streak) : '';
    $('prev').disabled = S.idx <= 0;
    $('next').disabled = S.idx >= n - 1;
    if (!n) {
      $('qcard').style.display = 'none'; $('empty').style.display = '';
      let msg;
      if (S.sub === '__wrong') msg = '错题本是空的（做错的题会进这里）';
      else if (S.sub === '__right') msg = '对题本是空的（做题时点「标为对题」把熟题收进来）';
      else if (S.sub === '__noans') msg = hide.right ? '原卷无答案题都标成对题了（「隐藏对题」开着，可在「对题本」里看）' : '这个筛选下没有原卷无答案题。';
      else if (S.sub === '__ans') msg = hide.right ? '有答案题都标成对题了（「隐藏对题」开着，可在「对题本」里看）' : '这个筛选下没有题。';
      else if (hide.noans || hide.right || hide.ai) msg = '这个分类里没有题（「隐藏原卷无答案 / 对题 / AI答」或范围筛选开着，关掉看看）。';
      else msg = '这个分类里没有题。';
      $('emptytxt').textContent = msg;
      $('qpos').textContent = ''; $('qtags').textContent = '';
      return;
    }
    $('qcard').style.display = ''; $('empty').style.display = 'none';
    const it = S.pool[S.idx];
    const na = isNoans(it);
    // 「有答案」页：看答案模式；「原卷无答案」页：按参考答案正常刷+计分
    const ansMode = S.sub === '__ans';
    $('qpos').textContent = '第 ' + (S.idx+1) + ' / ' + n + ' 题';
    const subTag = (S.sub === '__wrong' || S.sub === '__right' || S.sub === '__noans' || S.sub === '__ans')
      ? (' · ' + subNameOf(it.id))
      : (subOf(it.id) === 'xh' ? ' · 徐航' : subOf(it.id) === 'ncm' ? ' · 焦雅' : subOf(it.id) === 'xrkh' ? ' · xrkh押题' : subOf(it.id) === 'xxt' ? ' · 学习通原题' : subOf(it.id) === 'cg' ? ' · 超纲' : '');
    $('qtags').textContent = KOF(it)
      + subTag
      + (na ? (isAi(it) ? ' · 原卷无·AI答' : ' · 原卷无·参考') : '')
      + (isAi(it) && !na ? ' · AI答' : '');
    $('qtext').innerHTML = qH(displayQ(it)) + tblHtml(it.tbl);
    const fb = $('fb'); fb.className = 'fb'; fb.textContent = '';
    const opts = $('opts'); opts.textContent = '';
    const mode = modeOf(it);
    $('cardrow').style.display = (mode === 'card' && !ansMode) ? 'flex' : 'none';
    $('mrow').style.display = (mode === 'm' && !ansMode) ? 'flex' : 'none';
    $('submitm').disabled = true;
    const mr = $('markRight');
    mr.textContent = right.has(it.id) ? '✓ 已标对题' : '标为对题';
    mr.classList.toggle('on', right.has(it.id));
    S.lock = false; S.sel = [];
    if (mode !== 'card') {
      const arr = mode === 'tf' ? ['对','错'] : (it.o || []);
      const ansIdx = ansMode
        ? (mode === 'tf' ? [it.a ? 0 : 1] : mode === 'm' ? String(it.a || '').split('').map(c => 'ABCDEFGH'.indexOf(c)) : [it.a])
        : [];
      arr.forEach((o, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'opt';
        b.innerHTML = (mode === 'tf' ? '' : '<span class="k">' + 'ABCDEFGH'[i] + '</span>') + esc(o);
        if (ansMode) {
          b.disabled = true;
          if (ansIdx.includes(i)) b.classList.add('right');
        } else {
          b.onclick = () => pick(i, b);
        }
        opts.appendChild(b);
      });
    }
    if (ansMode) {
      fb.className = 'fb show';
      fb.innerHTML = '<div class="big">' + refLabel(it) + '：' + mdH(ansText(it)) + '</div>'
        + (it.ref ? '<div class="sub">' + esc(it.ref) + '</div>' : '');
    }
  }

  const isPicked = (v, j) => Array.isArray(v) ? v.includes(j) : v === j;

  function showNpick(it){
    const v = npick[it.id];
    if (v == null) return;
    const arr = it.k === '判断' ? ['对','错'] : (it.o || []);
    let lab;
    if (it.k === '判断') lab = arr[v] || '';
    else if (Array.isArray(v)) lab = v.map(j => 'ABCDEFGH'[j] + '. ' + (arr[j] || '')).join('；');
    else lab = 'ABCDEFGH'[v] + '. ' + (arr[v] || '');
    const fb = $('fb'); fb.className = 'fb show';
    fb.innerHTML = '<div class="big">已记录你的选择：' + esc(lab)
      + '</div><div class="sub">原卷无答案 · 本题不计分（点选项可改选）</div>';
  }

  function pickNoans(i, b){
    const it = S.pool[S.idx];
    if (it.k === '多选') {
      let v = Array.isArray(npick[it.id]) ? npick[it.id].slice() : [];
      const p = v.indexOf(i);
      if (p >= 0) v.splice(p, 1); else v.push(i);
      v.sort((x, y) => x - y);
      if (v.length) npick[it.id] = v; else delete npick[it.id];
    } else {
      npick[it.id] = i;
    }
    saveNpick();
    [...$('opts').children].forEach((c, j) => c.classList.toggle('sel', isPicked(npick[it.id], j)));
    showNpick(it);
  }

  function paint(right, chosenWrong){
    [...$('opts').children].forEach((c, j) => {
      c.disabled = true;
      if (j === right) c.classList.add('right');
      if (j === chosenWrong) c.classList.add('wrong');
    });
  }

  function finish(ok, it, ansIdx){
    let note = '';
    if (ok) { if (wrong.has(it.id)) { wrong.delete(it.id); saveWrong(); note = ' · 已移出错题本'; } }
    else {
      wrong.add(it.id); saveWrong();
      // 注意：对题本变量也叫 right（Set），不能被答案下标参数遮蔽
      if (right.has(it.id)) { right.delete(it.id); saveRight(); note = ' · 已移出对题本'; }
    }
    S.answered++; if (ok) S.correct++;
    S.streak = ok ? S.streak + 1 : 0;
    const fb = $('fb'); fb.className = 'fb show ' + (ok ? 'ok' : 'no');
    let h = ok ? '✓ 答对了' : '✗ 答错了';
    const mode = modeOf(it);
    const lab = refLabel(it);
    if (mode === 'tf') h += ' · ' + lab + '：' + (it.a ? '对' : '错');
    else if (mode === 'm') h += ' · ' + lab + '：' + esc(it.a);
    else if (ansIdx != null) h += ' · ' + lab + '：' + 'ABCDEFGH'[ansIdx] + '. ' + esc(it.o[ansIdx]);
    if (isNoans(it)) note += isAi(it) ? ' · 原卷无官方答案（AI参考）' : ' · 原卷无官方答案（参考）';
    fb.innerHTML = '<div class="big">' + h + note + '</div>'
      + (it.ref ? '<div class="sub">' + esc(it.ref) + '</div>' : '');
    updateScore();
    $('streak').textContent = S.streak ? ('连对 ' + S.streak) : '';
    updateTabs();
  }

  function pick(i, b){
    const it = S.pool[S.idx];
    if (S.lock) return;
    const mode = modeOf(it);
    if (mode === 'm') {
      const k = S.sel.indexOf(i);
      if (k >= 0) { S.sel.splice(k,1); b.classList.remove('sel'); }
      else { S.sel.push(i); b.classList.add('sel'); }
      $('submitm').disabled = !S.sel.length;
      return;
    }
    S.lock = true;
    const right = mode === 'tf' ? (it.a ? 0 : 1) : it.a;
    const ok = i === right;
    paint(right, ok ? -1 : i);
    finish(ok, it, right);
  }

  $('submitm').onclick = function(){
    const it = S.pool[S.idx];
    if (S.lock) return;
    S.lock = true;
    const guess = S.sel.slice().sort().map(i => 'ABCDEFGH'[i]).join('');
    const ok = guess === it.a;
    const rs = new Set(it.a.split('').map(c => 'ABCDEFGH'.indexOf(c)));
    [...$('opts').children].forEach((c, j) => {
      c.disabled = true;
      if (rs.has(j)) c.classList.add('right');
      else if (S.sel.includes(j)) c.classList.add('wrong');
    });
    finish(ok, it, null);
  };

  $('showans').onclick = function(){
    const it = S.pool[S.idx];
    if (S.lock) return;
    S.lock = true;
    const fb = $('fb'); fb.className = 'fb show';
    fb.innerHTML = '<div class="big">' + refLabel(it) + '：' + mdH(ansText(it)) + '</div>'
      + (isNoans(it) ? '<div class="sub">原卷无官方答案 · 补全参考' + (isAi(it) ? '（AI，请核对）' : '') + '</div>' : '')
      + (it.ref ? '<div class="sub">' + esc(it.ref) + '</div>' : '');
  };

  $('markRight').onclick = () => {
    const it = S.pool[S.idx];
    if (!it) return;
    const added = !right.has(it.id);
    if (added) right.add(it.id); else right.delete(it.id);
    saveRight();
    const mr = $('markRight');
    mr.textContent = added ? '✓ 已标对题' : '标为对题';
    mr.classList.toggle('on', added);
    if (added && hide.right && S.sub !== '__wrong' && S.sub !== '__right') {
      // 隐藏对题开着：刚标为对题的题立即从当前池中消失（同位置翻到下一题）
      buildScope(); buildFilters(); build(); updateTabs();
      return;
    }
    updateTabs();
  };

  $('hideNoans').onclick = () => { hide.noans = !hide.noans; saveHide(); updateTabs(); buildScope(); buildFilters(); build(); };
  $('hideRight').onclick = () => { hide.right = !hide.right; saveHide(); updateTabs(); buildScope(); buildFilters(); build(); };
  if ($('hideAi')) $('hideAi').onclick = () => { hide.ai = !hide.ai; saveHide(); updateTabs(); buildScope(); buildFilters(); build(); };

  $('prev').onclick = () => { if (S.idx > 0) { S.idx--; render(); window.scrollTo(0,0); } };
  $('next').onclick = () => { if (S.idx < S.pool.length-1) { S.idx++; render(); window.scrollTo(0,0); } };

  const qslider = $('qslider');
  if (qslider) {
    qslider.addEventListener('input', () => {
      const n = S.pool.length;
      if (n <= 1) return;
      const v = Math.min(n - 1, Math.max(0, parseInt(qslider.value, 10) || 0));
      if (v === S.idx) return;
      S.idx = v;
      render();
    });
    qslider.addEventListener('change', () => window.scrollTo(0, 0));
  }
  $('ordSeq').onclick = () => { S.order = 'seq'; S.idx = 0; build(); };
  $('ordShuf').onclick = () => { S.order = 'shuf'; S.idx = 0; build(); };
  $('resetBtn').onclick = () => { if (confirm('清空错题本、对题本、无答案选择记录和答题统计？')) { wrong.clear(); right.clear(); npick = {}; saveWrong(); saveRight(); saveNpick(); S.answered = 0; S.correct = 0; S.streak = 0; S.idx = 0; buildFilters(); build(); updateTabs(); } };

  function ansText(it){
    const mode = modeOf(it);
    if (mode === 'tf') return it.a ? '对' : '错';
    if (mode === 'm') return String(it.a || '').split('').map(c => c + '. ' + (it.o['ABCDEFGH'.indexOf(c)] || '')).join('； ');
    if (mode === 's') return 'ABCDEFGH'[it.a] + '. ' + ((it.o && it.o[it.a]) || '');
    return it.a || '';
  }

  function showBook(kind){
    S.sub = kind; S.one = null; S.filter = 'all'; S.wsub = 'all'; S.idx = 0;
    $('quizarea').style.display = 'none'; $('wrongarea').style.display = '';
    renderBook(); updateTabs();
    window.scrollTo(0,0);
  }

  function renderBook(){
    const isRight = S.sub === '__right';
    const set = isRight ? right : wrong;
    const ids = [...set].filter(id => ALL[id]);
    const by = {}; ids.forEach(id => { const k = subOf(id); by[k] = (by[k] || 0) + 1; });
    const nameKey = k => k === 'xh' ? '徐航' : k === 'ncm' ? '焦雅' : k === 'cg' ? '超纲' : k === 'xrkh' ? 'xrkh押题' : k === 'xxt' ? '学习通原题' : ((Q.subjects[k] || {}).name || k);
    $('wtitle').textContent = isRight ? '对题本' : '错题本';
    $('wgo').textContent = isRight ? '开始对题自测' : '开始错题自测';
    $('wclear').textContent = isRight ? '清空对题本' : '清空错题本';
    $('wsum').textContent = '共 ' + ids.length + ' 题' + Object.keys(by).map(k => ' · ' + nameKey(k) + ' ' + by[k]).join('');
    const fl = $('wfl'); fl.textContent = '';
    [['all', '全部 ' + ids.length]].concat(Q.order.map(k => [k, Q.subjects[k].name + ' ' + (by[k] || 0)]), Object.keys(by).filter(k => Q.order.indexOf(k) < 0).map(k => [k, nameKey(k) + ' ' + by[k]])).forEach(([k, lab]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn sm' + (S.wsub === k ? ' on' : '');
      b.textContent = lab; b.onclick = () => { S.wsub = k; renderBook(); };
      fl.appendChild(b);
    });
    const list = $('wlist'); list.textContent = '';
    const sel = ids.filter(id => S.wsub === 'all' || subOf(id) === S.wsub);
    if (!sel.length) {
      const e = document.createElement('div'); e.className = 'qcard'; e.style.marginTop = '10px';
      e.textContent = isRight ? '这个筛选下没有对题。' : '这个筛选下没有错题。';
      list.appendChild(e); return;
    }
    sel.forEach(id => {
      const it = ALL[id];
      const d = document.createElement('div'); d.className = 'qcard wrow';
      const m = document.createElement('div'); m.className = 'wmeta';
      const mk = (txt, cls) => { const s = document.createElement('span'); s.className = 'wtag' + (cls ? ' ' + cls : ''); s.textContent = txt; return s; };
      m.appendChild(mk(subNameOf(id), 'wsub'));
      m.appendChild(mk(KOF(it)));
      d.appendChild(m);
      const q = document.createElement('div'); q.className = 'wq'; q.innerHTML = qH(displayQ(it)) + tblHtml(it.tbl); d.appendChild(q);
      const row = document.createElement('div'); row.className = 'wbtns';
      const fb = document.createElement('div'); fb.className = 'fb';
      const mkBtn = (txt, fn, cls) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm' + (cls ? ' ' + cls : ''); b.textContent = txt; b.onclick = fn; return b; };
      row.appendChild(mkBtn('看答案', () => { fb.className = fb.className.includes('show') ? 'fb' : 'fb show'; fb.innerHTML = fb.className.includes('show') ? mdH(ansText(it)) : ''; }));
      row.appendChild(mkBtn('做这题', () => startBook([id])));
      row.appendChild(mkBtn('移出', () => { set.delete(id); (isRight ? saveRight : saveWrong)(); renderBook(); updateTabs(); }));
      d.appendChild(row); d.appendChild(fb);
      list.appendChild(d);
    });
  }

  function startBook(ids){
    S.one = ids || null; S.filter = 'all'; S.idx = 0;
    $('wrongarea').style.display = 'none'; $('quizarea').style.display = '';
    buildFilters(); build(); updateTabs();
    window.scrollTo(0,0);
  }

  $('wgo').onclick = () => {
    const isRight = S.sub === '__right';
    const set = isRight ? right : wrong;
    const ids = [...set].filter(id => ALL[id] && (S.wsub === 'all' || subOf(id) === S.wsub));
    if (!ids.length) { alert(isRight ? '这个筛选下没有对题' : '这个筛选下没有错题'); return; }
    startBook(ids);
  };
  $('wclear').onclick = () => {
    const isRight = S.sub === '__right';
    if (confirm(isRight ? '清空对题本？' : '清空错题本？')) {
      (isRight ? right : wrong).clear();
      (isRight ? saveRight : saveWrong)();
      renderBook(); updateTabs();
    }
  };

  // ==== 全屏卷子模式（「有答案」页）：一屏多题按序号排，底部横向进度条控制竖向滚动，Esc 退出 ====
  let fsOn = false, fsLock = false;
  function fsItemHtml(it, i){
    return '<section class="fsitem" data-i="' + i + '">'
      + '<div class="fq"><span class="fsno">' + (i + 1) + '.</span>' + qH(displayQ(it)) + tblHtml(it.tbl) + '</div>'
      + '<div class="fa">' + esc(refLabel(it)) + '：' + mdH(ansText(it)) + '</div>'
      + (it.ref ? '<div class="fref">' + esc(it.ref) + '</div>' : '')
      + '</section>';
  }
  function fsLabel(){
    const parts = [];
    if (S.sub === '__ans') {
      parts.push(S.asub === 'all' ? '有答案' : (S.asub === 'xh' ? '徐航' : S.asub === 'ncm' ? '焦雅' : S.asub === 'xrkh' ? 'xrkh押题' : S.asub === 'xxt' ? '学习通原题' : S.asub === 'cg' ? '超纲' : ((Q.subjects[S.asub] || {}).name || S.asub)));
    } else {
      parts.push((Q.subjects[S.sub] || {}).name || S.sub);
      const sc = { obj: '客观题', card: '主观/填空', ai: 'AI待核', xh: '徐航', ncm: '焦雅', xrkh: 'xrkh押题', xxt: '学习通原题', cg: '超纲' }[S.scope];
      if (sc) parts.push(sc);
      if (S.filter !== 'all') parts.push(S.filter);
    }
    return parts.join(' · ');
  }
  function fsBuild(){
    const box = $('fslist'); if (!box) return;
    const head = $('fshead');
    if (head) {
      head.innerHTML = '<b>全屏卷子</b><span>' + esc(fsLabel()) + ' · ' + S.pool.length + ' 题</span><span class="fspan">← → 翻屏 · Esc 退出</span>';
    }
    box.innerHTML = S.pool.map(fsItemHtml).join('');
    box.scrollTop = 0;
    fsUpdate();
  }
  function fsUpdate(){
    const box = $('fslist'), sl = $('fsSlider'), nm = $('fsNum');
    if (!box) return;
    const max = Math.max(0, box.scrollHeight - box.clientHeight);
    if (sl) {
      sl.disabled = max <= 0;
      const v = max > 0 ? Math.round(box.scrollTop / max * 1000) : 0;
      if (document.activeElement !== sl || !fsLock) sl.value = v;
    }
    const kids = box.children;
    if (nm) {
      let cur = 0;
      if (kids.length) {
        let lo = 0, hi = kids.length - 1;
        const y = box.scrollTop + 12;
        while (lo <= hi) { const m = (lo + hi) >> 1; if (kids[m].offsetTop <= y) { cur = m; lo = m + 1; } else hi = m - 1; }
      }
      nm.textContent = kids.length ? ((cur + 1) + ' / ' + kids.length) : '';
    }
  }
  function fsEnter(){
    if (!S.pool.length) return;
    fsOn = true; document.body.classList.add('fs'); fsBuild();
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        const p = document.documentElement.requestFullscreen();
        if (p && p.catch) p.catch(() => {});
      }
    } catch(e){}
  }
  function fsExit(){
    if (!fsOn) return;
    fsOn = false; document.body.classList.remove('fs');
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        const p = document.exitFullscreen();
        if (p && p.catch) p.catch(() => {});
      }
    } catch(e){}
    render();
  }
  if ($('fsbtn')) $('fsbtn').onclick = fsEnter;
  if ($('fsExit')) $('fsExit').onclick = fsExit;
  if ($('fslist')) $('fslist').addEventListener('scroll', () => { if (fsOn) fsUpdate(); }, { passive: true });
  if ($('fsSlider')) $('fsSlider').addEventListener('input', () => {
    const box = $('fslist'); if (!box || !fsOn) return;
    const max = Math.max(0, box.scrollHeight - box.clientHeight);
    fsLock = true;
    box.scrollTop = Math.round(parseInt($('fsSlider').value, 10) / 1000 * max);
    fsLock = false;
    fsUpdate();
  });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && fsOn) fsExit(); });

  document.addEventListener('keydown', e => {
    if (fsOn) {
      if (e.key === 'Escape') { fsExit(); return; }
      const box = $('fslist');
      if (box) {
        const step = Math.round((box.clientHeight || innerHeight) * 0.85);
        if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === 'ArrowRight') { e.preventDefault(); box.scrollBy({ top: step, behavior: 'smooth' }); return; }
        if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'ArrowLeft') { e.preventDefault(); box.scrollBy({ top: -step, behavior: 'smooth' }); return; }
        if (e.key === 'Home') { e.preventDefault(); box.scrollTop = 0; return; }
        if (e.key === 'End') { e.preventDefault(); box.scrollTop = box.scrollHeight; return; }
      }
      return;
    }
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if ($('quizarea').style.display === 'none') return;
    if (e.key === 'ArrowLeft') { if (!$('prev').disabled) $('prev').click(); }
    if (e.key === 'ArrowRight') { if (!$('next').disabled) $('next').click(); }
  });

  // ==== 搜题：关键词模糊检索（空格分词，子串/子序列模糊）→ 点击跳题 ====
  const SH = { timer: 0 };
  const rEscRe = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rNorm = s => String(s == null ? '' : s).replace(/[\s\u00a0]+/g, ' ').trim().toLowerCase();
  function rSubseq(hay, tok) {
    let i = 0;
    for (const ch of hay) { if (ch === tok[i]) i++; if (i >= tok.length) return true; }
    return false;
  }
  function searchItems(q) {
    const qs = rNorm(q);
    if (!qs) return [];
    const toks = qs.split(' ').filter(Boolean);
    const arr = Q.order.flatMap(k => Q.subjects[k].items).concat(Q.xh || [], Q.ncm || [], Q.xrkh || [], Q.xxt || [], Q.cg || []);
    const scored = [];
    for (const it of arr) {
      const qt = String(it.q || '');
      const lowQ = qt.toLowerCase();
      const opt = (it.o || []).join(' ');
      const ans = it.a === true ? '对' : it.a === false ? '错' : (typeof it.a === 'string' ? it.a : '');
      const hay = (qt + ' ' + opt + ' ' + ans + ' ' + (it.ref || '') + ' ' + it.id).toLowerCase();
      let score = 0, ok = true;
      for (const t of toks) {
        if (hay.indexOf(t) >= 0) {
          score += lowQ.includes(t) ? 120 : 30;
          if (lowQ.startsWith(t)) score += 20;
        } else if (t.length >= 2 && rSubseq(lowQ, t)) {
          score += 6;
        } else { ok = false; break; }
      }
      if (!ok) continue;
      score += Math.max(0, 40 - qt.length / 4);
      scored.push({ it, score });
    }
    scored.sort((a, b) => b.score - a.score || (a.it.id < b.it.id ? -1 : 1));
    return scored.slice(0, 80).map(x => x.it);
  }
  function rHl(text, toks) {
    let h = esc(text);
    if (!toks.length) return h;
    const rx = new RegExp('(' + toks.map(rEscRe).sort((a, b) => b.length - a.length).join('|') + ')', 'gi');
    return h.replace(rx, '<mark>$1</mark>');
  }
  function rSnip(text, toks) {
    if (text.length <= 100) return text;
    const low = text.toLowerCase();
    let pos = -1;
    for (const t of toks) { const p = low.indexOf(t); if (p >= 0 && (pos < 0 || p < pos)) pos = p; }
    if (pos < 0) return text.slice(0, 100) + '…';
    const st = Math.max(0, pos - 32);
    const en = Math.min(text.length, st + 110);
    return (st > 0 ? '…' : '') + text.slice(st, en) + (en < text.length ? '…' : '');
  }
  function renderSearch(q) {
    const box = $('qrlist'); if (!box) return;
    const toks = rNorm(q).split(' ').filter(Boolean);
    if (!toks.length) { box.hidden = true; box.textContent = ''; return; }
    const res = searchItems(q);
    box.textContent = '';
    if (!res.length) {
      const e = document.createElement('div'); e.className = 'qempty';
      e.textContent = '没搜到相关题目，换个关键词试试。';
      box.appendChild(e); box.hidden = false; return;
    }
    const hd = document.createElement('div'); hd.className = 'qrh';
    hd.textContent = '找到 ' + res.length + ' 题' + (res.length >= 80 ? '（只显示前 80 条）' : '') + ' · 点击跳题';
    box.appendChild(hd);
    res.forEach(it => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'qr';
      const tag = document.createElement('span'); tag.className = 'qrt'; tag.textContent = KOF(it);
      const sb = document.createElement('span'); sb.className = 'qrs';
      sb.textContent = subNameOf(it.id) + (isNoans(it) ? ' · 原卷无' : '') + (isAi(it) ? ' · AI答' : '');
      const qd = document.createElement('span'); qd.className = 'qrq';
      qd.innerHTML = rHl(rSnip(displayQ(it), toks), toks);
      b.appendChild(tag); b.appendChild(sb); b.appendChild(qd);
      b.onclick = () => gotoItem(it);
      box.appendChild(b);
    });
    box.hidden = false;
  }
  function gotoItem(it) {
    const sub = subOf(it.id);
    const isXh = sub === 'xh';
    const isNcm = sub === 'ncm';
    const isXrkh = sub === 'xrkh';
    const isXxt = sub === 'xxt';
    const isCg = sub === 'cg';
    S.sub = isCg ? (it.s === 'ent' ? 'ent' : 'crop') : isXh ? 'phys' : (isNcm || isXrkh || isXxt) ? 'ent' : sub;
    S.scope = isCg ? 'cg' : isXh ? 'xh' : isNcm ? 'ncm' : isXrkh ? 'xrkh' : isXxt ? 'xxt' : 'all';
    S.filter = 'all'; S.one = null; S.asub = 'all';
    let dirty = false;
    if (!isXh && !isNcm && !isXrkh && !isXxt) {
      if (isNoans(it) && hide.noans) { hide.noans = false; dirty = true; }
      if (right.has(it.id) && hide.right) { hide.right = false; dirty = true; }
      if (isAi(it) && hide.ai) { hide.ai = false; dirty = true; }
    }
    if (dirty) saveHide();
    $('wrongarea').style.display = 'none'; $('quizarea').style.display = '';
    buildAsub(); buildScope(); buildFilters(); build(); updateTabs();
    const i = S.pool.findIndex(x => x.id === it.id);
    if (i >= 0) S.idx = i;
    render();
    window.scrollTo(0, 0);
    $('qrlist').hidden = true;
    const inp = $('qsearch'); if (inp) inp.value = '';
  }
  (function initSearch(){
    const inp = $('qsearch'); if (!inp) return;
    const run = () => renderSearch(inp.value);
    inp.addEventListener('input', () => { clearTimeout(SH.timer); SH.timer = setTimeout(run, 120); });
    inp.addEventListener('focus', () => { if (inp.value.trim()) run(); });
    inp.addEventListener('keydown', ev => {
      if (ev.key === 'Enter') {
        ev.preventDefault(); clearTimeout(SH.timer); run();
        const f = $('qrlist').querySelector('.qr'); if (f) f.click();
      } else if (ev.key === 'Escape') {
        inp.value = ''; $('qrlist').hidden = true;
      }
    });
    const go = $('qsearchGo');
    if (go) go.onclick = () => { clearTimeout(SH.timer); run(); inp.focus(); };
    document.addEventListener('click', ev => {
      if (!ev.target.closest || ev.target.closest('#qrlist') || ev.target.closest('.qsearch')) return;
      $('qrlist').hidden = true;
    });
  })();

  initTabs(); buildAsub(); buildScope(); buildFilters(); build();
})();
