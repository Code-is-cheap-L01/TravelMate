import { useCallback, useEffect, useState } from 'react';
import { fetchDemoTrip, type DemoTrip } from '../services/api';

export function useDemoTrip() {
  const [data, setData] = useState<DemoTrip | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchDemoTrip());
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Đã xảy ra lỗi khi tải chuyến đi.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, loading, error, reload };
}
