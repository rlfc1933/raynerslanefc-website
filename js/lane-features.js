// Each story stands on its own. A static page still shows both locations,
// the ground labels, a sample Lane Card and the finished poster.
(function () {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const scenes = document.querySelectorAll('[data-lf-scene]');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('lf-in');
        observer.unobserve(entry.target);
      }
    }, {threshold: .25});
    scenes.forEach(scene => observer.observe(scene));
  }

  function choose(group, key, action) {
    if (!group) return;
    const buttons = group.querySelectorAll('button');
    function mark(value) {
      buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset[key] === value)));
    }
    buttons.forEach(button => button.addEventListener('click', () => {
      const value = button.dataset[key];
      mark(value);
      action(value);
    }));
    group.hidden = false;
    return mark;
  }

  function locations(scene, key, captions) {
    if (!scene) return;
    const caption = $('#lf-' + key);
    choose(scene.parentElement.querySelector('.lf-choice'), key, value => {
      scene.dataset[key] = value;
      caption.textContent = captions[value];
      const arc = scene.querySelector('.lf-arc');
      if (arc) arc.setAttribute('d', value === 'italy'
        ? 'M230 156 Q396 89 370 278' : 'M370 278 Q396 89 230 156');
      scene.classList.remove('lf-in');
      void scene.offsetWidth;
      scene.classList.add('lf-in');
    });
  }
  locations($('.lf-globe'), 'place', {
    italy: 'In Albino, near Bergamo, Franco Acerbis started by making parts for motocross bikes.',
    harrow: 'In Harrow, the Lane run out in yellow and green. Acerbis supplied the 2026/27 playing kit free of charge.'
  });
  locations($('.lf-plan'), 'spot', {
    clubhouse: 'Meeting friends before kick-off? Look for the long building beside the pitch. The bar is open to supporters on matchdays.',
    pitch: 'The Lane and Broadfields United share the 3G pitch. Check the home team on your fixture before you travel.'
  });

  const slider = $('#lf-comparison');
  if (slider) {
    const mark = choose($('.lf-print .lf-choice'), 'poster', value => {
      slider.value = value;
      render();
    });
    function render() {
      const percent = slider.value;
      $('.lf-proof').style.setProperty('--proof', percent + '%');
      slider.setAttribute('aria-valuetext', percent + '% poster, ' + (100 - Number(percent)) + '% original photo');
      mark(percent);
    }
    slider.addEventListener('input', render);
    slider.hidden = $('.lf-divider').hidden = $('#lf-instructions').hidden = false;
    render();
  }
})();
