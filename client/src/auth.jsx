import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from './api';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem('token'));

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      setUser(data);
    } catch {
      localStorage.removeItem('token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (localStorage.getItem('token')) refresh();
  }, [refresh]);

  // expectedRole is optional: the sign-in page passes the role picked on the plates
  const login = async (email, password, expectedRole) => {
    const { data } = await api.post('/auth/login', { email, password });
    if (expectedRole && data.user.role !== expectedRole) {
      const label = data.user.role[0].toUpperCase() + data.user.role.slice(1);
      throw new Error(`This is a ${data.user.role} account. Select ${label} above, then sign in.`);
    }
    localStorage.setItem('token', data.token);
    setUser(data.user);
    return data.user;
  };

  // credential = the Google ID token from the "Continue with Google" button
  const loginWithGoogle = async (credential, role) => {
    const { data } = await api.post('/auth/google', { credential, role });
    localStorage.setItem('token', data.token);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('token', data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('token');
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, loading, login, loginWithGoogle, register, logout, refresh }}>{children}</AuthContext.Provider>;
}
