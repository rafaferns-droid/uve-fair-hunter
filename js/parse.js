// Turn dictated text or OCR text into contact fields and visit summaries.
// Rule based on purpose: it runs on the phone, without internet or AI.

const ROLE_WORDS = [
  'director', 'directora', 'manager', 'head', 'leiter', 'leiterin', 'gerente', 'responsable', 'jefe', 'jefa',
  'ceo', 'coo', 'cco', 'cfo', 'cmo', 'vp', 'vice president', 'president', 'owner', 'founder', 'co-founder',
  'geschäftsführer', 'geschäftsführerin', 'vertriebsleiter', 'vertriebsdirektor', 'key account', 'account manager',
  'sales', 'marketing', 'category', 'trade', 'export', 'commercial', 'comercial', 'buyer', 'einkauf', 'prokurist', 'lead'
];
const COMPANY_SUFFIX = /\b(gmbh|ag|kg|se|s\.?l\.?u?|s\.?a\.?|inc\.?|ltd\.?|llc|bv|b\.v\.|spa|s\.p\.a\.|srl|plc|co\.?|group|gruppe|foods?|brau(erei)?|company)\b/i;
const NAME_STOP = /\b(gmbh|ag|tel|fax|mobil|mobile|www|http|str|straße|strasse|street|road|platz)\b/i;

const NUM_WORDS = {
  cero: 0, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  null: 0, eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9
};

export const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const URL_RE = /\b(?:https?:\/\/)?(?:www\.)[a-z0-9-]+(?:\.[a-z0-9-]+)+\b/i;
const PHONE_RE = /(\+?\(?\d[\d\s()./-]{6,}\d)/;

const clean = s => (s || '').replace(/\s+/g, ' ').trim();
const cap = s => s.split(/(\s+|-)/).map(w => w ? w.charAt(0).toUpperCase() + w.slice(1) : w).join('');
const capName = s => cap(s.toLowerCase());
const upFirst = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const trimRole = r => upFirst(clean(r.split(/\s+(?:de la|de|del|at|bei|von|for|para|en|in)\s+/i)[0].replace(/\s+(?:de|at|bei|von|en)$/i, '')));

// "markus punto stein arroba hanse feinkost punto de" -> "markus.stein@hansefeinkost.de"
export function spokenEmail(text) {
  const t = ' ' + text.toLowerCase() + ' ';
  const re = /((?:[\wäöüß-]+ ?(?:punto|dot|punkt|guion|guión|bajo|underscore|minus|-|\.)? ?){1,4})\s*(?:arroba|at|@|ät)\s+((?:[\wäöüß-]+ ?(?:punto|dot|punkt|guion|guión|-|\.)? ?){1,5})/g;
  for (const m of t.matchAll(re)) { const r = emailFromMatch(m); if (r) return r; }
  return null;
}
function emailFromMatch(m) {
  const norm = s => s.trim()
    .replace(/\s*(punto|dot|punkt|\.)\s*/g, '.')
    .replace(/\s*(guion bajo|guión bajo|underscore)\s*/g, '_')
    .replace(/\s*(guion|guión|minus|-)\s*/g, '-')
    .replace(/\s+/g, '')
    .replace(/[äöüß]/g, c => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }[c]));
  let local = norm(m[1].split(/\b(?:es|is|ist|email|correo|mail|e-mail)\b/).pop());
  let domain = norm(m[2]);
  domain = domain.replace(/\.+$/, '');
  if (!/\.[a-z]{2,}$/.test(domain)) return null;
  local = local.replace(/^\.+|\.+$/g, '');
  return local && domain ? `${local}@${domain}` : null;
}

function spokenDigits(text) {
  // join runs of number words / digits that follow "teléfono|phone|telefon|móvil|mobile"
  const m = text.match(/(?:tel[eé]fono|phone|telefon|telefonnummer|m[oó]vil|mobile|handy|n[uú]mero)\s*(?:es|is|ist|:)?\s*((?:\+|m[aá]s|plus)?\s*(?:[\d]+|cero|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|zero|one|two|three|four|five|six|seven|eight|nine|null|eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun)(?:[\s,.-]+(?:[\d]+|cero|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|zero|one|two|three|four|five|six|seven|eight|nine|null|eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun))*)/i);
  if (!m) return null;
  let s = m[1].toLowerCase().replace(/^(m[aá]s|plus)\s*/, '+');
  s = s.replace(/[a-zäöüß]+/g, w => (w in NUM_WORDS ? String(NUM_WORDS[w]) : ''));
  const digits = s.replace(/[^\d+]/g, '');
  return digits.replace(/\+/g, '').length >= 7 ? digits : null;
}

