const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getDkimPrivateKeyPaths,
  getDkimRecordPaths,
  getDomainFromDkimPath,
  getDomainsFromAddresses,
  normalizeDomain,
} = require('../domainUtils');

test('normalizeDomain trims and lowercases valid domain names', () => {
  assert.equal(normalizeDomain(' Example.COM '), 'example.com');
});

test('normalizeDomain rejects invalid domain names', () => {
  for (const domain of [
    '',
    'localhost',
    '-example.com',
    'example-.com',
    'example..com',
    'example.com/path',
    'example.com; touch /tmp/unexpected',
    '192.168.1.1',
  ]) {
    assert.equal(normalizeDomain(domain), null, domain);
  }
});

test('getDomainsFromAddresses returns sorted unique mail domains', () => {
  assert.deepEqual(
    getDomainsFromAddresses([
      'alice@Example.com',
      'alias@example.com',
      'user@second.example',
      'invalid-address',
    ]),
    ['example.com', 'second.example'],
  );
});

test('getDomainFromDkimPath supports OpenDKIM and current Rspamd layouts', () => {
  assert.equal(
    getDomainFromDkimPath(
      '/tmp/docker-mailserver/opendkim/keys/example.com/mail.txt',
    ),
    'example.com',
  );
  assert.equal(
    getDomainFromDkimPath(
      '/tmp/docker-mailserver/rspamd/dkim/example.com-mail.public.dns.txt',
    ),
    'example.com',
  );
});

test('getDomainFromDkimPath supports the older Rspamd filename layout', () => {
  assert.equal(
    getDomainFromDkimPath(
      '/tmp/docker-mailserver/rspamd/dkim/rsa-2048-mail-example.com.public.dns.txt',
    ),
    'example.com',
  );
});

test('getDkimRecordPaths covers current and legacy DMS key backends', () => {
  assert.deepEqual(getDkimRecordPaths('example.com'), [
    '/tmp/docker-mailserver/rspamd/dkim/example.com-mail.public.dns.txt',
    '/tmp/docker-mailserver/rspamd/dkim/rsa-2048-mail-example.com.public.dns.txt',
    '/tmp/docker-mailserver/opendkim/keys/example.com/mail.txt',
  ]);
});

test('getDkimPrivateKeyPaths covers known DKIM key layouts', () => {
  assert.deepEqual(getDkimPrivateKeyPaths('example.com'), [
    '/tmp/docker-mailserver/rspamd/dkim/example.com-mail.private',
    '/tmp/docker-mailserver/rspamd/dkim/rsa-2048-mail-example.com.private.txt',
    '/tmp/docker-mailserver/opendkim/keys/example.com/mail.private',
  ]);
});