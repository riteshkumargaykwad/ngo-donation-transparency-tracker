import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ngo_tracker_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export async function uploadFile(file, folder = 'misc') {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('folder', folder);

  const token = localStorage.getItem('ngo_tracker_token');
  const res = await axios.post(`${API_BASE_URL}/uploads`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  return res.data.data.url;
}

export async function uploadPublicKYCDoc(file) {
  const formData = new FormData();
  formData.append('file', file);
  const res = await axios.post(`${API_BASE_URL}/auth/kyc-upload`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return res.data.data.url;
}

export function getReceiptUrl(donationId, download = false) {
  const token = localStorage.getItem('ngo_tracker_token') || '';
  const dl = download ? '&download=1' : '';
  return `${API_BASE_URL}/donations/${donationId}/receipt?token=${encodeURIComponent(token)}${dl}`;
}

export default api;
