import { useCallback, useState } from 'react';
import type { TaskResult } from '../components/image/types';

export type JobStatus = 'idle' | 'uploading' | 'processing' | 'done' | 'error';

export interface JobState {
  status: JobStatus;
  progress: number;
  result: TaskResult | null;
  error: string | null;
  busy: boolean;
}

type Runner = (form: FormData, onProgress: (ratio: number) => void) => Promise<TaskResult>;

export function useImageJob() {
  const [status, setStatus] = useState<JobStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<TaskResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (runner: Runner, form: FormData) => {
    setStatus('uploading');
    setProgress(0);
    setError(null);
    setResult(null);
    try {
      const response = await runner(form, (ratio) => {
        setProgress(ratio);
        if (ratio >= 0.999) setStatus('processing');
      });
      setResult(response);
      setStatus('done');
      setProgress(1);
      return response;
    } catch (err) {
      setError(err instanceof Error ? err.message : '处理失败，请重试');
      setStatus('error');
      return null;
    }
  }, []);

  const reset = useCallback(() => {
    setStatus('idle');
    setProgress(0);
    setResult(null);
    setError(null);
  }, []);

  const state: JobState = {
    status,
    progress,
    result,
    error,
    busy: status === 'uploading' || status === 'processing',
  };

  return { ...state, run, reset };
}
