import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const policy = readFileSync(new URL('../privacy.html', import.meta.url), 'utf8');
const dashboard = readFileSync(new URL('../dashboard.html', import.meta.url), 'utf8');
test('public Viewer policy accurately identifies the app and its providers', () => {
  for (const phrase of ['OAFLIX Viewer Android app','Supabase','Firebase Cloud Messaging','Cloudflare','watch history','data retention','oaflixofficial@gmail.com']) assert.ok(policy.includes(phrase), phrase);
  assert.doesNotMatch(policy, /visual preview|GitHub Pages hosting|No OAFLIX account database/);
  assert.doesNotMatch(policy, /<script\b/);
});
test('account deletion has an accessible section and direct email request link', () => {
  assert.match(policy, /id="account-deletion"/);
  assert.match(policy, /href="#account-deletion"/);
  assert.match(policy, /mailto:oaflixofficial@gmail.com\?subject=OAFLIX%20Viewer%20account%20deletion/);
  assert.match(policy, /Delete My Account/);
});
test('the installed Viewer profile links to the public policy', () => {
  assert.match(dashboard, /id="profile-panel"[\s\S]*?<a href="privacy.html">Privacy Policy <span>›<\/span><\/a>/);
});
