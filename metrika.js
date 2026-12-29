const METRIKA_ID = 116280034;
const tracking = location.hostname.endsWith('github.io');

if (tracking) {
  window.ym = window.ym || function () { (window.ym.a = window.ym.a || []).push(arguments); };
  window.ym.l = Date.now();
}

function startMetrika() {
  if (!tracking) return;
  // Telegram передаёт данные игрока в адресе: убираем их до запуска счётчика
  history.replaceState(null, '', location.pathname);
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + METRIKA_ID;
  document.head.appendChild(script);
  window.ym(METRIKA_ID, 'init', { accurateTrackBounce: true, trackLinks: true, webvisor: false });
}
