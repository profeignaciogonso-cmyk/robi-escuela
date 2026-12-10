/**
 * ROBI ESCUELA · Conector para Google Sheets
 * ------------------------------------------------------------
 * Este código convierte su planilla de Google en el "buzón" de Robi:
 *  - recibe los resultados de sus estudiantes (llegan solos a la hoja "Resultados");
 *  - guarda sus actividades (hoja "Actividades");
 *  - guarda sus cursos y los temas sugeridos para practicar en casa (hoja "Cursos");
 *  - guarda los dibujos y fotos de los estudiantes en una carpeta de su Google Drive;
 *  - muestra en vivo quién está respondiendo;
 *  - hace de puente seguro con Gemini: su clave de IA queda aquí,
 *    nunca en los dispositivos de los estudiantes.
 *
 * CÓMO INSTALARLO (una sola vez):
 *  1. Complete las 2 claves de abajo (CLAVE_GEMINI y CLAVE_DOCENTE).
 *  2. Guarde (ícono de disquete).
 *  3. Implementar > Nueva implementación > Tipo: Aplicación web.
 *     - Ejecutar como: Yo
 *     - Quién tiene acceso: Cualquier usuario
 *  4. Autorice los permisos y copie la "URL de la aplicación web".
 *  5. Pegue esa URL y su CLAVE_DOCENTE en Robi Escuela > Ajustes.
 */

// ====== COMPLETE ESTO ======
const CLAVE_GEMINI  = 'PEGUE_AQUI_SU_CLAVE_DE_GEMINI'; // https://aistudio.google.com/apikey
const CLAVE_DOCENTE = 'invente-una-clave-secreta';     // solo usted la conoce: protege los resultados
// ===========================

// Opcional
const MODELO_TEXTO  = 'gemini-flash-lite-latest';
const MODELO_IMAGEN = 'gemini-3.1-flash-image';
const MODELO_VOZ    = 'gemini-2.5-flash-preview-tts'; // voz natural para criollo haitiano
const PERMITIR_IMAGENES = true;
const MAX_IA_POR_10_MIN = 600; // límite de seguridad para que nadie abuse de su clave

// Ingreso con correo (modo central): los profesores entran con su correo y un código,
// y este script les crea su propia planilla en su Drive, compartida con ellos.
const DOMINIOS_PERMITIDOS = ''; // ej. 'blestgana.cl' para aceptar solo correos del colegio; vacío = cualquier correo
const LIMITE_IA_PROFESOR_DIA = 2000; // consultas de IA por profesor al día (se puede cambiar en el panel de administración)

// Respaldos gratuitos (opcionales): si Gemini se agota, Robi usa el siguiente que tenga clave.
// Solo para texto (preguntas, actividades, retroalimentación). Imágenes y voz siguen con Gemini.
const CLAVE_GROQ     = 'PEGUE_AQUI_SU_CLAVE_DE_GROQ';     // https://console.groq.com/keys
const CLAVE_CEREBRAS = 'PEGUE_AQUI_SU_CLAVE_DE_CEREBRAS'; // https://cloud.cerebras.ai  (API Keys)
const CLAVE_MISTRAL  = 'PEGUE_AQUI_SU_CLAVE_DE_MISTRAL';  // https://console.mistral.ai/api-keys
const RESPALDOS = [
  { nombre: 'Groq',     url: 'https://api.groq.com/openai/v1/chat/completions', clave: CLAVE_GROQ,     modelo: 'llama-3.3-70b-versatile' },
  { nombre: 'Cerebras', url: 'https://api.cerebras.ai/v1/chat/completions',     clave: CLAVE_CEREBRAS, modelo: 'gpt-oss-120b' },
  { nombre: 'Mistral',  url: 'https://api.mistral.ai/v1/chat/completions',      clave: CLAVE_MISTRAL,  modelo: 'mistral-small-latest' }
];

