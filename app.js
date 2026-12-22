(function(){
  const Q = window.QUIZ, $ = id => document.getElementById(id);
  const LS_W = 's3wrong_v1', LS_R = 's3right_v1', LS_N = 's3npick_v1', LS_H = 's3hide_v1';
  const NOANS = '（原卷无答案）';
  const ALL = {};
  Q.order.forEach(k => Q.subjects[k].items.forEach(x => { ALL[x.id] = x; }));
  const subOf = id => id.split('-')[0];
  const isNoans = it => it.a === NOANS;
  const NOANS_TOTAL = Q.order.reduce((n, k) => n + Q.subjects[k].items.filter(isNoans).length, 0);
  const ANS_TOTAL = Q.order.reduce((n, k) => n + Q.subjects[k].items.filter(x => !isNoans(x)).length, 0);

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
  let hide = {noans:true, right:true};
  try { const raw = JSON.parse(localStorage.getItem(LS_H) || '{}'); if (raw && typeof raw === 'object') hide = Object.assign(hide, raw); } catch(e){}
  const saveHide = () => { try { localStorage.setItem(LS_H, JSON.stringify(hide)); } catch(e){} };

  const S = {sub:'phys', filter:'all', order:'shuf', idx:0, pool:[], answered:0, correct:0, streak:0, lock:false, sel:[], wsub:'all', one:null, asub:'all'};

  const KORD = ['单选','多选','判断','填空','定义','名词解释','简答','论述','问答'];
  const KOF = it => it.k || ({s:'单选', m:'多选', tf:'判断', card:'背题卡'}[it.t] || '其他');
  const esc = s => String(s == null ? '' : s).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
  const mdH = s => esc(s).replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^#{1,6}\s*(.+)$/gm, '<b>$1</b>').replace(/\n/g, '<br>');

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
      else if (b.id === 'tabNoans') { b.classList.toggle('on', S.sub === '__noans'); b.textContent = '无答案 ' + NOANS_TOTAL; }
      else if (b.id === 'tabRight') { b.classList.toggle('on', S.sub === '__right'); b.textContent = '对题本 ' + right.size; }
      else b.classList.toggle('on', b.dataset.k === S.sub);
    });
    $('hideNoans').classList.toggle('on', !!hide.noans);
    $('hideNoans').style.display = (S.sub === '__noans' || S.sub === '__ans') ? 'none' : '';
    $('hideRight').classList.toggle('on', !!hide.right);
    $('asubrow').style.display = (S.sub === '__ans' || S.sub === '__noans') ? '' : 'none';
  }

  function switchSub(k){
    S.sub = k; S.idx = 0; S.filter = 'all'; S.one = null;
    if (k === '__noans' || k === '__ans') { S.order = 'shuf'; S.asub = 'all'; }
    $('wrongarea').style.display = 'none'; $('quizarea').style.display = '';
    buildAsub(); buildFilters(); build(); updateTabs();
    window.scrollTo(0,0);
  }

  function baseItems(){
    if (S.sub === '__ans') {
      let arr = Q.order.flatMap(k => Q.subjects[k].items).filter(x => !isNoans(x));
      if (S.asub !== 'all') arr = arr.filter(x => subOf(x.id) === S.asub);
      if (hide.right) arr = arr.filter(x => !right.has(x.id));
      return arr;
    }
    if (S.sub === '__noans') {
      let arr = Q.order.flatMap(k => Q.subjects[k].items).filter(isNoans);
      if (S.asub !== 'all') arr = arr.filter(x => subOf(x.id) === S.asub);
      if (hide.right) arr = arr.filter(x => !right.has(x.id));
      return arr;
    }
    if (S.sub === '__wrong' || S.sub === '__right') {
      const set = S.sub === '__wrong' ? wrong : right;
      if (S.one) return S.one.map(id => ALL[id]).filter(Boolean);
      return Q.order.flatMap(k => Q.subjects[k].items).filter(x => set.has(x.id));
    }
    let arr = Q.subjects[S.sub].items;
    if (hide.noans) arr = arr.filter(x => !isNoans(x));
    if (hide.right) arr = arr.filter(x => !right.has(x.id));
    return arr;
  }

  function buildAsub(){
    const box = $('asubs'); box.textContent = '';
    if (S.sub !== '__ans' && S.sub !== '__noans') return;
    const pool = Q.order.flatMap(k => Q.subjects[k].items).filter(x => S.sub === '__ans' ? !isNoans(x) : isNoans(x));
    const by = {phys:0, crop:0, ent:0};
    pool.forEach(x => { const k = subOf(x.id); by[k] = (by[k] || 0) + 1; });
    const add = (key, label) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn sm' + (S.asub === key ? ' on' : '');
      b.textContent = label;
      b.onclick = () => { S.asub = key; S.idx = 0; buildAsub(); buildFilters(); build(); };
      box.appendChild(b);
    };
    add('all', '全部 ' + pool.length);
    Q.order.forEach(k => add(k, Q.subjects[k].name + ' ' + (by[k] || 0)));
  }

  function buildFilters(){
    const box = $('filters'); box.textContent = '';
    const base = baseItems();
    const counts = {};
    base.forEach(x => { const k = KOF(x); counts[k] = (counts[k] || 0) + 1; });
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
    $('pbar').style.width = n ? ((S.idx+1)/n*100) + '%' : '0%';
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
      else if (S.sub === '__noans') msg = hide.right ? '无答案题都标成对题了（「隐藏对题」开着，可在「对题本」里看）' : '这个筛选下没有无答案题。';
      else if (S.sub === '__ans') msg = hide.right ? '有答案题都标成对题了（「隐藏对题」开着，可在「对题本」里看）' : '这个筛选下没有有答案的题。';
      else if (hide.noans || hide.right) msg = '这个分类里没有题（「隐藏无答案」或「隐藏对题」开着，关掉看看）。';
      else msg = '这个分类里没有题。';
      $('emptytxt').textContent = msg;
      $('qpos').textContent = ''; $('qtags').textContent = '';
      return;
    }
    $('qcard').style.display = ''; $('empty').style.display = 'none';
    const it = S.pool[S.idx];
    const na = isNoans(it);
    const ansMode = S.sub === '__ans';
    $('qpos').textContent = '第 ' + (S.idx+1) + ' / ' + n + ' 题';
    $('qtags').textContent = KOF(it)
      + ((S.sub === '__wrong' || S.sub === '__right' || S.sub === '__noans' || S.sub === '__ans') ? ' · ' + Q.subjects[subOf(it.id)].name : '')
      + (na ? ' · 无答案' : '');
    $('qtext').textContent = it.q;
    const fb = $('fb'); fb.className = 'fb'; fb.textContent = '';
    const opts = $('opts'); opts.textContent = '';
    $('cardrow').style.display = (it.t === 'card' && !na && !ansMode) ? 'flex' : 'none';
    $('mrow').style.display = (it.t === 'm' && !ansMode) ? 'flex' : 'none';
    $('submitm').disabled = true;
    const mr = $('markRight');
    mr.textContent = right.has(it.id) ? '✓ 已标对题' : '标为对题';
    mr.classList.toggle('on', right.has(it.id));
    S.lock = false; S.sel = [];
    if (it.t !== 'card') {
      const arr = it.t === 'tf' ? ['对','错'] : (it.o || []);
      const ansIdx = ansMode ? (it.t === 'tf' ? [it.a ? 0 : 1] : it.t === 'm' ? it.a.split('').map(c => 'ABCDEFGH'.indexOf(c)) : [it.a]) : [];
      arr.forEach((o, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'opt';
        b.innerHTML = (it.t === 'tf' ? '' : '<span class="k">' + 'ABCDEFGH'[i] + '</span>') + esc(o);
        if (ansMode) {
          b.disabled = true;
          if (ansIdx.includes(i)) b.classList.add('right');
        } else {
          b.onclick = () => pick(i, b);
        }
        opts.appendChild(b);
      });
    } else if (na) {
      // 原卷无答案：选项可以点，只记录你的选择，不判对错、不计分
      const arr = it.k === '判断' ? ['对','错'] : (it.o || []);
      arr.forEach((o, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'opt';
        b.innerHTML = (it.k === '判断' ? '' : '<span class="k">' + 'ABCDEFGH'[i] + '</span>') + esc(o);
        if (isPicked(npick[it.id], i)) b.classList.add('sel');
        b.onclick = () => pickNoans(i, b);
        opts.appendChild(b);
      });
      if (npick[it.id] != null) showNpick(it);
    }
    if (ansMode) {
      fb.className = 'fb show';
      fb.innerHTML = '<div class="big">答案：' + mdH(ansText(it)) + '</div>';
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

  function finish(ok, it, right){
    let note = '';
    if (ok) { if (wrong.has(it.id)) { wrong.delete(it.id); saveWrong(); note = ' · 已移出错题本'; } }
    else {
      wrong.add(it.id); saveWrong();
      if (right.has(it.id)) { right.delete(it.id); saveRight(); note = ' · 已移出对题本'; }
    }
    S.answered++; if (ok) S.correct++;
    S.streak = ok ? S.streak + 1 : 0;
    const fb = $('fb'); fb.className = 'fb show ' + (ok ? 'ok' : 'no');
    let h = ok ? '✓ 答对了' : '✗ 答错了';
    if (it.t === 'tf') h += ' · 答案：' + (it.a ? '对' : '错');
    else if (it.t === 'm') h += ' · 正确答案：' + esc(it.a);
    else if (right != null) h += ' · 正确答案：' + 'ABCDEFGH'[right] + '. ' + esc(it.o[right]);
    fb.innerHTML = '<div class="big">' + h + note + '</div>';
    updateScore();
    $('streak').textContent = S.streak ? ('连对 ' + S.streak) : '';
    updateTabs();
  }

  function pick(i, b){
    const it = S.pool[S.idx];
    if (S.lock) return;
    if (it.t === 'm') {
      const k = S.sel.indexOf(i);
      if (k >= 0) { S.sel.splice(k,1); b.classList.remove('sel'); }
      else { S.sel.push(i); b.classList.add('sel'); }
      $('submitm').disabled = !S.sel.length;
      return;
    }
    S.lock = true;
    const right = it.t === 'tf' ? (it.a ? 0 : 1) : it.a;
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
    fb.innerHTML = '<div class="big">' + mdH(it.a) + '</div>';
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
      buildFilters(); build(); updateTabs();
      return;
    }
    updateTabs();
  };

  $('hideNoans').onclick = () => { hide.noans = !hide.noans; saveHide(); updateTabs(); buildFilters(); build(); };
  $('hideRight').onclick = () => { hide.right = !hide.right; saveHide(); updateTabs(); buildFilters(); build(); };

  $('prev').onclick = () => { if (S.idx > 0) { S.idx--; render(); window.scrollTo(0,0); } };
  $('next').onclick = () => { if (S.idx < S.pool.length-1) { S.idx++; render(); window.scrollTo(0,0); } };
  $('ordSeq').onclick = () => { S.order = 'seq'; S.idx = 0; build(); };
  $('ordShuf').onclick = () => { S.order = 'shuf'; S.idx = 0; build(); };
  $('resetBtn').onclick = () => { if (confirm('清空错题本、对题本、无答案选择记录和答题统计？')) { wrong.clear(); right.clear(); npick = {}; saveWrong(); saveRight(); saveNpick(); S.answered = 0; S.correct = 0; S.streak = 0; S.idx = 0; buildFilters(); build(); updateTabs(); } };

  function ansText(it){
    if (it.t === 'tf') return it.a ? '对' : '错';
    if (it.t === 'm') return it.a.split('').map(c => c + '. ' + (it.o['ABCDEFGH'.indexOf(c)] || '')).join('； ');
    if (it.t === 's') return 'ABCDEFGH'[it.a] + '. ' + (it.o[it.a] || '');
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
    const by = {phys:0, crop:0, ent:0}; ids.forEach(id => by[subOf(id)]++);
    $('wtitle').textContent = isRight ? '对题本' : '错题本';
    $('wgo').textContent = isRight ? '开始对题自测' : '开始错题自测';
    $('wclear').textContent = isRight ? '清空对题本' : '清空错题本';
    $('wsum').textContent = '共 ' + ids.length + ' 题 · 植物生理学 ' + by.phys + ' · 作物栽培学 ' + by.crop + ' · 农业昆虫学 ' + by.ent;
    const fl = $('wfl'); fl.textContent = '';
    [['all', '全部 ' + ids.length]].concat(Q.order.map(k => [k, Q.subjects[k].name + ' ' + by[k]])).forEach(([k, lab]) => {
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
      m.appendChild(mk(Q.subjects[subOf(id)].name, 'wsub'));
      m.appendChild(mk(KOF(it)));
      d.appendChild(m);
      const q = document.createElement('div'); q.className = 'wq'; q.textContent = it.q; d.appendChild(q);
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

  document.addEventListener('keydown', e => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if ($('quizarea').style.display === 'none') return;
    if (e.key === 'ArrowLeft') { if (!$('prev').disabled) $('prev').click(); }
    if (e.key === 'ArrowRight') { if (!$('next').disabled) $('next').click(); }
  });

  initTabs(); buildAsub(); buildFilters(); build();
})();
