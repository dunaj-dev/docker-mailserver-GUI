import React, { useEffect, useState } from 'react';
import { Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import Login from './components/Login';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import Accounts from './pages/Accounts';
import Aliases from './pages/Aliases';
import Domains from './pages/Domains';
import Settings from './pages/Settings';
import Container from 'react-bootstrap/Container'; // Import Container
import Row from 'react-bootstrap/Row'; // Import Row
import Col from 'react-bootstrap/Col'; // Import Col
import { useTranslation } from 'react-i18next';
import {
  authenticate,
  clearAuthentication,
  hasSavedCredentials,
  verifyAuthentication,
} from './services/api';

function App() {
  const { t } = useTranslation();
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingAuthentication, setCheckingAuthentication] = useState(true);

  useEffect(() => {
    if (!hasSavedCredentials()) {
      setCheckingAuthentication(false);
      return;
    }

    verifyAuthentication()
      .then(() => setAuthenticated(true))
      .catch(() => clearAuthentication())
      .finally(() => setCheckingAuthentication(false));
  }, []);

  const handleLogin = async (username, password) => {
    await authenticate(username, password);
    setAuthenticated(true);
  };

  const handleLogout = () => {
    clearAuthentication();
    setAuthenticated(false);
  };

  if (checkingAuthentication) {
    return (
      <Container className="py-5 text-center">
        <div className="spinner-border" role="status">
          <span className="visually-hidden">{t('auth.loading')}</span>
        </div>
      </Container>
    );
  }

  if (!authenticated) {
    return (
      <>
        <Navbar />
        <Login onLogin={handleLogin} />
      </>
    );
  }

  return (
    <div>
      <Navbar onLogout={handleLogout} />
      <Container fluid>
        <Row>
          {/* Sidebar column */}
          <Col md={2} className="p-0 sidebar-col">
            {' '}
            {/* Added sidebar-col for potential custom styling */}
            <Sidebar />
          </Col>
          {/* Main content column */}
          <Col md={10} className="main-content">
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/accounts" element={<Accounts />} />
              <Route path="/aliases" element={<Aliases />} />
              <Route path="/domains" element={<Domains />} />
              <Route path="/settings" element={<Settings />} />
            </Routes>
          </Col>{' '}
          {/* Close Main content column */}
        </Row>{' '}
        {/* Close Row */}
      </Container>{' '}
      {/* Close Container */}
    </div>
  );
}

export default App;
