# SD CLOSE

लाइव: https://shanipanchal166-code.github.io/shani-panchal/  (Admin: admin.html)

## फ़ाइलें
- index.html: वेबसाइट
- admin.html, admin-extra.js: Admin, Team, Audit Log, बैकअप
- i18n.js: हिंदी / English के शब्द
- manifest.webmanifest, icon.svg: फ़ोन में ऐप की तरह जोड़ने के लिए
- database/: SQL (001 शुरुआती, 002 Roles और Audit Log, 002 rollback)

## Database अपडेट
Supabase > SQL Editor में database/002_roles_audit.sql पूरा चलाएँ। वापस लेना हो तो database/002_rollback.sql।

## Roles
Super Admin: सब कुछ। Admin: Settings, Team, Log को छोड़कर। Education, Shopping, Content Manager: सिर्फ़ अपने हिस्से।

## अपडेट कैसे करें
- सामग्री (कोर्स, PDF, प्रोडक्ट, बैनर, वीडियो, नौकरी): Admin पेज से।
- Staff: Supabase > Authentication > Users में खाता, फिर Admin > Team।
- नया पेज: index.html में TABS और draw(); admin में S; database के can_edit() में section।
- अनुवाद: i18n.js में 'हिंदी':'English'।
- पेज बदलने पर index.html का वर्ज़न और script का ?v= बढ़ाएँ।

## बैकअप
Admin > बैकअप से items और students की JSON। अपलोड की हुई फ़ाइलें इसमें नहीं आतीं। secret / service_role key कभी इस repo में न डालें।
