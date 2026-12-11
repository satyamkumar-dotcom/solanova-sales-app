/* Hindi / English switch. English text on screen is replaced by Hindi after each draw.
   Customer documents (quotation, receipt, reports) stay English. */
let LANG = LS('sn_lang') || 'en', LOBS = null;
/* pick English (default) or Hindi text, e.g. for WhatsApp messages */
const TL = (en, hi) => LANG === 'hi' ? hi : en;
const HI = {
'Let’s sell some solar today':'आइए आज कुछ सोलर बेचें',
'Home':'होम','Leads':'लीड','Quote':'कोटेशन','Collect':'वसूली','Settings':'सेटिंग्स','Admin':'एडमिन','Manager':'मैनेजर','Rep':'रेप','Saarthi':'सारथी',
'Today':'आज','Quote and proposal':'कोटेशन और प्रस्ताव','Collect payment':'भुगतान लें',
'In quote stage':'कोटेशन चरण में','Won':'सफल','Collected':'वसूली','Follow-ups due':'फॉलो-अप बाकी','Quick estimate':'जल्दी अनुमान','Customer’s monthly electricity bill (₹)':'ग्राहक का मासिक बिजली बिल (₹)','New lead':'नया लीड',
'Nothing due. Set a follow-up date on a lead to see it here.':'कुछ बाकी नहीं। यहाँ देखने के लिए लीड पर फॉलो-अप तारीख डालें।',
'New':'नया','Surveyed':'सर्वे हुआ','Quoted':'कोटेशन दिया','Negotiation':'बातचीत','Lost':'हारा','All':'सभी',
'Call':'कॉल','WhatsApp':'व्हाट्सऐप','Add to calendar':'कैलेंडर में जोड़ें','Save lead':'लीड सेव करें','Cancel':'रद्द करें','Delete lead':'लीड हटाएं','Tap again to delete':'हटाने के लिए फिर दबाएं','Make quote':'कोटेशन बनाएं','Close':'बंद करें','Save':'सेव','Download':'डाउनलोड','Share':'शेयर','View PDF':'PDF देखें','Download PDF':'PDF डाउनलोड','Download CSV':'CSV डाउनलोड','Edit':'बदलें','Open':'खोलें','Approve':'मंज़ूर करें','Reject':'अस्वीकार करें','Save quote':'कोटेशन सेव करें','Send PDF on WhatsApp':'PDF व्हाट्सऐप पर भेजें','Payment received':'भुगतान मिल गया','Log in':'लॉग इन','Sign up':'साइन अप','Log out':'लॉग आउट','Sync now':'अभी सिंक करें','Save profile':'प्रोफ़ाइल सेव करें','Receipt':'रसीद','Send reminder':'रिमाइंडर भेजें','Make a quote':'कोटेशन बनाएं',
'Name':'नाम','Mobile':'मोबाइल','City':'शहर','Type':'प्रकार','Monthly bill (₹)':'मासिक बिल (₹)','Stage':'चरण','Address':'पता','Email':'ईमेल','Next follow-up':'अगला फॉलो-अप','Site survey':'साइट सर्वे','Roof area (sq ft)':'छत का क्षेत्रफल (वर्ग फुट)','Sanctioned load (kW)':'स्वीकृत लोड (kW)','Phase':'फेज़','Shadow':'छाया','Notes':'नोट्स','Home':'होम','Business':'व्यवसाय','Single':'सिंगल','Three':'थ्री','None':'कोई नहीं','Some':'कुछ','Heavy':'ज़्यादा','Other':'अन्य','Referred by (customer name or mobile)':'किसने बताया (ग्राहक का नाम या मोबाइल)',
'Quote details':'कोटेशन विवरण','Customer':'ग्राहक','Walk-in (type name below)':'वॉक-इन (नाम नीचे लिखें)','Consumer details':'उपभोक्ता विवरण','Consumer name':'उपभोक्ता का नाम','Phone no.':'फ़ोन नं.','Sanction load (kW)':'स्वीकृत लोड (kW)','Email id':'ईमेल आईडी','System and cost':'सिस्टम और लागत','Size (kW)':'साइज़ (kW)','System':'सिस्टम','For':'किसके लिए','Extras such as battery (₹)':'अतिरिक्त जैसे बैटरी (₹)','Total cost incl. GST (₹). Leave blank to use size × default price':'GST सहित कुल लागत (₹)। खाली छोड़ें तो साइज़ × डिफ़ॉल्ट रेट लगेगा','Discount (₹)':'छूट (₹)','Subsidy':'सब्सिडी','Apply (homes)':'लागू (घर)','Not applicable':'लागू नहीं','Central subsidy (₹), blank = auto':'केंद्र सब्सिडी (₹), खाली = अपने आप','State subsidy (₹), blank = auto':'राज्य सब्सिडी (₹), खाली = अपने आप','EMI on quotation':'कोटेशन पर EMI','Do not show':'न दिखाएं','Show EMI option':'EMI विकल्प दिखाएं',
'Terms':'शर्तें','Quotation date':'कोटेशन की तारीख','Payment terms (one per line)':'भुगतान की शर्तें (हर पंक्ति में एक)','Extra notes on the quotation':'कोटेशन पर अतिरिक्त नोट','Your investment':'आपका निवेश','Monthly saving':'मासिक बचत','Saved quotations':'सेव किए कोटेशन','Saved quotations will show here.':'सेव किए कोटेशन यहाँ दिखेंगे।','Search customer, phone or quote no.':'ग्राहक, फ़ोन या कोटेशन नं. खोजें','Search name, phone or city':'नाम, फ़ोन या शहर खोजें','Add item':'आइटम जोड़ें','Reset to standard':'मानक पर लौटें','Remove':'हटाएं','Particulars':'विवरण','Specifications':'विनिर्देश','Make':'ब्रांड','Qty':'मात्रा',
'Amount (₹)':'रकम (₹)','Note':'नोट','Recent payments':'हाल के भुगतान','Cash':'नकद','Cheque':'चेक','Bank transfer':'बैंक ट्रांसफर','No payments recorded yet.':'अभी कोई भुगतान दर्ज नहीं।','Enter an amount to show the QR.':'QR दिखाने के लिए रकम डालें।',
'My profile':'मेरी प्रोफ़ाइल','Name (shown on proposals)':'नाम (प्रस्ताव पर दिखेगा)','Account':'अकाउंट','Profile':'प्रोफ़ाइल','Your data saves on this phone and syncs when you are online.':'आपका डेटा इस फ़ोन में सेव होता है और ऑनलाइन होने पर सिंक होता है।',
'Dashboard':'डैशबोर्ड','Projects':'प्रोजेक्ट','Founder':'फाउंडर','Reports':'रिपोर्ट','Team':'टीम','Commission':'कमीशन','Targets':'लक्ष्य','Company and rates':'कंपनी और रेट','Service':'सर्विस','Stock':'स्टॉक','Profit':'मुनाफ़ा','Log and backup':'लॉग और बैकअप',
'Synced':'सिंक हो गया','Offline':'ऑफ़लाइन','Syncing…':'सिंक हो रहा है…','Sync pending':'सिंक बाकी',
'Payments due':'देय भुगतान','Project steps due':'बाकी प्रोजेक्ट चरण','Documents':'दस्तावेज़','Site photos and scans':'साइट फोटो और स्कैन','Call and visit history':'कॉल और विज़िट इतिहास','Service requests':'सर्विस अनुरोध','Discount approvals':'छूट मंज़ूरी','My commission':'मेरा कमीशन','My target this month':'इस महीने का मेरा लक्ष्य','Payment schedule':'भुगतान अनुसूची','Payments received':'मिले भुगतान','Project and payments':'प्रोजेक्ट और भुगतान','Add to history':'इतिहास में जोड़ें','What happened':'क्या हुआ','Add photo':'फोटो जोड़ें','Save site location':'साइट लोकेशन सेव करें','Update site location':'साइट लोकेशन अपडेट करें','Open in Maps':'मैप में खोलें','Site location':'साइट लोकेशन','Add service request':'सर्विस अनुरोध जोड़ें','Due date':'देय तारीख','Person responsible':'ज़िम्मेदार व्यक्ति','Advance received':'एडवांस मिला','Material dispatched':'सामान भेजा गया','Installation done':'इंस्टॉलेशन पूरा','Net metering':'नेट मीटरिंग','Subsidy released':'सब्सिडी जारी','Handover':'हैंडओवर','Save project':'प्रोजेक्ट सेव करें',
'Electricity bill':'बिजली बिल','ID proof':'पहचान पत्र','Bank proof':'बैंक प्रमाण','Agreement':'अनुबंध','Net-metering form':'नेट-मीटरिंग फॉर्म','Subsidy form':'सब्सिडी फॉर्म','Roof':'छत','Meter':'मीटर',
'Complaint':'शिकायत','Cleaning visit':'सफ़ाई विज़िट','AMC renewal':'AMC नवीनीकरण','Warranty claim':'वारंटी दावा','Pending':'बाकी','In progress':'जारी','Done':'पूरा','Type':'प्रकार','Problem or work needed':'समस्या या ज़रूरी काम',
'Warranty and AMC':'वारंटी और AMC','AMC valid till':'AMC कब तक','Warranty note':'वारंटी नोट','Customer status link':'ग्राहक स्टेटस लिंक','Create link':'लिंक बनाएं','Stop sharing':'शेयर बंद करें','Copy':'कॉपी','Send on WhatsApp':'व्हाट्सऐप पर भेजें',
'Leaderboard, this month':'लीडरबोर्ड, इस महीने','Monthly targets':'मासिक लक्ष्य','Saarthi commission':'सारथी कमीशन','Mark paid':'भुगतान हुआ लिखें','Undo approval':'मंज़ूरी वापस लें','Undo paid':'भुगतान वापस लें',
'Add stock item':'स्टॉक आइटम जोड़ें','Item name':'आइटम का नाम','Unit':'इकाई','In stock now':'अभी स्टॉक में','In stock':'स्टॉक में','Received':'आया','Used':'इस्तेमाल हुआ','Low stock':'स्टॉक कम','Delete item':'आइटम हटाएं','Needed by open orders':'खुले ऑर्डर को चाहिए',
'Profit per project':'प्रोजेक्ट का मुनाफ़ा','Backup':'बैकअप','Change log':'बदलाव का लॉग','Load log':'लॉग खोलें','Download backup (JSON)':'बैकअप डाउनलोड करें (JSON)','Everything':'सब कुछ',
'Period':'अवधि','Person':'व्यक्ति','Whole team':'पूरी टीम','This month':'इस महीने','Last month':'पिछले महीने','This financial year':'इस वित्त वर्ष','All time':'पूरा समय','Custom dates':'अपनी तारीखें','From':'से','To':'तक',
'Founder dashboard':'फाउंडर डैशबोर्ड','Top performers':'सबसे अच्छे प्रदर्शन','Leads by stage':'चरण के अनुसार लीड','Team this month':'इस महीने टीम','Biggest balances to collect':'सबसे बड़े बकाया','New leads':'नए लीड','Quotes made':'बने कोटेशन','Systems won':'सफल सिस्टम','Quoted value':'कोटेशन मूल्य','Money collected':'वसूली गई रकम',
'Leads in the app':'ऐप में लीड','Waiting for approval':'मंज़ूरी का इंतज़ार','Check again':'फिर जाँचें','Forgot password?':'पासवर्ड भूल गए?','Email (login)':'ईमेल (लॉगिन)','Password (6+ characters)':'पासवर्ड (6+ अक्षर)','Create your profile':'अपनी प्रोफ़ाइल बनाएं','Full name':'पूरा नाम','Mobile number':'मोबाइल नंबर','Active':'चालू','Reports summary':'रिपोर्ट सार',
'Lead saved':'लीड सेव हुआ','Profile saved':'प्रोफ़ाइल सेव हुई','Payment recorded':'भुगतान दर्ज हुआ','Photo added':'फोटो जुड़ी','Location saved':'लोकेशन सेव हुई','Project saved':'प्रोजेक्ट सेव हुआ','Added to history':'इतिहास में जुड़ा','Service request added':'सर्विस अनुरोध जुड़ा','Item added':'आइटम जुड़ा','Backup downloaded':'बैकअप डाउनलोड हुआ','Link copied':'लिंक कॉपी हुआ','Approved':'मंज़ूर','Rejected':'अस्वीकार','Enter a name and a 10-digit mobile number':'नाम और 10 अंकों का मोबाइल नंबर डालें','Add the customer name first':'पहले ग्राहक का नाम डालें','Syncing':'सिंक हो रहा है','Day':'दिन','Add':'जोड़ें','Yes':'हाँ','No':'नहीं'
};
const HIRE = [
  [/^(.+) \((\d+(?:\/\d+)?)\)$/, m => HI[m[1]] ? HI[m[1]] + ' (' + m[2] + ')' : null],
  [/^(\d+) pending$/, m => m[1] + ' बाकी'],
  [/^Offline · (\d+) pending$/, m => 'ऑफ़लाइन · ' + m[1] + ' बाकी'],
  [/^Bill of materials \((\d+) items\)$/, m => 'सामग्री सूची (' + m[1] + ' आइटम)'],
  [/^Next: (.+)$/, m => HI[m[1]] ? 'अगला: ' + HI[m[1]] : null],
  [/^Received ₹(.+)$/, m => 'मिला ₹' + m[1]]
];
const hiText = s => {
  const t = s.trim();
  if (!t) return s;
  let h = HI[t];
  if (!h) for (const [re, fn] of HIRE) { const m = t.match(re); if (m && (h = fn(m))) break; }
  return h ? s.replace(t, h) : s;
};
function hiNode(root) {
  if (!root || root.nodeType === 8) return;
  if (root.nodeType === 3) { const p = root.parentElement; if (p && !p.closest('.paper,script,style,textarea')) { const v = hiText(root.nodeValue); if (v !== root.nodeValue) root.nodeValue = v; } return; }
  if (root.nodeType !== 1 || root.closest('.paper')) return;
  /* an option without a value attribute would change its value when its text changes */
  root.querySelectorAll('option:not([value])').forEach(o => o.setAttribute('value', o.textContent));
  if (root.tagName === 'OPTION' && !root.hasAttribute('value')) root.setAttribute('value', root.textContent);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) hiNode(n);
  root.querySelectorAll('[placeholder]').forEach(e => { const v = hiText(e.getAttribute('placeholder')); if (v !== e.getAttribute('placeholder')) e.setAttribute('placeholder', v); });
}
function hiStart() {
  document.documentElement.lang = 'hi';
  if (!LOBS) LOBS = new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') hiNode(m.target); else m.addedNodes.forEach(hiNode); } });
  LOBS.observe(document.body, { childList: true, subtree: true, characterData: true });
  hiNode(document.body);
}
function hiStop() { document.documentElement.lang = 'en'; if (LOBS) LOBS.disconnect(); }
function langBtn() { const b = $('#lg'); if (b) { b.innerHTML = `<i class="${LANG === 'hi' ? '' : 'on'}">EN</i><i class="${LANG === 'hi' ? 'on' : ''}">हिं</i>`; b.setAttribute('aria-label', 'Language: English / Hindi'); } }
function initLang() { langBtn(); if (LANG === 'hi') hiStart(); }
function toggleLang() {
  LANG = LANG === 'hi' ? 'en' : 'hi'; SS('sn_lang', LANG);
  if (LANG === 'hi') hiStart(); else hiStop();
  langBtn(); draw(); if (V === 'quote') upd();
  const pv = $('#pv'); if (pv.style.display === 'block') { pv.style.display = 'none'; pv.innerHTML = ''; }
}
