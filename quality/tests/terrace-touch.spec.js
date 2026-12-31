'use strict';
const { test, expect } = require('@playwright/test');
const { open } = require('./_helpers');

test('match poster keeps team order and both actions at phone widths', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-31T10:00:00Z'));
  await open(page, '/');
  await page.evaluate(() => {
    document.dispatchEvent(new CustomEvent('lane:poster', {detail: {fixture: {
      opponent:'Ardley United', isHome:false, kickoffAt:'2027-01-02T15:00:00Z',
      venue:'Ardley Playing Fields'
    }}}));
  });
  const hero = page.locator('.lane-hero');
  await expect(hero).toHaveAttribute('data-cover','match');
  for(const width of [320,390,430,768]){
    await page.setViewportSize({width,height:width<375?654:844});
    await page.waitForTimeout(550);
    const left=await hero.locator('.rival').boundingBox();
    const right=await hero.locator('.poster-duel>img').boundingBox();
    expect(left.x+left.width).toBeLessThan(right.x);
    const actions=await hero.locator('.kl-hero__acts a').evaluateAll(items=>items.map(el=>{
      const r=el.getBoundingClientRect();
      return {top:r.top,right:r.right,height:r.height};
    }));
    expect(actions).toHaveLength(2);
    expect(Math.abs(actions[0].top-actions[1].top)).toBeLessThan(3);
    expect(actions[1].right).toBeLessThanOrEqual(width);
    expect(Math.min(...actions.map(a=>a.height))).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBe(0);
  }
  await hero.locator('[data-story=match]').press('ArrowRight');
  await expect(hero).toHaveAttribute('data-cover','club');
  await hero.locator('[data-story=club]').press('End');
  await expect(hero).toHaveAttribute('data-cover','ground');
  await expect(hero.locator('.kl-btn--solid')).toHaveAttribute('href','matchday.html');
});

test('the entire membership tier selects its own registration option', async ({page})=>{
  await open(page,'/membership.html');
  const tier=page.locator('.mb-col').last();
  await tier.locator('.mb-col__price').click();
  await expect(page.locator('#memb-f3')).toHaveValue(/Club 1933/);
  await expect(page).toHaveURL(/#register$/);
});
