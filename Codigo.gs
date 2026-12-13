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
const LIMITE_IA_LIBRE_DIA = 3000;     // práctica libre de estudiantes y familias (actividades listas), en total para todo el colegio, al día

// Respaldos gratuitos (opcionales): si Gemini se agota, Robi usa el siguiente que tenga clave.
// Solo para texto (preguntas, actividades, retroalimentación). Imágenes y voz siguen con Gemini.
const CLAVE_GROQ     = 'PEGUE_AQUI_SU_CLAVE_DE_GROQ';     // https://console.groq.com/keys
const CLAVE_CEREBRAS = 'PEGUE_AQUI_SU_CLAVE_DE_CEREBRAS'; // https://cloud.cerebras.ai  (API Keys)
const CLAVE_MISTRAL  = 'PEGUE_AQUI_SU_CLAVE_DE_MISTRAL';  // https://console.mistral.ai/api-keys
const RESPALDOS = [
  { nombre: 'Groq',     url: 'https://api.groq.com/openai/v1/chat/completions', clave: CLAVE_GROQ,     modelo: 'openai/gpt-oss-120b' },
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
  if (p.action === 'unsub') return out_(desuscribir_(p));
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
      case 'avatar': return out_(avatar_(b));
      case 'feedback': return out_(comentario_(b));
      case 'consentir': ssDe_('cur', b.courseId); return out_(consentir_(b, false));
      case 'suscribir': ssDe_('cur', b.courseId); return out_(suscribir_(b));
      case 'retoCurso': { if (b.courseId) ssDe_('cur', b.courseId); else ssDe_('act', b.act); const act = b.act ? leerActividades_().find(x => x.id === b.act) : null;
        const cu = b.courseId ? leerCursos_().find(x => x.id === b.courseId) : cursoDeCodigo_(b.code, act); return out_({ ok: true, reto: retoEstado_(cu) }); }
      case 'libreInfo': { ssDe_('cur', b.course); const cu = leerCursos_().find(x => x.id === b.course); if (!cu) return out_({ ok: false, error: 'curso' });
        const st = cu.students || []; const ej = st[0] ? String(st[0].code).replace(/\d/g, '0') : '';
        return out_({ ok: true, name: cu.name, level: cu.level, ejemplo: ej, valido: b.code ? st.some(s => String(s.code).toUpperCase() === String(b.code).toUpperCase()) : undefined }); }
      case 'avatarBuy': return out_(avatarComprar_(b));
      case 'gameState': return out_(juegoEstado_(b));
      case 'gameJoin': return out_(juegoUnirse_(b));
      case 'gameAnswer': return out_(juegoResponder_(b));
      case 'gameNext': return out_(juegoAvanzar_(b));
      case 'comPublic': ssDe_('cur', b.courseId); return out_({ ok: true, rows: comLista_(b.courseId, false) });
      case 'comRead': return out_(comLeido_(b));
      case 'agendaFree': return out_(agendaLibres_(b));
      case 'agendaBook': return out_(agendaReservar_(b));
      case 'cobertura': return out_(cobertura_(b));
    }
    if (!claveOk_(b.key)) return out_({ ok: false, error: 'clave' });
    switch (b.action) {
      case 'avatares': return out_({ ok: true, rows: avatares_() });
      case 'resultadoDocente': { const r = b.result || {}; const h = hoja_('Resultados', ENC_RES);
        h.appendRow([new Date(), r.sessionId || ('pf-' + Date.now()), r.activityId || '', r.title || '', r.subject || '', r.level || '', r.mode || 'prueba', String(r.code || '').slice(0, 20), '', 'No', (r.items || []).length, b.score == null ? '' : Number(b.score), 'Sí', '', JSON.stringify(r).slice(0, 49000)]);
        try { insigniaOA_(Object.assign({}, r, { levels: [] })); } catch (e) {}
        return out_({ ok: true }); }
      case 'avatarPinReset': return out_(avatarPinReset_(b));
      case 'borrarEstudiante': return out_(borrarEstudiante_(b));
      case 'retencionGet': return out_(retencionGet_(b));
      case 'retencionSet': return out_(retencionSet_(b));
      case 'consentDocente': return out_(consentir_(b, true));
      case 'consentList': return out_({ ok: true, map: consentimientos_(b.courseId), reto: retoEstado_(leerCursos_().find(x => x.id === b.courseId)) });
      case 'avisar': { const n = avisarFamilias_(b.courseId, String(b.titulo || '').slice(0, 150), String(b.texto || '').slice(0, 3000), String(b.link || '').slice(0, 500)); return out_({ ok: true, enviados: n }); }
      case 'vacGet': return out_(vacGet_(b));
      case 'vacSet': return out_(vacSet_(b));
      case 'gameCreate': return out_(juegoCrear_(b));
      case 'comPublish': return out_(comPublicar_(b));
      case 'comList': return out_({ ok: true, rows: comLista_(b.courseId || '', true) });
      case 'agendaGet': return out_({ ok: true, cfg: agendaConfig_(), rows: agendaReservas_() });
      case 'agendaCfg': return out_(agendaGuardarConfig_(b));
      case 'agendaCancel': return out_(agendaCancelar_(b));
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
  if (r.libreCourse) { // práctica libre conectada al curso: el código debe estar en el curso
    ssDe_('cur', r.libreCourse); const cu = leerCursos_().find(x => x.id === r.libreCourse);
    if (!cu || !(cu.students || []).some(s => String(s.code).toUpperCase() === String(r.code || '').toUpperCase())) return { ok: false, error: 'codigo' };
  } else ssDe_('act', r.activityId);
  (r.items || []).forEach((it, i) => { if (it.image && /^data:image\//.test(it.image)) { try { it.imageUrl = guardarImagen_(it.image, (r.code || 'est') + '-' + (r.title || 'actividad') + '-p' + (i + 1)); } catch (e) { it.imageUrl = ''; } delete it.image; } });
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const h = hoja_('Resultados', ENC_RES);
    const ids = h.getLastRow() > 1 ? h.getRange(2, 2, h.getLastRow() - 1, 1).getValues().map(x => x[0]) : [];
    if (ids.indexOf(r.sessionId) >= 0) return { ok: true, dup: true };
    const datos = JSON.stringify(r).slice(0, 49000);
    h.appendRow([new Date(), r.sessionId || '', r.activityId || '', r.title || '', r.subject || '', r.level || '', r.mode || '',
      String(r.code || '').slice(0, 20), r.profile || '', r.withParent ? 'Sí' : 'No', (r.items || []).filter(i => i.answer).length, (r.autoScore != null && r.autoScore !== '') ? Number(r.autoScore) : '', 'No', '', datos]);
  } finally { lock.releaseLock(); }
  try { avisoCursoCompleto_(r.activityId); } catch (e) {}
  let premio = null; try { premio = premio_(r); } catch (e) {}
  let reto = null; try { reto = retoSumar_(r); } catch (e) {}
  return { ok: true, premio: premio, reto: reto };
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
    try { insigniaOA_(d); } catch (e) {}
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
  (b.images || []).slice(0, 3).forEach(im => { const m = String(im || '').match(/^data:(image\/[a-z+]+|application\/pdf);base64,(.+)$/); if (m) partes.push({ inlineData: { mimeType: m[1], data: m[2] } }); });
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
      if (/ 40[123]:|429|quota|rate|limit/i.test(String(e.message))) cache.put('agotado-' + R.nombre, '1', 600);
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
  if (code === 404 && !R._probado) { // el modelo ya no existe: elegir otro disponible y reintentar una vez
    R._probado = true; const m = modeloDisponible_(R); if (m) { R.modelo = m; return openaiCompat_(R, texto, json); }
  }
  if (code !== 200) throw new Error(R.nombre + ' ' + code + ': ' + r.getContentText().slice(0, 200));
  const j = JSON.parse(r.getContentText());
  return String(((((j.choices || [])[0]) || {}).message || {}).content || '');
}

function modeloDisponible_(R) {
  const c = CacheService.getScriptCache(); const k = 'modelo-' + R.nombre; const g = c.get(k); if (g) return g;
  try {
    const r = UrlFetchApp.fetch(R.url.replace('/chat/completions', '/models'), { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + R.clave } });
    const ids = (JSON.parse(r.getContentText()).data || []).map(m => m.id).filter(id => !/whisper|tts|guard|embed|audio|vision|ocr|moderation/i.test(id));
    const pref = ['gpt-oss-120b', 'llama-3.3-70b', 'llama-4', 'qwen', 'mistral-small', 'mistral-medium', 'llama'];
    for (const p of pref) { const f = ids.find(id => id.indexOf(p) >= 0); if (f) { c.put(k, f, 21600); return f; } }
    if (ids[0]) { c.put(k, ids[0], 21600); return ids[0]; }
  } catch (e) {}
  return '';
}

// Ejecute esta función desde el editor para comprobar qué servicios de IA responden.
function probarIA() {
  const out = [];
  try { gemini_(MODELO_TEXTO, { contents: [{ role: 'user', parts: [{ text: 'Di solo: ok' }] }] }); out.push('Gemini: OK'); } catch (e) { out.push('Gemini: ' + e.message); }
  RESPALDOS.forEach(R => {
    if (!R.clave || R.clave.indexOf('PEGUE') === 0) { out.push(R.nombre + ': sin clave'); return; }
    try { openaiCompat_(R, 'Di solo: ok', false); out.push(R.nombre + ': OK (' + R.modelo + ')'); } catch (e) { out.push(R.nombre + ': ' + e.message); }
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
  if (email === 'admin' || email === duenoEmail_()) return null;
  if (!email) { // práctica libre (actividades listas, familias sin enlace, actividades sin profesor registrado)
    const kl = 'uso:' + hoy_() + ':libre'; const nl = Number(props_().getProperty(kl) || 0);
    if (nl >= (Number(props_().getProperty('limiteLibre')) || LIMITE_IA_LIBRE_DIA)) return { ok: false, error: 'limite_libre' };
    props_().setProperty(kl, String(nl + 1)); return null;
  }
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

// ================= Estudiantes: monedas, rachas, avatar, insignias y repaso =================
const ENC_AVA = ['Código estudiante', 'Monedas', 'Racha (días)', 'Mejor racha', 'Último día', 'Sesiones', 'Datos (no editar)'];
// Precios y requisitos del catálogo (la apariencia de cada objeto está en la app).
const CATALOGO = {
  'c-menta': [0, 0], 'c-cielo': [40, 0], 'c-lavanda': [40, 0], 'c-durazno': [40, 0], 'c-limon': [40, 0], 'c-coral': [60, 0],
  'c-grafito': [0, 7], 'c-oro': [0, 15], 'c-arcoiris': [0, 30], 'c-galaxia': [300, 0],
  'a-nada': [0, 0], 'a-gorro': [40, 0], 'a-mono': [40, 0], 'a-gorra': [50, 0], 'a-lentes': [60, 0], 'a-audifonos': [80, 0], 'a-vikingo': [100, 0],
  'a-birrete': [120, 0], 'a-mago': [150, 0], 'a-corona': [200, 0], 'a-astronauta': [250, 0], 'a-llama': [0, 3], 'a-rayo': [0, 10],
  'o-negro': [0, 0], 'o-azul': [30, 0], 'o-verde': [30, 0], 'o-morado': [30, 0], 'o-dorado': [0, 5],
  'f-nada': [0, 0], 'f-estrellas': [60, 0], 'f-burbujas': [60, 0], 'f-confeti': [80, 0], 'f-aurora': [120, 0], 'f-fuego': [0, 20]
};
const RACHA_HITOS = [3, 5, 7, 10, 15, 20, 30, 50, 100];
function avaLeer_(code) {
  code = String(code || '').trim().toUpperCase().slice(0, 20); if (!code) return null;
  const h = hoja_('Avatares', ENC_AVA); const n = h.getLastRow();
  const codes = n > 1 ? h.getRange(2, 1, n - 1, 1).getValues().map(x => String(x[0]).toUpperCase()) : [];
  const i = codes.indexOf(code);
  let d = { monedas: 0, racha: 0, mejor: 0, ultimo: '', sesiones: 0, hoy: '', hoyN: 0, owned: [], equip: {}, insignias: [], repaso: [] };
  if (i >= 0) { try { d = Object.assign(d, JSON.parse(h.getRange(i + 2, 7).getValue())); } catch (e) {} }
  return { h: h, fila: i >= 0 ? i + 2 : 0, code: code, d: d };
}
function avaGuardar_(a) {
  const d = a.d; const fila = [a.code, d.monedas, d.racha, d.mejor, d.ultimo, d.sesiones, JSON.stringify(d).slice(0, 49000)];
  if (a.fila) a.h.getRange(a.fila, 1, 1, fila.length).setValues([fila]); else { a.h.appendRow(fila); a.fila = a.h.getLastRow(); }
}
// Modo vacaciones: los días de vacaciones (del colegio o del profesor) no cortan la racha
function vacKey_() { return 'vac:' + (SS_ ? SS_.getId() : 'main'); }
function vacaciones_() { let a = [], b = []; try { a = JSON.parse(props_().getProperty('vac:global') || '[]'); } catch (e) {} try { b = JSON.parse(props_().getProperty(vacKey_()) || '[]'); } catch (e) {} return a.concat(b); }
function enVacaciones_(ymd, per) { return (per || vacaciones_()).some(p => ymd >= p.desde && ymd <= (p.hasta || '9999-12-31')); }
function diaHabilAnterior_(ymd) {
  const per = vacaciones_(); const d = new Date(ymd + 'T12:00:00'); let s, n = 0;
  do { d.setDate(d.getDate() - 1); s = Utilities.formatDate(d, 'America/Santiago', 'yyyy-MM-dd'); n++; } while ((d.getDay() === 0 || d.getDay() === 6 || enVacaciones_(s, per)) && n < 400);
  return s;
}
function vacGet_(b) { let mio = [], glob = []; try { mio = JSON.parse(props_().getProperty(vacKey_()) || '[]'); } catch (e) {} try { glob = JSON.parse(props_().getProperty('vac:global') || '[]'); } catch (e) {}
  return { ok: true, periodos: mio, colegio: glob, admin: esAdmin_(b.key), hoy: hoy_(), ahora: enVacaciones_(hoy_(), mio.concat(glob)) }; }
function vacSet_(b) {
  const lim = (b.periodos || []).slice(0, 20).map(p => ({ desde: String(p.desde || '').slice(0, 10), hasta: String(p.hasta || '').slice(0, 10) || '9999-12-31', nombre: String(p.nombre || '').slice(0, 60) })).filter(p => /^\d{4}-\d{2}-\d{2}$/.test(p.desde));
  if (b.colegio) { if (!esAdmin_(b.key)) return { ok: false, error: 'permiso' }; props_().setProperty('vac:global', JSON.stringify(lim)); }
  else props_().setProperty(vacKey_(), JSON.stringify(lim));
  return vacGet_(b);
}
function rachaVigente_(d) { const hoy = hoy_(); if (d.ultimo === hoy) return d.racha; if (enVacaciones_(hoy)) return d.ultimo >= diaHabilAnterior_(hoy) ? d.racha : 0; return d.ultimo === diaHabilAnterior_(hoy) ? d.racha : 0; }
function avaPublico_(a) {
  const d = a.d; const hoy = hoy_();
  return { code: a.code, monedas: d.monedas, racha: rachaVigente_(d), mejor: d.mejor, sesiones: d.sesiones, owned: d.owned, equip: d.equip,
    insignias: d.insignias, repaso: (d.repaso || []).filter(x => !x.due || x.due <= hoy).slice(0, 8), catalogo: CATALOGO, tienePin: !!d.pin, vacaciones: enVacaciones_(hoy) };
}
function premio_(r) {
  if (!r.code || r.preview) return null;
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const a = avaLeer_(r.code); if (!a) return null; const d = a.d; const hoy = hoy_(); const antes = rachaVigente_(d);
    if (d.ultimo !== hoy) { const prev = diaHabilAnterior_(hoy); d.racha = (d.ultimo === prev || (enVacaciones_(hoy) && d.ultimo >= prev)) ? d.racha + 1 : 1; d.ultimo = hoy; }
    d.mejor = Math.max(d.mejor || 0, d.racha); d.sesiones = (d.sesiones || 0) + 1;
    if (d.hoy !== hoy) { d.hoy = hoy; d.hoyN = 0; }
    d.hoyN++;
    const respondidas = (r.items || []).filter(i => i.answer).length;
    let ganadas = 0;
    if (d.hoyN <= 4 && respondidas) ganadas = 10 + Math.min(10, (r.stars || respondidas) * 2) + Math.min(10, d.racha);
    d.monedas += ganadas;
    const nuevas = [];
    const ins = (id, t, e) => { if (!d.insignias.some(x => x.id === id)) { const x = { id: id, t: t, e: e, f: hoy }; d.insignias.push(x); nuevas.push(x); } };
    if (d.sesiones === 1) ins('primera', 'Primera actividad', '🎒');
    if (d.sesiones === 10) ins('diez', '10 actividades', '🔟');
    if (d.sesiones === 50) ins('cincuenta', '50 actividades', '🏅');
    RACHA_HITOS.forEach(n => { if (d.racha >= n) ins('racha' + n, 'Racha de ' + n + ' días', '🔥'); });
    if (r.lang && r.lang !== 'es') ins('idioma', 'Aprende en dos idiomas', '🌎');
    if ((r.items || []).some(i => i.image)) ins('artista', 'Respondió con un dibujo o foto', '🎨');
    // repaso inteligente: lo que costó vuelve en 2 días hábiles
    if (r.repaso) { // repaso hecho: si casi todo salió bien se quita; si no, vuelve en unos días
      const qs = r.repasoQs || []; const malas = (r.items || []).filter(i => i.correct === false).length;
      const due = diaHabilAnterior_(Utilities.formatDate(new Date(Date.now() + 5 * 864e5), 'America/Santiago', 'yyyy-MM-dd'));
      d.repaso = d.repaso.filter(x => { if (qs.indexOf(x.q) < 0) return true; if (malas <= 1 || (x.n || 0) >= 2) return false; x.due = due; x.n = (x.n || 0) + 1; return true; });
      if (!d.insignias.some(x => x.id === 'repaso')) { const x = { id: 'repaso', t: 'Repasó lo que le costaba', e: '🧠', f: hoy }; d.insignias.push(x); nuevas.push(x); }
    } else {
      (r.items || []).forEach(it => { if (!it.q) return; if (it.correct === false || (it.hints || 0) + (it.reform || 0) >= 2) avaRepasar_(d, { q: String(it.q).slice(0, 400), c: String(it.c || '').slice(0, 300), t: r.title || '', s: r.subject || '' }); });
    }
    avaGuardar_(a);
    return { ganadas: ganadas, monedas: d.monedas, racha: d.racha, antes: antes, mejor: d.mejor, nuevas: nuevas, topeDiario: d.hoyN > 4, vacaciones: enVacaciones_(hoy) };
  } catch (e) { return null; } finally { lock.releaseLock(); }
}
function avaRepasar_(d, item) {
  if (d.repaso.some(x => x.q === item.q)) return;
  item.due = diaHabilAnterior_(Utilities.formatDate(new Date(Date.now() + 3 * 864e5), 'America/Santiago', 'yyyy-MM-dd'));
  d.repaso.push(item); if (d.repaso.length > 30) d.repaso.splice(0, d.repaso.length - 30);
}
function codigoValido_(b, code) { // abre la planilla del profesor y revisa que el código pertenezca a la actividad o al curso
  if (b.course) { ssDe_('cur', b.course); const cu = leerCursos_().find(x => x.id === b.course); return !!cu && (cu.students || []).some(s => String(s.code).toUpperCase() === code); }
  ssDe_('act', b.act); const act = leerActividades_().find(x => x.id === b.act); return !(act && (act.codes || []).length && !act.codes.some(c => String(c.code).toUpperCase() === code));
}
function avatar_(b) {
  const code = String(b.code || '').trim().toUpperCase(); if (!codigoValido_(b, code)) return { ok: false, error: 'codigo' };
  const a = avaLeer_(code); if (!a) return { ok: false, error: 'codigo' };
  return { ok: true, avatar: avaPublico_(a) };
}
function avatarComprar_(b) {
  const item = String(b.item || ''); const cat = CATALOGO[item]; if (!cat) return { ok: false, error: 'item' };
  if (!codigoValido_(b, String(b.code || '').trim().toUpperCase())) return { ok: false, error: 'codigo' };
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const a = avaLeer_(b.code); if (!a) return { ok: false, error: 'codigo' }; const d = a.d;
    const pc = pinOk_(a, b); if (pc) return pc;
    const tiene = d.owned.indexOf(item) >= 0 || (cat[0] === 0 && cat[1] === 0);
    if (!tiene) {
      if (cat[1] && Math.max(d.mejor || 0, rachaVigente_(d)) < cat[1]) return { ok: false, error: 'racha', falta: cat[1] };
      if (cat[0]) { if (d.monedas < cat[0]) return { ok: false, error: 'monedas' }; d.monedas -= cat[0]; }
      d.owned.push(item);
    }
    if (b.equip) d.equip[item.split('-')[0]] = item;
    avaGuardar_(a); return { ok: true, avatar: avaPublico_(a) };
  } finally { lock.releaseLock(); }
}
function pinHash_(code, pin) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'robi|' + code + '|' + pin)); }
function pinOk_(a, b) { // contraseña de la tienda de cada estudiante
  const d = a.d; const c = CacheService.getScriptCache(); const k = 'pinx-' + (SS_ ? SS_.getId() : 'main') + '-' + a.code;
  if (!d.pin) { const np = String(b.newPin || ''); if (!/^\d{4}$/.test(np)) return { ok: false, error: 'pinNuevo' }; d.pin = pinHash_(a.code, np); return null; }
  const n = Number(c.get(k) || 0); if (n >= 5) return { ok: false, error: 'pinBloqueado' };
  if (pinHash_(a.code, String(b.pin || '')) !== d.pin) { c.put(k, String(n + 1), 900); return { ok: false, error: 'pin', quedan: 4 - n }; }
  c.remove ? c.remove(k) : c.put(k, '0', 1); return null;
}
function avatarPinReset_(b) { // el profesor borra la contraseña olvidada
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { const a = avaLeer_(b.code); if (!a || !a.fila) return { ok: false, error: 'codigo' }; delete a.d.pin; avaGuardar_(a); return { ok: true }; } finally { lock.releaseLock(); }
}
function avatares_() { // para el profesor
  const h = hoja_('Avatares', ENC_AVA); const n = h.getLastRow(); if (n < 2) return [];
  return h.getRange(2, 1, n - 1, ENC_AVA.length).getValues().map(x => { let d = {}; try { d = JSON.parse(x[6]); } catch (e) {}
    return { code: x[0], monedas: x[1], racha: rachaVigente_(d), mejor: x[3], ultimo: x[4], sesiones: x[5], tienePin: !!d.pin, insignias: (d.insignias || []).length, oa: (d.insignias || []).filter(i => i.id.indexOf('oa:') === 0).map(i => i.t), repaso: (d.repaso || []).length }; });
}
function insigniaOA_(r) { // al calificar: nivel promedio >= 3 en un OA => insignia; nivel <= 2 => a repasar
  const lv = (r.levels || []).map(Number).filter(x => x > 0); if (!lv.length || !r.code) return;
  const a = avaLeer_(r.code); if (!a) return; const d = a.d; const prom = lv.reduce((p, q) => p + q, 0) / lv.length;
  if (r.oa && prom >= 3) { const id = 'oa:' + String(r.oa).slice(0, 60); if (!d.insignias.some(x => x.id === id)) { d.insignias.push({ id: id, t: String(r.oa).split(':')[0].slice(0, 80), e: '🎓', f: hoy_(), largo: String(r.oa).slice(0, 220) }); d.monedas += 25; } }
  (r.items || []).forEach((it, k) => { if (Number((r.levels || [])[k]) && Number(r.levels[k]) <= 2) avaRepasar_(d, { q: String(it.q || '').slice(0, 400), c: String(it.c || '').slice(0, 300), t: r.title || '', s: r.subject || '' }); });
  avaGuardar_(a);
}

