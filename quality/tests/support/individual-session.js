// Real md-session, staff-store and signed requests with isolated test users.
'use strict';
const { randomBytes } = require('node:crypto');
const { expect } = require('@playwright/test');
const { makeDriver } = require('../../../tests/helpers/staff-store-driver');
const password = randomBytes(20).toString('hex');

async function staffRoutes(page) {
  process.env.MD_TOKEN_SECRET = randomBytes(32).toString('hex');
  const staff = require('../../../netlify/functions/lib/staff-store');
  const session = require('../../../netlify/functions/md-session');
  staff._setDriver(makeDriver());
  for (const username of ['Pete (test)', 'Jenny (test)', 'Nigel', 'Pete Singh']) {
    await staff.createUser({ username, role: username.startsWith('Pete') ? 'Chairman' : 'Club Secretary' });
    await staff.setPassword(username, password);
  }
  await page.route('**/.netlify/functions/md-session', async route => {
    const req = route.request();
    const result = await session.handler({httpMethod: req.method(), body: req.postData(), headers: req.headers()});
    await route.fulfill({status: result.statusCode, headers: result.headers, body: result.body});
  });
}

async function asActor(page, username = 'Pete (test)') {
  await page.evaluate(() => { window.staffAuthenticate('Confirm your account'); });
  await enterAccount(page, username);
}

async function enterAccount(page, username) {
  const dialog = page.locator('#staff-confirm');
  await dialog.locator('[name=username]').fill(username);
  await dialog.locator('[name=password]').fill(password);
  await dialog.getByRole('button', {name: 'Confirm'}).click();
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => window.staffSession().username)).toBe(username);
}

module.exports = { staffRoutes, asActor, enterAccount };
