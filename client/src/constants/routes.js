import {
  Activity,
  AlertTriangle,
  BarChart3,
  CalendarClock,
  FlaskConical,
  LayoutDashboard,
  ShieldCog,
  SlidersHorizontal,
  ThermometerSun,
} from 'lucide-react';

export const APP_ROUTES = [
  {
    id: 'dashboard',
    path: '/dashboard',
    label: 'Live Command Centre',
    shortLabel: 'Dashboard',
    icon: LayoutDashboard,
    description: 'Live energy state, baselines, weather impact, and adaptation feed.',
  },
  {
    id: 'schedule',
    path: '/schedule',
    label: '24h Optimisation Schedule',
    shortLabel: 'Schedule',
    icon: CalendarClock,
    description: 'Generate schedules, review hourly plans, and inspect AI decisions.',
  },
  {
    id: 'zones',
    path: '/zones',
    label: 'Zone Control Panel',
    shortLabel: 'Zones',
    icon: SlidersHorizontal,
    description: 'Operate individual zones, overrides, drift, and health by area.',
  },
  {
    id: 'anomalies',
    path: '/anomalies',
    label: 'Anomaly Management',
    shortLabel: 'Anomalies',
    icon: AlertTriangle,
    description: 'Triaging active anomalies with acknowledge, investigate, and resolve flows.',
    badgeKey: 'anomalyCount',
  },
  {
    id: 'analytics',
    path: '/analytics',
    label: 'Energy Analytics & Validation',
    shortLabel: 'Analytics',
    icon: BarChart3,
    description: 'Validation accuracy, baseline comparison, savings evidence, and KPI history.',
  },
  {
    id: 'simulate',
    path: '/simulate',
    label: 'What-If Simulator',
    shortLabel: 'Simulate',
    icon: FlaskConical,
    description: 'Run scenario-based simulations with tariff, weather, and occupancy overrides.',
  },
  {
    id: 'comfort',
    path: '/comfort',
    label: 'Comfort Feedback Loop',
    shortLabel: 'Comfort',
    icon: ThermometerSun,
    description: 'Comfort votes, auto-adjustments, rules, and operator interventions.',
  },
  {
    id: 'admin',
    path: '/admin',
    label: 'Admin & System Settings',
    shortLabel: 'Admin',
    icon: ShieldCog,
    description: 'System health, user roles, configuration, exports, and audit history.',
  },
];

export const ROUTE_BY_PATH = Object.fromEntries(APP_ROUTES.map((route) => [route.path, route]));

export const findRouteMeta = (pathname) => {
  const direct = ROUTE_BY_PATH[pathname];
  if (direct) return direct;
  return APP_ROUTES.find((route) => pathname.startsWith(route.path)) || APP_ROUTES[0];
};
