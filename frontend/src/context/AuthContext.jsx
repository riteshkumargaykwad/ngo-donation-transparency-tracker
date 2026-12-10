import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('ngo_tracker_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem('ngo_tracker_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const res = await api.get('/auth/me');
      const profile = res.data.data;
      setUser(profile);
      localStorage.setItem('ngo_tracker_user', JSON.stringify(profile));
      return profile;
    } catch {
      localStorage.removeItem('ngo_tracker_token');
      localStorage.removeItem('ngo_tracker_user');
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const persistSession = (accessToken, loggedUser) => {
    localStorage.setItem('ngo_tracker_token', accessToken);
    localStorage.setItem('ngo_tracker_user', JSON.stringify(loggedUser));
    setUser(loggedUser);
    return loggedUser;
  };

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { access_token, user: loggedUser } = res.data.data;
    return persistSession(access_token, loggedUser);
  };

  const sendOTP = async (phone, purpose = 'login') => {
    const res = await api.post('/auth/otp/send', { phone, purpose });
    return res.data.data;
  };

  const loginWithOTP = async (phone, code) => {
    const res = await api.post('/auth/otp/verify', { phone, code });
    const { access_token, user: loggedUser } = res.data.data;
    return persistSession(access_token, loggedUser);
  };

  const bindPhoneWithOTP = async (phone, code) => {
    const res = await api.post('/auth/phone/bind', { phone, code });
    const updated = res.data.data;
    setUser(updated);
    localStorage.setItem('ngo_tracker_user', JSON.stringify(updated));
    return updated;
  };

  const register = async (payload) => {
    const res = await api.post('/auth/register', payload);
    const { access_token, user: createdUser } = res.data.data;
    return persistSession(access_token, createdUser);
  };

  const logout = () => {
    localStorage.removeItem('ngo_tracker_token');
    localStorage.removeItem('ngo_tracker_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        sendOTP,
        loginWithOTP,
        bindPhoneWithOTP,
        register,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
