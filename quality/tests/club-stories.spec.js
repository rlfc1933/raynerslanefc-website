// Club stories should work as controls with motion disabled and a keyboard.
'use strict';
const { test, expect } = require('@playwright/test');
const { open } = require('./_helpers');

test.beforeEach(async ({ page }, info) => {
  test.skip(!['desktop-1440','phone'].includes(info.project.name), 'Club journeys run on phone and desktop');
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('A supporter can turn a match story over, return, filter by position and read the profile', async ({page}) => {
  await open(page,'/squad.html');
  const turns = page.locator('.sq-turn');
  await expect(turns.first()).toBeVisible();
  for (const turn of await turns.all()) {
    await turn.press('Enter');
    await expect(turn).toHaveAttribute('aria-expanded','true');
    await expect(page.locator('.sq-back:visible a')).toHaveCount(1);
    await turn.press('Space');
    await expect(turn).toHaveAttribute('aria-expanded','false');
  }
  const positions = page.locator('.filter-tab:visible:not([data-pos=all])');
  expect(await positions.count()).toBeGreaterThan(0);
  for (const position of await positions.all()) {
    await position.click();
    const group = page.locator('.squad-group:visible');
    await expect(group).toHaveCount(1);
    await expect(group).toHaveAttribute('data-pos',await position.getAttribute('data-pos'));
  }
  await page.locator('.filter-tab[data-pos=all]').click();
  await turns.first().click();
  const story = await page.locator('.sq-back:visible p').innerText();
  await page.locator('.sq-back:visible a').click();
  await expect(page.locator('.story-moment')).toContainText(story);
});

test('The supporter count renders the confirmed proportion, or no gauge if offline', async ({page}) => {
  let available = true;
  await page.route('**/.netlify/functions/lane-100', r => available ?
    r.fulfill({json:{ok:true,count:37,target:100,wall:[]}}) : r.fulfill({status:503,body:'{}'}));
  await open(page,'/lane-100.html');
  await expect(page.locator('.lane-meter circle').last()).toHaveAttribute('stroke-dashoffset','63');
  await expect(page.locator('#l100-count [role=status]')).toContainText('37 of 100');
  available = false;
  await page.reload();
  await expect(page.locator('#l100-count')).toHaveAttribute('data-state','unavailable');
  await expect(page.locator('.lane-meter')).toHaveCount(0);
});

test('The ground plan and kit route give text directions and the poster has keyboard control', async ({page}) => {
  for (const [path, key, val, text] of [['matchday','spot','pitch','Broadfields United'],['acerbis','place','italy','Albino']]) {
    await open(page,'/'+path+'.html');
    const btn = page.locator('button[data-'+key+'='+val+']');
    await btn.press('Space');
    await expect(btn).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('#lf-'+key)).toContainText(text);
  }
  await open(page,'/gallery.html');
  await page.locator('[data-poster="100"]').click();
  const input = page.locator('#lf-comparison');
  await expect(input).toHaveValue('100');
  await input.press('Home');
  await expect(input).toHaveValue('0');
  await expect(input).toHaveAttribute('aria-valuetext',/100% original photo/);
});

test('History chapters and every Lane Card shortcut lead somewhere', async ({page}) => {
  for (const [path, links] of [['history','.story-years a'],['fan-zone','.lf-orbit nav a']]) {
    await open(page,'/'+path+'.html');
    await expect(page.locator(links).first()).toBeVisible();
    for (const link of await page.locator(links).all()) {
      const hash = await link.getAttribute('href');
      await expect(page.locator(hash)).toHaveCount(1);
      await link.press('Enter');
      await expect.poll(() => new URL(page.url()).hash).toBe(hash);
    }
  }
});
