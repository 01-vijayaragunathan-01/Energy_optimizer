import { useEffect, useMemo, useRef, useState } from 'react';

const parseNumberish = (value) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
};

export default function AnimatedCounter({
  value,
  decimals = 1,
  prefix = '',
  suffix = '',
  duration = 600,
  className = '',
  preserveFalsy = false,
}) {
  const target = parseNumberish(value);
  const previous = useRef(target);
  const frame = useRef(null);
  const [display, setDisplay] = useState(target);

  useEffect(() => {
    const startValue = previous.current;
    const delta = target - startValue;
    const startTime = performance.now();

    const animate = (now) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(startValue + delta * eased);

      if (progress < 1) {
        frame.current = requestAnimationFrame(animate);
      } else {
        previous.current = target;
      }
    };

    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(animate);

    return () => cancelAnimationFrame(frame.current);
  }, [target, duration]);

  const text = useMemo(() => {
    if (!preserveFalsy && (value === null || value === undefined || value === '')) {
      return '—';
    }

    return `${prefix}${display.toFixed(decimals)}${suffix}`;
  }, [decimals, display, prefix, preserveFalsy, suffix, value]);

  return <span className={`kpi-value ${className}`.trim()}>{text}</span>;
}
