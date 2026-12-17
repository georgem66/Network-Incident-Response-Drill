import React, { createContext, useContext, useCallback, useEffect, useState } from 'react';
import { authService, ensureCsrfToken } from '../services/api';
import { closeSocket } from '../services/socket';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const initializeAuth = useCallback(async () => {
    try {
      await ensureCsrfToken();
      const response = await authService.getCurrentUser();
      setUser(response.data.data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  const login = async (credentials) => {
    setBusy(true);
    setError(null);
    try {
      await ensureCsrfToken();
      const response = await authService.login(credentials);
      const payload = response.data.data;
      setUser(payload.user);
      return payload;
    } catch (err) {
      const errorMessage = err.response?.data?.message || 'Login failed';
      setError(errorMessage);
      throw new Error(errorMessage, { cause: err });
    } finally {
      setBusy(false);
    }
  };

  const register = async (userData) => {
    setBusy(true);
    setError(null);
    try {
      await ensureCsrfToken();
      const response = await authService.register(userData);
      const payload = response.data.data;
      setUser(payload.user);
      return payload;
    } catch (err) {
      const errorMessage = err.response?.data?.message || 'Registration failed';
      setError(errorMessage);
      throw new Error(errorMessage, { cause: err });
    } finally {
      setBusy(false);
    }
  };

  const startDemo = async () => {
    setBusy(true);
    setError(null);
    try {
      await ensureCsrfToken();
      const response = await authService.startDemo();
      const payload = response.data.data;
      setUser(payload.user);
      return payload;
    } catch (err) {
      const errorMessage = err.response?.data?.message || 'Could not start the demo';
      setError(errorMessage);
      throw new Error(errorMessage, { cause: err });
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    try {
      await ensureCsrfToken();
      await authService.logout();
    } catch {
      // Local state is cleared even if the network call fails.
    } finally {
      closeSocket();
      setUser(null);
      setError(null);
    }
  };

  const refreshUser = useCallback(async () => {
    try {
      const response = await authService.getCurrentUser();
      setUser(response.data.data.user);
      return response.data.data.user;
    } catch {
      return null;
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const value = {
    user,
    loading,
    busy,
    error,
    login,
    register,
    startDemo,
    logout,
    refreshUser,
    clearError,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