const REGLAS_IA = 'Eres Robi, un asistente educativo para estudiantes de un colegio de Chile (desde prekínder hasta 4.º medio). ' +
  'Responde siempre en español de Chile, con lenguaje respetuoso y apropiado para niños y adolescentes. ' +
  'Nunca pidas ni guardes datos personales. Si te piden algo inapropiado o ajeno a lo escolar, redirige con amabilidad a la actividad.\n\n';

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'ping') return out_({ ok: true, app: 'robi-escuela', v: 1, ia: CLAVE_GEMINI.indexOf('PEGUE') !== 0 || RESPALDOS.some(R => R.clave.indexOf('PEGUE') !== 0), imagenes: PERMITIR_IMAGENES, v2: true, central: true });
  if (p.action === 'course') { ssDe_('cur', p.id); const c = leerCursos_().find(x => x.id === p.id); return out_(c ? { ok: true, course: { id: c.id, name: c.name, level: c.level, topics: c.topics || [] } } : { ok: false, error: 'no encontrado' }); }
  if (p.action === 'activity') { ssDe_('act', p.id); const a = leerActividades_().find(x => x.id === p.id); return out_(a ? { ok: true, activity: a } : { ok: false, error: 'no encontrada' }); }
  if (!claveOk_(p.key)) return out_({ ok: false, error: 'clave' });
  if (p.action === 'results') return out_({ ok: true, rows: leerResultados_(p.activity) });
  if (p.action === 'activities') return out_({ ok: true, rows: leerActividades_() });
  if (p.action === 'courses') return out_({ ok: true, rows: leerCursos_() });
  if (p.action === 'live') return out_({ ok: true, rows: leerVivo_(p.activity) });
  return out_({ ok: false, error: 'accion' });
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'json' }); }
  try {
    switch (b.action) {
      case 'result': return out_(guardarResultado_(b));
      case 'ai': return out_(ia_(b));
      case 'image': return out_(imagen_(b));
      case 'progress': return out_(progreso_(b));
      case 'tts': return out_(voz_(b));
      case 'whoami': return out_(quienSoy_(b));
      case 'prefs': return out_(guardarPrefs_(b));
      case 'logoutAll': return out_(cerrarTodas_(b));
      case 'libList': return out_(bibLista_(b));
      case 'libPublish': return out_(bibPublicar_(b));
      case 'libRemove': return out_(bibQuitar_(b));
      case 'shareCourse': return out_(compartirCurso_(b));
      case 'unshareCourse': return out_(dejarCompartir_(b));
      case 'sharedCourses': return out_(cursosCompartidos_(b));
      case 'sharedResults': return out_(resultadosCompartidos_(b));
      case 'migrar': return out_(migrar_(b));
      case 'adminList': return out_(adminLista_(b));
      case 'adminSet': return out_(adminAjustes_(b));
      case 'adminBlock': return out_(adminBloquear_(b));
      case 'adminLogoutAll': return out_(adminCerrar_(b));
      case 'login': return out_(enviarCodigo_(b));
      case 'verify': return out_(verificarCodigo_(b));
      case 'logout': if (String(b.key || '').indexOf('t-') === 0) props_().deleteProperty('tok:' + b.key); return out_({ ok: true });
      case 'setKey': if (!b.key || String(b.key) !== claveDocente_()) return out_({ ok: false, error: 'clave' }); return out_(cambiarClave_(b.newKey));
      case 'saveCourse': if (!claveOk_(b.key)) return out_({ ok: false, error: 'clave' }); return out_(guardarCurso_(b.course));
      case 'saveActivity': if (!claveOk_(b.key)) return out_({ ok: false, error: 'clave' }); return out_(guardarActividad_(b.activity));
      case 'grade': if (!claveOk_(b.key)) return out_({ ok: false, error: 'clave' }); return out_(calificar_(b));
    }
    return out_({ ok: false, error: 'accion' });
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  }
}

function claveDocente_() { return PropertiesService.getScriptProperties().getProperty('CLAVE_DOCENTE_APP') || CLAVE_DOCENTE; }
let SS_ = null; // planilla en uso: la del profesor que ingresó con correo, o esta misma
function props_() { return PropertiesService.getScriptProperties(); }
function abrirSS_(id) { try { return SpreadsheetApp.openById(id); } catch (e) { return null; } }
function claveOk_(k) {
  if (!k) return false; k = String(k);
  if (k === claveDocente_()) { SS_ = null; return true; }
  if (k.indexOf('t-') === 0) {
    const email = props_().getProperty('tok:' + k); if (!email) return false;
    if (meta_(email).blocked) return false;
    const id = props_().getProperty('prof:' + email); const ss = id && abrirSS_(id);
    if (!ss) return false; SS_ = ss; return true;
  }
  return false;
}
function ssDe_(tipo, id) { const sid = id && props_().getProperty(tipo + ':' + id); SS_ = sid ? abrirSS_(sid) : null; }
function enviarCodigo_(b) {
  const email = String(b.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'correo' };
  const dominios = props_().getProperty('dominios') !== null ? props_().getProperty('dominios') : DOMINIOS_PERMITIDOS;
  if (meta_(email).blocked) return { ok: false, error: 'bloqueado' };
  if (dominios) {
    const dom = email.split('@')[1];
    if (dominios.split(',').map(s => s.trim().toLowerCase()).indexOf(dom) < 0) return { ok: false, error: 'dominio' };
  }
  const c = CacheService.getScriptCache();
  const n = Number(c.get('envios-' + email) || 0); if (n >= 5) return { ok: false, error: 'muchos' };
  c.put('envios-' + email, String(n + 1), 3600);
  const codigo = String(Math.floor(100000 + Math.random() * 900000));
  c.put('cod-' + email, codigo, 600); c.put('int-' + email, '0', 600);
  MailApp.sendEmail({ to: email, name: 'Robi Escuela', subject: 'Su código para Robi Escuela: ' + codigo,
    body: 'Hola:\n\nSu código para entrar a Robi Escuela es: ' + codigo + '\n\nVence en 10 minutos. Si usted no lo pidió, puede ignorar este correo.\n\nRobi Escuela' });
  return { ok: true };
}
function verificarCodigo_(b) {
  const email = String(b.email || '').trim().toLowerCase();
  const c = CacheService.getScriptCache();
  const intentos = Number(c.get('int-' + email) || 0); if (intentos >= 5) return { ok: false, error: 'muchos' };
  c.put('int-' + email, String(intentos + 1), 600);
  const cod = c.get('cod-' + email);
  if (!cod || cod !== String(b.code || '').trim()) return { ok: false, error: 'codigo' };
  c.remove('cod-' + email);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    let id = props_().getProperty('prof:' + email); let ss = id && abrirSS_(id); let nueva = false;
    if (!ss) {
      ss = SpreadsheetApp.create('Robi Escuela - ' + email); id = ss.getId(); nueva = true;
      const f = DriveApp.getFileById(id);
      const it = DriveApp.getFoldersByName('Robi Escuela - Profesores');
      f.moveTo(it.hasNext() ? it.next() : DriveApp.createFolder('Robi Escuela - Profesores'));
      try { f.addEditor(email); } catch (e) {}
      SS_ = ss; hoja_('Resultados', ENC_RES); hoja_('Actividades', ENC_ACT); hoja_('Cursos', ENC_CUR);
      const h1 = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1'); if (h1) ss.deleteSheet(h1);
      props_().setProperty('prof:' + email, id);
      props_().setProperty('sse:' + id, email);
    }
    const m = meta_(email); if (!m.created) m.created = new Date().toISOString(); m.lastLogin = new Date().toISOString(); setMeta_(email, m);
    const token = 't-' + Utilities.getUuid().replace(/-/g, '');
    props_().setProperty('tok:' + token, email);
    return { ok: true, token: token, email: email, sheetUrl: ss.getUrl(), nueva: nueva };
  } finally { lock.releaseLock(); }
}
function cambiarClave_(nueva) {
  nueva = String(nueva || '');
  if (nueva.length < 8) return { ok: false, error: 'corta' };
  PropertiesService.getScriptProperties().setProperty('CLAVE_DOCENTE_APP', nueva);
  return { ok: true };
}

