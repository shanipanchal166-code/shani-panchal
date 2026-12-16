/* SD CLOSE Admin: सीखने की सामग्री का CMS
   Class/Exam → Subject → Chapter → Content। सब कुछ Super Admin (और Admin/Education Manager) अपने-आप जोड़, बदल, हटा सकते हैं।
   database/004_learning_cms.sql चलाने के बाद ही काम करता है। */
(function () {
  'use strict';
  S.cms = ['📚 सीखने की सामग्री (CMS)', []];
  ['admin', 'education'].forEach(function (r) { if (ALLOW[r] && ALLOW[r].indexOf('cms') < 0) ALLOW[r].push('cms'); });

  var TYPES = { pdf: '📄 PDF', note: '📝 नोट्स / पाठ', video: '🎬 वीडियो', audio: '🎧 ऑडियो', image: '🖼 फ़ोटो', question: '❓ प्रश्न-उत्तर', mcq: '✅ MCQ', link: '🔗 लिंक' };
  var ACC = { inherit: 'ऊपर वाले जैसा', free: 'Free', paid: 'Paid' };
  var STAT = { draft: 'Draft (विद्यार्थी को नहीं दिखेगा)', published: 'Publish (विद्यार्थी को दिखेगा)' };
  var KINDS = ['कक्षा', 'परीक्षा', 'कोर्स', 'बोर्ड', 'माध्यम', 'वर्ष / सेमेस्टर', 'विषय', 'अध्याय', 'टॉपिक', 'भाग'];
  var PRESETS = {
    'अध्याय के 10 भाग': ['वीडियो', 'पाठ', 'सारांश', 'महत्वपूर्ण प्रश्न', 'उत्तर', 'MCQ', 'रिक्त स्थान', 'सही-गलत', 'वर्कशीट', 'ऑनलाइन टेस्ट'],
    'परीक्षा के फ़ोल्डर': ['परीक्षा की जानकारी', 'सिलेबस', 'नोट्स', 'MCQ', 'पुराने पेपर', 'Mock Test', 'Current Affairs', 'Video', 'Notification', 'Daily Quiz', 'Performance Report', 'Study Planner', 'Doubt / AI Assistant']
  };
  var cur = null, seq = 0, role = null, box = null;

  var st = document.createElement('style');
  st.textContent = '.chip{display:inline-block;border:1px solid #1b316f;border-radius:20px;padding:0 .55rem;margin:0 .3rem .2rem 0;font-size:.85rem}' +
    '.chip.on{background:#ffc61a;color:#00050e;border-color:#ffc61a}.chip.warn{border-color:#ff8a5c;color:#ff8a5c}' +
    '#list details{border:2px solid #1b316f;border-radius:12px;padding:.6rem .8rem;margin:.7rem 0}#list summary{cursor:pointer;font-weight:700}' +
    '.cmsf label{display:block;margin:.5rem 0 .15rem;color:#aab6da;font-size:.9rem}.cmsf .ck{display:flex;gap:.5rem;align-items:center;color:#fff}' +
    '.cmsf .ck input{width:auto;margin:0}.crumbs{display:flex;flex-wrap:wrap;gap:.3rem;align-items:center}.crumbs button{background:#071338;color:#fff}' +
    '.hint{color:#aab6da;font-size:.9rem}.sec{margin-top:1.4rem}.err{color:#ff8a5c}';
  document.head.appendChild(st);

  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }
  function btn(text, fn, cls) { var b = el('button', cls || '', text); b.type = 'button'; b.onclick = fn; return b; }
  function chip(text, on, warn) { return el('span', 'chip' + (on ? ' on' : '') + (warn ? ' warn' : ''), text); }
  function enc(p) { return p.split('/').map(encodeURIComponent).join('/'); }

  function call(path, method, body, o) {
    o = o || {};
    var h = { apikey: K };
    if (token) h.Authorization = 'Bearer ' + token;
    if (body !== undefined) {
      if (o.raw) { h['Content-Type'] = o.type || 'application/octet-stream'; }
      else { h['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
    }
    if (o.prefer) h.Prefer = o.prefer;
    return fetch(U + path, { method: method || 'GET', headers: h, body: body }).then(function (r) {
      return r.text().then(function (t) {
        var d = null; try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
        if (!r.ok) {
          if (r.status === 401 && token) logout();
          var m = (d && (d.message || d.msg || d.error_description || d.error)) || ('गड़बड़ ' + r.status);
          if (/cms_|relation .* does not exist|schema cache|find the function/.test(String(m)) && /exist|schema cache|find the function/.test(String(m)))
            m = 'पहले database/004_learning_cms.sql Supabase में चलाएँ (' + m + ')';
          throw new Error(m);
        }
        return d;
      });
    });
  }
  function rest(p, m, b, prefer) { return call('/rest/v1/' + p, m, b, { prefer: prefer }); }
  function rpc(n, a) { return call('/rest/v1/rpc/' + n, 'POST', a || {}); }

  /* ===== नेविगेशन में बटन ===== */
  var nb = el('button', '', S.cms[0]); nb.type = 'button'; nb.dataset.t = 'cms';
  nb.onclick = function () { show('cms'); };
  $('nav').insertBefore(nb, $('nav').firstChild);

  var prevShow = show;
  show = function (t) {
    if (t !== 'cms' || nb.hidden) return prevShow(t);
    tab = 'cms'; editing = null; say('');
    [].forEach.call($('nav').children, function (b) { b.className = b.dataset.t === 'cms' ? 'on' : ''; });
    $('title').textContent = S.cms[0]; $('form').textContent = '';
    var want = hash.get('node'); if (want && !cur) cur = want;
    draw();
  };
  var prevSubmit = $('form').onsubmit;
  $('form').onsubmit = function (e) { if (tab === 'cms') { e.preventDefault(); return; } return prevSubmit.call(this, e); };

  /* ===== मुख्य दृश्य ===== */
  function draw() {
    var me = ++seq; box = $('list'); box.textContent = 'लोड हो रहा है…';
    var q = [
      cur ? rpc('cms_path', { p_node: cur }) : Promise.resolve([]),
      cur ? rest('cms_nodes?select=*&id=eq.' + cur) : Promise.resolve([null]),
      rest('cms_nodes?select=*&order=sort,title&parent_id=' + (cur ? 'eq.' + cur : 'is.null')),
      cur ? rest('cms_content?select=*&order=sort,title&node_id=eq.' + cur) : Promise.resolve([]),
      role === null ? rpc('my_role').catch(function () { return ''; }) : Promise.resolve(role)
    ];
    Promise.all(q).then(function (r) {
      if (me !== seq || tab !== 'cms') return;
      role = r[4] || '';
      if (cur && !r[1][0]) { cur = null; return draw(); }
      box.textContent = '';
      build(r[0], r[1][0], r[2], r[3]);
    }).catch(function (e) { if (me === seq) { box.textContent = ''; fail(e); } });
  }

  function build(path, node, kids, items) {
    var crumbs = el('div', 'crumbs');
    crumbs.appendChild(btn('🏠 सबसे ऊपर', function () { go(null); }));
    path.forEach(function (p) { crumbs.appendChild(el('span', '', '›')); crumbs.appendChild(btn(p.title, function () { go(p.id); })); });
    box.appendChild(crumbs);

    if (node) {
      var h = el('div', 'item');
      h.appendChild(el('div', '', node.kind + ': ' + node.title));
      h.appendChild(chip(node.status === 'published' ? 'Publish' : 'Draft', node.status === 'published', node.status !== 'published'));
      h.appendChild(chip(ACC[node.access] + (node.access === 'paid' && node.price != null ? ' ₹' + node.price : '')));
      var eb = btn('इस स्तर को Edit करें', function () { fbox.textContent = ''; fbox.appendChild(nodeForm(node)); fbox.scrollIntoView(); });
      var pv = el('a', '', '👁 विद्यार्थी की तरह देखें'); pv.href = './?learn=' + node.id; pv.target = '_blank'; pv.style.cssText = 'color:#ffc61a;margin-left:.5rem';
      h.append(eb, btn('Delete', function () { delNode(node); }), pv);
      var fbox = el('div'); h.appendChild(fbox);
      box.appendChild(h);
    }

    /* नीचे के स्तर */
    var s1 = el('div', 'sec');
    s1.appendChild(el('h3', '', cur ? 'इसके अंदर के स्तर' : 'कक्षाएँ, परीक्षाएँ और कोर्स'));
    if (!kids.length) s1.appendChild(el('p', 'hint', cur ? 'अभी कोई उप-स्तर नहीं है।' : 'अभी कुछ नहीं जोड़ा गया। नीचे से पहली कक्षा, परीक्षा या कोर्स जोड़ें।'));
    kids.forEach(function (k, i) { s1.appendChild(nodeRow(k, i, kids)); });
    var wz = el('details'); wz.open = true; wz.appendChild(el('summary', '', cur ? '⚡ अध्याय बनाएँ (फ़ोल्डर अपने-आप बनेंगे)' : '⚡ नई कक्षा / परीक्षा विषयों के साथ बनाएँ')); wz.appendChild(cur ? chapForm(kids.length) : wizForm(kids.length)); s1.appendChild(wz);
    var d1 = el('details'); d1.appendChild(el('summary', '', '➕ नया ' + (cur ? 'उप-स्तर' : 'स्तर') + ' जोड़ें'));
    d1.appendChild(nodeForm(null, kids.length));
    s1.appendChild(d1);
    var d2 = el('details'); d2.appendChild(el('summary', '', '➕ एक साथ कई जोड़ें (हर लाइन में एक नाम)'));
    d2.appendChild(bulkForm(kids.length));
    s1.appendChild(d2);
    box.appendChild(s1);

    if (!cur) return;

    /* सामग्री */
    var s2 = el('div', 'sec');
    s2.appendChild(el('h3', '', 'इस स्तर की सामग्री (PDF, वीडियो, नोट्स, प्रश्न…)'));
    if (!items.length) s2.appendChild(el('p', 'hint', 'अभी कोई सामग्री नहीं है।'));
    var cbox = el('div');
    items.forEach(function (c, i) { s2.appendChild(contentRow(c, i, items, cbox)); });
    s2.appendChild(cbox);
    var d3 = el('details'); d3.appendChild(el('summary', '', '➕ नई सामग्री जोड़ें'));
    d3.appendChild(contentForm(null, null, items.length));
    s2.appendChild(d3);
    box.appendChild(s2);

    if (role === 'super') accessSection(node);
  }

  function go(id) { cur = id; try { history.replaceState(null, '', '#tab=cms' + (id ? '&node=' + id : '')); } catch (e) { } draw(); }

  /* ===== स्तर (Node) ===== */
  function nodeRow(k, i, all) {
    var d = el('div', 'item');
    d.appendChild(el('div', '', k.kind + ': ' + k.title));
    d.appendChild(chip(k.status === 'published' ? 'Publish' : 'Draft', k.status === 'published', k.status !== 'published'));
    d.appendChild(chip(ACC[k.access] + (k.access === 'paid' && k.price != null ? ' ₹' + k.price : ''), k.access === 'paid'));
    d.append(btn('खोलें →', function () { go(k.id); }),
      btn(k.status === 'published' ? 'Draft करें' : 'Publish करें', function () { patch('cms_nodes', k.id, { status: k.status === 'published' ? 'draft' : 'published' }); }),
      btn('↑', function () { move('cms_nodes', all, i, -1); }), btn('↓', function () { move('cms_nodes', all, i, 1); }),
      btn('Delete', function () { delNode(k); }));
    return d;
  }
  function inp(name, ph, v, type) { var i = el('input'); i.name = name; i.placeholder = ph; i.setAttribute('aria-label', ph); i.type = type || 'text'; if (v != null) i.value = v; return i; }
  function area(name, ph, v) { var i = el('textarea'); i.name = name; i.placeholder = ph; i.rows = 4; i.setAttribute('aria-label', ph); if (v != null) i.value = v; return i; }
  function sel(name, map, v) { var s = el('select'); s.name = name; Object.keys(map).forEach(function (k) { s.add(new Option(map[k], k)); }); s.value = v; return s; }
  function fld(label, c) { var w = el('div'); w.appendChild(el('label', '', label)); w.appendChild(c); return w; }

  function nodeForm(n, count) {
    var f = el('form', 'cmsf');
    var kind = inp('kind', 'नाम का प्रकार (कक्षा, परीक्षा, विषय, अध्याय…)', n ? n.kind : (cur ? 'विषय' : 'कक्षा'));
    kind.setAttribute('list', 'kinds');
    var dl = el('datalist'); dl.id = 'kinds'; KINDS.forEach(function (x) { dl.appendChild(new Option(x)); });
    var title = inp('title', 'नाम', n && n.title); title.required = true;
    var desc = area('description', 'छोटी जानकारी (वैकल्पिक)', n && n.description);
    var acc = sel('access', ACC, n ? n.access : 'inherit');
    var price = inp('price', 'कीमत (₹)', n && n.price, 'number'); price.min = 0; price.step = '0.01';
    var status = sel('status', STAT, n ? n.status : 'draft');
    var pw = fld('कीमत (₹), Paid के लिए', price);
    acc.onchange = function () { pw.hidden = acc.value !== 'paid'; }; pw.hidden = acc.value !== 'paid';
    f.append(dl, fld('प्रकार', kind), fld('नाम', title), fld('जानकारी', desc), fld('Free / Paid', acc), pw, fld('स्थिति', status));
    f.appendChild(el('p', 'hint', 'Paid चुनने पर इस स्तर के अंदर की सारी सामग्री बंद हो जाती है, जब तक विद्यार्थी को Access न मिले। कुछ हिस्सा Free रखना हो तो उस सामग्री पर "Free" चुनें। विद्यार्थी को कुछ तभी दिखेगा जब ऊपर के सभी स्तर Publish हों।'));
    var b = el('button', '', n ? 'बदलाव सेव करें' : 'जोड़ें'); f.appendChild(b);
    f.onsubmit = function (e) {
      e.preventDefault();
      var row = { kind: kind.value.trim() || 'फ़ोल्डर', title: title.value.trim(), description: desc.value.trim() || null, access: acc.value, status: status.value,
        price: acc.value === 'paid' && price.value !== '' ? Number(price.value) : null };
      if (!row.title) { say('नाम भरें'); return; }
      if (row.access === 'paid' && row.price == null) { say('Paid के लिए कीमत भरें'); return; }
      b.disabled = true;
      var p;
      if (n) p = rest('cms_nodes?id=eq.' + n.id, 'PATCH', row);
      else { row.parent_id = cur; row.sort = ((count || 0) + 1) * 10; p = rest('cms_nodes', 'POST', row); }
      p.then(function () { say('सेव हो गया'); draw(); }).catch(function (x) { b.disabled = false; fail(x); });
    };
    return f;
  }

  var AUTO = ['वीडियो', 'पाठ', 'सारांश', 'महत्वपूर्ण प्रश्न', 'उत्तर', 'MCQ', 'रिक्त स्थान', 'सही-गलत', 'वर्कशीट', 'ऑनलाइन टेस्ट'];
  function lines(v) { return v.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); }
  function mk(parent, kind, names, status, start) {
    return rest('cms_nodes', 'POST', names.map(function (nm, i) { return { parent_id: parent, kind: kind, title: nm, status: status, access: 'inherit', sort: ((start || 0) + i + 1) * 10 }; }), 'return=representation');
  }
  function chk(text, on) { var w = el('label', 'ck'), i = el('input'); i.type = 'checkbox'; i.checked = on; w.append(i, document.createTextNode(text)); return [w, i]; }

  /* नई कक्षा / परीक्षा + उसके विषय, एक ही बार में */
  function wizForm(count) {
    var f = el('form', 'cmsf');
    var kind = inp('kind', 'प्रकार', 'कक्षा'); kind.setAttribute('list', 'kinds');
    var title = inp('title', 'जैसे: कक्षा 10, या RAS परीक्षा', ''); title.required = true;
    var subs = area('subs', 'विषय, हर लाइन में एक (जैसे गणित, विज्ञान, हिंदी)', ''); subs.rows = 6;
    var pub = chk('तुरंत विद्यार्थी को दिखाएँ (Publish)', true);
    f.append(el('p', 'hint', 'नाम लिखिए और उसके विषय। कक्षा और सारे विषय अपने-आप बन जाएँगे। उसके बाद हर विषय खोलकर अध्याय जोड़ें। सब कुछ बाद में Edit या Delete हो सकता है।'),
      fld('कक्षा / परीक्षा का नाम', title), fld('प्रकार', kind), fld('विषय', subs), pub[0]);
    var b = el('button', '', 'कक्षा और विषय बनाएँ'); f.appendChild(b);
    f.onsubmit = function (e) {
      e.preventDefault(); if (!title.value.trim()) { say('नाम लिखें'); return; }
      b.disabled = true; var st = pub[1].checked ? 'published' : 'draft';
      mk(cur, kind.value.trim() || 'कक्षा', [title.value.trim()], st, count).then(function (r) {
        var names = lines(subs.value); return names.length ? mk(r[0].id, 'विषय', names, st, 0) : null;
      }).then(function () { say('बन गया'); draw(); }).catch(function (x) { b.disabled = false; fail(x); });
    };
    return f;
  }

  /* अध्याय (या कोई भी उप-स्तर) + हर अध्याय में अपने-आप फ़ोल्डर */
  function chapForm(count) {
    var f = el('form', 'cmsf');
    var kind = inp('kind', 'प्रकार', 'अध्याय'); kind.setAttribute('list', 'kinds');
    var names = area('names', 'हर लाइन में एक नाम (जैसे: अध्याय 1 - संख्या पद्धति)', ''); names.rows = 5;
    var auto = chk('हर अध्याय के अंदर नीचे वाले फ़ोल्डर अपने-आप बनाएँ', true);
    var fol = area('folders', 'फ़ोल्डर, हर लाइन में एक', AUTO.join('\n')); fol.rows = 8;
    var pub = chk('तुरंत विद्यार्थी को दिखाएँ (Publish)', true);
    auto[1].onchange = function () { fol.parentNode.hidden = !auto[1].checked; };
    f.append(el('p', 'hint', 'अध्यायों के नाम लिखिए। हर अध्याय में वीडियो, पाठ, MCQ आदि फ़ोल्डर अपने-आप बनेंगे। फ़ोल्डरों के नाम बदल सकते हैं, घटा या बढ़ा सकते हैं।'),
      fld('प्रकार', kind), fld('अध्यायों के नाम', names), auto[0], fld('फ़ोल्डरों के नाम', fol), pub[0]);
    var b = el('button', '', 'अध्याय बनाएँ'); f.appendChild(b);
    f.onsubmit = function (e) {
      e.preventDefault(); var ns = lines(names.value); if (!ns.length) { say('कम से कम एक नाम लिखें'); return; }
      b.disabled = true; var st = pub[1].checked ? 'published' : 'draft', fl = lines(fol.value);
      mk(cur, kind.value.trim() || 'अध्याय', ns, st, count).then(function (r) {
        if (!auto[1].checked || !fl.length) return null;
        return Promise.all(r.map(function (n) { return mk(n.id, 'भाग', fl, st, 0); }));
      }).then(function () { say('बन गया'); draw(); }).catch(function (x) { b.disabled = false; fail(x); });
    };
    return f;
  }

  function bulkForm(count) {
    var f = el('form', 'cmsf');
    var kind = inp('kind', 'प्रकार', cur ? 'भाग' : 'कक्षा'); kind.setAttribute('list', 'kinds');
    var ta = area('names', 'हर लाइन में एक नाम', ''); ta.rows = 8;
    var pr = el('div');
    Object.keys(PRESETS).forEach(function (k) { pr.appendChild(btn(k + ' भरें', function () { ta.value = PRESETS[k].join('\n'); kind.value = 'भाग'; })); });
    f.append(el('p', 'hint', 'नीचे वाले बटन सिर्फ़ नाम भर देते हैं; आप उन्हें बदल सकते हैं। सब Draft में बनेंगे, बाद में Publish करें।'), pr, fld('प्रकार', kind), fld('नाम', ta));
    var b = el('button', '', 'सब जोड़ें (Draft में)'); f.appendChild(b);
    f.onsubmit = function (e) {
      e.preventDefault();
      var names = ta.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
      if (!names.length) { say('कम से कम एक नाम लिखें'); return; }
      b.disabled = true;
      rest('cms_nodes', 'POST', names.map(function (nm, i) { return { parent_id: cur, kind: kind.value.trim() || 'फ़ोल्डर', title: nm, status: 'draft', access: 'inherit', sort: (count + i + 1) * 10 }; }))
        .then(function () { say(names.length + ' जुड़ गए'); draw(); }).catch(function (x) { b.disabled = false; fail(x); });
    };
    return f;
  }

  function patch(table, id, row) { rest(table + '?id=eq.' + id, 'PATCH', row).then(function () { say('हो गया'); draw(); }).catch(fail); }
  function move(table, all, i, d) {
    var j = i + d; if (j < 0 || j >= all.length) return;
    var a = all.slice(); var t = a[i]; a[i] = a[j]; a[j] = t;
    Promise.all(a.map(function (r, x) { return r.sort === (x + 1) * 10 ? null : rest(table + '?id=eq.' + r.id, 'PATCH', { sort: (x + 1) * 10 }); }))
      .then(draw).catch(fail);
  }

  function delNode(n) {
    if (!confirm('"' + n.title + '" और इसके अंदर की सारी सामग्री और फ़ाइलें हमेशा के लिए हट जाएँगी। पक्का?')) return;
    say('हटा रहे हैं…');
    rpc('cms_subtree_files', { p_node: n.id }).then(function (files) {
      return Promise.all((files || []).map(function (p) { return call('/storage/v1/object/learn-private/' + enc(p), 'DELETE').catch(function () { }); }));
    }).then(function () { return rest('cms_nodes?id=eq.' + n.id, 'DELETE'); })
      .then(function () { if (cur === n.id) cur = n.parent_id; say('हट गया'); draw(); }).catch(fail);
  }

  /* ===== सामग्री (Content) ===== */
  function contentRow(c, i, all, cbox) {
    var d = el('div', 'item');
    d.appendChild(el('div', '', TYPES[c.type] + ' · ' + c.title));
    d.appendChild(chip(c.status === 'published' ? 'Publish' : 'Draft', c.status === 'published', c.status !== 'published'));
    d.appendChild(chip(ACC[c.access] + (c.access === 'paid' && c.price != null ? ' ₹' + c.price : ''), c.access === 'paid'));
    if (c.type === 'pdf' && c.allow_download) d.appendChild(chip('Download ON'));
    d.append(btn('Edit', function () {
      say('खोल रहे हैं…');
      rest('cms_content_data?select=*&content_id=eq.' + c.id).then(function (r) {
        say(''); cbox.textContent = ''; cbox.appendChild(el('h3', '', 'Edit: ' + c.title)); cbox.appendChild(contentForm(c, r[0] || null, all.length)); cbox.scrollIntoView();
      }).catch(fail);
    }),
      btn(c.status === 'published' ? 'Draft करें' : 'Publish करें', function () { patch('cms_content', c.id, { status: c.status === 'published' ? 'draft' : 'published' }); }),
      btn('↑', function () { move('cms_content', all, i, -1); }), btn('↓', function () { move('cms_content', all, i, 1); }),
      btn('Delete', function () { delContent(c); }));
    return d;
  }

  function delContent(c) {
    if (!confirm('"' + c.title + '" हमेशा के लिए हट जाएगी। पक्का?')) return;
    rest('cms_content_data?select=file_path&content_id=eq.' + c.id).then(function (r) {
      var p = r[0] && r[0].file_path;
      return p ? call('/storage/v1/object/learn-private/' + enc(p), 'DELETE').catch(function () { }) : null;
    }).then(function () { return rest('cms_content?id=eq.' + c.id, 'DELETE'); })
      .then(function () { say('हट गया'); draw(); }).catch(fail);
  }

  function contentForm(c, data, count) {
    var f = el('form', 'cmsf'), ex = (data && data.extra) || {};
    var type = sel('type', TYPES, c ? c.type : 'pdf');
    var title = inp('title', 'शीर्षक (MCQ में प्रश्न)', c && c.title); title.required = true;
    var desc = area('description', 'छोटी जानकारी (वैकल्पिक)', c && c.description); desc.rows = 2;
    var body = area('body', '', data && data.body); body.rows = 6;
    var url = inp('url', 'लिंक (https://…)', data && data.url, 'url');
    var file = el('input'); file.type = 'file'; file.name = 'file';
    var opts = area('opts', 'विकल्प, हर एक नई लाइन में', ex.opts ? ex.opts.join('\n') : ''); opts.rows = 4;
    var corr = inp('correct', 'सही विकल्प का नंबर', ex.correct != null ? ex.correct + 1 : '', 'number'); corr.min = 1;
    var acc = sel('access', ACC, c ? c.access : 'inherit');
    var price = inp('price', 'कीमत (₹)', c && c.price, 'number'); price.min = 0; price.step = '0.01';
    var status = sel('status', STAT, c ? c.status : 'draft');
    var src = inp('source_note', 'स्रोत, तारीख और उपयोग की अनुमति (वैकल्पिक, पर सुझाव है)', c && c.source_note);
    var dlw = el('label', 'ck'), dl = el('input'); dl.type = 'checkbox'; dl.checked = !!(c && c.allow_download); dlw.append(dl, document.createTextNode('इस Paid PDF का Download बटन चालू रखें'));
    var g = {
      body: fld('', body), url: fld('लिंक', url), file: fld('फ़ाइल चुनें', file), mcq: el('div'), price: fld('कीमत (₹), Paid के लिए', price), dl: dlw
    };
    g.mcq.append(fld('विकल्प', opts), fld('सही विकल्प का नंबर', corr));
    var curFile = el('p', 'hint', data && data.file_name ? 'अभी की फ़ाइल: ' + data.file_name + ' (नई चुनेंगे तो बदल जाएगी)' : '');
    function vis() {
      var t = type.value;
      g.body.hidden = !(t === 'note' || t === 'question' || t === 'mcq');
      g.body.firstChild.textContent = t === 'note' ? 'पाठ / नोट्स' : t === 'question' ? 'उत्तर' : 'व्याख्या (वैकल्पिक)';
      g.url.hidden = !(t === 'video' || t === 'link');
      g.file.hidden = curFile.hidden = !(t === 'pdf' || t === 'audio' || t === 'image' || t === 'video');
      file.accept = t === 'pdf' ? '.pdf,application/pdf' : t === 'audio' ? 'audio/*' : t === 'image' ? 'image/*' : t === 'video' ? 'video/*' : '';
      g.mcq.hidden = t !== 'mcq';
      g.price.hidden = acc.value !== 'paid';
      g.dl.hidden = !(t === 'pdf' && acc.value !== 'free');
    }
    type.onchange = acc.onchange = vis;
    f.append(fld('प्रकार', type), fld('शीर्षक', title), fld('जानकारी', desc), g.body, g.url, g.file, curFile, g.mcq,
      fld('Free / Paid', acc), g.price, g.dl, fld('स्थिति', status), fld('स्रोत / अनुमति', src));
    f.appendChild(el('p', 'hint', 'अपलोड की गई फ़ाइल निजी Storage में रहती है, उसका सार्वजनिक लिंक नहीं बनता। Free फ़ाइल सिर्फ़ ऑनलाइन पढ़ने के लिए खुलती है। ब्राउज़र में किसी फ़ाइल की कॉपी या Screenshot पूरी तरह रोकी नहीं जा सकती; हम उसे मुश्किल बनाते हैं।'));
    var b = el('button', '', c ? 'बदलाव सेव करें' : 'जोड़ें'); f.appendChild(b);
    vis();

    f.onsubmit = function (e) {
      e.preventDefault();
      var t = type.value, row = { type: t, title: title.value.trim(), description: desc.value.trim() || null, access: acc.value, status: status.value,
        price: acc.value === 'paid' && price.value !== '' ? Number(price.value) : null, allow_download: t === 'pdf' && acc.value !== 'free' && dl.checked, source_note: src.value.trim() || null };
      var dat = { body: body.value.trim() || null, url: url.value.trim() || null, extra: null };
      if (!row.title) { say('शीर्षक भरें'); return; }
      if (row.access === 'paid' && row.price == null) { say('Paid के लिए कीमत भरें'); return; }
      var fl = file.files[0], hadFile = !!(data && data.file_path);
      if ((t === 'pdf' || t === 'audio' || t === 'image') && !fl && !hadFile) { say('फ़ाइल चुनें'); return; }
      if (t === 'link' && !/^https?:\/\//.test(dat.url || '')) { say('सही लिंक लिखें (https:// से शुरू)'); return; }
      if (t === 'video' && !fl && !hadFile && !/^https?:\/\//.test(dat.url || '')) { say('वीडियो का लिंक डालें या फ़ाइल चुनें'); return; }
      if ((t === 'note' || t === 'question') && !dat.body) { say('पाठ लिखें'); return; }
      if (t === 'mcq') {
        var o = opts.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean), cr = Number(corr.value) - 1;
        if (o.length < 2 || !(cr >= 0 && cr < o.length)) { say('कम से कम 2 विकल्प और सही नंबर भरें'); return; }
        dat.extra = { opts: o, correct: cr };
      }
      if (t !== 'video' && t !== 'link') dat.url = null;
      b.disabled = true; say('सेव हो रहा है…');
      var id = c ? c.id : crypto.randomUUID(), newPath = null, oldPath = data && data.file_path;
      var up = Promise.resolve();
      if (fl) {
        newPath = id + '/' + Date.now() + '-' + fl.name.replace(/[^A-Za-z0-9._-]/g, '_');
        up = call('/storage/v1/object/learn-private/' + enc(newPath), 'POST', fl, { raw: true, type: fl.type || 'application/octet-stream' });
        dat.file_path = newPath; dat.file_name = fl.name;
      }
      up.then(function () {
        if (c) return rest('cms_content?id=eq.' + id, 'PATCH', row);
        row.id = id; row.node_id = cur; row.sort = ((count || 0) + 1) * 10;
        return rest('cms_content', 'POST', row);
      }).then(function () {
        dat.content_id = id;
        return rest('cms_content_data?on_conflict=content_id', 'POST', dat, 'resolution=merge-duplicates');
      }).then(function () {
        if (newPath && oldPath) return call('/storage/v1/object/learn-private/' + enc(oldPath), 'DELETE').catch(function () { });
      }).then(function () { say('सेव हो गया'); draw(); }).catch(function (x) { b.disabled = false; fail(x); });
    };
    return f;
  }

  /* ===== Access देना (सिर्फ़ Super Admin) ===== */
  function accessSection(node) {
    var s = el('div', 'sec'); s.appendChild(el('h3', '', 'विद्यार्थी को Access दें'));
    s.appendChild(el('p', 'hint', 'विद्यार्थी का पहले अपना खाता बना होना चाहिए। यह इस स्तर और इसके नीचे की सारी Paid सामग्री खोल देता है। ऑनलाइन भुगतान चालू होने तक यही तरीका है।'));
    var f = el('form', 'cmsf'), em = inp('email', 'विद्यार्थी का ईमेल', '', 'email'); em.required = true;
    var days = inp('days', 'कितने दिन के लिए (खाली = हमेशा)', '', 'number'); days.min = 1;
    var note = inp('note', 'नोट (वैकल्पिक)', '');
    var b = el('button', '', 'Access दें');
    f.append(em, days, note, b);
    var list = el('div');
    f.onsubmit = function (e) {
      e.preventDefault(); b.disabled = true;
      rpc('cms_grant', { p_email: em.value.trim(), p_node: node.id, p_content: null, p_days: days.value ? Number(days.value) : null, p_note: note.value })
        .then(function () { b.disabled = false; em.value = ''; say('Access दे दिया'); load(); }).catch(function (x) { b.disabled = false; fail(x); });
    };
    function load() {
      rpc('cms_entitlements', { p_node: node.id }).then(function (rows) {
        list.textContent = '';
        if (!rows.length) list.appendChild(el('p', 'hint', 'अभी किसी को Access नहीं दिया।'));
        rows.forEach(function (r) {
          var d = el('div', 'item');
          var gone = r.expires_at && new Date(r.expires_at) < new Date();
          d.appendChild(el('div', '', r.email + ' · ' + (r.expires_at ? (gone ? 'समाप्त ' : 'तक ') + new Date(r.expires_at).toLocaleDateString('hi-IN') : 'हमेशा के लिए') + (r.note ? ' · ' + r.note : '')));
          d.appendChild(btn('Access हटाएँ', function () { if (confirm('Access हटाना पक्का है?')) rpc('cms_revoke', { p_id: r.id }).then(load).catch(fail); }));
          list.appendChild(d);
        });
      }).catch(fail);
    }
    s.append(f, list); box.appendChild(s); load();
  }

})();
