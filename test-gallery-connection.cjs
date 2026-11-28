const {createHmac, randomUUID} = require('node:crypto');
async function main() {
  const raw = process.env.SPORTS_GALLERY_SCRIPT_URL;
  const secret = process.env.SPORTS_GALLERY_SCRIPT_SECRET;
  if (!raw || !secret) throw new Error('MISSING_ENV: check .env.local');
  if (!/^[a-f0-9]{64}$/i.test(secret)) throw new Error('INVALID_SECRET_FORMAT: check GALLERY_SECRET');
  let url;
  try { url = new URL(raw); } catch { throw new Error('INVALID_SCRIPT_URL'); }
  if (url.origin !== 'https://script.google.com' || !/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url.pathname) || url.search || url.hash || url.username || url.password) throw new Error('INVALID_SCRIPT_URL');
  const payload = JSON.stringify({action:'ping',ts:Date.now(),nonce:randomUUID()});
  const signature = createHmac('sha256',secret).update(payload,'utf8').digest('hex');
  let res;
  try { res = await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payload,signature}),redirect:'follow',signal:AbortSignal.timeout(30000)}); }
  catch { throw new Error('NETWORK_OR_TIMEOUT: check internet and deployment'); }
  if (!res.ok) throw new Error('HTTP_'+res.status+': check Web App access');
  let j;
  try { j=await res.json(); } catch { throw new Error('NOT_JSON: check Web App deployment and access'); }
  if (j?.ok !== true) {
    const allowed=['UNAUTHORIZED','EXPIRED','INVALID_REQUEST','DRIVE_OPERATION_FAILED','UNKNOWN_ACTION','POST_REQUIRED','REPLAY'];
    throw new Error(allowed.includes(j?.error)?j.error:'UNEXPECTED_RESPONSE');
  }
  console.log('READY - Google Drive connection OK');
  console.log('Read-only ping passed. No files created or changed.');
}
main().catch(e=>{console.error('FAILED - '+e.message);process.exitCode=1;});
