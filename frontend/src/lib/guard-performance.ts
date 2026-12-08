import api from './api';

export interface PerformanceMetrics {
  scheduled: number;
  attended: number;
  onTime: number;
  late: number;
  noShows: number;
  attendanceRate: number | null;
  onTimeRate: number | null;
  completedPatrols: number;
  missedCheckpoints: number;
  incidentsFiled: number;
}

export interface PerformanceOfficer extends PerformanceMetrics {
  id: string;
  name: string;
  branchId: string | null;
}

export interface PerformanceWeek extends PerformanceMetrics {
  weekStart: string;
}

export interface PerformanceReport {
  summary: PerformanceMetrics;
  officers: PerformanceOfficer[];
  trend: PerformanceWeek[];
  definitions: Record<string, string>;
}

export interface PerformanceOptions {
  branches: { id: string; name: string }[];
  sites: { id: string; name: string; branchId: string | null }[];
  guards: { id: string; name: string; branchId: string | null }[];
}

export async function getPerformanceOptions() {
  const response = await api.get<PerformanceOptions>('guard-performance/options');
  return response.data;
}

export async function getPerformanceReport(params: {
  from: string;
  to: string;
  time_zone: string;
  branch_id?: string;
  site_id?: string;
  guard_id?: string;
}) {
  const response = await api.get<PerformanceReport>('guard-performance', { params });
  return response.data;
}
