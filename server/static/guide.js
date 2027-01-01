"use strict";
// Section, control, English and Hindi titles, search terms and instructions.

(function mitraGuide() {
  if (new URLSearchParams(location.search).get("player") === "1") return;
  const panel = $("guide"), content = $("guideBody"), mascot = $("askMitra");
  const launch = $("tourStart"), lang = $("guideLang"), close = $("guideClose");
  const choose = s => document.querySelector(s);
  const key = "myear.mitra.";
  function remember(k,v) {
    try {
      if (v === undefined) return localStorage.getItem(key+k);
      if (v === null) localStorage.removeItem(key+k);
      else localStorage.setItem(key+k,v);
    } catch {}
  }
  let hindi = remember("language") === "hi";
  const t = (en,hi) => hindi ? hi : en;
  const groups = {
    Translate:"अनुवाद", Talk:"बातचीत", Sign:"संकेत", Practice:"अभ्यास",
    Care:"देखभाल", Safety:"सुरक्षा", Explore:"और सुविधाएँ", Room:"कमरा"
  };
  const title = r => t(r[2],r[3]);
  const detail = r => t(r[5],r[6]);
  const topics = [
    ["Translate","#translate","Speak typed words","लिखा संदेश बोलें","tts text to speech text to voice bolna आवाज़ बोल","Choose Text to voice and type a message. Tap Speak text and use Stop voice to interrupt. Hindi playback needs a Hindi voice on the device.","Text to voice चुनें और संदेश लिखें। Speak text से सुनें और Stop voice से रोकें। हिन्दी के लिए फ़ोन में हिन्दी आवाज़ चाहिए।"],
    ["Talk",".hero .create","Start live captions","लाइव कैप्शन शुरू करें","stt speech to text group microphone hinglish hindi सुनना बातचीत subtitles","Choose Start a room and enter your name. Ask everyone before using Start mic. Choose English, Hindi or local Hindi + English. Final lines are shared with everyone in the room.","Start a room दबाकर नाम लिखें। सबकी अनुमति लेकर भाषा चुनें और Start mic दबाएँ। अंतिम पंक्तियाँ कमरे में सभी को दिखेंगी।"],
    ["Talk","#join","Join with a QR code","QR से जुड़ें","join invite scan link code शामिल कोड","Ask the host for a private invitation. Paste the link or code in Join room, or choose Scan QR and point the camera at the invitation. Codes work for up to an hour.","मेज़बान से निजी लिंक या कोड लेकर Join room में डालें। या Scan QR चुनकर कैमरा कोड पर रखें। कमरा एक घंटे तक रहता है।"],
    ["Talk","#tools .create","Meetings and classroom","मीटिंग और कक्षा","zoom meet tab screen share teacher class lecture स्कूल पढ़ाई","In a room, enter your name and get permission. Choose Caption a tab, select the meeting tab and include audio. Classroom view enlarges the transcript. This does not send a bot to the meeting.","कमरे में नाम लिखकर अनुमति लें। Caption a tab में मीटिंग टैब और उसका ऑडियो चुनें। Classroom view से अक्षर बड़े करें। कोई बॉट मीटिंग में नहीं जाता।"],
    ["Talk","#subtitles","Subtitle a video","वीडियो के कैप्शन","srt vtt captions movie file upload export उपशीर्षक","Choose a local file up to 10 minutes and 120 MB. Choose the language, then Create subtitles. Edit the lines and download SRT or VTT before closing. The first run downloads about 65 MB.","10 मिनट और 120 MB तक की फ़ाइल चुनें। भाषा चुनकर Create subtitles दबाएँ। बंद करने से पहले पंक्तियाँ सुधारकर SRT या VTT लें। पहली बार करीब 65 MB डाउनलोड होगा।"],
    ["Talk","#family","Captioned video call","कैप्शन वाली वीडियो कॉल","family friend private call chat परिवार कॉल","Open Captioned video call. Share the guest link privately with one person. Check your camera and mic choices before joining. Ask before sharing captions. This uses the internet.","Captioned video call खोलें और एक व्यक्ति को निजी लिंक भेजें। जुड़ने से पहले कैमरा और माइक जाँचें। कैप्शन साझा करने से पहले पूछें। इंटरनेट चाहिए।"],
    ["Talk","#phrases","Show a phrase offline","ऑफ़लाइन वाक्य दिखाएँ","hospital police travel cards emergency अस्पताल पुलिस यात्रा","Select a situation such as hospital or travel. Choose Hindi or English and edit your message. Show the screen or speak it. Load the site once online before relying on cached cards.","अस्पताल या यात्रा जैसी स्थिति और भाषा चुनें। संदेश बदलकर स्क्रीन दिखाएँ या सुनाएँ। ऑफ़लाइन कार्ड के लिए पहले एक बार साइट ऑनलाइन खोलें।"],
    ["Sign","#live","Live conversation","लाइव बातचीत","real time speech to sign sign to speech two way video calls live words बातचीत संकेत आवाज़","Start live signs. Sign a word, then tap a suggestion. Check your text and speak it. For the other direction, type or start live speech. Tap a matching sign to play its video. In a MY-EAR call, open Live conversation to send your reviewed words.","Start live signs दबाएँ। संकेत दिखाएँ और सही सुझाव चुनें। शब्द जाँचकर बोलें। दूसरी तरफ़ से लिखें या Start live speech चुनें। वीडियो देखने के लिए शब्द दबाएँ। MY-EAR कॉल में Live conversation खोलकर जाँचे हुए शब्द भेजें।"],
    ["Sign","#conversation","ISL conversation","इशारों में बातचीत","sentence phrases continuous Hindi reply dialogue partner interpret combine video वाक्य बातचीत","Choose Match a sentence for 45 phrases, or Combine signs for a short series from 262 words. Review and edit suggestions before speaking. For open conversation, choose Live signing and invite someone who knows ISL. Video starts only after you join.","45 वाक्यों के लिए Match a sentence चुनें। 262 शब्दों में से कई संकेत एक साथ दिखाने के लिए Combine signs चुनें। बोलने से पहले सुझाव जाँचें। खुली बातचीत के लिए Live signing में किसी भरोसेमंद व्यक्ति को बुलाएँ जो ISL जानता हो।"],
    ["Sign","#spell","Sign to text and voice","संकेत से शब्द और आवाज़","isl fingerspell whole words 262 sign language camera alphabet बोलें अक्षर कैमरा","Choose Start camera. Hold a letter or digit still. Add it manually or enable Hands-free spelling. Edit it before Speak message. For individual words choose Read whole ISL signs, check the vocabulary, tap Read one sign or Start sign sequence and review suggestions. Lower both hands between signs.","Start camera दबाएँ और एक अक्षर या अंक स्थिर रखें। खुद जोड़ें या Hands-free spelling चुनें। Speak message से पहले सुधारें। पूरे शब्द के लिए Read whole ISL signs चुनें। सूची देखें, Read one sign या Start sign sequence चुनें और सुझाव जाँचें। संकेतों के बीच हाथ नीचे रखें।"],
    ["Sign","#dictionary","Speech or text to signs","बोली या शब्द से संकेत","audio to sign language hindi isl english microphone अनुवाद आवाज़","Type words or choose Dictate. Try “water please”. Choose Play matching signs and use Next sign to step through clips. Check missing words. This is word lookup and does not translate ISL grammar.","लिखें या Dictate से बोलें। “पानी” आज़माएँ। Play matching signs और Next sign से वीडियो देखें। छूटे शब्द जाँचें। यह शब्द दिखाता है, पूरे वाक्य का व्याकरण नहीं।"],
    ["Sign","#personal","Teach your own signs","अपने संकेत सिखाएँ","personal custom motion continuous animate avatar save open encrypted file इशारे फ़ाइल","Name a phrase and record a two-second example. Choose Match sign or continuous matching. Lower both hands for half a second between signs. Review the reply before speaking. Choose Save or open my signs to keep an encrypted file before closing.","वाक्य लिखें और दो सेकंड का संकेत सिखाएँ। Match sign या लगातार मिलान चुनें। संकेतों के बीच आधा सेकंड हाथ नीचे करें। जवाब जाँचें। बंद करने से पहले Save or open my signs से अपने संकेत सुरक्षित फ़ाइल में सहेजें।"],
    ["Sign","#gesture","Gesture shortcuts","हाथ के इशारे","thumbs palm gesture pose shortcut हाथ","Opening this tool asks for the camera. Try a thumbs up or open palm. Check the prepared reply before speaking. These are shortcuts, separate from ISL.","यह विकल्प कैमरे की अनुमति माँगता है। अंगूठा ऊपर करें या हथेली दिखाएँ। बोलने से पहले जवाब जाँचें। ये सामान्य इशारे हैं।"],
    ["Sign","#videoDictionary","Find a sign video","संकेत वीडियो खोजें","youtube dictionary islrtc variant शब्दकोश","Search for a Hindi or English word. Load the full index for more terms. Select a result or variant to watch here. Playback contacts YouTube and depends on the publisher.","हिन्दी या अंग्रेज़ी शब्द खोजें। और शब्दों के लिए पूरा सूचकांक लोड करें। वीडियो यहीं देखें। YouTube और प्रकाशक की अनुमति पर उपलब्धता निर्भर है।"],
    ["Sign","#islLessons","Learn ISL in four lessons","चार पाठों में ISL सीखें","course videos quiz lessons basic सीखना पाठ","Choose Watch for a set of five signs. Replay any clip, then try the quiz. Sign in to sync the signs you know. Guest results stay here. You can reset it in the course.","पाँच संकेतों के लिए Watch दबाएँ। वीडियो दोहराएँ और प्रश्न हल करें। साइन इन करने पर नतीजे खाते में सहेजे जाते हैं। प्रगति मिटा भी सकते हैं।"],
    ["Sign","#learn a","NCERT school books","NCERT पाठ्यपुस्तकें","diksha ncert school books किताबें किताब","NCERT in ISL opens the external ISLRTC directory. Choose the class and book there. You need a connection. For practice inside MY-EAR, choose Basic ISL course.","NCERT in ISL से बाहरी ISLRTC सूची खुलेगी। वहाँ कक्षा और किताब चुनें। इंटरनेट चाहिए। ऐप में अभ्यास के लिए Basic ISL course चुनें।"],
    ["Practice","#sessions","Play speech games","बोलने के खेल","therapy practice sessions pronunciation language games लय खेल अभ्यास","Choose Hindi or English, then 3, 5, 8 or 10 rounds. Build phrases, compare recordings, choose similar words or tap syllables. Pause to resume later. These are self-guided exercises.","भाषा और 3, 5, 8 या 10 राउंड चुनें। वाक्य बनाएँ, अपनी आवाज़ सुनें, शब्द पहचानें या ताल दें। Pause से बाद में जारी रखें। ये स्वयं अभ्यास के खेल हैं।"],
    ["Practice","#progress","Track daily progress","रोज़ की प्रगति","streak goals score export retry report analytics अंक लक्ष्य प्रगति","Set a daily goal. Review the seven-day chart, streak and recent sessions. Retry missed rounds or export your data. Sign in to sync progress. Guest results stay in this browser.","दैनिक लक्ष्य रखें। सात दिन का चार्ट और सत्र देखें। छूटे राउंड दोहराएँ या डेटा डाउनलोड करें। साइन इन करने पर प्रगति खाते में सहेजी जाती है। अतिथि के नतीजे इसी ब्राउज़र में रहते हैं।"],
    ["Practice","#therapy","Record and compare","आवाज़ का अभ्यास","therapy speech repeat pronunciation बोलना रिकॉर्ड","Listen to the example. Record your attempt for up to 15 seconds, then play it back. Stop if uncomfortable. Compare for yourself without a clinical score.","उदाहरण सुनें। 15 सेकंड तक अपनी आवाज़ रिकॉर्ड करके सुनें। असुविधा हो तो रुकें। तुलना आप खुद करते हैं।"],
    ["Practice","#course","Lessons and games","पाठ और खेल","cochlear implant interpreter quiz flashcards lectures sign प्रत्यारोपण","Pick a short lesson about implants, care or interpreters. Read the material and try its question. Use the vocabulary game to review sign videos.","प्रत्यारोपण, देखभाल या दुभाषिए पर छोटा पाठ चुनें। पढ़ें और प्रश्न का उत्तर दें। शब्दों के खेल से संकेत दोहराएँ।"],
    ["Care","#schedule","Appointments and interpreters","अपॉइंटमेंट और दुभाषिया","doctor audiologist expert clinic staff booking interpreter video relay डॉक्टर समय","Sign in and look for an available slot. Booking shares your email with the provider. Join from your booking. Staff can schedule visits and assign interpreters. This pilot does not guarantee staffing.","साइन इन करके उपलब्ध समय देखें। बुकिंग पर आपका ईमेल प्रदाता को दिखेगा। बुकिंग से कॉल में जुड़ें। कर्मचारी समय और दुभाषिया जोड़ सकते हैं। उपलब्धता तय नहीं है।"],
    ["Care","#devices","Hearing aid support","श्रवण यंत्र की मदद","bluetooth battery find tuning lost hearing aid बैटरी मशीन","With a compatible Bluetooth device, read its battery level. Save this location when putting it away. The bookmark cannot track a moving device. Ask an audiologist about tuning.","संगत ब्लूटूथ यंत्र की बैटरी देखें। यंत्र रखते समय जगह सहेजें। यह बदलती जगह नहीं दिखाता। सेटिंग बदलने के लिए विशेषज्ञ से मिलें।"],
    ["Care","#historyBook","Private health journal","निजी स्वास्थ्य डायरी","medical history notes encryption password record डायरी इतिहास","Create a passphrase and keep it safe. Unlock the journal, save a note and lock it. Notes are encrypted in this browser. Losing the passphrase or clearing site data can make them unrecoverable.","पासफ़्रेज़ सुरक्षित रखें। डायरी खोलें, नोट सहेजें और लॉक करें। नोट इसी ब्राउज़र में सुरक्षित हैं। पासफ़्रेज़ खोने या डेटा मिटाने पर नोट वापस नहीं मिल सकते।"],
    ["Care","#tones","Listening check","सुनने की जाँच","hearing test headphones audiogram कान जाँच","Use headphones at low volume. Play a soft tone and answer for each side. Stop if uncomfortable. This is uncalibrated. A hearing professional can assess your hearing.","कम आवाज़ पर हेडफ़ोन लगाएँ। हल्की ध्वनि सुनें और हर तरफ़ का जवाब दें। तकलीफ़ हो तो रोकें। यह मेडिकल जाँच नहीं है।"],
    ["Care","#noise","Background sound","हल्की पृष्ठभूमि ध्वनि","tinnitus relief noise masking ringing टिनिटस शोर","Choose a short timer and start soft noise at low volume. Stop sound at any time. This optional comfort tool is not a treatment for tinnitus.","कम समय और कम आवाज़ से शुरू करें। Stop sound से कभी भी रोकें। यह सुविधा आराम के लिए है, इलाज के लिए नहीं।"],
    ["Safety","#alerts","Sound alerts","तेज़ आवाज़ के संकेत","watch vibration flash volume loud sound अलर्ट कंपन","Allow the microphone and adjust the threshold. Keep this page visible. Vibration depends on your device. Wear OS has a separate app. Loudness alone cannot identify a siren or danger.","माइक की अनुमति देकर सीमा बदलें। पेज खुला रखें। कंपन डिवाइस पर निर्भर है। Wear OS ऐप अलग है। आवाज़ का स्तर खतरा नहीं पहचानता।"],
    ["Safety","#motionAlert","Impact check-in","झटके पर सूचना","fall watch sensor safety alerts गिरना गिरने","Start with Test check-in while seated. Dismiss and stop ends the check. Motion detection can miss falls or give false alerts. It never sends help automatically.","बैठकर Test check-in आज़माएँ। Dismiss and stop से रोकें। गिरने पर संकेत छूट सकता है या गलत आ सकता है। अपने आप मदद नहीं बुलाई जाती।"],
    ["Safety","#sos","Draft an emergency SMS","आपातकालीन संदेश","sos contact 112 emergency location help मदद आपातकाल","For immediate danger in India, use the 112 dialler. For an SMS, enter a trusted contact, add location only if wanted, check the draft and confirm sending in your messaging app.","भारत में तुरंत खतरे पर 112 डायल करें। संदेश के लिए भरोसेमंद नंबर लिखें और चाहें तो जगह जोड़ें। संदेश जाँचकर अपने ऐप में खुद भेजें।"],
    ["Explore","#social","MY-EAR Social","MY-EAR सोशल","groups live broadcast push alerts clips edit media for you social group chat लाइव समूह","Sign in and choose a handle. Try Groups for invitations, Live to broadcast to followers and Activity for browser alerts. Choose + Create and select one photo or video to edit it. For you ranks visible posts by follows, likes and saves.","साइन इन करके हैंडल बनाएँ। Groups में निमंत्रण देखें, Live में फ़ॉलोअर्स के साथ वीडियो साझा करें और Activity में सूचनाएँ चालू करें। + Create में फ़ोटो या वीडियो चुनकर संपादित करें।"],
    ["Explore","#board","Community and jobs","समुदाय और नौकरी","jobs social followers stories clips messages career post work placement deaf काम नौकरी","Open MY-EAR Social for albums, stories, messages and call invitations in Inbox. Browse staff job listings and use the NCS link to search more openings. Avoid posting private contact or health information.","मित्रों, पोस्ट और संदेश के लिए Open MY-EAR Social चुनें। नौकरियाँ देखें और NCS पर खोजें। निजी संपर्क या स्वास्थ्य की जानकारी पोस्ट न करें।"],
    ["Explore","#resourceTitle","Support in India","भारत में सहायता","government insurance udid schemes disability card ncs benefits सरकारी योजना","Use the official links for NCS jobs, UDID cards and government schemes. They open external sites. Confirm eligibility and apply there. MY-EAR does not process claims.","NCS, UDID और सरकारी योजनाओं के आधिकारिक लिंक चुनें। बाहरी साइट पर पात्रता जाँचकर आवेदन करें। दावे यहाँ जमा नहीं होते।"],
    ["Explore","#height","Explore sound in 3D","आवाज़ को 3D में देखें","3d wave rotate visual microphone sound तरंग","Drag the wave or adjust Wave height. Choose Rotate to move it. Use microphone reacts to sound if you give permission. You can explore without a mic.","तरंग खींचें या ऊँचाई बदलें। Rotate से घुमाएँ। अनुमति दें तो माइक से आवाज़ का असर दिखेगा। माइक के बिना भी देख सकते हैं।"],
    ["Explore","#contrast","High contrast","ज़्यादा कंट्रास्ट","visibility accessibility dark पढ़ना रंग","Choose Contrast to make text and borders stand out. Select it again to switch back. Large type is also available inside a caption room.","Contrast से अक्षर और किनारे साफ़ दिखेंगे। फिर दबाकर वापस आएँ। कमरे में Large type से अक्षर बड़े करें।"],
    ["Explore","#account","Account and passkeys","खाता और पासकी","login password sign in register fingerprint biometric admin privacy free cost pricing subscription खाता पासवर्ड मुफ़्त","MY-EAR is free. Rooms and practice need no login. For bookings or posts, sign in or create an account with a 10-character or longer password. Add a passkey or save a one-use recovery code from Account. Admin totals are restricted.","MY-EAR मुफ़्त है। कमरे और अभ्यास के लिए खाता नहीं चाहिए। बुकिंग या पोस्ट के लिए कम से कम 10 अक्षरों का पासवर्ड रखें। समर्थित डिवाइस पर पासकी जोड़ें।"],
    ["Room","#speaker","Your speaker label","वक्ता का नाम","name label speaker caption नाम","Enter the name you want others to see. Everyone should use their own device and name. The room does not identify voices automatically.","दूसरों को दिखने वाला नाम लिखें। हर व्यक्ति अपना डिवाइस और नाम इस्तेमाल करे। कमरा आवाज़ से नाम नहीं पहचानता।"],
    ["Room","#language","Speech language","बोलने की भाषा","language hindi english hinglish local offline भाषा","Select Hindi or English for device recognition. Local Hindi + English downloads a speech model and estimates the language of each short phrase. Check mixed-language results.","हिन्दी या अंग्रेज़ी चुनें। स्थानीय विकल्प मॉडल डाउनलोड कर हर छोटे वाक्य की भाषा का अनुमान लगाता है। मिली-जुली भाषा का नतीजा जाँचें।"],
    ["Room","#listen","Live microphone","लाइव माइक","start listen speak mic stt माइक","Get everyone’s permission. Choose Start mic to share final captions. Stop the microphone when finished. Others with the code can read the lines.","सबकी अनुमति लें। Start mic से अंतिम कैप्शन साझा होते हैं। बाद में माइक रोकें। कोड धारक पंक्तियाँ पढ़ सकते हैं।"],
    ["Room","#meeting","Caption a tab","टैब का कैप्शन","zoom meet meeting tab audio screen मीटिंग","With permission, select the meeting tab and enable its audio in the sharing prompt. Choose a supported desktop browser. Stop capture when done.","अनुमति लेकर मीटिंग टैब चुनें और उसका ऑडियो साझा करें। समर्थित डेस्कटॉप ब्राउज़र चाहिए। बाद में कैप्चर रोकें।"],
    ["Room","#message","Type a reply","जवाब लिखें","send chat message लिखें","Type up to 500 characters, review the message and choose Send. Only send what you want everyone in this room to see.","500 अक्षर तक लिखें और जाँचकर Send दबाएँ। वही बातें भेजें जो सभी को दिखाना चाहते हैं।"],
    ["Room","#convert","Roman Hindi","रोमन हिन्दी","hindi transliterate roman हिन्दी","Type Hindi using English letters and choose Roman → हिन्दी. Check the spelling before sending. The lookup does not translate meaning.","अंग्रेज़ी अक्षरों में हिन्दी लिखकर Roman → हिन्दी दबाएँ। भेजने से पहले वर्तनी जाँचें। अर्थ का अनुवाद नहीं होता।"],
    ["Room","#share","Invite with QR","QR से बुलाएँ","invite share join code qr link कोड","Show the QR privately to the people you want to invite. Anyone with the code can read or post for up to an hour.","केवल आमंत्रित लोगों को QR दिखाएँ। इस कोड से एक घंटे तक संदेश पढ़े और भेजे जा सकते हैं।"],
    ["Room","#classroom","Classroom view","कक्षा दृश्य","class project display कक्षा","Select Classroom view to show large captions to a group. Exit classroom restores the page. Large type changes only the text size.","समूह को बड़े कैप्शन दिखाने के लिए Classroom view चुनें। Exit classroom से लौटें। Large type केवल अक्षर बड़े करता है।"],
    ["Room","#captionSign","Look up signs","संकेत खोजें","isl dictionary sign text video संकेत","Type a draft or use the latest caption. Look up signs opens matching ISL videos without sending your draft.","संदेश लिखें या नवीनतम कैप्शन लें। Look up signs से बिना संदेश भेजे ISL वीडियो खोजें।"],
    ["Room","#roomSpell","Sign a reply","संकेत से जवाब","camera sign spelling अक्षर","Hold each letter steady and check the suggestions. Use in room copies the text to the draft. You decide when to send.","हर अक्षर स्थिर रखकर सुझाव जाँचें। Use in room से जवाब मसौदे में आएगा। भेजना आपका निर्णय है।"],
    ["Room","#roomView summary","Custom vocabulary","अपने शब्द","dictionary spelling custom vocabulary सुधार","Open Custom vocabulary. Enter one correction per line, such as my ear=MY-EAR. Future matching speech captions use your correction.","Custom vocabulary खोलें। हर पंक्ति पर एक सुधार लिखें, जैसे my ear=MY-EAR। आगे के मिलते कैप्शन में सुधार होगा।"],
    ["Room","#summary","Highlights","मुख्य बातें","summary notes recap सारांश","View speaker counts and possible questions or actions. Review the original lines before relying on the summary.","वक्ताओं की संख्या और संभावित सवाल या काम देखें। सारांश पर भरोसा करने से पहले मूल संदेश जाँचें।"],
    ["Room","#export","Save text and subtitles","पाठ और कैप्शन सहेजें","download save export srt transcript फ़ाइल","Get consent before saving. Save text downloads a transcript. Save SRT includes timestamps. The room keeps up to 200 recent lines.","सहेजने से पहले अनुमति लें। Save text से संदेश और Save SRT से समय सहित कैप्शन मिलेंगे। कमरे में हाल की 200 पंक्तियाँ रहती हैं।"],
    ["Room","#leave","Leave or end","कमरा छोड़ें","end close leave exit बंद","Leave exits on your device. Only the host can use End for all. Save any permitted notes before you exit.","Leave से आप निकलेंगे। End for all केवल मेज़बान चुन सकता है। निकलने से पहले अनुमति वाले नोट सहेजें।"]
  ];
  const browserSafe = new Set(["#translate","#join","#phrases","#subtitles","#live","#conversation","#spell","#dictionary",
    "#personal","#videoDictionary","#islLessons","#sessions","#progress","#therapy","#course",
    "#schedule","#devices","#historyBook","#tones","#noise","#alerts","#motionAlert","#sos",
    "#board","#account","#summary","#captionSign","#roomSpell"]);
  let origin, startY, rows, current = -1, previous = new Set(), highlight, speaking;
  let progressKey, query = "", group = "", view, startFromTour = false;
  const el = (tag,copy,parent=content) => node(tag,copy,parent);
  function action(copy,run,parent=content,style="") {
    const b = el("button",copy,parent);
    b.type = "button";
    b.className = style;
    b.onclick = run;
    return b;
  }
  function stopVoice() {
    if (speaking) window.speechSynthesis?.cancel();
    speaking = null;
  }
  function reset(page) {
    stopVoice();
    highlight?.classList.remove("mitraSpot");
    highlight = null;
    panel.classList.remove("guideLeft","guideStep");
    view = page;
    panel.lang = hindi ? "hi" : "en";
    lang.lang = hindi ? "en" : "hi";
    lang.textContent = t("हिन्दी","English");
    $("mitraName").textContent = t("Mitra","मित्र");
    close.setAttribute("aria-label", t("Close guide","गाइड बंद करें"));
    content.replaceChildren();
    content.scrollTop = 0;
  }
  function heading(label) {
    const h = el("h2",label);
    h.tabIndex = -1;
    h.focus({preventScroll:true});
    return h;
  }
  function release(target) {
    stopVoice();
    highlight?.classList.remove("mitraSpot");
    highlight = null;
    panel.hidden = true;
    content.replaceChildren();
    previous.forEach(e => e.inert = false);
    previous.clear();
    mascot.setAttribute("aria-expanded","false");
    if (target) {
      if (!target.matches("button,input,select,summary,a")) target.tabIndex = -1;
      target.focus({preventScroll:true});
      target.scrollIntoView({block:"center"});
    } else {
      window.scrollTo(0,startY);
      origin?.focus({preventScroll:true});
    }
    dock();
  }
  // The tour never clicks a feature until the user explicitly opens it.
  function place() {
    if (!highlight || panel.hidden) return;
    const r = highlight.getBoundingClientRect();
    const small = matchMedia("(max-width: 860px)").matches;
    panel.classList.toggle("guideLeft",!small && r.left+r.width/2 > innerWidth/2);
    const bounds = panel.getBoundingClientRect();
    const top = small ? Math.max(0,(bounds.top-r.height)/2) : (innerHeight-r.height)/2;
    window.scrollBy(0,r.top-Math.max(12,top));
  }
  function showStep(n,tour) {
    const item = rows[n];
    if (!item) return menu();
    reset("step");
    current = n; startFromTour = tour;
    panel.classList.add("guideStep");
    highlight = choose(item[1]);
    highlight.classList.add("mitraSpot");
    if (tour) {
      remember(progressKey,item[1]);
      el("small",t("STEP ","चरण ")+(n+1)+" / "+rows.length+"  ·  "+t(item[0],groups[item[0]]));
      const meter = el("progress","");
      meter.max = rows.length;
      meter.value = n+1;
      meter.setAttribute("aria-label",t("Tour progress","गाइड की प्रगति"));
    }
    const h = heading(title(item));
    const copy = el("p",detail(item));
    copy.id = "mitraInstructions";
    h.setAttribute("aria-describedby",copy.id);
    const controls = el("div","");
    controls.className = "guideButtons";
    if (tour && n > 0) action(t("Back","पीछे"),()=>showStep(n-1,true),controls);
    if (tour) action(n===rows.length-1?t("Finish","समाप्त"):t("Next step","आगे"),
      ()=>n===rows.length-1?finish():showStep(n+1,true),controls,"primary");
    const direct = browserSafe.has(item[1]);
    action(direct?t("Open tool","खोलें"):t("Go to control","बटन पर जाएँ"),()=>{
      const destination = highlight;
      release(destination);
      if (direct) destination.click();
    },controls,tour?"":"primary");
    const extra = el("div","");
    extra.className = "guideButtons";
    action(t("All topics","सभी विषय"),()=>menu(),extra,"guideLink");
    if (window.speechSynthesis && window.SpeechSynthesisUtterance && $("roomView").hidden) {
      const read = action(t("Read aloud","सुनें"),()=>{
        if (speaking) {stopVoice();read.textContent=t("Read aloud","सुनें");return;}
        const utterance = new SpeechSynthesisUtterance(title(item)+". "+detail(item));
        utterance.lang = hindi?"hi-IN":"en-IN";
        speaking = utterance;
        read.textContent=t("Stop reading","रोकें");
        utterance.onend=utterance.onerror=e=>{
          if (speaking !== utterance) return;
          speaking = null;
          read.textContent=t("Read aloud","सुनें");
          if(e.type==="error") read.textContent=t("Voice unavailable","आवाज़ उपलब्ध नहीं");
        };
        try { speechSynthesis.speak(utterance); }
        catch {speaking=null; read.textContent=t("Voice unavailable","आवाज़ उपलब्ध नहीं");}
      },extra,"guideLink");
    }
    content.scrollTop=0;
    place();
  }
  function finish() {
    remember(progressKey,null);
    reset("finish");
    heading(t("You’ve seen every stop!","आपने सभी चरण देख लिए!"));
    el("p",t("Open Ask Mitra any time to find a tool or repeat this tour.","किसी सुविधा को खोजने या फिर से देखने के लिए मित्र खोलें।"));
    action(t("Explore on my own","खुद आज़माएँ"),()=>release(),content,"primary");
    action(t("Replay tour","फिर से देखें"),()=>showStep(0,true));
    action(t("All topics","सभी विषय"),()=>menu());
    scrollTo(0,startY);
  }
  function rank(r,question) {
    const terms = question.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
    const ignored = new Set("i a the is where to for on get with how do my can me please what are you in it an से है मैं की को का कैसे करें क्या मुझे में".split(" "));
    const name = (r[2]+" "+r[3]).toLowerCase();
    const words = (name+" "+r[4]).toLowerCase();
    return terms.reduce((score,w)=> ignored.has(w)?score:
      score + (name.split(" ").includes(w)?6:words.split(" ").includes(w)?4:
        w.length>=3 && words.includes(w)?2:0),0);
  }
  function menu() {
    reset("menu");
    current = -1;
    scrollTo(0,startY);
    heading($("roomView").hidden?t("Hi, I’m Mitra.","नमस्ते, मैं मित्र हूँ।"):t("Caption room guide","कैप्शन कमरे की गाइड"));
    el("p",t("Ask about a feature or follow the highlighted controls. Your search stays on this device.","कोई सुविधा खोजें या हाइलाइट किए बटन देखें। आपकी खोज इसी डिवाइस पर रहती है।"));
    const start = el("div","");
    start.className="guideButtons";
    const saved = rows.findIndex(r=>r[1]===remember(progressKey));
    if(saved>=0) action(t("Resume at ","फिर शुरू करें · ")+(saved+1),()=>showStep(saved,true),start,"primary");
    action(saved>=0?t("Restart tour","शुरू से"):t("Start walkthrough","गाइड शुरू करें"),()=>showStep(0,true),start,saved>=0?"":"primary");
    const form=el("form","");
    const search=el("input","",form);
    search.type="search";
    search.autocomplete="off";search.spellcheck=false;
    search.maxLength=140;
    search.placeholder=t("How do I play speech games?","बोलने के खेल कहाँ हैं?");
    search.setAttribute("aria-label",t("Ask about a feature","सुविधा खोजें"));
    search.value=query;
    const ask=el("button",t("Ask","पूछें"),form);
    ask.type="submit";
    const filters=el("div","");
    filters.className="guideFilters";
    const note=el("span","");
    note.className="guideStatus";
    note.setAttribute("role","status");
    const matches=el("div","");
    matches.className="guideMatches";
    const buttons=[];
    for (const g of ["",...new Set(rows.map(r=>r[0]))]) {
      const b=action(g?t(g,groups[g]):t("All","सभी"),()=>{
        group=g;search.value=query="";list();
      },filters);
      buttons.push([b,g]);
    }
    function list() {
      buttons.forEach(([b,g])=>b.setAttribute("aria-pressed",String(group===g)));
      matches.replaceChildren();
      const q=query.trim();
      const ranked=rows.map((r,i)=>({r,i,points:q?rank(r,q):1}))
        .filter(x=>x.points&&(!group||x.r[0]===group)).sort((a,b)=>b.points-a.points);
      note.textContent=ranked.length?ranked.length+t(" topics"," विषय"):t("No match. Try “captions”, “battery” or a category above.","मेल नहीं मिला। “कैप्शन”, “बैटरी” या ऊपर कोई विषय चुनें।");
      for(const {r,i} of ranked) {
        const b=action(title(r),()=>showStep(i,false),matches);
        el("span","",b).setAttribute("aria-hidden","true");
      }
      return ranked[0];
    }
    search.oninput=()=>{query=search.value;group="";list()};
    form.onsubmit=e=>{
      e.preventDefault();
      const best=list();
      if(query.trim()&&best) showStep(best.i,false);
      else search.focus();
    };
    list();
  }
  function openGuide(from,tour=false) {
    if (modal.open || !panel.hidden) return;
    origin=from;startY=window.scrollY;
    group=query="";
    const inRoom=!$("roomView").hidden;
    progressKey=inRoom?"room":"home";
    rows=topics.filter(r=>(r[0]==="Room")===inRoom);
    for (const e of document.body.children) {
      if (e!==panel && !e.inert && e instanceof HTMLElement) {
        previous.add(e);
        e.inert=true;
      }
    }
    panel.hidden=false;
    mascot.setAttribute("aria-expanded","true");
    if(tour) showStep(0,true);
    else menu();
  }
  close.onclick=()=>release();
  lang.onclick=()=>{
    hindi=!hindi;
    remember("language",hindi?"hi":"en");
    if(view==="step") showStep(current,startFromTour);
    else if(view==="finish") finish();
    else menu();
  };
  panel.onkeydown=e=>{
    if(e.key==="Escape") {e.preventDefault();release();}
    if(e.key==="Tab"){
      const items=panel.querySelectorAll("button:not(:disabled), input");
      const first=items[0],last=items[items.length-1];
      if(e.shiftKey && document.activeElement===first){e.preventDefault();last.focus()}
      else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first.focus()}
    }
  };
  window.addEventListener("resize",place);
  window.addEventListener("pagehide",stopVoice);
  // Dock in the footer before the floating control could cover 112.
  function dock() {
    if (!panel.hidden) return;
    const card = choose(".dial112");
    const docked = card.getClientRects().length && card.getBoundingClientRect().top < innerHeight;
    const parent = docked ? $("footGuide") : document.body;
    if (mascot.parentNode === parent) return;
    const focused = document.activeElement === mascot;
    if (docked) parent.append(mascot);
    else parent.insertBefore(mascot,panel);
    if (focused) mascot.focus({preventScroll:true});
  }
  window.addEventListener("scroll",dock,{passive:true});
  window.addEventListener("resize",dock);
  new MutationObserver(dock).observe(document.body,{attributes:true,attributeFilter:["class"]});
  mascot.hidden=launch.disabled=false;
  dock();
  mascot.onclick=()=>openGuide(mascot);
  launch.onclick=()=>openGuide(launch,true);
  if(location.hash==="#guide")openGuide(mascot);
})();
