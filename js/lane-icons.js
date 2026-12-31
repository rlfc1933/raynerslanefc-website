// 24-unit pitch grid. The second path can move without shifting the outline.
(function(){
  const paths={
    home:['M2 20V9l10-5 10 5v11H2ZM6 20v-7h12v7','M9 9h6M9 17h6'],
    news:['M3 4h15v14a2 2 0 0 0 4 0V8h-4M3 4v14a2 2 0 0 0 2 2h15M7 14h7M7 17h4','M7 8h7v3H7z'],
    fix:['M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4Z','M15 5v2m0 4v2m0 4v2M7 10h4m-4 4h2'],
    squad:['M8 4 2 7l2 5 3-1v10h10V11l3 1 2-5-6-3q-4 4-8 0Z','M10 10v6m4-6v6'],
    more:['M3 6h18M3 18h18','M3 12h12m4 0h2'],
    programme:['M12 6Q7 3 2 4v15q5-1 10 2 5-3 10-2V4q-5-1-10 2v15','M5 9l4 1m6 0 4-1'],
    gamedaysignups:['M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4','M7 12l3 3 7-7'],
    matchday:['M2 4h20v14H2zM8 21h8M12 4v14','M6 9h1v4m9-4h2v4h-2z'],
    onward:['M2 12h19','m13 4 8 8-8 8']
  };
  window.laneIcon=function(name){
    const p=paths[name==='fixtures'?'fix':name];
    return p?'<svg class="rl-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+p[0]+'"/><path class="detail" d="'+p[1]+'"/></svg>':'';
  };
})();

// Public shell and Staff HQ use the same controls, including lazy panels.
if (typeof document !== 'undefined' && !document.querySelector('script[src$="/floodlights.js"]')) {
  const lights = document.createElement('script');
  lights.src = '/js/floodlights.js';
  document.head.appendChild(lights);
}
