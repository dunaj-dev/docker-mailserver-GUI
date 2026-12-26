import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertMessage, Button, Card } from '../components';

const Settings = () => {
  const { t } = useTranslation();

  return (
    <div>
      <h2 className="mb-4">{t('settings.title')}</h2>

      <Card title="settings.configTitle" className="mb-4">
        <p>{t('settings.environmentInfo')}</p>
        <pre className="bg-light border rounded p-3 mb-3">
          DOCKER_CONTAINER=mailserver
        </pre>
        <AlertMessage type="warning" message="settings.socketWarning" />
      </Card>

      <Card title="settings.aboutTitle">
        <Card.Text>{t('settings.aboutDescription')}</Card.Text>
        <Card.Text>
          <strong>{t('settings.version')}:</strong> 1.0.0
        </Card.Text>
        <Card.Text>
          {' '}
          {/* Use Card.Text */}
          <a
            href="https://github.com/docker-mailserver/docker-mailserver"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Button
              variant="outline-primary"
              icon="github"
              text="settings.githubLink"
            />
          </a>
        </Card.Text>
      </Card>
    </div>
  );
};

export default Settings;
