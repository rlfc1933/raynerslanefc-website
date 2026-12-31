'use strict';
const { test, expect } = require('@playwright/test');
const { open } = require('./_helpers');

test('one club photograph with direct links to fixtures, match centre and the ground', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-31T10:00:00Z'));
  await open(page, '/');
  const hero=page.locator('.lane-hero');
  await expect(hero.locator('.poster-switch,[data-story]')).toHaveCount(0);
  await expect(hero.getByRole('heading',{name:'Up the Lane'})).toBeVisible();
  await hero.locator('.rail-photo img').evaluate(img=>img.decode());
  await expect(hero.locator('.kl-btn--solid')).toHaveAttribute('href','fixtures.html');
  await expect(hero.locator('.kl-btn--line')).toHaveAttribute('href','matchday.html');
  await expect(hero.locator('#kl-bug')).toHaveAttribute('href',/^(match-centre|fixtures)\.html/);
  for(const width of [320,390,430,768]){
    await page.setViewportSize({width,height:width<375?654:844});
    const actions=await hero.locator('.kl-hero__acts a').evaluateAll(items=>items.map(el=>el.getBoundingClientRect().toJSON()));
    expect(actions).toHaveLength(2);
    expect(Math.abs(actions[0].top-actions[1].top)).toBeLessThan(3);
    expect(actions[1].right).toBeLessThanOrEqual(width);
    expect(Math.min(...actions.map(a=>a.height))).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBe(0);
  }
});

test('the entire membership tier selects its own registration option', async ({page})=>{
  await open(page,'/membership.html');
  const tier=page.locator('.mb-col').last();
  await tier.locator('.mb-col__price').click();
  await expect(page.locator('#memb-f3')).toHaveValue(/Club 1933/);
  await expect(page).toHaveURL(/#register$/);
});