function findPhone(text) {
  const spoken = spokenDigits(text);
  if (spoken) return formatPhone(spoken);
  const m = text.match(PHONE_RE);
  return m ? formatPhone(m[1]) : null;
}
function formatPhone(p) {
  const s = p.replace(/[^\d+]/g, '');
  return s.startsWith('00') ? '+' + s.slice(2) : s;
}

function matchCompany(text, companies) {
  const t = text.toLowerCase();
  let best = null;
  for (const c of companies || []) {
    const n = c.name.toLowerCase();
    const core = n.replace(COMPANY_SUFFIX, '').trim();
    const sig = core.split(/\s+/).filter(w => w.length >= 4 && !/^\d+$/.test(w));
    const fuzzy = sig.length >= 2 ? sig.slice(0, 2).every(w => t.includes(w)) : (sig[0] && sig[0].length >= 6 && t.includes(sig[0]));
    if (t.includes(n) || (core.length > 3 && t.includes(core)) || fuzzy) {
      if (!best || n.length > best.name.length) best = c;
    }
  }
  return best;
}

function roleFromText(text) {
  const m = text.match(/(?:cargo(?: es)?|es el|es la|es|is the|is a|is|works as|ist|als|position)\s+((?:[\wäöüßÀ-ÿ&/-]+\s?){1,6}?)(?=\s+(?:de|del|en|at|bei|von|in|for|para)\s|[,.;]|\s+(?:email|correo|mail|tel|tel[eé]fono|phone|m[oó]vil)|$)/i);
  if (m && ROLE_WORDS.some(w => m[1].toLowerCase().includes(w))) return trimRole(m[1]);
  // fallback: a run of words containing a role keyword
  const words = text.split(/[,.;]/);
  for (const w of words) {
    const lw = w.toLowerCase();
    const kw = ROLE_WORDS.find(r => new RegExp(`\\b${r}\\b`).test(lw));
    if (kw) {
      const seg = w.match(new RegExp(`((?:[\\wäöüßÀ-ÿ&/-]+\\s){0,3}${kw}(?:\\s[\\wäöüßÀ-ÿ&/-]+){0,3})`, 'i'));
      if (seg) return trimRole(seg[1].replace(/^(es|is|the|el|la|ist|der|die|a|an|una|un)\s+/i, ''));
    }
  }
  return '';
}

function nameFromText(text) {
  const m = text.match(/(?:se llama|me llamo|nombre(?: es)?|contacto(?: es)?|name is|his name is|her name is|this is|heißt|ich bin|soy|he hablado con|hablado con|met|spoke with|con)\s+([A-ZÀ-Ýa-zà-ÿäöüß'-]+(?:\s+[A-ZÀ-Ýa-zà-ÿäöüß'-]+){0,2})/i);
  let cand = m ? m[1] : null;
  if (!cand) {
    const caps = text.match(/\b([A-ZÀ-Ý][a-zà-ÿäöüß'-]+)\s+([A-ZÀ-Ý][a-zà-ÿäöüß'-]+)\b/);
    cand = caps ? caps[0] : null;
  }
  if (!cand) return { firstName: '', lastName: '' };
  const parts = cand.split(/\s+/).filter(p => !/^(de|del|la|el|y|und|and|von|van|es|is|ist)$/i.test(p) || p === cand.split(/\s+/)[1]);
  const words = parts.filter(p => !ROLE_WORDS.includes(p.toLowerCase())).slice(0, 3).map(capName);
  return { firstName: words[0] || '', lastName: words.slice(1).join(' ') };
}

// Voice: "Markus Stein, Leiter Key Account Großhandel de Hanse Feinkost, correo markus punto stein arroba hanse-feinkost punto de, teléfono más 49 40 5550 1234"
export function contactFromSpeech(text, companies = []) {
  const t = clean(text);
  const email = (t.match(EMAIL_RE) || [])[0] || spokenEmail(t) || '';
  const phone = findPhone(t) || '';
  const comp = matchCompany(t, companies);
  let companyName = comp ? comp.name : '';
  if (!companyName) {
    const m = t.match(/(?:de la empresa|empresa|de|at|bei|from|von|company)\s+([A-ZÀ-Ý][\wÀ-ÿäöüß&.\- ]{2,40}?)(?=[,.;]|\s+(?:correo|email|mail|tel|tel[eé]fono|phone|m[oó]vil|y|and|und)\b|$)/);
    if (m && !ROLE_WORDS.includes(m[1].toLowerCase())) companyName = clean(m[1]);
  }
  if (!companyName && email) companyName = companyFromDomain(email);
  const { firstName, lastName } = nameFromText(t);
  return { firstName, lastName, role: roleFromText(t), companyName, companyId: comp ? comp.id : '', email, phone, website: '' };
}

