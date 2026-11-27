import { useCallback, useEffect, useRef, useState } from 'react';
import { searchFiles } from '../api/files';
import type { FileSearchResult } from '../types';

const SEARCH_DELAY = 260;

export function useFileSearch() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FileSearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const requestRef = useRef(0);

  const refresh = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    const request = ++requestRef.current;
    setLoading(true);
    const timer = window.setTimeout(
      () => {
        searchFiles(query)
          .then((items) => {
            if (request !== requestRef.current) return;
            setResults(items);
            setFailed(false);
          })
          .catch(() => {
            if (request !== requestRef.current) return;
            setResults([]);
            setFailed(true);
          })
          .finally(() => {
            if (request === requestRef.current) setLoading(false);
          });
      },
      query ? SEARCH_DELAY : 0,
    );
    return () => window.clearTimeout(timer);
  }, [query, version]);

  return { query, setQuery, results, loading, failed, refresh };
}
