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

const REGLAS_IA = 'Eres Robi, un asistente educativo para estudiantes de un colegio de Chile (desde prekínder hasta 4.º medio). ' +
  'Responde siempre en español de Chile, con lenguaje respetuoso y apropiado para niños y adolescentes. ' +
  'Nunca pidas ni guardes datos personales. Si te piden algo inapropiado o ajeno a lo escolar, redirige con amabilidad a la actividad.\n\n';

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'ping') return out_({ ok: true, app: 'robi-escuela', v: 1, ia: CLAVE_GEMINI.indexOf('PEGUE') !== 0, imagenes: PERMITIR_IMAGENES, v2: true, central: true });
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
    const id = props_().getProperty('prof:' + email); const ss = id && abrirSS_(id);
    if (!ss) return false; SS_ = ss; return true;
  }
  return false;
}
function ssDe_(tipo, id) { const sid = id && props_().getProperty(tipo + ':' + id); SS_ = sid ? abrirSS_(sid) : null; }
function enviarCodigo_(b) {
  const email = String(b.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'correo' };
  if (DOMINIOS_PERMITIDOS) {
    const dom = email.split('@')[1];
    if (DOMINIOS_PERMITIDOS.split(',').map(s => s.trim().toLowerCase()).indexOf(dom) < 0) return { ok: false, error: 'dominio' };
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
    }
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
  const partes = [{ text: REGLAS_IA + String(b.prompt || '').slice(0, 12000) }];
  (b.images || []).slice(0, 2).forEach(im => { const m = String(im || '').match(/^data:(image\/[a-z+]+);base64,(.+)$/); if (m) partes.push({ inlineData: { mimeType: m[1], data: m[2] } }); });
  const cuerpo = { contents: [{ role: 'user', parts: partes }],
    generationConfig: { temperature: 0.6 } };
  if (b.json) cuerpo.generationConfig.responseMimeType = 'application/json';
  const j = gemini_(MODELO_TEXTO, cuerpo);
  const t = (((j.candidates || [])[0] || {}).content || {}).parts || [];
  return { ok: true, text: t.map(p => p.text || '').join('') };
}

function imagen_(b) {
  if (!PERMITIR_IMAGENES) return { ok: false, error: 'imagenes desactivadas' };
  if (!limite_()) return { ok: false, error: 'limite' };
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
function autorizar() { MailApp.getRemainingDailyQuota(); DriveApp.getRootFolder(); SpreadsheetApp.getActiveSpreadsheet(); }
