import { useCallback, useEffect, useState } from 'react';
import { systemApi } from '../services/api';

export function useSystemStatus() {
  const [health, setHealth] = useState({
    loading: true,
    connected: false,
    status: 'checking',
    database: 'unknown',
    service: 'Findora AI',
    error: null,
  });

  const [aiStatus, setAiStatus] = useState({
    loading: true,
    configured: false,
    operational: false,
    status: 'checking',
    message: 'Checking AI configuration...',
  });

  const refresh = useCallback(async () => {
    setHealth((prev) => ({ ...prev, loading: true, error: null }));
    setAiStatus((prev) => ({ ...prev, loading: true }));

    try {
      const healthData = await systemApi.getHealth();
      setHealth({
        loading: false,
        connected: healthData.status === 'healthy',
        status: healthData.status,
        database: healthData.database,
        service: healthData.service,
        error: null,
      });
    } catch (err) {
      setHealth({
        loading: false,
        connected: false,
        status: 'unreachable',
        database: 'disconnected',
        service: 'Findora AI',
        error: err.message || 'Unable to reach backend health endpoint',
      });
    }

    try {
      const aiData = await systemApi.getAiStatus();
      setAiStatus({
        loading: false,
        configured: Boolean(aiData.configured),
        operational: Boolean(aiData.operational),
        status: aiData.status || 'pending',
        message: aiData.message || 'AI configuration status retrieved.',
      });
    } catch {
      setAiStatus({
        loading: false,
        configured: false,
        operational: false,
        status: 'unreachable',
        message: 'Could not query AI status from backend.',
      });
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { health, aiStatus, refresh };
}