export function companyFromDomain(email) {
  const d = (email.split('@')[1] || '').split('.')[0];
  if (!d || /^(gmail|hotmail|outlook|yahoo|gmx|web|icloud|live|t-online)$/i.test(d)) return '';
  return cap(d.replace(/[-_]/g, ' '));
}

// ---------- OCR: Tesseract result lines (text + bbox) -> contact fields ----------
// No fixed layout: every line is cleaned and scored for each field, and the fields
// cross-check each other (email <-> name, email/web domain <-> company). Runs offline.

const fold = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss');
const letters = s => fold(s).replace(/[^a-z0-9]/g, '');
const LABEL_RE = /^(?:t|tel|t[eé]l|tlf|telf|tfno|tel[eé]fono|phone|ph|fon|telefon|m|mob|mobil|mobile|m[oó]vil|handy|cell|d|direct|e|email|e-mail|mail|correo|w|web|website|f|fax)\s*[:.]?\s+/i;
const PHONE_LABEL = /^(?:t|tel|t[eé]l|tlf|telf|tfno|tel[eé]fono|phone|ph|fon|telefon|m|mob|mobil|mobile|m[oó]vil|handy|cell|d|direct)\b/i;
const MOBILE_LABEL = /^(?:m|mob|mobil|mobile|m[oó]vil|handy|cell)\b/i;
const CARD_COMPANY_WORDS = /\b(solutions?|services?|consulting|systems?|technolog(y|ies)|software|labs?|partners|holding|international|distribuci[oó]n|alimentaci[oó]n|bebidas|getr[aä]nke|lebensmittel|handel|vertrieb)\b/i;

