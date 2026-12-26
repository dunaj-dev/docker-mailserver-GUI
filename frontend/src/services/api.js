import axios from 'axios';

// Fallback to '/api' if environment variable is not available
const API_URL =
  (typeof process !== 'undefined' &&
    process.env &&
    process.env.REACT_APP_API_URL) ||
  '/api';
const AUTH_STORAGE_KEY = 'adminCredentials';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

const savedCredentials =
  typeof window !== 'undefined'
    ? window.sessionStorage.getItem(AUTH_STORAGE_KEY)
    : null;

if (savedCredentials) {
  api.defaults.headers.common.Authorization = `Basic ${savedCredentials}`;
}

export const hasSavedCredentials = () =>
  typeof window !== 'undefined' &&
  Boolean(window.sessionStorage.getItem(AUTH_STORAGE_KEY));

export const authenticate = async (username, password) => {
  const credentials = new TextEncoder().encode(`${username}:${password}`);
  const binaryCredentials = Array.from(credentials, (byte) =>
    String.fromCharCode(byte),
  ).join('');
  const encodedCredentials = window.btoa(binaryCredentials);
  const authorization = `Basic ${encodedCredentials}`;

  await api.get('/auth', { headers: { Authorization: authorization } });
  window.sessionStorage.setItem(AUTH_STORAGE_KEY, encodedCredentials);
  api.defaults.headers.common.Authorization = authorization;
};

export const verifyAuthentication = () => api.get('/auth');

export const clearAuthentication = () => {
  if (typeof window !== 'undefined') {
    window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
  }
  delete api.defaults.headers.common.Authorization;
};

// Server status API
export const getServerStatus = async () => {
  try {
    const response = await api.get('/status');
    return response.data;
  } catch (error) {
    console.error('Error fetching server status');
    throw error;
  }
};

// API dla kont email
export const getAccounts = async () => {
  try {
    const response = await api.get('/accounts');
    return response.data;
  } catch (error) {
    console.error('Error fetching accounts');
    throw error;
  }
};

export const addAccount = async (email, password) => {
  try {
    const response = await api.post('/accounts', { email, password });
    return response.data;
  } catch (error) {
    console.error('Error adding account');
    throw error;
  }
};

export const deleteAccount = async (email) => {
  try {
    const response = await api.delete(`/accounts/${encodeURIComponent(email)}`);
    return response.data;
  } catch (error) {
    console.error('Error deleting account');
    throw error;
  }
};

export const updateAccountPassword = async (email, password) => {
  try {
    const response = await api.put(
      `/accounts/${encodeURIComponent(email)}/password`,
      { password },
    );
    return response.data;
  } catch (error) {
    console.error('Error updating account password');
    throw error;
  }
};

// API dla aliasów
export const getAliases = async () => {
  try {
    const response = await api.get('/aliases');
    return response.data;
  } catch (error) {
    console.error('Error fetching aliases');
    throw error;
  }
};

export const addAlias = async (source, destination) => {
  try {
    const response = await api.post('/aliases', { source, destination });
    return response.data;
  } catch (error) {
    console.error('Error adding alias');
    throw error;
  }
};

export const deleteAlias = async (source, destination) => {
  try {
    const response = await api.delete(
      `/aliases/${encodeURIComponent(source)}/${encodeURIComponent(destination)}`,
    );
    return response.data;
  } catch (error) {
    console.error('Error deleting alias');
    throw error;
  }
};

export const getDomains = async () => {
  try {
    const response = await api.get('/domains');
    return response.data;
  } catch (error) {
    console.error('Error fetching domains');
    throw error;
  }
};

export const onboardDomain = async (domain) => {
  try {
    const response = await api.post('/domains', { domain });
    return response.data;
  } catch (error) {
    console.error('Error onboarding domain');
    throw error;
  }
};

export default api;
