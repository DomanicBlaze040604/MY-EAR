"use strict";
// One isolated sign. The same feature extractor runs in training and on camera.
function wordFeatures(frames) {
  const rows = [];
  for (const hands of frames) {
    if (!hands.length) continue;
    const ordered = [...hands].sort((a,b) => a[0].x - b[0].x);
    const row = [hands.length - 1];
    for (const hand of ordered) {
      const wrist = hand[0];
      const dist = (i,j) => Math.hypot(hand[i].x-hand[j].x, hand[i].y-hand[j].y);
      const scale = Math.max(.015, (dist(0,9)+dist(0,5)+dist(0,17)+dist(5,17))/4);
      row.push((wrist.x-.5)*4,(wrist.y-.5)*4,scale*10);
      for (const i of [2,4,5,6,8,9,10,12,13,14,16,17,18,20])
        row.push((hand[i].x-wrist.x)/scale,(hand[i].y-wrist.y)/scale);
      for (const i of [4,8,12,16,20])
        row.push(dist(0,i)/scale,dist(i,4)/scale);
      for (const i of [8,12,16]) row.push(dist(i,i+4)/scale);
    }
    if (hands.length === 1) row.push(...Array(44).fill(0));
    rows.push(row);
  }
  if (rows.length < 4) return null;
  const features = [];
  for (let i=0;i<5;i++) {
    const begin = Math.floor(i*rows.length/5);
    const end = Math.max(begin+1,Math.floor((i+1)*rows.length/5));
    for(let j=0;j<rows[0].length;j++) {
      let sum = 0;
      for(let k=begin;k<end;k++) sum += rows[k][j];
      features.push(sum/(end-begin));
    }
  }
  for(let j=0;j<rows[0].length;j++) {
    let sum=0, squares=0;
    for(const r of rows) { sum+=r[j]; squares+=r[j]*r[j]; }
    features.push(Math.sqrt(Math.max(0,squares/rows.length-(sum/rows.length)**2)));
  }
  return features;
}