function voz_(b) {
  if (!limite_()) return { ok: false, error: 'limite' };
  const u = usoIA_(b); if (u) return u;
  const texto = String(b.text || '').slice(0, 600);
  const c = CacheService.getScriptCache(), k = 'voz-' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, (b.lang || '') + texto));
  const guardado = c.get(k); if (guardado) return JSON.parse(guardado);
  const idioma = { ht: 'criollo haitiano (kreyòl ayisyen)', fr: 'francés', en: 'inglés', pt: 'portugués' }[b.lang] || 'español de Chile';
  const j = gemini_(MODELO_VOZ, { contents: [{ parts: [{ text: 'Lee en ' + idioma + ', con voz cálida, clara y pausada para un niño: ' + texto }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } } });
  const parts = (((j.candidates || [])[0] || {}).content || {}).parts || [];
  const a = parts.find(p => p.inlineData || p.inline_data);
  if (!a) return { ok: false, error: 'sin audio' };
  const d = a.inlineData || a.inline_data;
  const r = { ok: true, audio: d.data, mime: d.mimeType || d.mime_type || 'audio/L16;rate=24000' };
  try { if (d.data.length < 90000) c.put(k, JSON.stringify(r), 21600); } catch (e) {}
  return r;
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function hoja_(nombre, encabezados) {
  const ss = SS_ || SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(nombre);
  if (!h) { h = ss.insertSheet(nombre); h.appendRow(encabezados); h.setFrozenRows(1); h.getRange(1, 1, 1, encabezados.length).setFontWeight('bold'); }
  return h;
}

const ENC_RES = ['Fecha', 'ID sesión', 'ID actividad', 'Actividad', 'Asignatura', 'Curso', 'Modo', 'Código estudiante', 'Perfil de apoyo', 'Con apoderado', 'Preguntas respondidas', 'Puntaje docente', 'Revisado', 'Comentario docente', 'Datos (no editar)'];
const ENC_ACT = ['Fecha', 'ID actividad', 'Título', 'Asignatura', 'Curso', 'Modo', 'Datos (no editar)'];
const ENC_CUR = ['Fecha', 'ID curso', 'Nombre', 'Nivel', 'Estudiantes', 'Temas para la casa', 'Datos (no editar)'];

function guardarResultado_(b) {
  const r = b.result || {};
  ssDe_('act', r.activityId);
  (r.items || []).forEach((it, i) => { if (it.image && /^data:image\//.test(it.image)) { try { it.imageUrl = guardarImagen_(it.image, (r.code || 'est') + '-' + (r.title || 'actividad') + '-p' + (i + 1)); } catch (e) { it.imageUrl = ''; } delete it.image; } });
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const h = hoja_('Resultados', ENC_RES);
    const ids = h.getLastRow() > 1 ? h.getRange(2, 2, h.getLastRow() - 1, 1).getValues().map(x => x[0]) : [];
    if (ids.indexOf(r.sessionId) >= 0) return { ok: true, dup: true };
    const datos = JSON.stringify(r).slice(0, 49000);
    h.appendRow([new Date(), r.sessionId || '', r.activityId || '', r.title || '', r.subject || '', r.level || '', r.mode || '',
      String(r.code || '').slice(0, 20), r.profile || '', r.withParent ? 'Sí' : 'No', (r.items || []).filter(i => i.answer).length, '', 'No', '', datos]);
  } finally { lock.releaseLock(); }
  try { avisoCursoCompleto_(r.activityId); } catch (e) {}
  return { ok: true };
}

function leerResultados_(actividad) {
  const h = hoja_('Resultados', ENC_RES);
  if (h.getLastRow() < 2) return [];
  const v = h.getRange(2, 1, h.getLastRow() - 1, ENC_RES.length).getValues();
  return v.filter(x => !actividad || x[2] === actividad).map(x => {
    let d = {}; try { d = JSON.parse(x[14]); } catch (e) {}
    return { date: x[0], sessionId: x[1], score: x[11], reviewed: x[12] === 'Sí', comment: x[13], data: d };
  });
}

function guardarActividad_(a) {
  if (SS_ && a && a.id) props_().setProperty('act:' + a.id, SS_.getId());
  if (a && a.id) props_().setProperty('acte:' + a.id, SS_ ? (props_().getProperty('sse:' + SS_.getId()) || '') : 'admin');
  const h = hoja_('Actividades', ENC_ACT);
  const datos = JSON.stringify(a).slice(0, 49000);
  const n = h.getLastRow();
  if (n > 1) {
    const ids = h.getRange(2, 2, n - 1, 1).getValues().map(x => x[0]);
    const i = ids.indexOf(a.id);
    if (i >= 0) { h.getRange(i + 2, 1, 1, ENC_ACT.length).setValues([[new Date(), a.id, a.title, a.subject, a.level, a.mode, datos]]); return { ok: true, updated: true }; }
  }
  h.appendRow([new Date(), a.id, a.title, a.subject, a.level, a.mode, datos]);
  return { ok: true };
}

function leerActividades_() {
  const h = hoja_('Actividades', ENC_ACT);
  if (h.getLastRow() < 2) return [];
  return h.getRange(2, 1, h.getLastRow() - 1, ENC_ACT.length).getValues().map(x => { try { return JSON.parse(x[6]); } catch (e) { return null; } }).filter(Boolean);
}

function guardarImagen_(dataUrl, nombre) {
  const m = dataUrl.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!m) return '';
  const it = DriveApp.getFoldersByName('Robi Escuela - imágenes');
  const carpeta = it.hasNext() ? it.next() : DriveApp.createFolder('Robi Escuela - imágenes');
  const ext = m[1].indexOf('png') >= 0 ? '.png' : '.jpg';
  const f = carpeta.createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], String(nombre).replace(/[^\wáéíóúñ -]+/gi, '_').slice(0, 80) + ext));
  return f.getUrl();
}

