import {test, expect} from '@playwright/test';
import {MongoMemoryServer} from 'mongodb-memory-server-core';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import path from 'node:path';
import {createFirstUser} from '../packages/cli/src/first-user.mjs';

let mongo, server, origin;
let logs = '';
const project = path.resolve('apps/playground');
const user = {email: 'runtime@example.test', password: 'runtime-test-passphrase'};

test.beforeAll(async () => {
  test.setTimeout(120_000);
  mongo = await MongoMemoryServer.create({binary: {version: '8.0.17'}, instance: {launchTimeout: 60000}});
  await createFirstUser('.', user, {uri: mongo.getUri(), databaseName: 'runtime_tests'});
  const socket = createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  origin = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [path.join(project, 'node_modules/next/dist/bin/next'), process.env.CMS_TEST_DEV === '1' ? 'dev' : 'start', '--hostname', '127.0.0.1', '--port', String(port)], {
    cwd: project,
    env: {...process.env, NEXT_TELEMETRY_DISABLED: '1', MONGODB_URI: mongo.getUri(), MONGODB_DATABASE: 'runtime_tests'},
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.on('error', error => {logs += error.message;});
  for (const stream of [server.stdout, server.stderr]) stream.on('data', chunk => {logs = (logs + chunk).slice(-16000);});
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    try {if ((await fetch(origin + '/api/cms/_system/health', {signal: AbortSignal.timeout(2000)})).ok) {ready = true; break;}} catch {}
    if (server.exitCode !== null) break;
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  expect(ready, logs).toBe(true);
});

test.afterAll(async () => {
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = new Promise(resolve => server.once('exit', resolve));
    server.kill();
    await exited;
  }
  await mongo?.stop();
});

test.afterEach(async ({}, info) => {
  if (info.status !== info.expectedStatus) console.error(logs);
});

test('production SSR, hydration and authenticated CRUD have no browser runtime errors', async ({page}) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {if (message.type() === 'error') errors.push(message.text());});
  expect((await page.goto(origin)).status()).toBe(200);
  await expect(page.getByRole('heading', {name: 'Host home'})).toBeVisible();
  await expect(page.locator('.ncc-admin')).toHaveCount(0);
  expect((await page.goto(origin + '/admin')).status()).toBe(200);
  await expect(page.getByText('Next Content CMS', {exact: true})).toBeVisible();
  await expect(page.locator('body')).not.toContainText('J&J');
  await expect(page.locator('.ncc-login button[type="submit"]')).toHaveCSS('background-color', 'rgb(79, 70, 229)');
  await page.screenshot({path: '.artifacts/generic-login-light.png'});
  await page.emulateMedia({colorScheme: 'dark'});
  await expect(page.locator('.ncc-auth-theme')).toHaveAttribute('data-theme', 'dark');
  const background = await page.locator('.ncc-admin').evaluate(element => getComputedStyle(element).backgroundColor);
  const channels = background.match(/\d+/g).map(Number);
  expect(channels[0]).toBe(channels[1]);
  expect(channels[1]).toBe(channels[2]);
  expect(channels[0]).toBeLessThan(40);
  await page.screenshot({path: '.artifacts/generic-login-dark.png'});
  await page.emulateMedia({colorScheme: 'light'});
  await page.getByLabel('Email', {exact: true}).fill(user.email);
  await page.getByLabel('Password', {exact: true}).fill(user.password);
  const login = page.waitForResponse(response => response.url().endsWith('/_system/auth/login') && response.request().method() === 'POST', {timeout: 60000});
  await page.getByRole('button', {name: 'Sign in', exact: true}).click();
  expect((await login).status()).toBe(200);
  await expect(page.getByRole('heading', {name: 'Your workspace'})).toBeVisible();
  await page.goto(origin + '/admin/collections/posts/new');
  await page.getByLabel(/^Title/).fill('Node 22 production rendering');
  await page.getByLabel(/^Slug/).fill('node22-production');
  await page.getByRole('button', {name: 'Save', exact: true}).click();
  await expect(page).toHaveURL(/\/admin\/collections\/posts\/[a-f0-9-]+$/);
  await expect(page.getByLabel(/^Title/)).toHaveValue('Node 22 production rendering');
  await page.getByRole('button', {name: 'Publish', exact: true}).click();
  await expect(page.locator('.ncc-status')).toHaveText('published');
  await page.reload();
  await expect(page.getByLabel(/^Title/)).toHaveValue('Node 22 production rendering');
  const response = await page.request.get(origin + '/api/cms/posts');
  expect(response.status()).toBe(200);
  expect((await response.json()).docs[0].title).toBe('Node 22 production rendering');
  await page.goto(origin + '/admin/collections/pages/new');
  const builder = page.getByRole('dialog', {name: 'Page builder', exact: true});
  await expect(builder).toBeVisible();
  const editor = builder.locator('[data-builder-theme]');
  await expect(editor).toHaveCSS('position', 'fixed');
  await expect(editor).toHaveCSS('display', 'flex');
  await expect(editor).toHaveCSS('flex-direction', 'column');
  await page.getByLabel('Page name', {exact: true}).fill('Cache Components builder');
  await page.getByLabel('Page name', {exact: true}).blur();
  await builder.getByRole('button', {name: 'Save draft', exact: true}).click();
  await expect(page).toHaveURL(/\/admin\/collections\/pages\/[a-f0-9-]+$/);
  await page.reload();
  await expect(builder).toBeVisible();
  await expect(editor).toHaveCSS('position', 'fixed');
  await expect(page.getByLabel('Page name', {exact: true})).toHaveValue('Cache Components builder');
  await page.screenshot({path: '.artifacts/page-builder-cache-components.png'});
  await builder.getByTitle('Close editor').click();
  await expect(page).toHaveURL(origin + '/admin/collections/pages');
  await page.getByRole('button', {name: 'Sign out', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Sign in', exact: true})).toBeVisible();
  expect((await page.request.get(origin + '/api/cms/_system/auth/me')).status()).toBe(401);
  expect(errors, 'Browser console and uncaught errors').toEqual([]);
  expect(logs).not.toMatch(/TypeError|ReferenceError|Hydration failed|blocking-route|Uncached data was accessed|blocking prerender/i);
});