// ================= Juego en vivo (tipo concurso, en el proyector) =================
function juegoCache_() { return CacheService.getScriptCache(); }
function juegoLeer_(pin) { try { return JSON.parse(juegoCache_().get('juego-' + pin) || 'null'); } catch (e) { return null; } }
function juegoGuardar_(g) { juegoCache_().put('juego-' + g.pin, JSON.stringify(g), 21600); }
function juegoCrear_(b) {
  const qs = (b.preguntas || []).slice(0, 20).map(q => ({ q: String(q.q || '').slice(0, 300), o: (q.o || []).slice(0, 4).map(x => String(x).slice(0, 120)), k: Number(q.k) || 0 }));
  if (!qs.length) return { ok: false, error: 'preguntas' };
  let pin; do { pin = String(Math.floor(100000 + Math.random() * 900000)); } while (juegoLeer_(pin));
  const g = { pin: pin, owner: String(b.key).slice(0, 80), act: b.act || '', titulo: String(b.titulo || 'Juego').slice(0, 120), qs: qs, i: -1, fase: 'sala', t0: 0, dur: Math.max(10, Math.min(60, Number(b.dur) || 20)), jug: {}, resp: {} , codes: (b.codes || []).map(c => String(c).toUpperCase()).slice(0, 80) };
  juegoGuardar_(g); return { ok: true, pin: pin };
}
function juegoEstado_(b) { // estudiantes y proyector consultan
  const g = juegoLeer_(b.pin); if (!g) return { ok: false, error: 'pin' };
  const q = g.i >= 0 ? g.qs[g.i] : null; const resp = g.resp[g.i] || {};
  const o = { ok: true, titulo: g.titulo, fase: g.fase, i: g.i, n: g.qs.length, dur: g.dur, resta: g.fase === 'pregunta' ? Math.max(0, g.dur - Math.floor((Date.now() - g.t0) / 1000)) : 0,
    jugadores: Object.keys(g.jug).length, respondieron: Object.keys(resp).length };
  if (q) { o.q = q.q; o.o = q.o; }
  if (g.fase === 'resultado' && q) { o.k = q.k; o.cuenta = q.o.map((_, j) => Object.keys(resp).filter(c => resp[c].o === j).length); }
  if (g.fase === 'resultado' || g.fase === 'fin') o.top = Object.keys(g.jug).map(c => ({ c: c, p: g.jug[c] })).sort((x, y) => y.p - x.p).slice(0, 5);
  if (b.code) { const c = String(b.code).toUpperCase(); o.mio = { p: g.jug[c] || 0, r: resp[c] || null }; if (g.fase === 'fin') o.mio.lugar = Object.keys(g.jug).sort((x, y) => g.jug[y] - g.jug[x]).indexOf(c) + 1; }
  return o;
}
function juegoUnirse_(b) {
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { const g = juegoLeer_(b.pin); if (!g) return { ok: false, error: 'pin' }; const c = String(b.code || '').trim().toUpperCase().slice(0, 20); if (!c) return { ok: false, error: 'codigo' };
    if (g.codes.length && g.codes.indexOf(c) < 0) return { ok: false, error: 'codigo' };
    if (!(c in g.jug)) g.jug[c] = 0; juegoGuardar_(g); return { ok: true, titulo: g.titulo }; } finally { lock.releaseLock(); }
}
function juegoResponder_(b) {
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { const g = juegoLeer_(b.pin); if (!g || g.fase !== 'pregunta' || Number(b.i) !== g.i) return { ok: false, error: 'tarde' };
    const c = String(b.code || '').toUpperCase(); if (!(c in g.jug)) return { ok: false, error: 'codigo' };
    const resp = g.resp[g.i] = g.resp[g.i] || {}; if (resp[c]) return { ok: true, ya: true };
    const seg = (Date.now() - g.t0) / 1000; if (seg > g.dur + 2) return { ok: false, error: 'tarde' };
    const bien = Number(b.o) === g.qs[g.i].k; const pts = bien ? Math.round(500 + 500 * Math.max(0, 1 - seg / g.dur)) : 0;
    resp[c] = { o: Number(b.o), p: pts }; g.jug[c] += pts; juegoGuardar_(g); return { ok: true }; } finally { lock.releaseLock(); }
}
function juegoAvanzar_(b) { // solo quien lo creó
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { const g = juegoLeer_(b.pin); if (!g) return { ok: false, error: 'pin' }; if (String(b.key).slice(0, 80) !== g.owner) return { ok: false, error: 'clave' };
    if (b.paso === 'resultado') g.fase = 'resultado';
    else if (g.i + 1 >= g.qs.length) { g.fase = 'fin'; if (!g.premiado && g.act) { g.premiado = true; try { premiarJuego_(g); } catch (e) {} } }
    else { g.i++; g.fase = 'pregunta'; g.t0 = Date.now(); }
    juegoGuardar_(g); return juegoEstado_({ pin: g.pin }); } finally { lock.releaseLock(); }
}
function premiarJuego_(g) {
  ssDe_('act', g.act); const orden = Object.keys(g.jug).sort((x, y) => g.jug[y] - g.jug[x]);
  orden.forEach((c, k) => { const a = avaLeer_(c); if (!a) return; a.d.monedas += 5 + (k === 0 ? 15 : k === 1 ? 10 : k === 2 ? 5 : 0); if (k < 3 && !a.d.insignias.some(x => x.id === 'podio')) a.d.insignias.push({ id: 'podio', t: 'Podio en un juego en vivo', e: '🏆', f: hoy_() }); avaGuardar_(a); });
}

