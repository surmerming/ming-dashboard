import { useCallback, useEffect, useState } from 'react';

export const FOCUS_DURATIONS = [15, 25, 45, 60];
const DEFAULT_MINUTES = 25;

export function useFocusTimer(onComplete: () => void) {
  const [minutes, setMinutes] = useState(DEFAULT_MINUTES);
  const [seconds, setSeconds] = useState(DEFAULT_MINUTES * 60);
  const [running, setRunning] = useState(false);
  const [sessions, setSessions] = useState(0);
  const [task, setTask] = useState('');

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setSeconds((current) => Math.max(0, current - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (seconds > 0 || !running) return;
    setRunning(false);
    setSessions((value) => value + 1);
    setSeconds(minutes * 60);
    onComplete();
  }, [seconds, running, minutes, onComplete]);

  const toggle = useCallback(() => setRunning((value) => !value), []);
  const reset = useCallback(() => {
    setRunning(false);
    setSeconds(minutes * 60);
  }, [minutes]);
  const selectDuration = useCallback((nextMinutes: number) => {
    setMinutes(nextMinutes);
    setSeconds(nextMinutes * 60);
    setRunning(false);
  }, []);

  return { minutes, seconds, running, sessions, task, setTask, toggle, reset, selectDuration };
}