function guardarCurso_(c) {
  if (SS_ && c && c.id) props_().setProperty('cur:' + c.id, SS_.getId());
  const h = hoja_('Cursos', ENC_CUR);
  const fila = [new Date(), c.id, c.name, c.level, (c.students || []).length, (c.topics || []).join(' | '), JSON.stringify(c).slice(0, 49000)];
  const n = h.getLastRow();
  if (n > 1) {
    const ids = h.getRange(2, 2, n - 1, 1).getValues().map(x => x[0]);
    const i = ids.indexOf(c.id);
    if (i >= 0) { h.getRange(i + 2, 1, 1, ENC_CUR.length).setValues([fila]); return { ok: true, updated: true }; }
  }
  h.appendRow(fila);
  return { ok: true };
}

function leerCursos_() {
  const h = hoja_('Cursos', ENC_CUR);
  if (h.getLastRow() < 2) return [];
  return h.getRange(2, 1, h.getLastRow() - 1, ENC_CUR.length).getValues().map(x => { try { return JSON.parse(x[6]); } catch (e) { return null; } }).filter(Boolean);
}

function progreso_(b) {
  const p = b.progress || {};
  if (!p.activityId || !p.sessionId) return { ok: false };
  const c = CacheService.getScriptCache(), k = 'vivo-' + p.activityId;
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    let m = {}; try { m = JSON.parse(c.get(k) || '{}'); } catch (e) {}
    m[p.sessionId] = { code: String(p.code || '').slice(0, 20), done: p.done || 0, total: p.total || 0, hints: p.hints || 0, status: p.status || 'respondiendo', t: Date.now() };
    const keys = Object.keys(m); if (keys.length > 120) keys.sort((a, b) => m[a].t - m[b].t).slice(0, keys.length - 120).forEach(x => delete m[x]);
    c.put(k, JSON.stringify(m), 21600);
  } finally { lock.releaseLock(); }
  return { ok: true };
}

function leerVivo_(actividad) {
  let m = {}; try { m = JSON.parse(CacheService.getScriptCache().get('vivo-' + actividad) || '{}'); } catch (e) {}
  return Object.keys(m).map(k => Object.assign({ sessionId: k }, m[k]));
}

function calificar_(b) {
  const h = hoja_('Resultados', ENC_RES);
  const n = h.getLastRow(); if (n < 2) return { ok: false, error: 'vacio' };
  const ids = h.getRange(2, 2, n - 1, 1).getValues().map(x => x[0]);
  const i = ids.indexOf(b.sessionId); if (i < 0) return { ok: false, error: 'no encontrada' };
  h.getRange(i + 2, 12, 1, 3).setValues([[b.score == null ? '' : b.score, b.reviewed ? 'Sí' : 'No', String(b.comment || '').slice(0, 2000)]]);
  if (b.levels) {
    let d = {}; try { d = JSON.parse(h.getRange(i + 2, 15).getValue()); } catch (e) {}
    d.levels = b.levels; h.getRange(i + 2, 15).setValue(JSON.stringify(d).slice(0, 49000));
  }
  return { ok: true };
}

function limite_() {
  const c = CacheService.getScriptCache();
  const k = 'ia-' + Math.floor(Date.now() / 600000);
  const n = Number(c.get(k) || 0) + 1; c.put(k, String(n), 700);
  return n <= MAX_IA_POR_10_MIN;
}