// ================= Comunicados a las familias =================
const ENC_COM = ['Fecha', 'ID', 'ID curso', 'Curso', 'Título', 'Mensaje', 'Leído por', 'Datos (no editar)'];
function comPublicar_(b) {
  const c = b.com || {}; if (!c.courseId || !c.title) return { ok: false, error: 'datos' };
  const id = 'm' + Date.now().toString(36);
  const d = { id: id, courseId: c.courseId, course: String(c.course || '').slice(0, 80), title: String(c.title).slice(0, 160), body: String(c.body || '').slice(0, 5000), tr: c.tr || {}, needAck: c.needAck !== false, date: new Date().toISOString() };
  hoja_('Comunicados', ENC_COM).appendRow([new Date(), id, d.courseId, d.course, d.title, d.body, '', JSON.stringify(d).slice(0, 49000)]);
  let enviados = 0; try { enviados = avisarFamilias_(d.courseId, 'Comunicado: ' + d.title, d.body + Object.keys(d.tr || {}).map(k => '\n\n— ' + (d.tr[k].title || '') + '\n' + (d.tr[k].body || '')).join(''), String(c.link || '')); } catch (e) {}
  return { ok: true, id: id, enviados: enviados };
}
function comLista_(courseId, conLecturas) {
  const h = hoja_('Comunicados', ENC_COM); const n = h.getLastRow(); if (n < 2) return [];
  return h.getRange(2, 1, n - 1, ENC_COM.length).getValues().filter(x => !courseId || x[2] === courseId).map(x => { let d = {}; try { d = JSON.parse(x[7]); } catch (e) {}
    const leidos = String(x[6] || '').split(',').filter(Boolean); if (conLecturas) d.leidos = leidos; else d.nLeidos = leidos.length; return d; }).reverse().slice(0, 40);
}
function comLeido_(b) {
  ssDe_('cur', b.courseId); const h = hoja_('Comunicados', ENC_COM); const n = h.getLastRow(); if (n < 2) return { ok: false };
  const ids = h.getRange(2, 2, n - 1, 1).getValues().map(x => x[0]); const i = ids.indexOf(b.id); if (i < 0) return { ok: false };
  const code = String(b.code || '').trim().toUpperCase().slice(0, 20); if (!code) return { ok: false, error: 'codigo' };
  const cur = leerCursos_().find(x => x.id === b.courseId); if (cur && (cur.students || []).length && !cur.students.some(s => String(s.code).toUpperCase() === code)) return { ok: false, error: 'codigo' };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { const cel = h.getRange(i + 2, 7); const l = String(cel.getValue() || '').split(',').filter(Boolean); if (l.indexOf(code) < 0) { l.push(code); cel.setValue(l.join(',')); } } finally { lock.releaseLock(); }
  return { ok: true };
}

