const pages = [['home','Home','⌂'],['history','My rides','↗'],['wallet','Wallet','◉'],['profile','Profile','○']];
export function initializeNavigation() {
 const nav = document.querySelector('[data-navigation]');
 if (!nav) return;
 const current = document.body.dataset.page;
 for (const [page,label,icon] of pages) {
  const link = document.createElement('a'); link.href = `${page}.html`;
  if (current === page || (current === 'settings' && page === 'profile')) { link.className='active'; if(current === page) link.setAttribute('aria-current','page'); }
  const symbol=document.createElement('span'); symbol.textContent=icon; symbol.setAttribute('aria-hidden','true');
  const text=document.createElement('small'); text.textContent=label; text.dataset.i18n=page === 'history' ? 'rides' : page;
  link.append(symbol,text); nav.append(link);
 }
}
