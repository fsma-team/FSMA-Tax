const b = new Uint8Array(32); crypto.getRandomValues(b);
const k = document.getElementById('k'); k.value = btoa(String.fromCharCode(...b));
document.getElementById('copy').onclick = async () => { k.select(); try { await navigator.clipboard.writeText(k.value); } catch { document.execCommand('copy'); } document.getElementById('copy').textContent = 'Copied ✓'; };

// v45: Chat secrets
const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const pep = new Uint8Array(32); crypto.getRandomValues(pep); document.getElementById('pep').value = b64u(pep);
crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']).then(async (kp) => {
  document.getElementById('vpub').value = b64u(await crypto.subtle.exportKey('raw', kp.publicKey));
  document.getElementById('vpriv').value = (await crypto.subtle.exportKey('jwk', kp.privateKey)).d;
});
document.querySelectorAll('[data-copy]').forEach((b) => { b.onclick = async (e) => { e.preventDefault(); const i = document.getElementById(b.dataset.copy); i.select(); try { await navigator.clipboard.writeText(i.value); } catch { document.execCommand('copy'); } b.textContent = 'Copied ✓'; }; });