// ================= Entrevistas con apoderados =================
const ENC_AGE = ['Fecha reserva', 'ID', 'Día y hora', 'Código estudiante', 'Correo apoderado', 'Motivo', 'Estado', 'Datos (no editar)'];
function correoDocente_() { return SS_ ? (props_().getProperty('sse:' + SS_.getId()) || '') : duenoEmail_(); }
function agendaConfig_() { const h = hoja_('Agenda', ENC_AGE); const v = h.getRange(1, 10).getValue(); try { return JSON.parse(v || '{}'); } catch (e) { return {}; } }
function agendaGuardarConfig_(b) {
  const cfg = { dias: (b.cfg.dias || []).map(Number).filter(x => x >= 1 && x <= 5), desde: String(b.cfg.desde || '08:00').slice(0, 5), hasta: String(b.cfg.hasta || '09:30').slice(0, 5), min: Math.max(10, Math.min(60, Number(b.cfg.min) || 20)), lugar: String(b.cfg.lugar || '').slice(0, 120), activa: b.cfg.activa !== false };
  const h = hoja_('Agenda', ENC_AGE); h.getRange(1, 9).setValue('Configuración'); h.getRange(1, 10).setValue(JSON.stringify(cfg)); return { ok: true };
}
function agendaReservas_() { const h = hoja_('Agenda', ENC_AGE); const n = h.getLastRow(); if (n < 2) return [];
  return h.getRange(2, 1, n - 1, 8).getValues().filter(x => x[1]).map(x => ({ id: x[1], slot: x[2], code: x[3], email: x[4], motivo: x[5], estado: x[6] })); }