function gemini_(modelo, cuerpo) {
  if (CLAVE_GEMINI.indexOf('PEGUE') === 0) throw new Error('Falta la clave de Gemini en el script');
  let r;
  for (let i = 0; i < 3; i++) {
    r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modelo + ':generateContent', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'x-goog-api-key': CLAVE_GEMINI }, payload: JSON.stringify(cuerpo)
    });
    const code = r.getResponseCode();
    if (code !== 429 && code !== 500 && code !== 503) break;
    Utilities.sleep(1500 * (i + 1)); // Gemini ocupado o límite por minuto: esperar y reintentar
  }
  const j = JSON.parse(r.getContentText());
  if (r.getResponseCode() !== 200) throw new Error((j.error && j.error.message) || ('Gemini ' + r.getResponseCode()));
  return j;
}

function ia_(b) {
  if (!limite_()) return { ok: false, error: 'limite' };
  const u = usoIA_(b); if (u) return u;
  const partes = [{ text: REGLAS_IA + String(b.prompt || '').slice(0, 12000) }];
  (b.images || []).slice(0, 2).forEach(im => { const m = String(im || '').match(/^data:(image\/[a-z+]+);base64,(.+)$/); if (m) partes.push({ inlineData: { mimeType: m[1], data: m[2] } }); });
  const cuerpo = { contents: [{ role: 'user', parts: partes }],
    generationConfig: { temperature: 0.6 } };
  if (b.json) cuerpo.generationConfig.responseMimeType = 'application/json';
  const cache = CacheService.getScriptCache();
  let errGem = null;
  if (CLAVE_GEMINI.indexOf('PEGUE') !== 0 && !cache.get('gemini-agotado')) {
    try {
      const j = gemini_(MODELO_TEXTO, cuerpo);
      const t = (((j.candidates || [])[0] || {}).content || {}).parts || [];
      return { ok: true, text: t.map(p => p.text || '').join('') };
    } catch (e) {
      errGem = e;
      if (/quota|exhaust|429|rate/i.test(String(e.message))) cache.put('gemini-agotado', '1', 900); // 15 min sin intentar Gemini
    }
  }
  // Respaldos (solo texto: las fotos adjuntas no se envían a ellos)
  const texto = REGLAS_IA + String(b.prompt || '').slice(0, 12000) + (b.json ? '\n\nResponde solo con JSON válido.' : '');
  for (let i = 0; i < RESPALDOS.length; i++) {
    const R = RESPALDOS[i];
    if (!R.clave || R.clave.indexOf('PEGUE') === 0 || cache.get('agotado-' + R.nombre)) continue;
    try {
      const t = openaiCompat_(R, texto, !!b.json);
      if (t) return { ok: true, text: t, via: R.nombre };
    } catch (e) {
      if (/429|quota|rate|limit/i.test(String(e.message))) cache.put('agotado-' + R.nombre, '1', 600);
    }
  }
  if (errGem) throw errGem;
  if (CLAVE_GEMINI.indexOf('PEGUE') === 0 && !RESPALDOS.some(R => R.clave.indexOf('PEGUE') !== 0)) throw new Error('Falta la clave de Gemini en el script');
  return { ok: false, error: 'limite' }; // todos los servicios agotados por ahora
}

function openaiCompat_(R, texto, json) {
  const cuerpo = { model: R.modelo, temperature: 0.6, messages: [{ role: 'user', content: texto }] };
  if (json) cuerpo.response_format = { type: 'json_object' };
  const r = UrlFetchApp.fetch(R.url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + R.clave }, payload: JSON.stringify(cuerpo) });
  const code = r.getResponseCode();
  if (code !== 200) throw new Error(R.nombre + ' ' + code + ': ' + r.getContentText().slice(0, 200));
  const j = JSON.parse(r.getContentText());
  return String(((((j.choices || [])[0]) || {}).message || {}).content || '');
}

// Ejecute esta función desde el editor para comprobar qué servicios de IA responden.
function probarIA() {
  const out = [];
  try { gemini_(MODELO_TEXTO, { contents: [{ role: 'user', parts: [{ text: 'Di solo: ok' }] }] }); out.push('Gemini: OK'); } catch (e) { out.push('Gemini: ' + e.message); }
  RESPALDOS.forEach(R => {
    if (!R.clave || R.clave.indexOf('PEGUE') === 0) { out.push(R.nombre + ': sin clave'); return; }
    try { openaiCompat_(R, 'Di solo: ok', false); out.push(R.nombre + ': OK'); } catch (e) { out.push(R.nombre + ': ' + e.message); }
  });
  Logger.log(out.join('\n'));
  return out;
}

function imagen_(b) {
  if (!PERMITIR_IMAGENES) return { ok: false, error: 'imagenes desactivadas' };
  if (!limite_()) return { ok: false, error: 'limite' };
  const u = usoIA_(b); if (u) return u;
  const prompt = 'Ilustración educativa, clara y amigable, apta para niños, estilo dibujo plano, fondo claro, sin texto escrito, sin personas reales ni marcas: ' + String(b.prompt || '').slice(0, 600);
  const j = gemini_(MODELO_IMAGEN, { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['IMAGE'] } });
  const parts = (((j.candidates || [])[0] || {}).content || {}).parts || [];
  const img = parts.find(p => p.inlineData || p.inline_data);
  if (!img) return { ok: false, error: 'sin imagen' };
  const d = img.inlineData || img.inline_data;
  return { ok: true, image: 'data:' + (d.mimeType || d.mime_type || 'image/png') + ';base64,' + d.data };
}

