/* SD CLOSE Point 02: Education Catalog (Admin) और विद्यार्थी के विषय / परीक्षा का चुनाव */
(function(){
'use strict';
var el=SD.el;
var LEVELS={school:'School (कक्षा 1–12)',graduation:'Graduation',professional:'Professional Course',postgraduation:'Post Graduation',competitive:'Competitive Exam'};
var CATS={subject:'विषय',exam:'प्रतियोगी परीक्षा'};
function opt(sel,map,first){if(first!==undefined)sel.append(new Option(first,''));Object.keys(map).forEach(function(k){sel.append(new Option(map[k],k));});}
function where(e){return [LEVELS[e.academic_level]||e.academic_level,e.class_grade,e.course_name,e.stream].filter(Boolean).join(' · ');}

/* ---------- Admin: Catalog जोड़ना, बदलना, बंद करना, हटाना ---------- */
SD.catalogAdmin=function(box,tok){
  var c=el('div','card'),editing=null;
  c.append(el('h2','','Education Catalog (विषय और परीक्षाएँ)'),el('p','msg','यहाँ जो जोड़ेंगी, वही विद्यार्थी अपनी Profile में चुन पाएँगे। शुरू में यह खाली है।'));
  var form=el('form'),msg=el('div','msg'),listBox=el('div','wrap');
  var cat=el('select'),lvl=el('select'),cls=el('input'),str=el('input'),crs=el('input'),nm=el('input'),code=el('input'),srt=el('input');
  opt(cat,CATS);opt(lvl,LEVELS,'चुनें');srt.type='number';srt.value='0';
  var wl=SD.field('शिक्षा स्तर',lvl),wc=SD.field('कक्षा / वर्ष (जैसे 10, या B.A. 1st Year)',cls),ws=SD.field('Stream (वैकल्पिक)',str),wr=SD.field('Course का नाम (वैकल्पिक)',crs);
  var nlab=SD.field('विषय का नाम',nm);
  function lab(){
    nlab.firstChild.textContent=cat.value==='exam'?'परीक्षा का नाम (जैसे REET, CTET)':'विषय का नाम';
    [wl,wc,ws,wr].forEach(function(w){w.hidden=cat.value==='exam';});
  }
  cat.onchange=lab;
  var save=el('button','','जोड़ें'),cancel=el('button','ghost','रद्द करें');cancel.type='button';cancel.hidden=true;cancel.style.marginLeft='8px';
  form.append(SD.field('प्रकार',cat),wl,wc,ws,wr,nlab,SD.field('कोड (वैकल्पिक)',code),SD.field('क्रम संख्या (छोटी संख्या पहले)',srt),save,cancel,msg);
  function reset(){editing=null;form.reset();srt.value='0';save.textContent='जोड़ें';cancel.hidden=true;lab();}
  cancel.onclick=reset;
  form.onsubmit=function(e){
    e.preventDefault();
    var v=function(i){var t=i.value.trim();return t===''?null:t;};
    var isExam=cat.value==='exam',body={category:cat.value,academic_level:isExam?null:v(lvl),class_grade:isExam?null:v(cls),stream:isExam?null:v(str),course_name:isExam?null:v(crs),subject_name:v(nm),course_code:v(code),sort_order:parseInt(srt.value,10)||0};
    if(!body.subject_name){SD.say(msg,'नाम लिखना ज़रूरी है।','bad');return;}
    save.disabled=true;SD.say(msg,'सेव हो रहा है…');
    var p=editing?SD.api('/rest/v1/education_catalog?id=eq.'+editing,{method:'PATCH',body:body},tok):SD.api('/rest/v1/education_catalog',{method:'POST',body:body},tok);
    p.then(function(){save.disabled=false;SD.say(msg,editing?'बदल गया।':'जुड़ गया।','ok');reset();load();}).catch(function(x){save.disabled=false;SD.say(msg,SD.msgFor(x),'bad');});
  };
  function edit(r){
    editing=r.id;cat.value=r.category;lab();lvl.value=r.academic_level||'';cls.value=r.class_grade||'';str.value=r.stream||'';crs.value=r.course_name||'';
    nm.value=r.subject_name||'';code.value=r.course_code||'';srt.value=r.sort_order||0;save.textContent='बदलाव सेव करें';cancel.hidden=false;form.scrollIntoView();
  }
  function load(){
    SD.api('/rest/v1/education_catalog?select=*&order=category,sort_order,id&limit=500',{},tok).then(function(rows){
      listBox.textContent='';
      if(!rows.length){listBox.append(el('p','msg','अभी कुछ नहीं जोड़ा गया।'));return;}
      var t=el('table'),hd=el('tr');['प्रकार','कहाँ का','नाम','क्रम','स्थिति',''].forEach(function(h){hd.append(el('th','',h));});t.append(hd);
      rows.forEach(function(r){
        var tr=el('tr'),act=el('td');
        var be=el('button','ghost','Edit'),bt=el('button','ghost',r.active?'बंद करें':'चालू करें'),bd=el('button','ghost','हटाएँ');
        [be,bt,bd].forEach(function(b){b.style.margin='0 4px 0 0';b.style.padding='.25rem .6rem';});
        be.onclick=function(){edit(r);};
        bt.onclick=function(){SD.api('/rest/v1/education_catalog?id=eq.'+r.id,{method:'PATCH',body:{active:!r.active}},tok).then(load).catch(function(x){SD.say(msg,SD.msgFor(x),'bad');});};
        bd.onclick=function(){
          if(!confirm('"'+r.subject_name+'" हटाएँ?'))return;
          SD.api('/rest/v1/education_catalog?id=eq.'+r.id,{method:'DELETE'},tok).then(load).catch(function(x){
            SD.say(msg,x.status===409||/foreign key|violates/i.test(x.message)?'यह किसी विद्यार्थी ने चुनी हुई है, इसलिए हट नहीं सकती। इसे "बंद करें" कर दें।':SD.msgFor(x),'bad');});
        };
        act.append(be,bt,bd);
        tr.append(el('td','',CATS[r.category]||r.category),el('td','',where(r)||'—'),el('td','',r.subject_name),el('td','',String(r.sort_order||0)),el('td','',r.active?'चालू':'बंद'),act);
        t.append(tr);
      });
      listBox.append(t);
    }).catch(function(x){listBox.textContent='';listBox.append(el('p','msg bad',SD.msgFor(x)));});
  }
  c.append(form,listBox);box.append(c);lab();load();
};

/* ---------- विद्यार्थी: अपने विषय और परीक्षाएँ चुनना ---------- */
SD.studentChoices=function(box,tok,p){
  var c=el('div','card'),msg=el('div','msg');
  c.append(el('h2','','मेरे विषय और परीक्षाएँ'),el('p','msg','लोड हो रहा है…'));box.append(c);
  var uid=p.id;
  Promise.all([
    SD.api('/rest/v1/education_catalog?select=*&active=eq.true&order=sort_order,id&limit=500',{},tok),
    SD.api('/rest/v1/student_subjects?select=catalog_id&student_id=eq.'+uid,{},tok),
    SD.api('/rest/v1/student_exams?select=catalog_id&student_id=eq.'+uid,{},tok)
  ]).then(function(r){
    var cat=r[0],selS={},selE={},iniS={},iniE={};
    r[1].forEach(function(x){selS[x.catalog_id]=iniS[x.catalog_id]=true;});r[2].forEach(function(x){selE[x.catalog_id]=iniE[x.catalog_id]=true;});
    var subs=cat.filter(function(e){return e.category==='subject';}),exams=cat.filter(function(e){return e.category==='exam';});
    c.textContent='';c.append(el('h2','','मेरे विषय और परीक्षाएँ'));
    if(!cat.length){c.append(el('p','msg','Admin ने अभी कोई विषय या परीक्षा नहीं जोड़ी है।'));return;}
    var showAll=false,wrap=el('div'),all=el('input');all.type='checkbox';
    var allw=el('label','ck');allw.style.cssText='display:flex;gap:8px;align-items:center;color:inherit;margin:.6rem 0';all.style.width='auto';all.style.margin='0';allw.append(all,document.createTextNode('सभी कक्षाओं / कोर्स के विषय दिखाएँ'));
    function match(e){
      if(showAll)return true;
      if(p.academic_level&&e.academic_level&&e.academic_level!==p.academic_level)return false;
      if(p.class_grade&&e.class_grade&&e.class_grade.trim().toLowerCase()!==String(p.class_grade).trim().toLowerCase())return false;
      return true;
    }
    function group(title,list,sel){
      wrap.append(el('h3','',title));
      if(!list.length){wrap.append(el('p','msg','इस सूची में कुछ नहीं मिला।'));return;}
      var groups={};list.forEach(function(e){var k=where(e)||'सामान्य';(groups[k]=groups[k]||[]).push(e);});
      Object.keys(groups).forEach(function(k){
        if(k!=='सामान्य'||Object.keys(groups).length>1)wrap.append(el('div','msg',k));
        groups[k].forEach(function(e){
          var l=el('label','ck'),i=el('input');l.style.cssText='display:flex;gap:8px;align-items:center;color:inherit;margin:.35rem 0';i.type='checkbox';i.style.width='auto';i.style.margin='0';i.checked=!!sel[e.id];
          i.onchange=function(){if(i.checked)sel[e.id]=true;else delete sel[e.id];};
          l.append(i,document.createTextNode(e.subject_name));wrap.append(l);
        });
      });
    }
    function draw(){wrap.textContent='';group('विषय',subs.filter(match),selS);group('प्रतियोगी परीक्षाएँ',exams,selE);}
    all.onchange=function(){showAll=all.checked;draw();};
    var save=el('button','','चुनाव सेव करें');
    save.onclick=function(){
      save.disabled=true;SD.say(msg,'सेव हो रहा है…');
      function diff(sel,ini,table){
        var add=Object.keys(sel).filter(function(k){return !ini[k];}),del=Object.keys(ini).filter(function(k){return !sel[k];}),ps=[];
        if(add.length)ps.push(SD.api('/rest/v1/'+table,{method:'POST',body:add.map(function(k){return {student_id:uid,catalog_id:Number(k)};})},tok));
        if(del.length)ps.push(SD.api('/rest/v1/'+table+'?student_id=eq.'+uid+'&catalog_id=in.('+del.join(',')+')',{method:'DELETE'},tok));
        return Promise.all(ps).then(function(){Object.keys(ini).forEach(function(k){delete ini[k];});Object.keys(sel).forEach(function(k){ini[k]=true;});});
      }
      diff(selS,iniS,'student_subjects').then(function(){return diff(selE,iniE,'student_exams');})
        .then(function(){save.disabled=false;SD.say(msg,'आपका चुनाव सेव हो गया।','ok');})
        .catch(function(x){save.disabled=false;SD.say(msg,SD.msgFor(x),'bad');});
    };
    if(!p.academic_level&&!p.class_grade)c.append(el('p','msg','टिप: ऊपर Profile में शिक्षा स्तर और कक्षा भर दें, तो यहाँ सिर्फ़ आपकी कक्षा के विषय दिखेंगे।'));
    c.append(allw,wrap,save,msg);draw();
  }).catch(function(x){c.textContent='';c.append(el('h2','','मेरे विषय और परीक्षाएँ'),el('p','msg bad',SD.msgFor(x)));});
};
})();