function agendaLibres_(b) {
  ssDe_('cur', b.courseId); const cfg = agendaConfig_(); if (!cfg.activa || !(cfg.dias || []).length) return { ok: true, libres: [], cfg: cfg };
  const tomados = {}; agendaReservas_().filter(r => r.estado !== 'Cancelada').forEach(r => tomados[r.slot] = 1);
  const libres = []; const hm = s => { const p = s.split(':'); return Number(p[0]) * 60 + Number(p[1]); };
  for (let k = 1; k <= 21; k++) { const d = new Date(Date.now() + k * 864e5); const dow = Number(Utilities.formatDate(d, 'America/Santiago', 'u')); if (cfg.dias.indexOf(dow) < 0) continue;
    const ymd = Utilities.formatDate(d, 'America/Santiago', 'yyyy-MM-dd');
    for (let m = hm(cfg.desde); m + cfg.min <= hm(cfg.hasta); m += cfg.min) { const s = ymd + ' ' + ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); if (!tomados[s]) libres.push(s); } }
  return { ok: true, libres: libres.slice(0, 60), cfg: { min: cfg.min, lugar: cfg.lugar } };
}
function agendaReservar_(b) {
  const libres = agendaLibres_(b); if (libres.libres.indexOf(b.slot) < 0) return { ok: false, error: 'tomado' };
  const code = String(b.code || '').trim().toUpperCase().slice(0, 20); const cur = leerCursos_().find(x => x.id === b.courseId);
  if (!code || (cur && (cur.students || []).length && !cur.students.some(s => String(s.code).toUpperCase() === code))) return { ok: false, error: 'codigo' };
  const email = String(b.email || '').trim().toLowerCase().slice(0, 120); const motivo = String(b.motivo || '').slice(0, 500);
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { if (agendaReservas_().some(r => r.slot === b.slot && r.estado !== 'Cancelada')) return { ok: false, error: 'tomado' };
    hoja_('Agenda', ENC_AGE).appendRow([new Date(), 'r' + Date.now().toString(36), b.slot, code, email, motivo, 'Reservada', JSON.stringify({ course: cur ? cur.name : '' })]); } finally { lock.releaseLock(); }
  const lugar = libres.cfg.lugar ? ' en ' + libres.cfg.lugar : '';
  const doc = correoDocente_();
  try { if (doc && doc !== 'admin') MailApp.sendEmail({ to: doc, name: 'Robi Escuela', subject: 'Nueva entrevista reservada: ' + b.slot, body: 'Hola:\n\nSe reservó una entrevista para el ' + b.slot + lugar + '.\nEstudiante (código): ' + code + (cur ? ' · ' + cur.name : '') + (motivo ? '\nMotivo: ' + motivo : '') + (email ? '\nCorreo del apoderado: ' + email : '') + '\n\nPuede verla en Robi Escuela → Cursos → Entrevistas.\n\nRobi Escuela' }); } catch (e) {}
  try { if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) MailApp.sendEmail({ to: email, name: 'Robi Escuela', subject: 'Entrevista confirmada: ' + b.slot, body: 'Hola:\n\nSu entrevista quedó reservada para el ' + b.slot + lugar + (cur ? ' (' + cur.name + ')' : '') + '.\nSi no puede asistir, avise al profesor o profesora.\n\nRobi Escuela' }); } catch (e) {}
  return { ok: true };
}
function agendaCancelar_(b) { const h = hoja_('Agenda', ENC_AGE); const n = h.getLastRow(); if (n < 2) return { ok: false };
  const ids = h.getRange(2, 2, n - 1, 1).getValues().map(x => x[0]); const i = ids.indexOf(b.id); if (i < 0) return { ok: false }; h.getRange(i + 2, 7).setValue('Cancelada'); return { ok: true }; }

