import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

const preferenceKey = 'projectmitra:reduce-motion';

export function useReducedMotionPreference() {
  const systemPreference = useReducedMotion();
  const [userPreference, setUserPreference] = useState(() => {
    try { return localStorage.getItem(preferenceKey) === 'true'; } catch { return false; }
  });

  useEffect(() => {
    function syncPreference() {
      try { setUserPreference(localStorage.getItem(preferenceKey) === 'true'); } catch { setUserPreference(false); }
    }
    window.addEventListener('projectmitra:reduce-motion', syncPreference);
    return () => window.removeEventListener('projectmitra:reduce-motion', syncPreference);
  }, []);

  const reduceMotion = Boolean(systemPreference || userPreference);

  useEffect(() => {
    if (reduceMotion) document.documentElement.setAttribute('data-reduce-motion', 'true');
    else document.documentElement.removeAttribute('data-reduce-motion');
  }, [reduceMotion]);

  return reduceMotion;
}
