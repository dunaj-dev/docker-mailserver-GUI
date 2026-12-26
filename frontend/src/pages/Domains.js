import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getDomains, onboardDomain } from '../services/api';
import {
  AlertMessage,
  Button,
  Card,
  FormField,
  LoadingSpinner,
} from '../components';

const Domains = () => {
  const { t } = useTranslation();
  const [domains, setDomains] = useState([]);
  const [domain, setDomain] = useState('');
  const [dkimRecord, setDkimRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [workingDomain, setWorkingDomain] = useState('');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    fetchDomains();
  }, []);

  const fetchDomains = async () => {
    try {
      setLoading(true);
      setDomains(await getDomains());
      setError(null);
    } catch {
      console.error(t('api.errors.fetchDomains'));
      setError('domains.cannotLoad');
    } finally {
      setLoading(false);
    }
  };

  const handleOnboardDomain = async (targetDomain) => {
    setError(null);
    setNotice('');
    setDkimRecord(null);

    try {
      setWorkingDomain(targetDomain);
      const result = await onboardDomain(targetDomain);
      setDomain(result.domain);
      setDomains((currentDomains) =>
        [...new Set([...currentDomains, result.domain])].sort()
      );
      setDkimRecord(result);
      setNotice(result.created ? 'domains.keyCreated' : 'domains.keyExists');
    } catch {
      console.error(t('api.errors.onboardDomain'));
      setError('domains.cannotCreate');
    } finally {
      setWorkingDomain('');
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    const normalizedDomain = domain.trim().toLowerCase();
    if (!normalizedDomain) {
      setError('domains.domainRequired');
      return;
    }

    handleOnboardDomain(normalizedDomain);
  };

  return (
    <div>
      <h2 className="mb-4">{t('domains.title')}</h2>
      <AlertMessage type="danger" message={error} />
      <AlertMessage type="success" message={notice} />
      <AlertMessage type="info" message="domains.onboardingInfo" />

      <Card title="domains.onboardTitle" className="mb-4">
        <form onSubmit={handleSubmit} className="form-wrapper">
          <FormField
            type="text"
            id="mailDomain"
            name="domain"
            label="domains.domainLabel"
            value={domain}
            onChange={(event) => setDomain(event.target.value)}
            placeholder={t('domains.domainPlaceholder')}
            helpText="domains.domainHelp"
            autoComplete="off"
            required
          />
          <Button
            type="submit"
            variant="primary"
            text="domains.createDkim"
            icon="key"
            disabled={!!workingDomain}
          />
        </form>
      </Card>

      <Card title="domains.existingTitle" className="mb-4">
        {loading ? (
          <LoadingSpinner />
        ) : domains.length === 0 ? (
          <p className="mb-0">{t('domains.noDomains')}</p>
        ) : (
          <ul className="list-group">
            {domains.map((mailDomain) => (
              <li
                className="list-group-item d-flex justify-content-between align-items-center gap-3"
                key={mailDomain}
              >
                <span>{mailDomain}</span>
                <Button
                  variant="outline-primary"
                  size="sm"
                  text="domains.createDkim"
                  icon="key"
                  disabled={!!workingDomain}
                  onClick={() => handleOnboardDomain(mailDomain)}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>

      {dkimRecord && (
        <Card title="domains.dkimRecordTitle" className="mb-4">
          <p>
            <strong>{t('domains.domainLabel')}:</strong> {dkimRecord.domain}
          </p>
          <p>
            <strong>{t('domains.dnsName')}:</strong> {dkimRecord.dnsName}
          </p>
          <p>{t('domains.dkimRecordHelp')}</p>
          <pre className="bg-light border rounded p-3 text-break mb-0">
            {dkimRecord.record}
          </pre>
        </Card>
      )}

      <Card title="domains.dnsChecklistTitle">
        <p>{t('domains.dnsChecklistIntro')}</p>
        <ol className="mb-0">
          <li>{t('domains.mxStep')}</li>
          <li>{t('domains.spfStep')}</li>
          <li>{t('domains.dkimStep')}</li>
          <li>{t('domains.dmarcStep')}</li>
        </ol>
        <AlertMessage
          type="warning"
          className="mt-3 mb-0"
          message="domains.restartNotice"
        />
      </Card>
    </div>
  );
};

export default Domains;