function rankWords(frames, model) {
  const features = wordFeatures(frames);
  if (!features) return [];
  let x = features.map((v,i) => Math.max(-4, Math.min(4,(v-model.mean[i])/model.std[i])));
  for (const {bias,weights,scale,relu} of model.layers) {
    const y = Array.from(bias);
    for(let i=0,k=0;i<x.length;i++) {
      const v = x[i]*scale;
      for(let j=0;j<y.length;j++) y[j] += v*weights[k++];
    }
    x = relu ? y.map(v=>Math.max(v,0)) : y;
  }
  const best = Math.max(...x);
  const total = x.reduce((acc,v)=>acc+Math.exp(v-best),0);
  return x.map((v,i)=>({label:model.labels[i], score:Math.exp(v-best)/total}))
    .sort((a,b)=>b.score-a.score);
}
function decodeWords(data) {
  for (const layer of data.layers)
    layer.weights = Int8Array.from(atob(layer.weights), c=>c.charCodeAt(0));
  return data;
}
// Editable Hindi glosses for the English training labels.
const wordHindi = {
  "Actor": "अभिनेता",
  "Adult": "वयस्क",
  "Afternoon": "दोपहर",
  "Alright": "ठीक है",
  "Animal": "जानवर",
  "Artist": "कलाकार",
  "Attack": "हमला",
  "Author": "लेखक",
  "Baby": "शिशु",
  "Bag": "बैग",
  "Ball": "गेंद",
  "Bank": "बैंक",
  "Bathroom": "स्नानघर",
  "Beautiful": "सुंदर",
  "Bed": "बिस्तर",
  "Bedroom": "शयनकक्ष",
  "Bicycle": "साइकिल",
  "Bill": "बिल",
  "Bird": "पक्षी",
  "Black": "काला",
  "Blind": "दृष्टिहीन",
  "Blue": "नीला",
  "Boat": "नाव",
  "Book": "किताब",
  "Box": "डिब्बा",
  "Boy": "लड़का",
  "Brother": "भाई",
  "Brown": "भूरा",
  "Bus": "बस",
  "Camera": "कैमरा",
  "Car": "कार",
  "Card": "कार्ड",
  "Cat": "बिल्ली",
  "Cell phone": "मोबाइल फ़ोन",
  "Chair": "कुर्सी",
  "Child": "बच्चा",
  "City": "शहर",
  "Clock": "घड़ी",
  "Clothing": "कपड़े",
  "Colour": "रंग",
  "Computer": "कंप्यूटर",
  "Court": "अदालत",
  "Cow": "गाय",
  "Crowd": "भीड़",
  "Daughter": "बेटी",
  "Deaf": "बधिर",
  "Death": "मृत्यु",
  "Doctor": "डॉक्टर",
  "Dog": "कुत्ता",
  "Door": "दरवाज़ा",
  "Dream": "सपना",
  "Dress": "पोशाक",
  "Election": "चुनाव",
  "Energy": "ऊर्जा",
  "Evening": "शाम",
  "Exercise": "व्यायाम",
  "Fall": "पतझड़",
  "Family": "परिवार",
  "Fan": "पंखा",
  "Father": "पिता",
  "Fish": "मछली",
  "Friday": "शुक्रवार",
  "Friend": "दोस्त",
  "Gift": "उपहार",
  "Girl": "लड़की",
  "God": "ईश्वर",
  "Good Morning": "सुप्रभात",
  "Good afternoon": "शुभ दोपहर",
  "Good evening": "शुभ संध्या",
  "Good night": "शुभ रात्रि",
  "Grandfather": "दादाजी",
  "Grandmother": "दादीजी",
  "Green": "हरा",
  "Grey": "स्लेटी",
  "Ground": "मैदान",
  "Gun": "बंदूक",
  "Hat": "टोपी",
  "Hello": "नमस्ते",
  "Horse": "घोड़ा",
  "Hospital": "अस्पताल",
  "Hour": "घंटा",
  "House": "घर",
  "How are you": "आप कैसे हैं",
  "Husband": "पति",
  "I": "मैं",
  "India": "भारत",
  "Job": "नौकरी",
  "Key": "चाबी",
  "King": "राजा",
  "Kitchen": "रसोई",
  "Lamp": "दीपक",
  "Laptop": "लैपटॉप",
  "Lawyer": "वकील",
  "Letter": "पत्र",
  "Library": "पुस्तकालय",
  "Location": "स्थान",
  "Lock": "ताला",
  "Man": "आदमी",
  "Manager": "प्रबंधक",
  "Market": "बाज़ार",
  "Marriage": "विवाह",
  "Mean": "मतलबी",
  "Medicine": "दवा",
  "Minute": "मिनट",
  "Monday": "सोमवार",
  "Money": "पैसा",
  "Monsoon": "मानसून",
  "Month": "महीना",
  "Morning": "सुबह",
  "Mother": "माँ",
  "Mouse": "चूहा",
  "Neighbour": "पड़ोसी",
  "Newspaper": "अख़बार",
  "Nice": "अच्छा",
  "Night": "रात",
  "Office": "कार्यालय",
  "Orange": "नारंगी",
  "Page": "पन्ना",
  "Paint": "पेंट",
  "Pant": "पतलून",
  "Paper": "कागज़",
  "Parent": "अभिभावक",
  "Park": "पार्क",
  "Patient": "मरीज़",
  "Peace": "शांति",
  "Pen": "कलम",
  "Pencil": "पेंसिल",
  "Photograph": "तस्वीर",
  "Pink": "गुलाबी",
  "Plane": "हवाई जहाज़",
  "Player": "खिलाड़ी",
  "Pleased": "प्रसन्न",
  "Pocket": "जेब",
  "Police": "पुलिस",
  "President": "राष्ट्रपति",
  "Price": "कीमत",
  "Priest": "पुजारी",
  "Queen": "रानी",
  "Race (ethnicity)": "जातीयता",
  "Radio": "रेडियो",
  "Red": "लाल",
  "Religion": "धर्म",
  "Reporter": "पत्रकार",
  "Restaurant": "रेस्तराँ",
  "Ring": "अंगूठी",
  "Saturday": "शनिवार",
  "School": "स्कूल",
  "Science": "विज्ञान",
  "Screen": "स्क्रीन",
  "Season": "मौसम",
  "Second": "सेकंड",
  "Secretary": "सचिव",
  "Shirt": "कमीज़",
  "Shoes": "जूते",
  "Sign": "संकेत",
  "Sister": "बहन",
  "Skirt": "स्कर्ट",
  "Soap": "साबुन",
  "Soldier": "सैनिक",
  "Son": "बेटा",
  "Sport": "खेल",
  "Spring": "वसंत",
  "Store or Shop": "दुकान",
  "Street or Road": "सड़क",
  "Student": "विद्यार्थी",
  "Suit": "सूट",
  "Summer": "गर्मी",
  "Sunday": "रविवार",
  "T-Shirt": "टी शर्ट",
  "Table": "मेज़",
  "Teacher": "शिक्षक",
  "Team": "टीम",
  "Technology": "तकनीक",
  "Telephone": "टेलीफ़ोन",
  "Television": "टेलीविज़न",
  "Temple": "मंदिर",
  "Thank you": "धन्यवाद",
  "Thursday": "गुरुवार",
  "Time": "समय",
  "Today": "आज",
  "Tomorrow": "आने वाला कल",
  "Tool": "औज़ार",
  "Train": "ट्रेन",
  "Train Station": "रेलवे स्टेशन",
  "Transportation": "परिवहन",
  "Truck": "ट्रक",
  "Tuesday": "मंगलवार",
  "Ugly": "बदसूरत",
  "University": "विश्वविद्यालय",
  "Waiter": "वेटर",
  "War": "युद्ध",
  "Wednesday": "बुधवार",
  "Week": "सप्ताह",
  "White": "सफ़ेद",
  "Wife": "पत्नी",
  "Window": "खिड़की",
  "Winter": "सर्दी",
  "Woman": "महिला",
  "Year": "वर्ष",
  "Yellow": "पीला",
  "Yesterday": "बीता हुआ कल",
  "alive": "जीवित",
  "bad": "बुरा",
  "big large": "बड़ा",
  "cheap": "सस्ता",
  "clean": "साफ़",
  "cold": "ठंडा",
  "cool": "शीतल",
  "curved": "घुमावदार",
  "dead": "मृत",
  "deep": "गहरा",
  "dirty": "गंदा",
  "dry": "सूखा",
  "expensive": "महँगा",
  "famous": "प्रसिद्ध",
  "fast": "तेज़",
  "female": "स्त्री",
  "flat": "समतल",
  "good": "अच्छा",
  "happy": "खुश",
  "hard": "कठोर",
  "he": "वह",
  "healthy": "स्वस्थ",
  "heavy": "भारी",
  "high": "ऊँचा",
  "hot": "गर्म",
  "it": "यह",
  "light": "हल्का",
  "long": "लंबा",
  "loose": "ढीला",
  "loud": "तेज़ आवाज़",
  "low": "नीचा",
  "male": "पुरुष",
  "narrow": "सँकरा",
  "new": "नया",
  "old": "पुराना",
  "poor": "गरीब",
  "quiet": "शांत",
  "rich": "अमीर",
  "sad": "दुखी",
  "shallow": "उथला",
  "she": "वह",
  "short": "छोटा",
  "sick": "बीमार",
  "slow": "धीमा",
  "small little": "छोटा",
  "soft": "मुलायम",
  "strong": "मज़बूत",
  "tall": "लंबा",
  "they": "वे",
  "thick": "मोटा",
  "thin": "पतला",
  "tight": "कसा हुआ",
  "train ticket": "ट्रेन का टिकट",
  "warm": "गुनगुना",
  "we": "हम",
  "weak": "कमज़ोर",
  "wet": "गीला",
  "wide": "चौड़ा",
  "you": "आप",
  "you (plural)": "आप सब",
  "young": "युवा"
};
if (typeof module !== "undefined") module.exports = {wordFeatures, rankWords, decodeWords, wordHindi};
