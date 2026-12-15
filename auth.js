/* SD CLOSE: ग्राहक का खाता और लॉगिन। ग्राहक सिर्फ़ देख सकता है; बदलाव के अधिकार डेटाबेस तय करता है। */
(function(){
var U='https://ydlvruxyozuetsophqga.supabase.co',K='sb_publishable_uUPzZ9h3p5Jki-FRVcJDrw_9S1UKkiO';
function read(){try{return JSON.parse(localStorage.getItem('sdc_user'));}catch(e){return null;}}
function write(d){localStorage.setItem('sdc_user',JSON.stringify({a:d.access_token,r:d.refresh_token,exp:Date.now()+(d.expires_in||3600)*1000}));}
function clear(){try{localStorage.removeItem('sdc_user');sessionStorage.removeItem('sdc_token');}catch(e){}}
function call(path,body){return fetch(U+path,{method:'POST',headers:{apikey:K,'Content-Type':'application/json'},body:JSON.stringify(body)}).then(function(r){
  return r.json().then(function(d){if(!r.ok){var e=new Error(d.msg||d.message||d.error_description||String(r.status));e.status=r.status;throw e;}return d;});});}
function el(t,text){var e=document.createElement(t);if(text!==undefined)e.textContent=text;return e;}
var out=document.getElementById('logout');
if(out){out.onclick=function(){clear();location.reload();};}

function renew(reload){var s=read();if(!s)return;
  call('/auth/v1/token?grant_type=refresh_token',{refresh_token:s.r}).then(function(d){write(d);if(reload)location.reload();else later();})
  .catch(function(e){if(e.status>=400&&e.status<500&&e.status!==429){clear();location.reload();}});}
function later(){var s=read();if(s)setTimeout(function(){renew(false);},Math.max(s.exp-Date.now()-120000,30000));}

var s=read(),staff='';try{staff=sessionStorage.getItem('sdc_token')||'';}catch(e){}
if(s){if(out)out.hidden=false;if(s.exp<Date.now()+60000)renew(true);else later();return;}
if(staff)return;
gate();

function gate(){
  var behind=document.querySelectorAll('header,nav,main,footer');
  behind.forEach(function(n){n.inert=true;});
  var g=el('div');g.id='gate';g.setAttribute('role','dialog');g.setAttribute('aria-modal','true');g.setAttribute('aria-label','लॉगिन');
  g.style.cssText='position:fixed;inset:0;z-index:8;background:var(--bg,#00050e);overflow:auto;padding:24px 16px';
  var box=el('div');box.style.cssText='max-width:24rem;margin:0 auto;display:grid;gap:.7rem';
  var lang=el('button');lang.type='button';lang.className='btn ghost';lang.style.justifySelf='end';
  var brand=el('p','SD CLOSE');brand.className='brand';brand.style.textAlign='center';
  var title=el('h2'),msg=el('p'),form=el('form');form.className='form';form.style.maxWidth='none';msg.className='tag';msg.setAttribute('role','status');
  var name=field('text','आपका नाम','name'),mail=field('email','ईमेल','username'),pass=field('password','पासवर्ड (कम से कम 8 अक्षर)','current-password');
  var go=el('button');go.className='btn';
  var swap=el('button');swap.type='button';swap.className='btn ghost';
  var forgot=el('p','पासवर्ड भूल गए? वेबसाइट के मालिक से संपर्क करें।');forgot.className='muted';
  var note=el('p','खाता बनाने पर आपका नाम और ईमेल सुरक्षित रखा जाता है, सिर्फ़ लॉगिन के लिए।');note.className='muted';
  var admin=el('a','Admin लॉगिन');admin.href='admin.html';admin.style.textAlign='center';
  var fresh=false,show=el('button','👁 पासवर्ड दिखाएँ');show.type='button';show.className='btn ghost';show.onclick=function(){pass.type=pass.type==='password'?'text':'password';};
  function field(t,ph,auto){var i=el('input');i.type=t;i.placeholder=ph;i.setAttribute('aria-label',ph);i.autocomplete=auto;i.required=true;return i;}
  function mode(n){fresh=n;form.textContent='';msg.textContent='';
    title.textContent=n?'नया खाता बनाएँ':'लॉगिन करें';
    if(n)form.append(name,mail,pass);else form.append(mail,pass);
    pass.autocomplete=n?'new-password':'current-password';pass.minLength=n?8:1;
    go.textContent=n?'खाता बनाएँ':'Login';form.appendChild(go);
    swap.textContent=n?'पहले से खाता है? लॉगिन करें':'नया खाता बनाएँ';note.hidden=!n;forgot.hidden=n;}
  swap.onclick=function(){mode(!fresh);};
  form.onsubmit=function(e){e.preventDefault();if(fresh&&!(/[A-Za-z]/.test(pass.value)&&/\d/.test(pass.value))){msg.textContent='पासवर्ड में कम से कम 8 अक्षर हों, जिनमें अक्षर और नंबर दोनों हों';return;}go.disabled=true;msg.textContent='जाँच हो रही है…';
    var body={email:mail.value.trim().toLowerCase(),password:pass.value};if(fresh)body.data={name:name.value.trim()};
    call(fresh?'/auth/v1/signup':'/auth/v1/token?grant_type=password',body).then(function(d){
      if(!d.access_token){return call('/auth/v1/token?grant_type=password',{email:body.email,password:body.password}).then(function(t){write(t);location.reload();},function(){go.disabled=false;mode(false);msg.textContent='खाता बन गया। ईमेल में आए लिंक से पुष्टि करके लॉगिन करें।';});}
      try{write(d);}catch(x){go.disabled=false;msg.textContent='ब्राउज़र लॉगिन याद नहीं रख पा रहा। Chrome के सामान्य टैब में खोलें।';return;}
      location.reload();
    }).catch(function(x){go.disabled=false;var m=x.message;
      msg.textContent=/Invalid login/i.test(m)?'ईमेल या पासवर्ड गलत है':/already registered/i.test(m)?'इस ईमेल से खाता पहले से है। लॉगिन करें':/rate limit|429|seconds/i.test(m)?'थोड़ी देर बाद कोशिश करें':/password/i.test(m)?'पासवर्ड कमज़ोर है। लंबा रखें, अक्षर और नंबर मिलाएँ':/invalid/i.test(m)&&/email/i.test(m)?'ईमेल सही नहीं है। दोबारा जाँचें':'गड़बड़: '+m;});};
  lang.textContent=document.documentElement.lang==='en'?'हिंदी':'English';
  try{lang.textContent=localStorage.getItem('sdc_lang')==='en'?'हिंदी':'English';}catch(e){}
  lang.onclick=function(){var b=document.getElementById('lang');if(b)b.click();};
  box.append(lang,brand,title,msg,form,show,swap,forgot,note);g.appendChild(box);
  mode(false);document.body.appendChild(g);
}
})();
