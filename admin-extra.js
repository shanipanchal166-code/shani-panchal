/* SD CLOSE Admin: Role के हिसाब से हिस्से, Team, Audit Log और बैकअप */
S.videos=['वीडियो',[['title','शीर्षक'],['details','जानकारी'],['url','वीडियो लिंक (YouTube आदि)']]];
S.jobs=['कमाई और काम',[['title','काम / नौकरी'],['details','संस्था, योग्यता, जगह और तारीख'],['url','आवेदन लिंक']]];
var ALLOW={admin:Object.keys(S).filter(function(k){return k!=='settings';}),
  education:['classes','material','mcq','exams','teachers','students','paid'],
  shopping:['products','daily','paid'],
  content:['banners','news','fun','videos','services','jobs']};
var ROLE_NAMES={super:'Super Admin',admin:'Admin',education:'Education Manager',shopping:'Shopping Manager',content:'Content Manager'};
(function(){
  function el(t,text){var e=document.createElement(t);if(text!==undefined)e.textContent=text;return e;}
  function add(k,label){var b=el('button',label);b.type='button';b.dataset.t=k;b.onclick=function(){show(k);};$('nav').appendChild(b);return b;}
  ['videos','jobs'].forEach(function(k){add(k,S[k][0]);});
  var team=add('team','👥 Team'),log=add('log','🧾 Audit Log'),backup=add('backup','⬇ बैकअप');
  S.team=['👥 Team Admin',[]];S.log=['🧾 Audit Log',[]];S.backup=['⬇ बैकअप',[]];
  var role='',note=el('p');note.id='rolenote';$('nav').before(note);
  function allowed(t){
    if(role==='super')return true;
    return !!(ALLOW[role]&&ALLOW[role].indexOf(t)>-1);
  }
  var baseShow=show;
  show=function(t){
    if(role&&!allowed(t))t=Object.keys(S).filter(allowed)[0];
    if(t!=='team'&&t!=='log'&&t!=='backup')return baseShow(t);
    tab=t;editing=null;say('');
    [].forEach.call($('nav').children,function(b){b.className=b.dataset.t===t?'on':'';});
    $('title').textContent=S[t][0];$('form').textContent='';$('list').textContent='';
    ({team:teamView,log:logView,backup:backupView})[t]();
  };
  function item(text){var d=el('div');d.className='item';d.appendChild(el('div',text));$('list').appendChild(d);return d;}
  function teamView(){
    var f=$('form'),m=el('input'),s=el('select'),b=el('button','Team में जोड़ें / Role बदलें');
    f.appendChild(el('p','पहले Supabase → Authentication → Users → Add user में सदस्य का खाता बनाएँ, फिर उसका ईमेल यहाँ लिखें।'));
    m.type='email';m.name='member';m.required=true;m.placeholder='सदस्य का ईमेल';
    s.name='role';['education','shopping','content','admin'].forEach(function(r){s.add(new Option(ROLE_NAMES[r],r));});
    f.append(m,s,b);
    api('/rest/v1/rpc/team_list','POST',{}).then(function(rows){
      if(tab!=='team')return;$('list').textContent='';
      rows.forEach(function(r){var d=item(r.email+' · '+(ROLE_NAMES[r.role]||r.role));
        if(r.role==='super')return;
        var x=el('button','Team से हटाएँ');x.type='button';x.onclick=function(){if(confirm('हटाना पक्का है?'))setRole(r.email,'none');};d.appendChild(x);});
    }).catch(fail);
  }
  function setRole(email,r){api('/rest/v1/rpc/team_set','POST',{p_email:email,p_role:r}).then(function(){show('team');say('Team अपडेट हो गई');}).catch(fail);}
  var baseSubmit=$('form').onsubmit;
  $('form').onsubmit=function(e){
    if(tab==='team'){e.preventDefault();setRole(e.target.elements.member.value.trim(),e.target.elements.role.value);return;}
    if(tab==='log'||tab==='backup'){e.preventDefault();return;}
    return baseSubmit.call(this,e);
  };
  function logView(){
    api('/rest/v1/audit_log?select=*&order=id.desc&limit=200').then(function(rows){
      if(tab!=='log')return;$('list').textContent='';
      if(!rows.length)item('अभी कुछ नहीं है।');
      rows.forEach(function(r){item([new Date(r.at).toLocaleString('hi-IN'),r.who,({INSERT:'जोड़ा',UPDATE:'बदला',DELETE:'हटाया',TEAM:'Team'})[r.action]||r.action,r.place,r.item].join(' · '));});
    }).catch(fail);
  }
  function backupView(){
    var b=el('button','बैकअप फ़ाइल डाउनलोड करें');b.type='button';
    b.onclick=function(){Promise.all([api('/rest/v1/items?select=*&order=id'),api('/rest/v1/students?select=*&order=id')]).then(function(r){
      var a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({date:new Date().toISOString(),items:r[0],students:r[1]},null,2)],{type:'application/json'}));
      a.download='sdclose-backup-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();a.remove();say('बैकअप बन गया');}).catch(fail);};
    $('list').append(el('p','इसमें वेबसाइट की जानकारी और विद्यार्थियों की सूची आती है, अपलोड की हुई PDF/फ़ोटो नहीं। विद्यार्थियों की जानकारी निजी है, फ़ाइल सुरक्षित रखें।'),b);
  }
  function apply(r,ready){
    role=r;
    [].forEach.call($('nav').children,function(b){b.hidden=!allowed(b.dataset.t)||(!ready&&(b===team||b===log));});
    $('pwbtn').hidden=false;
    note.textContent=ready?'आपका Role: '+ROLE_NAMES[r]:'Team Admin और Audit Log चालू करने के लिए database/002_roles_audit.sql चलाएँ।';
    var want=hash.get('tab'),t=S[want]&&allowed(want)?want:allowed(tab)?tab:Object.keys(S).filter(allowed)[0];
    if(t!==tab||!editing)show(t);
  }
  var baseEnter=enter;
  enter=function(){
    role='';
    return baseEnter().then(function(){
      if($('app').hidden)return;
      /* SQL 002 चलने से पहले my_role नहीं होता: तब पुराना एकमात्र Admin ही Super Admin है */
      return api('/rest/v1/rpc/my_role','POST',{}).then(function(r){apply(r,true);},function(e){
        if(/my_role|find the function|404/.test(e.message))apply('super',false);else fail(e);});
    });
  };
  /* admin.html पहले ही टोकन से enter() चला चुका हो तो Role अभी लगाएँ */
  if(token)enter().catch(function(){logout();});
})();
