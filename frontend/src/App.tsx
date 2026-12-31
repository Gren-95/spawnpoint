import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect, useState, lazy, Suspense } from 'react';
import Layout from './components/layout/Layout';
import Login, { type LoginMethod } from './pages/Login';
import JobsPanel from './components/JobsPanel';
import WithServerDefaults from './components/WithServerDefaults';

const Dashboard    = lazy(() => import('./pages/Dashboard'));
const ServerDetail = lazy(() => import('./pages/ServerDetail'));
const CreateServer = lazy(() => import('./pages/CreateServer'));
const ImportPrism  = lazy(() => import('./pages/ImportPrism'));
const ImportBackup = lazy(() => import('./pages/ImportBackup'));
const AppSettings  = lazy(() => import('./pages/AppSettings'));
import { initWs, onWsConnect } from './hooks/useServerSocket';
import { useServersStore } from './stores/serversStore';
import { useJobStore } from './stores/jobStore';
import { api } from './api/client';
import { getPageTitle } from './utils/getPageTitle';
import type { Server } from './stores/serversStore';
import type { JobRecord } from './stores/jobStore';

type AuthState = 'loading' | 'unauthenticated' | 'authenticated';

export default function App() {
  const { pathname } = useLocation();
  const setServers = useServersStore((s) => s.setServers);
  const syncJobs = useJobStore((s) => s.syncJobs);
  const servers = useServersStore((s) => s.servers);
  const setJobs = useJobStore((s) => s.setJobs);
  const [auth, setAuth] = useState<AuthState>('loading');
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('password');

  useEffect(() => {
    fetch('/api/auth/check')
      .then((r) => r.json())
      .then((json) => {
        if (!json.data.required || json.data.authenticated) {
          setAuth('authenticated');
        } else {
          setLoginMethod(json.data.method);
          setAuth('unauthenticated');
        }
      })
      .catch(() => setAuth('unauthenticated'));
  }, []);

  useEffect(() => {
    if (auth !== 'authenticated') return;
    initWs();
    const fetchServers = () => api.get<Server[]>('/servers').then(setServers).catch(() => {});
    fetchServers();
    api.get<JobRecord[]>('/jobs').then(setJobs).catch(() => {});
    // Re-sync on WS connect/reconnect to catch any missed status changes
    const unsubWs = onWsConnect(() => {
      fetchServers();
      api.get<JobRecord[]>('/jobs').then(syncJobs).catch(() => {});
    });
    return unsubWs;
  }, [auth]);

  // Fast-poll while any server is in a transitional state
  useEffect(() => {
    const transitional = servers.some((s) =>
      s.runtime.status === 'starting' || s.runtime.status === 'stopping'
    );
    if (!transitional) return;
    const interval = setInterval(() => {
      api.get<Server[]>('/servers').then(setServers).catch(() => {});
    }, 2000);
    return () => clearInterval(interval);
  }, [servers]);

  useEffect(() => {
    const live = servers.filter((s) => s.runtime.status === 'running').length;
    document.title = auth === 'authenticated' ? getPageTitle(pathname, servers, live) : 'Sign in | Spawnpoint';
  }, [servers, pathname, auth]);

  if (auth === 'loading') {
    return <div className="min-h-dvh bg-mc-dark" />;
  }

  if (auth === 'unauthenticated') {
    return (
      <Routes>
        <Route path="/login" element={<Login method={loginMethod} />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <>
      <Suspense fallback={<div className="min-h-dvh bg-mc-dark" />}>
        <Routes>
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="servers/new" element={<CreateServer />} />
            <Route path="servers/import" element={<WithServerDefaults>{(defaults) => <ImportPrism defaults={defaults} />}</WithServerDefaults>} />
            <Route path="servers/import-backup" element={<WithServerDefaults>{(defaults) => <ImportBackup defaults={defaults} />}</WithServerDefaults>} />
            <Route path="servers/:id/*" element={<ServerDetail />} />
            <Route path="settings" element={<AppSettings />} />
          </Route>
        </Routes>
      </Suspense>
      <JobsPanel />
    </>
  );
}