// ================= Cobertura curricular (dirección / UTP) =================
function cobertura_(b) {
  if (!esAdmin_(b.key)) return { ok: false, error: 'permiso' };
  const all = props_().getProperties(); const filas = [];
  const hojas = Object.keys(all).filter(k => k.indexOf('prof:') === 0).map(k => [k.slice(5), all[k]]); hojas.push(['(planilla principal)', null]);
  hojas.forEach(([email, id]) => {
    SS_ = id ? abrirSS_(id) : null; if (id && !SS_) return;
    let acts = [], cursos = [], res = []; try { acts = leerActividades_(); cursos = leerCursos_(); res = leerResultados_(); } catch (e) { return; }
    const n = {}; res.forEach(r => { const k = r.data && r.data.activityId; if (k) n[k] = (n[k] || 0) + 1; });
    acts.filter(a => !a.demo).forEach(a => filas.push({ docente: email, curso: a.course || '', nivel: a.level || '', asignatura: a.subject || '', oa: a.oa || '', titulo: a.title || '', sesiones: n[a.id] || 0 }));
    cursos.forEach(c => (c.oaPlan || []).forEach(o => filas.push({ docente: email, curso: c.name, nivel: c.level, asignatura: c.subjectPlan || '', oa: o, plan: true })));
  });
  SS_ = null; return { ok: true, rows: filas };
}