// Ejecute esta función una vez desde el editor (botón «Ejecutar») para dar los permisos
// de correo, Drive y Hojas de cálculo que usa el ingreso con correo.
function autorizar() {
  MailApp.getRemainingDailyQuota(); DriveApp.getRootFolder(); SpreadsheetApp.getActiveSpreadsheet(); Session.getEffectiveUser().getEmail();
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'resumenSemanal'))
    ScriptApp.newTrigger('resumenSemanal').timeBased().onWeekDay(ScriptApp.WeekDay.FRIDAY).atHour(17).create();
}


// ================= Administración, biblioteca, cursos compartidos y correos =================
function meta_(email) { try { return JSON.parse(props_().getProperty('meta:' + email) || '{}'); } catch (e) { return {}; } }
function setMeta_(email, m) { props_().setProperty('meta:' + email, JSON.stringify(m)); }
function emailDeClave_(k) {
  if (!k) return '';
  k = String(k);
  if (k === claveDocente_()) return 'admin';
  if (k.indexOf('t-') === 0) return props_().getProperty('tok:' + k) || '';
  return '';
}
function duenoEmail_() { try { return String(Session.getEffectiveUser().getEmail() || '').toLowerCase(); } catch (e) { return ''; } }
function esAdmin_(k) { const e = emailDeClave_(k); return e === 'admin' || (!!e && e === duenoEmail_()); }
function hoy_() { return Utilities.formatDate(new Date(), 'America/Santiago', 'yyyy-MM-dd'); }
function limiteDia_() { const v = Number(props_().getProperty('limiteDia')); return v > 0 ? v : LIMITE_IA_PROFESOR_DIA; }
function usoIA_(b) {
  let email = b.tk ? emailDeClave_(b.tk) : '';
  if (!email && b.act) email = props_().getProperty('acte:' + b.act) || '';
  if (!email || email === 'admin' || email === duenoEmail_()) return null;
  if (meta_(email).blocked) return { ok: false, error: 'bloqueado' };
  const k = 'uso:' + hoy_() + ':' + email; const n = Number(props_().getProperty(k) || 0);
  if (n >= limiteDia_()) return { ok: false, error: 'limite_prof' };
  props_().setProperty(k, String(n + 1));
  return null;
}
function quienSoy_(b) {
  const email = emailDeClave_(b.key); if (!email) return { ok: false, error: 'clave' };
  const m = email === 'admin' ? {} : meta_(email);
  return { ok: true, email: email, admin: esAdmin_(b.key), prefs: { weekly: m.weekly !== false, notifyDone: m.notifyDone !== false }, usoHoy: Number(props_().getProperty('uso:' + hoy_() + ':' + email) || 0), limite: limiteDia_() };
}
function guardarPrefs_(b) {
  const email = emailDeClave_(b.key); if (!email || email === 'admin') return { ok: false, error: 'clave' };
  const m = meta_(email); if (b.weekly != null) m.weekly = !!b.weekly; if (b.notifyDone != null) m.notifyDone = !!b.notifyDone; setMeta_(email, m); return { ok: true };
}
function borrarTokens_(email) {
  const all = props_().getProperties(); let n = 0;
  Object.keys(all).forEach(k => { if (k.indexOf('tok:') === 0 && all[k] === email) { props_().deleteProperty(k); n++; } });
  return n;
}
function cerrarTodas_(b) { const email = emailDeClave_(b.key); if (!email || email === 'admin') return { ok: false, error: 'clave' }; return { ok: true, cerradas: borrarTokens_(email) }; }

// ----- biblioteca del colegio (en la planilla del administrador) -----
const ENC_BIB = ['Fecha', 'ID', 'Título', 'Asignatura', 'Nivel', 'Modo', 'OA', 'Autor', 'Datos (no editar)'];
function hojaBib_() { const prev = SS_; SS_ = null; const h = hoja_('Biblioteca', ENC_BIB); SS_ = prev; return h; }
function bibLista_(b) {
  if (!emailDeClave_(b.key)) return { ok: false, error: 'clave' };
  const h = hojaBib_(); if (h.getLastRow() < 2) return { ok: true, rows: [] };
  return { ok: true, rows: h.getRange(2, 1, h.getLastRow() - 1, ENC_BIB.length).getValues().map(x => { let d = null; try { d = JSON.parse(x[8]); } catch (e) {} return d && { date: x[0], id: x[1], author: x[7], activity: d }; }).filter(Boolean).reverse() };
}
function bibPublicar_(b) {
  const email = emailDeClave_(b.key); if (!email || (email !== 'admin' && meta_(email).blocked)) return { ok: false, error: 'clave' };
  const a = b.activity || {}; if (!a.id) return { ok: false, error: 'datos' };
  const autor = String(b.author || (email === 'admin' ? 'Administrador' : email)).slice(0, 80);
  const limpia = JSON.parse(JSON.stringify(a)); ['codes', 'codesText', 'courseId', 'course', 's', 'synced'].forEach(k => delete limpia[k]);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const h = hojaBib_(); const fila = [new Date(), 'bib-' + a.id, a.title || '', a.subject || '', a.level || '', a.mode || '', a.oa || '', autor, JSON.stringify(limpia).slice(0, 49000)];
    const n = h.getLastRow(); const ids = n > 1 ? h.getRange(2, 2, n - 1, 1).getValues().map(x => x[0]) : [];
    const i = ids.indexOf('bib-' + a.id);
    if (i >= 0) h.getRange(i + 2, 1, 1, ENC_BIB.length).setValues([fila]); else h.appendRow(fila);
    props_().setProperty('bibe:bib-' + a.id, email);
  } finally { lock.releaseLock(); }
  return { ok: true };
}
function bibQuitar_(b) {
  const email = emailDeClave_(b.key); if (!email) return { ok: false, error: 'clave' };
  const dueno = props_().getProperty('bibe:' + b.id);
  if (dueno !== email && !esAdmin_(b.key)) return { ok: false, error: 'permiso' };
  const h = hojaBib_(); const n = h.getLastRow(); if (n < 2) return { ok: false };
  const ids = h.getRange(2, 2, n - 1, 1).getValues().map(x => x[0]); const i = ids.indexOf(b.id);
  if (i >= 0) h.deleteRow(i + 2); return { ok: true };
}

