/* SD CLOSE Point 02: विद्यार्थी की Profile, Unique ID, Admin की खोज और सक्रिय/बंद */
(function(){
'use strict';
var el=SD.el;
var LEVELS={school:'School (कक्षा 1–12)',graduation:'Graduation',professional:'Professional Course',postgraduation:'Post Graduation',competitive:'Competitive Exam'};
var FIELDS=[
  ['full_name','पूरा नाम','text'],['phone','मोबाइल','tel'],['date_of_birth','जन्मतिथि','date'],
  ['state','राज्य','text'],['district','ज़िला','text'],['institution_name','स्कूल / कॉलेज','text'],
  ['board_university','Board / University','text'],['academic_level','शिक्षा स्तर','level'],
  ['class_grade','कक्षा / वर्ष','text'],['stream','Stream (Science/Commerce/Arts)','text'],
  ['course_name','Course का नाम','text'],['academic_session','Academic Session (जैसे 2026-27)','text']
];
function show(v,k){
  if(v===null||v===undefined||v==='')return '—';
  if(k==='academic_level')return LEVELS[v]||v;
  if(k==='date_of_birth')return new Date(v).toLocaleDateString('hi-IN');
  return v;
}
function copyBtn(text){
  var b=el('button','link','कॉपी करें');b.type='button';
  b.onclick=function(){
    function ok(){b.textContent='कॉपी हो गया';}
    try{navigator.clipboard.writeText(text).then(ok,function(){b.textContent='ID को दबाकर कॉपी करें';});}catch(e){b.textContent='ID को दबाकर कॉपी करें';}
  };
  return b;
}
SD.profileCard=function(x,tok,redo){
  var c=el('div','card');c.append(el('h2','','मेरी Profile'));
  if(!x.p){c.append(el('p','msg bad','आपकी Profile अभी नहीं बनी है।'));var d0=el('dl');d0.append(el('dt','','ईमेल'),el('dd','',x.u.email));c.append(d0);return c;}
  var p=x.p;
  if(p.account_active===false)c.append(el('p','msg bad','आपका खाता अभी बंद है। कृपया Admin से संपर्क करें।'));
  var d=el('dl'),idd=el('dd'),r=el('dd');
  idd.append(el('b','',p.student_code||'—'));if(p.student_code)idd.append(copyBtn(p.student_code));
  r.append(el('span','pill',p.role==='admin'?'Admin':'Student'));
  d.append(el('dt','','Student ID'),idd,el('dt','','ईमेल'),el('dd','',p.email),el('dt','','भूमिका'),r);
  FIELDS.forEach(function(f){d.append(el('dt','',f[1]),el('dd','',show(p[f[0]],f[0])));});
  d.append(el('dt','','खाता बना'),el('dd','',new Date(p.created_at).toLocaleString('hi-IN')));
  c.append(d);
  if(tok){var eb=el('button','','Profile Edit करें');eb.onclick=function(){editForm(c,p,tok,redo);};c.append(eb);}
  return c;
};
function editForm(c,p,tok,redo){
  c.textContent='';c.append(el('h2','','Profile Edit करें'));
  var form=el('form'),ins={},msg=el('div','msg');
  FIELDS.forEach(function(f){
    var i;
    if(f[2]==='level'){i=el('select');i.append(new Option('चुनें',''));Object.keys(LEVELS).forEach(function(k){i.append(new Option(LEVELS[k],k));});}
    else{i=el('input');i.type=f[2];}
    i.value=p[f[0]]||'';ins[f[0]]=i;form.append(SD.field(f[1],i));
  });
  var save=el('button','','सेव करें'),cancel=el('button','ghost','रद्द करें');cancel.type='button';
  cancel.style.marginLeft='8px';cancel.onclick=function(){redo();};
  form.append(save,cancel,msg);
  form.onsubmit=function(e){
    e.preventDefault();
    var body={};FIELDS.forEach(function(f){var v=ins[f[0]].value.trim();body[f[0]]=v===''?null:v;});
    if(!body.full_name){SD.say(msg,'नाम खाली नहीं रह सकता।','bad');return;}
    if(body.phone&&!/^[0-9+\- ]{10,15}$/.test(body.phone)){SD.say(msg,'मोबाइल नंबर सही लिखें।','bad');return;}
    save.disabled=true;SD.say(msg,'सेव हो रहा है…');
    SD.api('/rest/v1/profiles?id=eq.'+p.id,{method:'PATCH',body:body,prefer:'return=representation'},tok).then(function(rows){
      if(!rows||!rows.length)throw new Error('सेव नहीं हो पाया। दोबारा Login करके कोशिश करें।');
      redo();
    }).catch(function(x){save.disabled=false;SD.say(msg,SD.msgFor(x),'bad');});
  };
  c.append(form);
}

/* Admin: सभी विद्यार्थी, खोज (नाम / ईमेल / Student ID), स्तर का फ़िल्टर, सक्रिय या बंद */
SD.adminList=function(box,tok,selfId){
  var c=el('div','card'),PAGE=50,offset=0;
  var q=el('input'),lv=el('select'),go=el('button','','खोजें'),info=el('div','msg'),wrap=el('div','wrap'),more=el('button','ghost','और दिखाएँ');
  q.placeholder='नाम, ईमेल या Student ID';lv.append(new Option('सभी शिक्षा स्तर',''));
  Object.keys(LEVELS).forEach(function(k){lv.append(new Option(LEVELS[k],k));});
  more.hidden=true;
  var bar=el('form');bar.append(SD.field('खोज',q),SD.field('शिक्षा स्तर',lv),go);
  c.append(el('h2','','सभी खाते'),bar,info,wrap,more);box.append(c);
  var table=null;
  function head(){
    table=el('table');var hd=el('tr');
    ['Student ID','नाम','ईमेल','भूमिका','स्तर / कक्षा','स्थिति',''].forEach(function(h){hd.append(el('th','',h));});
    table.append(hd);wrap.textContent='';wrap.append(table);
  }
  function load(reset){
    if(reset){offset=0;head();}
    var s=q.value.replace(/[,()*%\\]/g,' ').trim();
    var url='/rest/v1/profiles?select=id,student_code,full_name,email,role,academic_level,class_grade,course_name,account_active&order=created_at.desc&limit='+PAGE+'&offset='+offset;
    if(s)url+='&or=('+encodeURIComponent('full_name.ilike.*'+s+'*,email.ilike.*'+s+'*,student_code.ilike.*'+s+'*')+')';
    if(lv.value)url+='&academic_level=eq.'+encodeURIComponent(lv.value);
    SD.say(info,'लोड हो रहा है…');
    SD.api(url,{},tok).then(function(rows){
      rows.forEach(function(r){table.append(row(r));});
      offset+=rows.length;more.hidden=rows.length<PAGE;
      SD.say(info,offset?('दिख रहे हैं: '+offset):'कोई खाता नहीं मिला।');
    }).catch(function(x){SD.say(info,SD.msgFor(x),'bad');});
  }
  function row(r){
    var tr=el('tr');
    var act=el('td');
    if(r.id!==selfId){
      var b=el('button','ghost',r.account_active===false?'चालू करें':'बंद करें');b.style.margin='0';b.style.padding='.25rem .6rem';
      b.onclick=function(){
        if(r.account_active!==false&&!confirm('"'+(r.full_name||r.email)+'" का खाता बंद करें?'))return;
        b.disabled=true;
        SD.api('/rest/v1/profiles?id=eq.'+r.id,{method:'PATCH',body:{account_active:r.account_active===false},prefer:'return=representation'},tok).then(function(rows){
          if(!rows||!rows.length)throw new Error('बदलाव नहीं हो पाया।');
          r.account_active=rows[0].account_active;
          tr.replaceWith(row(r));
        }).catch(function(x){b.disabled=false;SD.say(info,SD.msgFor(x),'bad');});
      };
      act.append(b);
    }
    tr.append(el('td','',r.student_code||'—'),el('td','',r.full_name||'—'),el('td','',r.email),el('td','',r.role),
      el('td','',[LEVELS[r.academic_level]||r.academic_level,r.class_grade,r.course_name].filter(Boolean).join(' · ')||'—'),
      el('td','',r.account_active===false?'बंद':'सक्रिय'),act);
    return tr;
  }
  bar.onsubmit=function(e){e.preventDefault();load(true);};
  more.onclick=function(){load(false);};
  load(true);
};
})();