// ================= v15: comentarios, privacidad, consentimientos, retos y avisos =================
// --- Comentarios y reportes de problemas (llegan al correo del dueño) ---
function comentario_(b) {
  const c = CacheService.getScriptCache(); const k = 'fb-' + String(b.from || 'anon').slice(0, 60); const n = Number(c.get(k) || 0);
  if (n >= 10) return { ok: false, error: 'limite' }; c.put(k, String(n + 1), 3600);
  const tipo = b.tipo === 'problema' ? 'Problema' : 'Sugerencia'; const txt = String(b.texto || '').slice(0, 3000); if (!txt.trim()) return { ok: false, error: 'vacio' };
  const email = emailDeClave_(b.key) || ''; const ctx = String(b.ctx || '').slice(0, 600);
  SS_ = null; hoja_('Comentarios', ['Fecha', 'Tipo', 'Profesor', 'Pantalla y contexto', 'Mensaje']).appendRow([new Date(), tipo, email || '(estudiante o familia)', ctx, txt]);
  try { MailApp.sendEmail({ to: duenoEmail_(), name: 'Robi Escuela', subject: 'Robi Escuela · ' + tipo + (email ? ' de ' + email : ''), body: tipo + (email ? ' enviado por ' + email : ' (sin correo)') + '\n\n' + txt + '\n\nContexto: ' + ctx + '\n\nTambién quedó en la hoja «Comentarios» de su planilla principal.' }); } catch (e) {}
  return { ok: true };
}
// --- Borrar los datos de un estudiante ---
function idDrive_(url) { const m = String(url || '').match(/[-\w]{25,}/); return m ? m[0] : ''; }
function borrarEstudiante_(b) {
  const code = String(b.code || '').trim().toUpperCase(); if (!code) return { ok: false, error: 'codigo' };
  const out = { resultados: 0, imagenes: 0, avatar: 0, agenda: 0, consentimiento: 0 };
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const h = hoja_('Resultados', ENC_RES); const n = h.getLastRow();
    if (n > 1) { const v = h.getRange(2, 1, n - 1, ENC_RES.length).getValues();
      for (let i = v.length - 1; i >= 0; i--) { if (String(v[i][7]).toUpperCase() !== code) continue;
        try { const d = JSON.parse(v[i][14]); (d.items || []).forEach(it => { const id = idDrive_(it.imageUrl); if (id) { try { DriveApp.getFileById(id).setTrashed(true); out.imagenes++; } catch (e) {} } }); } catch (e) {}
        h.deleteRow(i + 2); out.resultados++; } }
    const borrarFilas = (nombre, enc, col) => { const s = hoja_(nombre, enc); const m = s.getLastRow(); if (m < 2) return 0; const vv = s.getRange(2, col, m - 1, 1).getValues(); let k = 0; for (let i = vv.length - 1; i >= 0; i--) if (String(vv[i][0]).toUpperCase() === code) { s.deleteRow(i + 2); k++; } return k; };
    out.avatar = borrarFilas('Avatares', ENC_AVA, 1); out.agenda = borrarFilas('Agenda', ENC_AGE, 4); out.consentimiento = borrarFilas('Consentimientos', ENC_CON, 3);
    const hc = hoja_('Comunicados', ENC_COM); const mc = hc.getLastRow();
    if (mc > 1) { const r = hc.getRange(2, 7, mc - 1, 1); r.setValues(r.getValues().map(x => [String(x[0] || '').split(',').filter(c => c && c.toUpperCase() !== code).join(',')])); }
    hoja_('Registro de borrados', ['Fecha', 'Código', 'Resultados', 'Imágenes', 'Otros']).appendRow([new Date(), code, out.resultados, out.imagenes, out.avatar + out.agenda + out.consentimiento]);
  } finally { lock.releaseLock(); }
  return { ok: true, borrado: out };
}
// --- Borrado automático al cierre del año (lo activa la administración) ---
function retencionGet_(b) { let c = {}; try { c = JSON.parse(props_().getProperty('retencion') || '{}'); } catch (e) {} return { ok: true, cfg: c, admin: esAdmin_(b.key) }; }
function retencionSet_(b) {
  if (!esAdmin_(b.key)) return { ok: false, error: 'permiso' };
  const cfg = { activa: !!b.cfg.activa, dia: String(b.cfg.dia || '02-28').slice(0, 5) };
  props_().setProperty('retencion', JSON.stringify(cfg));
  if (cfg.activa && !ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'tareasDiarias')) ScriptApp.newTrigger('tareasDiarias').timeBased().everyDays(1).atHour(3).create();
  return { ok: true, cfg: cfg };
}
function tareasDiarias() {
  let c = {}; try { c = JSON.parse(props_().getProperty('retencion') || '{}'); } catch (e) {}
  const hoy = hoy_(); if (!c.activa || hoy.slice(5) !== c.dia || props_().getProperty('retencionHecha') === hoy.slice(0, 4)) return;
  const corte = new Date(hoy.slice(0, 4) + '-01-01T00:00:00'); // se borran resultados de años anteriores
  const all = props_().getProperties(); const ids = Object.keys(all).filter(k => k.indexOf('prof:') === 0).map(k => all[k]); ids.push(null);
  ids.forEach(id => { SS_ = id ? abrirSS_(id) : null; if (id && !SS_) return; try { const h = hoja_('Resultados', ENC_RES); const n = h.getLastRow(); if (n < 2) return; const v = h.getRange(2, 1, n - 1, 1).getValues();
    for (let i = v.length - 1; i >= 0; i--) if (new Date(v[i][0]) < corte) h.deleteRow(i + 2); } catch (e) {} });
  SS_ = null; props_().setProperty('retencionHecha', hoy.slice(0, 4));
}
// --- Consentimiento de las familias ---
const ENC_CON = ['Fecha', 'ID curso', 'Código estudiante', 'Decisión', 'Registrado por', 'Parentesco'];
function consentir_(b, docente) {
  const code = String(b.code || '').trim().toUpperCase(); const cu = leerCursos_().find(x => x.id === b.courseId);
  if (!cu || !(cu.students || []).some(s => String(s.code).toUpperCase() === code)) return { ok: false, error: 'codigo' };
  const dec = b.decision === 'no' ? 'No autoriza' : 'Autoriza';
  hoja_('Consentimientos', ENC_CON).appendRow([new Date(), b.courseId, code, dec, docente ? 'Docente (registro en papel)' : 'Apoderado (en línea)', String(b.parentesco || '').slice(0, 40)]);
  return { ok: true };
}
function consentimientos_(courseId) { const h = hoja_('Consentimientos', ENC_CON); const n = h.getLastRow(); const m = {}; if (n < 2) return m;
  h.getRange(2, 1, n - 1, ENC_CON.length).getValues().forEach(x => { if (x[1] === courseId) m[String(x[2]).toUpperCase()] = { d: x[3], f: x[0], por: x[4] }; }); return m; }
