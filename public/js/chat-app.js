// Chat-only entry (chat.html): flag + always land on the Chat page. (External file because CSP = script-src 'self')
window.PB_CHAT_APP = 1;
if (!/^#\/chat/.test(location.hash)) location.hash = '#/chat';
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.PB_INSTALL = e; });