// ----- cursos compartidos entre docentes -----
function compartidos_(email) { try { return JSON.parse(props_().getProperty('share:' + email) || '[]'); } catch (e) { return []; } }
function compartirCurso_(b) {
  const email = emailDeClave_(b.key); if (!email || !claveOk_(b.key)) return { ok: false, error: 'clave' };
  const invitado = String(b.email || '').trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(invitado)) return { ok: false, error: 'correo' };
  const ss = SS_ || SpreadsheetApp.getActiveSpreadsheet();
  const lista = compartidos_(invitado).filter(x => !(x.courseId === b.courseId && x.sheet === ss.getId()));
  lista.push({ courseId: b.courseId, sheet: ss.getId(), name: String(b.name || '').slice(0, 60), owner: email === 'admin' ? duenoEmail_() : email });
  props_().setProperty('share:' + invitado, JSON.stringify(lista));
  try { MailApp.sendEmail({ to: invitado, name: 'Robi Escuela', subject: 'Le compartieron el curso ' + (b.name || '') + ' en Robi Escuela',
    body: 'Hola:\n\n' + (email === 'admin' ? duenoEmail_() : email) + ' le compartió el curso «' + (b.name || '') + '» en Robi Escuela.\n\nEntre con este correo en «Soy profesor o profesora» y lo verá en la pestaña Seguimiento.\n\nRobi Escuela' }); } catch (e) {}
  return { ok: true };
}
function dejarCompartir_(b) {
  if (!claveOk_(b.key)) return { ok: false, error: 'clave' };
  const ss = SS_ || SpreadsheetApp.getActiveSpreadsheet(); const invitado = String(b.email || '').toLowerCase();
  props_().setProperty('share:' + invitado, JSON.stringify(compartidos_(invitado).filter(x => !(x.courseId === b.courseId && x.sheet === ss.getId()))));
  return { ok: true };
}
function cursosCompartidos_(b) {
  const email = emailDeClave_(b.key); if (!email || email === 'admin') return { ok: true, rows: [] };
  if (meta_(email).blocked) return { ok: false, error: 'clave' };
  const out = [];
  compartidos_(email).forEach(x => { const ss = abrirSS_(x.sheet); if (!ss) return; SS_ = ss; const c = leerCursos_().find(y => y.id === x.courseId); if (c) out.push(Object.assign({}, c, { shared: true, owner: x.owner, sheet: x.sheet })); });
  return { ok: true, rows: out };
}
function resultadosCompartidos_(b) {
  const email = emailDeClave_(b.key); if (!email) return { ok: false, error: 'clave' };
  const x = compartidos_(email).find(y => y.courseId === b.courseId); if (!x) return { ok: false, error: 'permiso' };
  const ss = abrirSS_(x.sheet); if (!ss) return { ok: false, error: 'no encontrado' }; SS_ = ss;
  const acts = leerActividades_().filter(a => a.courseId === b.courseId).map(a => a.id);
  return { ok: true, rows: leerResultados_().filter(r => acts.indexOf(r.data && r.data.activityId) >= 0) };
}

// ----- traspasar los datos de esta planilla a la cuenta con correo del administrador -----
function migrar_(b) {
  if (String(b.ownerKey || '') !== claveDocente_()) return { ok: false, error: 'clave' };
  if (!claveOk_(b.key) || !SS_) return { ok: false, error: 'clave' };
  const destino = SS_, origen = SpreadsheetApp.getActiveSpreadsheet(); let n = 0;
  [['Resultados', ENC_RES, 1], ['Actividades', ENC_ACT, 1], ['Cursos', ENC_CUR, 1]].forEach(([nombre, enc]) => {
    const ho = origen.getSheetByName(nombre); if (!ho || ho.getLastRow() < 2) return;
    SS_ = destino; const hd = hoja_(nombre, enc);
    const ya = hd.getLastRow() > 1 ? hd.getRange(2, 2, hd.getLastRow() - 1, 1).getValues().map(x => x[0]) : [];
    const filas = ho.getRange(2, 1, ho.getLastRow() - 1, enc.length).getValues().filter(f => ya.indexOf(f[1]) < 0);
    if (filas.length) { hd.getRange(hd.getLastRow() + 1, 1, filas.length, enc.length).setValues(filas); n += filas.length; }
    if (nombre === 'Actividades') filas.forEach(f => { props_().setProperty('act:' + f[1], destino.getId()); props_().setProperty('acte:' + f[1], props_().getProperty('sse:' + destino.getId()) || ''); });
    if (nombre === 'Cursos') filas.forEach(f => props_().setProperty('cur:' + f[1], destino.getId()));
  });
  return { ok: true, filas: n };
}

