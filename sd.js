/* SD CLOSE: साझा हिस्सा (Login, नया खाता, पासवर्ड रिकवरी) */
(function(){
'use strict';
var U='https://ydlvruxyozuetsophqga.supabase.co',K='sb_publishable_uUPzZ9h3p5Jki-FRVcJDrw_9S1UKkiO';
var SD=window.SD={};
SD.el=function(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e;};
var el=SD.el;
SD.say=function(box,t,cls){box.textContent=t;box.className='msg '+(cls||'');};
SD.strong=function(p){return p.length>=8&&/[A-Z]/.test(p)&&/[a-z]/.test(p)&&/[0-9]/.test(p)&&/[^A-Za-z0-9]/.test(p);};
SD.RULE='पासवर्ड कम से कम 8 अक्षर: बड़ा अक्षर, छोटा अक्षर, अंक और विशेष चिह्न (जैसे @ # !)।';
SD.store=function(key){return {
  get:function(){try{return JSON.parse(localStorage.getItem(key)||'null');}catch(e){return null;}},
  set:function(s){try{if(s)localStorage.setItem(key,JSON.stringify(s));else localStorage.removeItem(key);}catch(e){}}
};};
SD.api=function(path,opt,tok){
  opt=opt||{};var h={apikey:K,'Content-Type':'application/json'};
  if(tok)h.Authorization='Bearer '+tok;if(opt.prefer)h.Prefer=opt.prefer;
  return fetch(U+path,{method:opt.method||'GET',headers:h,body:opt.body?JSON.stringify(opt.body):undefined}).then(function(r){
    return r.text().then(function(t){var d=null;try{d=t?JSON.parse(t):null;}catch(e){}
      if(!r.ok){var m=(d&&(d.msg||d.message||d.error_description||d.error))||('गड़बड़ '+r.status);var er=new Error(m);er.status=r.status;throw er;}
      return d;});
  });
};
SD.msgFor=function(x){
  var m=x.message||'';
  if(x.status===429||/rate limit|too many/i.test(m))return 'बहुत ज़्यादा कोशिशें हो गईं। कुछ देर रुककर फिर कोशिश करें।';
  if(/Invalid login/i.test(m))return 'ईमेल या पासवर्ड गलत है।';
  if(/already/i.test(m))return 'यह ईमेल पहले से पंजीकृत है।';
  if(/different from the old|same password/i.test(m))return 'नया पासवर्ड पुराने पासवर्ड से अलग रखें।';
  if(/Failed to fetch|NetworkError/i.test(m))return 'इंटरनेट जाँचें और फिर कोशिश करें।';
  return m;
};
SD.refresh=function(store){
  var s=store.get();
  if(!s||!s.r)return Promise.reject(new Error('no session'));
  return SD.api('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:s.r}}).then(function(d){store.set({a:d.access_token,r:d.refresh_token});return d.access_token;});
};
SD.profileOf=function(tok){
  return SD.api('/auth/v1/user',{},tok).then(function(u){
    return SD.api('/rest/v1/profiles?select=*&id=eq.'+u.id,{},tok).then(function(rows){return {u:u,p:rows[0]||null};});
  });
};
/* रिकवरी लिंक से लौटने पर URL के # वाले हिस्से को पढ़ना */
SD.parseHash=function(){
  var h=location.hash.replace(/^#/,'');if(!h)return null;
  var q={};h.split('&').forEach(function(p){var i=p.indexOf('=');if(i>0)q[decodeURIComponent(p.slice(0,i))]=decodeURIComponent(p.slice(i+1).replace(/\+/g,' '));});
  if(q.type==='recovery'&&q.access_token)return {type:'recovery',token:q.access_token};
  if(q.error||q.error_code)return {type:'error'};
  return null;
};
SD.field=function(label,input){var w=el('div');w.append(el('label','',label),input);return w;};

/* Login / नया खाता / पासवर्ड भूल गए */
SD.authView=function(box,o,first){
  box.textContent='';
  var card=el('div','card'),mode='login',store=o.store;
  var tabs=el('div','tabs'),bl=el('button','','Login'),bs=el('button','ghost','नया खाता बनाएँ');
  tabs.append(bl);if(o.signup)tabs.append(bs);
  var form=el('form'),nm=el('input'),em=el('input'),pw=el('input'),go=el('button','','Login'),box2=el('div','msg');
  nm.placeholder='पूरा नाम';nm.autocomplete='name';
  em.type='email';em.placeholder='ईमेल';em.required=true;em.autocomplete='email';
  pw.type='password';pw.placeholder='पासवर्ड';pw.autocomplete='current-password';
  var wn=SD.field('पूरा नाम',nm),we=SD.field('ईमेल',em),wp=SD.field('पासवर्ड',pw);
  var hint=el('p','msg',SD.RULE);
  var fg=el('button','link','पासवर्ड भूल गए?');fg.type='button';
  var back=el('button','link','← Login पर वापस');back.type='button';
  form.append(wn,we,wp,hint,go,el('div'),fg,back,box2);
  function set(m){
    mode=m;
    wn.hidden=hint.hidden=m!=='signup';wp.hidden=m==='forgot';fg.hidden=m!=='login';back.hidden=m!=='forgot';
    pw.required=m!=='forgot';
    go.textContent=m==='signup'?'खाता बनाएँ':m==='forgot'?'रीसेट लिंक भेजें':'Login';
    bl.className=m==='signup'?'ghost':'';bs.className=m==='signup'?'':'ghost';
    pw.autocomplete=m==='signup'?'new-password':'current-password';
    SD.say(box2,'');
  }
  bl.onclick=back.onclick=function(){set('login');};
  bs.onclick=function(){set('signup');};
  fg.onclick=function(){set('forgot');};
  form.onsubmit=function(e){
    e.preventDefault();
    if(mode==='signup'&&!SD.strong(pw.value)){SD.say(box2,'पासवर्ड नियम पूरे नहीं हैं। '+SD.RULE,'bad');return;}
    go.disabled=true;SD.say(box2,'कृपया रुकें…');
    var email=em.value.trim(),p;
    if(mode==='forgot'){
      p=SD.api('/auth/v1/recover?redirect_to='+encodeURIComponent(location.origin+'/shani-panchal/'),{method:'POST',body:{email:email}}).then(function(){
        go.disabled=false;SD.say(box2,'अगर यह ईमेल पंजीकृत है, तो पासवर्ड रीसेट का लिंक भेज दिया गया है। ईमेल (और Spam) जाँचें। लिंक कुछ समय बाद अपने-आप बंद हो जाता है।','ok');
      });
    }else if(mode==='signup'){
      p=SD.api('/auth/v1/signup',{method:'POST',body:{email:email,password:pw.value,data:{full_name:nm.value.trim()}}}).then(function(d){
        if(d&&d.access_token){store.set({a:d.access_token,r:d.refresh_token});o.onDone(d.access_token);}
        else{go.disabled=false;set('login');SD.say(box2,'खाता बन गया। अब Login करें।','ok');}
      });
    }else{
      p=SD.api('/auth/v1/token?grant_type=password',{method:'POST',body:{email:email,password:pw.value}}).then(function(d){
        store.set({a:d.access_token,r:d.refresh_token});o.onDone(d.access_token);
      });
    }
    p.catch(function(x){go.disabled=false;SD.say(box2,SD.msgFor(x),'bad');});
  };
  card.append(el('h2','',o.title||'Login'),tabs,form);box.append(card);
  set('login');
  if(first)SD.say(box2,first,'bad');
};

/* रिकवरी लिंक से आने के बाद नया पासवर्ड */
SD.resetView=function(box,tok,done){
  box.textContent='';
  var card=el('div','card'),form=el('form'),a=el('input'),b=el('input'),go=el('button','','नया पासवर्ड सेव करें'),msg=el('div','msg');
  a.type=b.type='password';a.placeholder='नया पासवर्ड';b.placeholder='नया पासवर्ड दोबारा';a.autocomplete=b.autocomplete='new-password';a.required=b.required=true;
  form.append(SD.field('नया पासवर्ड',a),SD.field('दोबारा लिखें',b),el('p','msg',SD.RULE),go,msg);
  form.onsubmit=function(e){
    e.preventDefault();
    if(a.value!==b.value){SD.say(msg,'दोनों पासवर्ड एक जैसे नहीं हैं।','bad');return;}
    if(!SD.strong(a.value)){SD.say(msg,'पासवर्ड नियम पूरे नहीं हैं।','bad');return;}
    go.disabled=true;SD.say(msg,'कृपया रुकें…');
    SD.api('/auth/v1/user',{method:'PUT',body:{password:a.value}},tok).then(function(){
      /* पुराने सभी Login सत्र बंद */
      return SD.api('/auth/v1/logout?scope=global',{method:'POST'},tok).catch(function(){});
    }).then(function(){done('पासवर्ड बदल गया। अब नए पासवर्ड से Login करें।');})
    .catch(function(x){go.disabled=false;SD.say(msg,SD.msgFor(x),'bad');});
  };
  card.append(el('h2','','नया पासवर्ड बनाएँ'),form);box.append(card);
};
SD.linkError=function(box,done){
  box.textContent='';var c=el('div','card');
  c.append(el('h2','','लिंक काम नहीं कर रहा'),el('p','msg bad','यह रीसेट लिंक पुराना हो गया है या पहले ही इस्तेमाल हो चुका है। Login पन्ने पर "पासवर्ड भूल गए?" से नया लिंक मँगवाएँ।'));
  var b=el('button','','Login पर जाएँ');b.onclick=function(){done();};c.append(b);box.append(c);
};
SD.profileCard=function(x){
  var c=el('div','card');c.append(el('h2','','मेरी Profile'));
  if(!x.p){c.append(el('p','msg bad','आपकी Profile अभी नहीं बनी है।'));var d0=el('dl');d0.append(el('dt','','ईमेल'),el('dd','',x.u.email));c.append(d0);return c;}
  var d=el('dl'),r=el('dd');r.append(el('span','pill',x.p.role==='admin'?'Admin':'Student'));
  d.append(el('dt','','नाम'),el('dd','',x.p.full_name||'—'),el('dt','','ईमेल'),el('dd','',x.p.email),el('dt','','भूमिका'),r,
    el('dt','','खाता बना'),el('dd','',new Date(x.p.created_at).toLocaleString('hi-IN')));
  c.append(d);return c;
};
})();
