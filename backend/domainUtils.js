const { isIP } = require('node:net');

const DOMAIN_PATTERN =
  /^(?=.{1,253}$)(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i;

const DKIM_SELECTOR = 'mail';

function normalizeDomain(domain) {
  if (typeof domain !== 'string') {
    return null;
  }

  const normalizedDomain = domain.trim().toLowerCase();
  return DOMAIN_PATTERN.test(normalizedDomain) && !isIP(normalizedDomain)
    ? normalizedDomain
    : null;
}

function getDomainsFromAddresses(addresses) {
  const domains = addresses
    .map((address) => {
      if (typeof address !== 'string') {
        return null;
      }

      const separatorIndex = address.lastIndexOf('@');
      if (separatorIndex < 1) {
        return null;
      }

      return normalizeDomain(address.slice(separatorIndex + 1));
    })
    .filter(Boolean);

  return [...new Set(domains)].sort();
}

function getDomainFromDkimPath(filePath) {
  if (typeof filePath !== 'string') {
    return null;
  }

  const openDkimMarker = '/opendkim/keys/';
  const openDkimIndex = filePath.indexOf(openDkimMarker);

  if (openDkimIndex !== -1) {
    const relativePath = filePath.slice(openDkimIndex + openDkimMarker.length);
    return normalizeDomain(relativePath.split('/')[0]);
  }

  const fileName = filePath.split(/[\\/]/).pop();
  const currentLayoutSuffix = `-${DKIM_SELECTOR}.public.dns.txt`;

  if (fileName.endsWith(currentLayoutSuffix)) {
    return normalizeDomain(
      fileName.slice(0, -currentLayoutSuffix.length),
    );
  }

  const legacyRspamdMatch = fileName.match(
    /^(?:[a-z\d]+-\d+-)?mail-(.+)\.public\.dns\.txt$/i,
  );

  return legacyRspamdMatch ? normalizeDomain(legacyRspamdMatch[1]) : null;
}

function getDkimRecordPaths(domain) {
  return [
    `/tmp/docker-mailserver/rspamd/dkim/${domain}-${DKIM_SELECTOR}.public.dns.txt`,
    `/tmp/docker-mailserver/rspamd/dkim/rsa-2048-${DKIM_SELECTOR}-${domain}.public.dns.txt`,
    `/tmp/docker-mailserver/opendkim/keys/${domain}/${DKIM_SELECTOR}.txt`,
  ];
}

function getDkimPrivateKeyPaths(domain) {
  return [
    `/tmp/docker-mailserver/rspamd/dkim/${domain}-${DKIM_SELECTOR}.private`,
    `/tmp/docker-mailserver/rspamd/dkim/rsa-2048-${DKIM_SELECTOR}-${domain}.private.txt`,
    `/tmp/docker-mailserver/opendkim/keys/${domain}/${DKIM_SELECTOR}.private`,
  ];
}

module.exports = {
  DKIM_SELECTOR,
  getDkimPrivateKeyPaths,
  getDkimRecordPaths,
  getDomainFromDkimPath,
  getDomainsFromAddresses,
  normalizeDomain,
};