// --- Reto semanal del curso ---
function semana_() { const d = new Date(hoy_() + 'T12:00:00'); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return Utilities.formatDate(d, 'America/Santiago', 'yyyy-MM-dd'); }
function cursoDeCodigo_(code, act) { code = String(code || '').toUpperCase(); const cs = leerCursos_(); if (act && act.courseId) { const c = cs.find(x => x.id === act.courseId); if (c) return c; } return cs.find(c => (c.students || []).some(s => String(s.code).toUpperCase() === code)) || null; }
function retoSumar_(r) {
  if (r.preview || !r.code) return null; const act = r.libreCourse ? null : leerActividades_().find(x => x.id === r.activityId);
  const cu = r.libreCourse ? leerCursos_().find(x => x.id === r.libreCourse) : cursoDeCodigo_(r.code, act); if (!cu || !(Number(cu.reto) > 0)) return null;
  const k = 'reto:' + (SS_ ? SS_.getId() : 'main') + ':' + cu.id + ':' + semana_(); const p = props_(); const n = Number(p.getProperty(k) || 0) + 1; p.setProperty(k, String(n));
  const meta = Number(cu.reto); let logrado = false;
  if (n === meta) { logrado = true; (cu.students || []).forEach(s => { const a = avaLeer_(s.code); if (!a || !a.fila) return; a.d.monedas += 20; if (!a.d.insignias.some(x => x.id === 'reto:' + semana_())) a.d.insignias.push({ id: 'reto:' + semana_(), t: 'Reto semanal del curso logrado', e: '🎯', f: hoy_() }); avaGuardar_(a); }); }
  return { curso: cu.name, n: n, meta: meta, logrado: logrado };
}
function retoEstado_(cu) { if (!cu || !(Number(cu.reto) > 0)) return null; return { curso: cu.name, n: Number(props_().getProperty('reto:' + (SS_ ? SS_.getId() : 'main') + ':' + cu.id + ':' + semana_()) || 0), meta: Number(cu.reto) }; }
// --- Avisos por correo a las familias ---
const ENC_SUS = ['Fecha', 'ID curso', 'Correo', 'Código estudiante', 'Token'];
function suscribir_(b) {
  const email = String(b.email || '').trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'correo' };
  const code = String(b.code || '').trim().toUpperCase(); const cu = leerCursos_().find(x => x.id === b.courseId);
  if (!cu || !(cu.students || []).some(s => String(s.code).toUpperCase() === code)) return { ok: false, error: 'codigo' };
  const h = hoja_('Suscripciones', ENC_SUS); const n = h.getLastRow();
  if (n > 1 && h.getRange(2, 2, n - 1, 2).getValues().some(x => x[0] === b.courseId && x[1] === email)) return { ok: true, ya: true };
  h.appendRow([new Date(), b.courseId, email, code, Utilities.getUuid().slice(0, 12)]); return { ok: true };
}
function desuscribir_(p) { ssDe_('cur', p.c); const h = hoja_('Suscripciones', ENC_SUS); const n = h.getLastRow(); if (n < 2) return { ok: true };
  const v = h.getRange(2, 1, n - 1, 5).getValues(); for (let i = v.length - 1; i >= 0; i--) if (v[i][1] === p.c && v[i][4] === p.t) h.deleteRow(i + 2); return { ok: true, mensaje: 'Listo: ya no recibirá avisos de este curso.' }; }
function avisarFamilias_(courseId, titulo, texto, link) {
  const h = hoja_('Suscripciones', ENC_SUS); const n = h.getLastRow(); if (n < 2) return 0; const cu = leerCursos_().find(x => x.id === courseId);
  const url = ScriptApp.getService().getUrl(); let k = 0;
  h.getRange(2, 1, n - 1, 5).getValues().filter(x => x[1] === courseId).forEach(x => { if (MailApp.getRemainingDailyQuota() < 2) return;
    try { MailApp.sendEmail({ to: x[2], name: 'Robi Escuela' + (cu ? ' · ' + cu.name : ''), subject: titulo, body: texto + (link ? '\n\nAbrir: ' + link : '') + '\n\n—\nRecibe este aviso porque se suscribió en Robi Escuela. Para no recibir más avisos: ' + url + '?action=unsub&c=' + encodeURIComponent(courseId) + '&t=' + x[4] }); k++; } catch (e) {} });
  return k;
}