// ----- panel de administración -----
function adminLista_(b) {
  if (!esAdmin_(b.key)) return { ok: false, error: 'permiso' };
  const all = props_().getProperties(); const hoy = hoy_(); const rows = [];
  Object.keys(all).filter(k => k.indexOf('prof:') === 0).forEach(k => {
    const email = k.slice(5), m = meta_(email); let acts = 0, res = 0;
    const ss = abrirSS_(all[k]); if (ss) { const a = ss.getSheetByName('Actividades'), r = ss.getSheetByName('Resultados'); acts = a ? Math.max(0, a.getLastRow() - 1) : 0; res = r ? Math.max(0, r.getLastRow() - 1) : 0; }
    let semana = 0; for (let i = 0; i < 7; i++) { const d = Utilities.formatDate(new Date(Date.now() - i * 864e5), 'America/Santiago', 'yyyy-MM-dd'); semana += Number(all['uso:' + d + ':' + email] || 0); }
    rows.push({ email: email, created: m.created || '', lastLogin: m.lastLogin || '', blocked: !!m.blocked, acts: acts, results: res, usoHoy: Number(all['uso:' + hoy + ':' + email] || 0), uso7: semana, sheetUrl: ss ? ss.getUrl() : '' });
  });
  const dom = all.dominios !== undefined ? all.dominios : DOMINIOS_PERMITIDOS;
  return { ok: true, rows: rows, dominios: dom, limite: limiteDia_(), dueno: duenoEmail_() };
}
function adminAjustes_(b) {
  if (!esAdmin_(b.key)) return { ok: false, error: 'permiso' };
  if (b.dominios != null) props_().setProperty('dominios', String(b.dominios).replace(/\s|@/g, '').toLowerCase());
  if (b.limite != null && Number(b.limite) > 0) props_().setProperty('limiteDia', String(Math.round(Number(b.limite))));
  return { ok: true };
}
function adminBloquear_(b) {
  if (!esAdmin_(b.key)) return { ok: false, error: 'permiso' };
  const email = String(b.email || '').toLowerCase(); const m = meta_(email); m.blocked = !!b.blocked; setMeta_(email, m);
  if (m.blocked) borrarTokens_(email); return { ok: true };
}
function adminCerrar_(b) { if (!esAdmin_(b.key)) return { ok: false, error: 'permiso' }; return { ok: true, cerradas: borrarTokens_(String(b.email || '').toLowerCase()) }; }

// ----- correos automáticos -----
function avisoCursoCompleto_(actId) {
  const email = props_().getProperty('acte:' + actId); if (!email || email === 'admin') return;
  const m = meta_(email); if (m.notifyDone === false || props_().getProperty('avisado:' + actId)) return;
  const a = leerActividades_().find(x => x.id === actId); if (!a || !(a.codes || []).length) return;
  const codigos = a.codes.map(c => c.code); const hechos = {};
  leerResultados_(actId).forEach(r => { if (r.data && r.data.code) hechos[r.data.code] = 1; });
  if (codigos.every(c => hechos[c])) {
    props_().setProperty('avisado:' + actId, '1');
    MailApp.sendEmail({ to: email, name: 'Robi Escuela', subject: 'Todo el curso terminó: ' + (a.title || 'actividad'),
      body: 'Hola:\n\nLos ' + codigos.length + ' estudiantes de «' + (a.course || 'su curso') + '» terminaron «' + (a.title || '') + '».\n\nRevise los resultados y los errores frecuentes en Robi Escuela → Resultados.\n\nRobi Escuela\n(Puede desactivar este aviso en Ajustes.)' });
  }
}
function resumenSemanal() {
  const all = props_().getProperties(); const desde = Date.now() - 7 * 864e5;
  Object.keys(all).filter(k => k.indexOf('prof:') === 0).forEach(k => {
    const email = k.slice(5), m = meta_(email); if (m.blocked || m.weekly === false) return;
    const ss = abrirSS_(all[k]); if (!ss) return; SS_ = ss;
    const res = leerResultados_().filter(r => new Date(r.date).getTime() >= desde); if (!res.length) return;
    const acts = leerActividades_(); const porAct = {};
    res.forEach(r => { const id = r.data.activityId; (porAct[id] = porAct[id] || []).push(r); });
    let txt = 'Hola:\n\nEste es el resumen de Robi Escuela de los últimos 7 días.\n\n';
    Object.keys(porAct).forEach(id => {
      const a = acts.find(x => x.id === id) || {}; const rs = porAct[id]; const codigos = {}; rs.forEach(r => codigos[r.data.code] = 1);
      const faltan = (a.codes || []).map(c => c.code).filter(c => !codigos[c]);
      const sinRevisar = rs.filter(r => !r.reviewed).length;
      txt += '• ' + (a.title || rs[0].data.title || 'Actividad') + (a.course ? ' (' + a.course + ')' : '') + ': ' + Object.keys(codigos).length + ' respondieron' + (faltan.length ? '; faltan ' + faltan.length + ' (' + faltan.slice(0, 12).join(', ') + (faltan.length > 12 ? '…' : '') + ')' : '') + (sinRevisar ? '; ' + sinRevisar + ' sin revisar' : '') + '.\n';
    });
    txt += '\nEn Robi Escuela → Resultados puede ver los errores frecuentes de cada actividad.\n\nRobi Escuela\n(Puede desactivar este resumen en Ajustes.)';
    try { MailApp.sendEmail({ to: email, name: 'Robi Escuela', subject: 'Resumen semanal de Robi Escuela', body: txt }); } catch (e) {}
  });
}