// Strip OCR debris at both ends of a line ("| Rafael Fernández 3" -> "Rafael Fernández").
function ocrClean(s) {
  const w = clean(String(s || '').replace(/[|«»_~`^"“”\[\]{}<>]+/g, ' ')).split(' ').filter(Boolean);
  const junk = x => !/[A-Za-zÀ-ÿ0-9@]/.test(x) || /^[=\-–—•·:;,.'*+]+$/.test(x);
  while (w.length && junk(w[0])) w.shift();
  while (w.length && junk(w[w.length - 1])) w.pop();
  // lone digit or lone lowercase letter stuck to the end of a word-only line
  if (w.length > 2 && /^[0-9a-z]$/.test(w[w.length - 1]) && !/\d/.test(w.slice(0, -1).join(''))) w.pop();
  return w.join(' ');
}

function findWebsite(L) {
  for (const l of L) {
    const s = l.text.toLowerCase().replace(/\s*\.\s*/g, '.').replace(/\bw{2,}\s+(?=[a-z0-9-]+\.[a-z]{2,})/, 'www.');
    const m = s.match(/(?:https?:\/\/)?[a-z]*w{2,}\.([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})/) ||
      (/^(?:w|web|website)\s*[:.]?\s+/i.test(l.text) && s.match(/([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})/));
    if (m && !s.includes('@')) return 'www.' + m[1];
  }
  return '';
}

function findEmail(L, webDomain) {
  for (const l of L) { const m = l.text.match(EMAIL_RE); if (m) return m[0].replace(/[,;.]$/, '').toLowerCase(); }
  for (const l of L) {
    let s = l.text.replace(LABEL_RE, '').replace(/\s*\.\s*/g, '.').replace(/\s*@\s*/g, '@')
      .replace(/\s*\((?:at|a)\)\s*|\s+(?:at|arroba)\s+/gi, '@');
    let m = s.match(EMAIL_RE); if (m) return m[0].replace(/[,;.]$/, '').toLowerCase();
    // "@" lost as a space: "lucia.martin bebidasdelnorte.es"
    const two = s.match(/^([a-z0-9._%+-]{2,})\s+((?:[a-z0-9-]+\.)+[a-z]{2,})$/i);
    if (two && !/^w{2,}/i.test(two[2]) && (!webDomain || two[2].toLowerCase() === webDomain || /^e(mail|-mail)?\b|^correo|^mail/i.test(l.text) || /[._]/.test(two[1]))) return (two[1] + '@' + two[2]).toLowerCase();
    // "@" misread (Q, O, 0, ©, &, a): repair it in front of the card's own web domain, or in front of any domain
    for (const tok of s.split(/\s+/)) {
      if (tok.includes('@') || !/\.[a-z]{2,}$/i.test(tok)) continue;
      if (webDomain) {
        const i = tok.toLowerCase().lastIndexOf(webDomain);
        if (i > 1) { const cand = tok.slice(0, i - 1) + '@' + tok.slice(i); if (EMAIL_RE.test(cand)) return cand.toLowerCase(); }
      }
      const r = tok.replace(/^([a-z0-9._%+-]{2,}?)[Q©®&@](?=[a-z0-9-]+\.[a-z]{2,})/, '$1@');
      if (r !== tok && EMAIL_RE.test(r)) return r.toLowerCase();
    }
  }
  return '';
}

function digitsFix(s) {
  // inside a phone, O/o -> 0, l/I -> 1 (common OCR swaps)
  return s.replace(/(?<=[\d\s()+./-])[Oo](?=[\d\s()./-]|$)|^[Oo](?=\d)/g, '0').replace(/(?<=\d)[lI](?=\d)/g, '1');
}

function findPhones(L) {
  const out = [];
  for (const l of L) {
    if (EMAIL_RE.test(l.text) || /@/.test(l.text)) continue;
    const labelled = PHONE_LABEL.test(l.text);
    const s = digitsFix(l.text.replace(LABEL_RE, ''));
    const m = s.match(PHONE_RE);
    if (!m) continue;
    const p = formatPhone(m[1]);
    const n = p.replace(/\D/g, '').length;
    if (n < 7 || n > 15) continue;
    if (/^\d{5}$/.test(p) || (/\b(str|straße|strasse|calle|avda|avenida|road|street|plz|cp)\b/i.test(l.text) && !labelled)) continue;
    out.push({ p, mobile: MOBILE_LABEL.test(l.text) || /^(\+?34)?[67]\d{8}$|^(\+?49)?1[5-7]\d{8,9}$/.test(p.replace(/^\+/, '')), labelled, fax: /^(f|fax)\b/i.test(l.text) });
  }
  const ok = out.filter(x => !x.fax);
  return (ok.find(x => x.mobile) || ok.find(x => x.labelled) || ok[0] || {}).p || '';
}

// Words of a line that spell the email/web domain ("UVE Solutions" <-> uvesolutions.com).
function domainSpan(text, core) {
  if (!core || core.length < 3) return '';
  const w = text.split(' ');
  for (let i = 0; i < w.length; i++) {
    let acc = '';
    for (let j = i; j < Math.min(w.length, i + 5); j++) {
      acc += letters(w[j]);
      if (acc === core) return w.slice(i, j + 1).join(' ');
      if (!core.startsWith(acc)) break;
    }
  }
  return '';
}

// Runs of 2 to 4 name-shaped words inside a line (handles "Dr. Anna-Lena von Berg", "RAFAEL FERNÁNDEZ").
function nameRuns(text) {
  const W = "(?=\\S{2})[A-ZÀ-Ý][a-zà-ÿäöüß]*(?:['’-][A-ZÀ-Ýa-zà-ÿ][a-zà-ÿäöüß]+)*|[A-ZÀ-ÝÄÖÜ'’-]{2,}";
  const re = new RegExp(`(?:^|\\s)((?:${W})(?:\\s+(?:(?:von|van|de|del|der|la|las|los|y|da|di|du|le)\\s+)*(?:${W})){1,3})(?=\\s|$)`, 'g');
  const res = [];
  for (const m of text.replace(/^(dr|prof|mr|mrs|ms|sr|sra|d|dña|herr|frau)\.?\s+/i, '').matchAll(re)) res.push(m[1]);
  return res;
}

export function contactFromCard(lines, companies = []) {
  const L = lines.map(l => ({ text: ocrClean(l.text), h: l.bbox ? l.bbox.y1 - l.bbox.y0 : 0, conf: l.conf || 0 }))
    .filter(l => l.text.length > 1);
  const maxH = Math.max(1, ...L.map(l => l.h));
  const full = L.map(l => l.text).join('\n');

  const website = findWebsite(L);
  const webDomain = website.replace(/^www\./, '');
  const email = findEmail(L, webDomain);
  const phone = findPhones(L);
  const domCore = letters(((email.split('@')[1] || webDomain).split('.')[0]) || '');
  const generic = /^(gmail|hotmail|outlook|yahoo|gmx|web|icloud|live|tonline|msn|aol|protonmail)$/.test(domCore);

  // company: fair list first, then the line that spells the domain, then a line with a company suffix
  const comp = matchCompany(full, companies);
  let companyName = comp ? comp.name : '';
  let compText = '';
  if (!generic) for (const l of L) { const s = domainSpan(l.text, domCore); if (s) { compText = s; break; } }
  const compLine = L.find(l => (COMPANY_SUFFIX.test(l.text) || CARD_COMPANY_WORDS.test(l.text)) && !EMAIL_RE.test(l.text) && !/www\.|@|\d{4,}/i.test(l.text));
  if (!companyName) companyName = compText || (compLine ? compLine.text : '') || (email && !generic ? companyFromDomain(email) : '');

  const isRole = t => ROLE_WORDS.some(w => new RegExp(`\\b${w}\\b`, 'i').test(t));
  const roleLine = L.find(l => isRole(l.text) && !/@|www\./i.test(l.text) && !PHONE_RE.test(l.text) && l !== compLine);

  // name: score every name-shaped run
  const local = fold(email.split('@')[0] || '').split(/[._-]+/).filter(x => x.length > 1);
  const compKey = letters(companyName);
  let best = null;
  for (const l of L) {
    if (/@|www\.|https?:/i.test(l.text) || NAME_STOP.test(l.text) || COMPANY_SUFFIX.test(l.text)) continue;
    for (const run of nameRuns(l.text)) {
      const key = letters(run);
      if (!key || (compKey && (compKey.includes(key) || key.includes(compKey))) || (compText && letters(compText) === key)) continue;
      if (isRole(run) || CARD_COMPANY_WORDS.test(run)) continue;
      const toks = run.split(/\s+/).map(fold);
      let score = (l.h / maxH) * 3 + (l.conf / 100);
      const hits = local.filter(p => toks.some(t => t === p || (p.length >= 3 && (t.startsWith(p) || p.startsWith(t))))).length;
      score += hits * 4;
      if (local.length === 1 && local[0].length >= 4 && toks.some(t => local[0].includes(t) && t.length >= 3)) score += 3;
      if (run === run.toUpperCase() && !hits) score -= 1;
      if (!best || score > best.score) best = { run, score };
    }
  }
  let nameText = best ? best.run : '';
  if (!nameText && local.length >= 2) nameText = local.map(capName).join(' ');
  if (nameText === nameText.toUpperCase()) nameText = capName(nameText);
  const np = nameText.split(/\s+/).filter(Boolean);
  // particles stay with the surname: "Anna von Berg" -> Anna / von Berg
  return {
    firstName: np[0] || '', lastName: np.slice(1).join(' '),
    role: roleLine ? roleLine.text.replace(LABEL_RE, '') : '', companyName, companyId: comp ? comp.id : '',
    email, phone, website
  };
}

// Visit note: free speech -> result, interest, next step
export function visitFromSpeech(text) {
  const t = clean(text);
  const lt = t.toLowerCase();
  let result = '';
  if (/(reuni[oó]n|meeting|termin|demo)\b.*(cerrad|agend|fijad|booked|set|vereinbart|confirm)|(cerramos|agendamos|tenemos) (una )?(reuni[oó]n|demo)/.test(lt)) result = 'Reunión';
  else if (/(volver|vuelvo|repesca|come back|later|später|wiederkommen)/.test(lt)) result = 'Volver';
  else if (/(no (es )?target|no encaja|no interesa|not a fit|kein interesse)/.test(lt)) result = 'No target';
  else if (/(tarjeta|card|visitenkarte)/.test(lt)) result = 'Tarjeta';
  let interest = '';
  if (/(inter[eé]s alto|muy interesad|high interest|very interested|sehr interessiert|mucho inter[eé]s)/.test(lt)) interest = 'Alto';
  else if (/(inter[eé]s bajo|poco inter[eé]s|low interest|wenig interesse|no interesad)/.test(lt)) interest = 'Bajo';
  else if (/(inter[eé]s medio|algo de inter[eé]s|some interest|medium)/.test(lt)) interest = 'Medio';
  const ns = t.match(/(?:siguiente paso|pr[oó]ximo paso|next step|n[aä]chster schritt|quedamos en|we agreed to|follow ?up)\s*(?:es|is|ist|:)?\s*([^.]+)/i);
  return { result, interest, nextStep: ns ? clean(ns[1]) : '' };
}
